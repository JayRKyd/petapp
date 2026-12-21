'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Camera, Loader2, Plus, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { addDays, diffDays, formatDay, formatShort, weekStartOf, type ISODate } from '@/lib/dates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { formatMinutes } from '@/features/booking/slots';
import { SIZES, sizeLabel, type Size } from '@/features/booking/rules';
import type { Pet } from '@/features/booking/store';
import { addClient, deleteClient, deletePet, deletePetPhoto, saveClient, savePet, uploadPetPhoto } from '../actions';
import type { BookingContext, ClientRow, Visit } from '../queries';
import { daysAgo, daysAhead, money } from '../status';
import { Chip, ClientAvatar, Dash, Field, PaidPill, PetAvatar, StatusPill } from './bits';
import { BookSheet } from './BookSheet';
import { Card, PageHeader, Segmented } from './PageHeader';
import { VisitSheet } from './VisitSheet';

type Filter = 'all' | 'owes' | 'due' | 'new';
type Sort = 'last' | 'name' | 'owes' | 'next';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'last', label: 'Last visit' },
  { value: 'name', label: 'Name' },
  { value: 'next', label: 'Next visit' },
  { value: 'owes', label: 'Owes most' },
];

/** True from the lg breakpoint up, where the client panel is a side column rather than a sheet. */
function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return desktop;
}

/** A pet is due for a groom this long after its last visit with nothing booked. */
const DUE_AFTER_DAYS = 42;

/** 'Dec 2026' from an ISO timestamp. */
function monthYear(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Clients that look like the same person: same client name, or a pet with the same name and size. */
function duplicates(clients: ClientRow[]): { label: string; ids: string[] }[] {
  const byKey = new Map<string, Set<string>>();
  const add = (key: string, id: string) => {
    const set = byKey.get(key) ?? new Set<string>();
    set.add(id);
    byKey.set(key, set);
  };
  for (const c of clients) {
    const name = c.name.toLowerCase().replace(/[^a-z]/g, '');
    if (name.length >= 4) add(`c:${name}`, c.id);
    for (const p of c.pets) {
      const pet = p.name.toLowerCase().replace(/[^a-z]/g, '');
      if (pet.length >= 3) add(`p:${pet}:${p.size}`, c.id);
    }
  }
  const seen = new Set<string>();
  const out: { label: string; ids: string[] }[] = [];
  for (const [key, set] of byKey) {
    if (set.size < 2) continue;
    const ids = [...set].sort();
    const sig = ids.join('|');
    if (seen.has(sig)) continue;
    seen.add(sig);
    const names = ids.map((id) => clients.find((c) => c.id === id)?.name ?? '?');
    const same = new Set(names.map((n) => n.toLowerCase())).size === 1;
    out.push({ label: same ? `${names[0]} ×${names.length}` : names.join(' · '), ids });
    if (key.startsWith('p:') && out.length >= 6) break;
  }
  return out.slice(0, 6);
}

/** Every client with their pets. Pick one to see history, what they owe, book them in, or fix details. */
export function ClientsView({ data, context, initialId }: { data: { today: string; clients: ClientRow[] }; context: BookingContext; initialId: string | null }) {
  const { today, clients } = data;
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('last');
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [visitId, setVisitId] = useState<string | null>(null);
  const [bookFor, setBookFor] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const desktop = useIsDesktop();
  const dueBefore = addDays(today, -DUE_AFTER_DAYS);
  const isDue = (c: ClientRow) => !!c.last && c.last < dueBefore && !c.next;

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, '');
    const list = clients.filter((c) => {
      if (filter === 'owes' && c.owed <= 0) return false;
      if (filter === 'due' && !isDue(c)) return false;
      if (filter === 'new' && c.visits > 0) return false;
      if (!needle) return true;
      return c.name.toLowerCase().includes(needle) || (digits.length >= 3 && (c.phone ?? '').replace(/\D/g, '').includes(digits)) || c.pets.some((p) => p.name.toLowerCase().includes(needle));
    });
    const byName = (a: ClientRow, b: ClientRow) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    return list.sort((a, b) => {
      if (sort === 'name') return byName(a, b);
      if (sort === 'owes') return b.owed - a.owed || byName(a, b);
      if (sort === 'next') return (a.next ?? '9999').localeCompare(b.next ?? '9999') || byName(a, b);
      return (b.last ?? '').localeCompare(a.last ?? '') || byName(a, b);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, q, filter, sort, today]);

  const selected = clients.find((c) => c.id === selectedId) ?? null;
  const allVisits = useMemo(() => {
    const map = new Map<string, Visit>();
    for (const c of clients) for (const v of c.history) map.set(v.id, v);
    return [...map.values()];
  }, [clients]);
  const visit = allVisits.find((v) => v.id === visitId) ?? null;
  const counts: Record<Filter, number> = {
    all: clients.length,
    owes: clients.filter((c) => c.owed > 0).length,
    due: clients.filter(isDue).length,
    new: clients.filter((c) => c.visits === 0).length,
  };
  const pets = clients.reduce((s, c) => s + c.pets.length, 0);
  const weekStart = weekStartOf(today);
  const weekEnd = addDays(weekStart, 6);
  const thisWeek = allVisits.filter((v) => v.date >= weekStart && v.date <= weekEnd && v.status !== 'cancelled' && v.status !== 'no_show');
  const week = {
    booked: thisWeek.length,
    taken: thisWeek.filter((v) => v.status === 'done').reduce((s, v) => s + v.paid, 0),
    owed: clients.reduce((s, c) => s + c.owed, 0),
  };
  const due = clients.filter(isDue).sort((a, b) => (a.last ?? '').localeCompare(b.last ?? '')).slice(0, 5);
  const dupes = useMemo(() => duplicates(clients), [clients]);

  const panel = selected ? (
    <ClientPanel key={selected.id} client={selected} today={today} due={isDue(selected)} onVisit={setVisitId} onBook={() => setBookFor(selected.id)} onDeleted={() => setSelectedId(null)} />
  ) : (
    <EmptyPanel today={today} week={week} due={due} dupes={dupes} onPick={setSelectedId} />
  );

  return (
    <div className="flex w-full flex-col lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_352px] lg:overflow-hidden">
      <div className="flex min-w-0 flex-col gap-4 px-4 py-5 md:px-6 md:py-6 lg:overflow-y-auto">
        <PageHeader title="Clients" subtitle={`${clients.length} client${clients.length === 1 ? '' : 's'} · ${pets} pet${pets === 1 ? '' : 's'} · ${week.booked} booked this week`}>
          <Button type="button" variant="outline" className="h-9" onClick={() => setAdding(true)}>
            <Plus /> Add a client
          </Button>
        </PageHeader>

        {adding && <NewClientForm onDone={(id) => { setAdding(false); if (id) setSelectedId(id); }} />}

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="client-search" className="h-[38px] rounded-[10px] border-input pl-9" placeholder="Name, phone or pet" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Segmented
            value={filter}
            onChange={setFilter}
            label="Filter clients"
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'owes', label: 'Owes', count: counts.owes },
              { value: 'due', label: 'Due for a groom', count: counts.due },
              { value: 'new', label: 'Never visited', count: counts.new },
            ]}
          />
          <label className="flex items-center gap-1 text-[13px] font-bold text-muted-foreground">
            Sort:
            <select className="rounded-md bg-transparent py-1 text-[13px] font-bold text-foreground outline-none" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort clients">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="overflow-hidden rounded-[14px] border bg-card">
          <div className="hidden h-9 grid-cols-[minmax(170px,1.2fr)_minmax(170px,1.3fr)_56px_112px_100px_92px] items-center gap-3 border-b bg-band px-3.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground md:grid">
            <span>Client</span>
            <span>Pets</span>
            <span className="text-right">Visits</span>
            <span>Last</span>
            <span>Next</span>
            <span className="text-right">Paid</span>
          </div>
          {visible.map((c) => (
            <ClientRowView key={c.id} c={c} today={today} selected={c.id === selectedId} due={isDue(c)} onSelect={() => setSelectedId(c.id)} />
          ))}
          {visible.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">No clients match.</p>}
        </div>
      </div>

      {/* Desktop: side panel. Phone: a sheet. */}
      <aside className="hidden border-l bg-card lg:block lg:overflow-y-auto">{panel}</aside>
      <div className="lg:hidden">
        <Sheet open={!!selected && !desktop} onOpenChange={(o) => !o && setSelectedId(null)}>
          <SheetContent>{selected && <div className="overflow-y-auto">{panel}</div>}</SheetContent>
        </Sheet>
      </div>

      <VisitSheet visit={visit} today={today} onClose={() => setVisitId(null)} />
      <BookSheet open={!!bookFor} context={context} initialClientId={bookFor} onClose={() => setBookFor(null)} />
    </div>
  );
}

function ClientRowView({ c, today, selected, due, onSelect }: { c: ClientRow; today: ISODate; selected: boolean; due: boolean; onSelect: () => void }) {
  const photo = c.pets.find((p) => p.photoUrl)?.photoUrl ?? null;
  const soon = c.next ? diffDays(today, c.next) : null;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'relative grid min-h-[58px] cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b px-3.5 py-2 last:border-b-0 hover:bg-band focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:grid-cols-[minmax(170px,1.2fr)_minmax(170px,1.3fr)_56px_112px_100px_92px]',
        selected && 'bg-accent/60 hover:bg-accent/60 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-primary',
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <ClientAvatar name={c.name} photoUrl={photo} size="md" />
        <div className="min-w-0">
          <div className="truncate font-bold leading-tight">{c.name}</div>
          <div className={cn('truncate text-xs tabular-nums', c.phone ? 'text-muted-foreground' : 'text-input')}>{c.phone ?? 'no phone yet'}</div>
          <div className="truncate text-xs text-muted-foreground md:hidden">{c.pets.map((p) => p.name).join(', ') || 'No pet on file'}</div>
        </div>
      </div>
      <div className="hidden min-w-0 flex-wrap gap-1 md:flex">
        {c.pets.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1 rounded-full border bg-card py-0.5 pl-0.5 pr-2 text-xs font-semibold">
            <PetAvatar name={p.name} url={p.photoUrl} size="xs" />
            {p.name} <span className="font-semibold text-muted-foreground">· {sizeLabel(p.size).charAt(0)}</span>
          </span>
        ))}
        {c.pets.length === 0 && <span className="text-xs text-muted-foreground">none on file</span>}
      </div>
      <div className="hidden text-right font-bold tabular-nums md:block">{c.visits || <Dash />}</div>
      <div className="hidden tabular-nums md:block">
        {c.last ? (
          <>
            {formatShort(c.last)}
            <span className="block text-[11px] text-muted-foreground">{daysAgo(diffDays(c.last, today))}</span>
          </>
        ) : (
          <Dash />
        )}
      </div>
      <div className="hidden tabular-nums md:block">
        {c.next && soon !== null ? (
          soon <= 7 ? <span className="rounded-md bg-accent px-1.5 py-0.5 text-xs font-bold text-accent-foreground">{formatDay(c.next)}</span> : (
            <>
              {formatShort(c.next)}
              <span className="block text-[11px] text-muted-foreground">{daysAhead(soon)}</span>
            </>
          )
        ) : due ? (
          <span className="text-xs font-bold text-warn">due</span>
        ) : (
          <Dash />
        )}
      </div>
      <div className="text-right font-bold tabular-nums">
        {c.visits ? money(c.spent) : <Dash />}
        {c.owed > 0 && <span className="block text-[11px] font-bold text-bad">owes {money(c.owed)}</span>}
        {c.last && <span className="block text-[11px] font-semibold text-muted-foreground md:hidden">{formatShort(c.last)}</span>}
      </div>
    </div>
  );
}

/** Nothing picked: the week's numbers, who is due, and clients that look like the same person. */
function EmptyPanel({ today, week, due, dupes, onPick }: { today: ISODate; week: { booked: number; taken: number; owed: number }; due: ClientRow[]; dupes: { label: string; ids: string[] }[]; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-4 px-4 py-5 text-sm">
      <div>
        <h2 className="font-display text-lg font-bold">This week</h2>
        <p className="text-muted-foreground">Pick a client to see their pets and visits. Until then, the things worth a glance.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <MiniStat value={String(week.booked)} label="Booked" />
        <MiniStat value={money(week.taken)} label="Taken" pink />
        <MiniStat value={money(week.owed)} label="Owed" />
      </div>
      <Card title="Due for a groom">
        {due.length === 0 ? (
          <p className="text-muted-foreground">Nobody is overdue. A pet shows here six weeks after its last groom with nothing booked.</p>
        ) : (
          <div className="flex flex-col">
            {due.map((c, i) => (
              <button key={c.id} type="button" onClick={() => onPick(c.id)} className={cn('flex items-center justify-between gap-3 py-1.5 text-left hover:text-accent-foreground', i > 0 && 'border-t')}>
                <span className="truncate">
                  {c.name} <span className="text-muted-foreground">· {c.pets.map((p) => p.name).join(', ')}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{daysAgo(diffDays(c.last!, today))}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
      {dupes.length > 0 && (
        <Card title="Might be the same person">
          <div className="flex flex-col">
            {dupes.map((d, i) => (
              <div key={d.ids.join()} className={cn('flex items-center justify-between gap-3 py-1.5', i > 0 && 'border-t')}>
                <span className="truncate">{d.label}</span>
                <button type="button" onClick={() => onPick(d.ids[0])} className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-foreground hover:brightness-95">
                  Review
                </button>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Same name, or a pet with the same name and size. Open each, keep the one with the visits, and delete the other if it has none.</p>
        </Card>
      )}
    </div>
  );
}

function MiniStat({ value, label, pink }: { value: string; label: string; pink?: boolean }) {
  return (
    <div className="rounded-[10px] border px-2.5 py-2">
      <b className={cn('block font-display text-xl tabular-nums', pink && 'text-primary')}>{value}</b>
      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</span>
    </div>
  );
}

function ClientPanel({ client: c, today, due, onVisit, onBook, onDeleted }: { client: ClientRow; today: ISODate; due: boolean; onVisit: (id: string) => void; onBook: () => void; onDeleted: () => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [editingPet, setEditingPet] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [pending, startTransition] = useTransition();
  const photo = c.pets.find((p) => p.photoUrl)?.photoUrl ?? null;
  const upcoming = c.history.filter((v) => v.date >= today && v.status !== 'done' && v.status !== 'no_show').sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const next = upcoming[0] ?? null;
  const owedVisit = c.history.find((v) => v.owed > 0) ?? null;
  const lastDone = c.history.find((v) => v.status === 'done') ?? null;

  return (
    <div className="flex min-h-full flex-col gap-4 px-4 py-5 text-sm">
      {editing ? (
        <ClientForm client={c} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex items-center gap-3">
          <ClientAvatar name={c.name} photoUrl={photo} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-bold leading-tight">{c.name}</h2>
            <p className="truncate text-muted-foreground">
              {c.phone ? <span className="select-all">{c.phone}</span> : 'no phone yet'} · client since {monthYear(c.createdAt)}
            </p>
          </div>
        </div>
      )}
      {c.notes && !editing && <p className="rounded-lg bg-muted px-3 py-2">{c.notes}</p>}

      <div className="flex flex-wrap gap-2">
        <Button type="button" className="h-9" onClick={onBook}>
          Book a visit
        </Button>
        <Button type="button" variant="outline" className="h-9" onClick={() => setEditing((v) => !v)}>
          {editing ? 'Close' : 'Edit details'}
        </Button>
        {owedVisit && (
          <Button type="button" variant="outline" className="h-9" onClick={() => onVisit(owedVisit.id)}>
            Record payment
          </Button>
        )}
      </div>

      <Card title="Next visit">
        {next ? (
          <button type="button" onClick={() => onVisit(next.id)} className="flex items-start justify-between gap-3 text-left">
            <span>
              <b>
                {formatDay(next.date)} · {formatMinutes(next.start)}
              </b>
              <span className="block text-muted-foreground">
                {next.petNames} · {next.summary} · {money(next.price)}
              </span>
            </span>
            <StatusPill status={next.status} />
          </button>
        ) : (
          <div>
            <b>Nothing booked</b>
            <span className="block text-muted-foreground">
              {lastDone ? `Last groom ${daysAgo(diffDays(lastDone.date, today))}.` : 'Never visited.'}
              {due ? ' Over six weeks, worth a message.' : ''}
            </span>
          </div>
        )}
      </Card>

      <Card title="Pets" aside={c.pets.length ? String(c.pets.length) : undefined}>
        <div className="flex flex-col">
          {c.pets.map((p, i) =>
            editingPet === p.id ? (
              <PetForm key={p.id} pet={p} onDone={() => setEditingPet(null)} />
            ) : (
              <div key={p.id} className={cn('grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2.5 py-2', i > 0 && 'border-t')}>
                {p.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photoUrl} alt={p.name} className="size-11 rounded-[10px] object-cover" />
                ) : (
                  <span className="grid size-11 place-items-center rounded-[10px] bg-accent font-display text-base font-bold text-accent-foreground">{p.name.charAt(0).toUpperCase()}</span>
                )}
                <span className="min-w-0">
                  <span className="block truncate font-bold">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {sizeLabel(p.size)}
                    {p.breed ? ` · ${p.breed}` : ''}
                    {p.usual ? ` · ${p.usual} usually` : p.photoUrl ? '' : ' · no photo yet'}
                  </span>
                  {p.notes && <span className="block truncate text-xs italic text-muted-foreground">{p.notes}</span>}
                </span>
                <Button type="button" size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setEditingPet(p.id)}>
                  {p.photoUrl ? 'Edit' : <><Camera className="size-3.5" /> Add photo</>}
                </Button>
              </div>
            ),
          )}
          {c.pets.length === 0 && <p className="text-muted-foreground">No pet on file. One is added with their first booking.</p>}
        </div>
      </Card>

      <Card title="Visits" aside={c.history.length ? String(c.history.length) : undefined}>
        {c.history.length === 0 ? (
          <p className="text-muted-foreground">No visits yet.</p>
        ) : (
          <div className="flex flex-col">
            {c.history.slice(0, 12).map((v, i) => (
              <button key={v.id} type="button" onClick={() => onVisit(v.id)} className={cn('grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 py-2 text-left hover:text-accent-foreground', i > 0 && 'border-t')}>
                <span className="font-bold">{v.date >= today ? formatDay(v.date) : formatDay(v.date)}</span>
                <span className="text-right font-bold tabular-nums">{v.status === 'done' && v.paid < v.price ? `${money(v.paid)} / ${money(v.price)}` : money(v.price)}</span>
                <span className="col-span-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground">
                  {v.petNames} · {v.summary} ·{v.status === 'done' ? <PaidPill paid={v.paid} price={v.price} done /> : <StatusPill status={v.status} />}
                </span>
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="mt-auto pt-2 text-xs text-muted-foreground">
        {removing ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-bad-soft p-3 text-bad">
            <span>Delete {c.name} and their {c.pets.length === 1 ? 'pet' : `${c.pets.length} pets`}? {c.history.length ? 'They have visits on file, so this will be refused.' : 'This cannot be undone.'}</span>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-8"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await deleteClient(c.id);
                  if (r.ok) {
                    toast.success(`Deleted ${c.name}.`);
                    onDeleted();
                    router.refresh();
                  } else toast.error(r.error);
                  setRemoving(false);
                })
              }
            >
              {pending && <Loader2 className="animate-spin" />}
              Yes, delete
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-8" onClick={() => setRemoving(false)}>
              Keep
            </Button>
          </div>
        ) : (
          <>
            Entered by mistake?{' '}
            <button type="button" className="font-bold text-bad hover:underline" onClick={() => setRemoving(true)}>
              Delete this client
            </button>{' '}
            (only while they have no visits)
          </>
        )}
      </div>
    </div>
  );
}

function NewClientForm({ onDone }: { onDone: (id: string | null) => void }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border bg-card p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await addClient({ name, phone: phone || null, notes: notes || null });
          if (r.ok) {
            toast.success(`Added ${name.trim()}. Add their pet from the card.`);
            router.refresh();
            onDone(r.id ?? null);
          } else toast.error(r.error);
        });
      }}
    >
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Name"><Input id="new-c-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Phone"><Input id="new-c-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Field label="Notes"><Input id="new-c-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything to remember" /></Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending || name.trim().length < 2}>{pending && <Loader2 className="animate-spin" />}Add client</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => onDone(null)}>Cancel</Button>
      </div>
    </form>
  );
}

function ClientForm({ client: c, onDone }: { client: ClientRow; onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(c.name);
  const [phone, setPhone] = useState(c.phone ?? '');
  const [notes, setNotes] = useState(c.notes ?? '');
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await saveClient({ id: c.id, name, phone: phone || null, notes: notes || null });
          if (r.ok) {
            toast.success(`Saved ${name.trim()}.`);
            router.refresh();
            onDone();
          } else toast.error(r.error);
        });
      }}
    >
      <Field label="Name"><Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Phone"><Input id="c-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <Field label="Notes"><Input id="c-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything to remember" /></Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save</Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function PetForm({ pet: p, onDone }: { pet: Pet & { photoUrl: string | null }; onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(p.name);
  const [breed, setBreed] = useState(p.breed ?? '');
  const [size, setSize] = useState<Size>(p.size);
  const [notes, setNotes] = useState(p.notes ?? '');
  const [removing, setRemoving] = useState(false);
  const [pending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);

  /** Shrinks the photo on the phone to 800px before sending, so uploads are quick and small. */
  async function pickPhoto(file: File) {
    setUploading(true);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
      if (!blob) throw new Error('Could not read that photo');
      const form = new FormData();
      form.append('photo', new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
      const r = await uploadPetPhoto(p.id, form);
      if (r.ok) {
        toast.success(`Photo saved for ${p.name}.`);
        router.refresh();
      } else toast.error(r.error);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read that photo');
    } finally {
      setUploading(false);
    }
  }

  return (
    <form
      className="my-1 flex flex-col gap-3 rounded-xl border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await savePet({ id: p.id, name, breed: breed || null, size, notes: notes || null });
          if (r.ok) {
            toast.success(`Saved ${name.trim()}.`);
            router.refresh();
            onDone();
          } else toast.error(r.error);
        });
      }}
    >
      <div className="flex items-center gap-3">
        <PetAvatar name={p.name} url={p.photoUrl} size="xl" />
        <div className="flex flex-col gap-1.5">
          <label className={cn('inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-semibold hover:bg-accent', uploading && 'pointer-events-none opacity-60')}>
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            {p.photoUrl ? 'Change photo' : 'Add a photo'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])} />
          </label>
          {p.photoUrl && (
            <button type="button" className="text-left text-xs text-muted-foreground hover:text-foreground" onClick={() => startTransition(async () => { const r = await deletePetPhoto(p.id); if (r.ok) { toast.success('Photo removed.'); router.refresh(); } else toast.error(r.error); })}>
              Remove photo
            </button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Name"><Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Breed"><Input id="p-breed" value={breed} onChange={(e) => setBreed(e.target.value)} /></Field>
      </div>
      <Field label="Size">
        <div className="flex flex-wrap gap-1.5">
          {SIZES.map((s) => (
            <Chip key={s.value} className="px-3 py-1.5" selected={size === s.value} onClick={() => setSize(s.value)}>{s.label}</Chip>
          ))}
        </div>
      </Field>
      <Field label="Grooming notes"><Input id="p-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nervous with clippers, short on the body…" /></Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save</Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>Cancel</Button>
        {!removing && (
          <Button type="button" size="sm" variant="ghost" className="ml-auto text-muted-foreground" onClick={() => setRemoving(true)}>
            Delete pet
          </Button>
        )}
      </div>
      {removing && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-bad-soft p-3 text-sm text-bad">
          <span>Delete {p.name}? A pet with visits on file stays for the record.</span>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await deletePet(p.id);
                if (r.ok) {
                  toast.success(`Deleted ${p.name}.`);
                  onDone();
                  router.refresh();
                } else toast.error(r.error);
                setRemoving(false);
              })
            }
          >
            Yes, delete
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setRemoving(false)}>
            Keep
          </Button>
        </div>
      )}
    </form>
  );
}
