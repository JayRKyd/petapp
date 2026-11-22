'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDay, weekdayShort, dayOfMonth } from '@/lib/dates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { SIZES, serviceById, sizeLabel, type Size } from '@/features/booking/rules';
import { formatDuration, formatMinutes, slotsFor } from '@/features/booking/slots';
import { ownerBook } from '../actions';
import type { BookingContext } from '../queries';
import { money } from '../status';
import { Chip, Field, PetAvatar } from './bits';

/** One pet in the visit being booked. */
interface Line {
  key: number;
  petId: string | null;
  newName: string;
  size: Size;
  serviceId: string;
  price: string;
}

/**
 * The owner books for a walk-in or a phone call: client (existing or new),
 * one or more pets each with a service, any free time from today on.
 * Confirmed straight away.
 */
export function BookSheet({
  open,
  context,
  initialDate,
  initialClientId,
  onClose,
}: {
  open: boolean;
  context: BookingContext;
  initialDate?: string | null;
  /** Start with this client picked, from the Clients screen. */
  initialClientId?: string | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="md:w-[600px]">
        <SheetHeader>
          <SheetTitle>New appointment</SheetTitle>
          <SheetDescription>Client, their pets, a service each, a time. Booked as soon as you save.</SheetDescription>
        </SheetHeader>
        {open && <Form key={`${initialDate ?? 'x'}-${initialClientId ?? 'x'}`} context={context} initialDate={initialDate ?? null} initialClientId={initialClientId ?? null} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

let nextKey = 1;

function Form({ context, initialDate, initialClientId, onDone }: { context: BookingContext; initialDate: string | null; initialClientId: string | null; onDone: () => void }) {
  const router = useRouter();
  const SERVICES = context.services;
  const rules = context.rules;
  const preset = initialClientId ? context.clients.find((c) => c.id === initialClientId) ?? null : null;
  const firstService = SERVICES[0]?.id ?? '';
  const [q, setQ] = useState(preset?.name ?? '');
  const [clientId, setClientId] = useState<string | null>(preset?.id ?? null);
  const [newPhone, setNewPhone] = useState('');
  const [lines, setLines] = useState<Line[]>(() => [
    preset && preset.pets.length === 1
      ? { key: nextKey++, petId: preset.pets[0].id, newName: '', size: preset.pets[0].size, serviceId: firstService, price: '' }
      : { key: nextKey++, petId: null, newName: '', size: 'medium', serviceId: firstService, price: '' },
  ]);
  const [date, setDate] = useState<string>(initialDate ?? context.today);
  const [start, setStart] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [pending, startTransition] = useTransition();

  const client = context.clients.find((c) => c.id === clientId) ?? null;
  const needle = q.trim().toLowerCase();
  const matches = useMemo(
    () => (needle && !client ? context.clients.filter((c) => c.name.toLowerCase().includes(needle) || (c.phone ?? '').replace(/\D/g, '').includes(needle.replace(/\D/g, '') || '#') || c.pets.some((p) => p.name.toLowerCase().includes(needle))).slice(0, 8) : []),
    [context.clients, needle, client],
  );
  const creatingClient = !client && needle.length >= 2;

  const priced = lines.map((l) => {
    const service = serviceById(SERVICES, l.serviceId) ?? SERVICES[0];
    const pet = client?.pets.find((p) => p.id === l.petId) ?? null;
    const suggested = service ? service.price[l.size] : 0;
    return { ...l, service, pet, suggested, minutes: service ? service.minutes[l.size] : 0, total: l.price !== '' ? Number(l.price) || 0 : suggested, ready: !!service && (!!pet || l.newName.trim().length > 0) };
  });
  const minutes = priced.reduce((s, l) => s + l.minutes, 0);
  const total = priced.reduce((s, l) => s + l.total, 0);
  const day = context.days.find((d) => d.date === date) ?? null;
  const slots = day && minutes > 0 ? slotsFor(day, minutes, rules) : [];
  const days = context.days.slice(0, 21);
  const canSave = (!!client || creatingClient) && priced.every((l) => l.ready) && !!day && start !== null;
  const update = (key: number, patch: Partial<Line>) => {
    setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    if (patch.size !== undefined || patch.serviceId !== undefined) setStart(null);
  };

  function pickClient(id: string) {
    setClientId(id);
    const c = context.clients.find((x) => x.id === id)!;
    setQ(c.name);
    if (c.pets.length === 1 && lines.length === 1) setLines([{ ...lines[0], petId: c.pets[0].id, newName: '', size: c.pets[0].size }]);
    else setLines(lines.map((l) => ({ ...l, petId: null })));
  }

  function save() {
    if (!canSave || start === null) return;
    startTransition(async () => {
      try {
        const result = await ownerBook({
          clientId: client?.id,
          newClient: client ? undefined : { name: q.trim(), phone: newPhone || undefined },
          pets: priced.map((l) => ({ petId: l.pet?.id, newPet: l.pet ? undefined : { name: l.newName.trim() }, size: l.size, serviceId: l.service!.id, price: l.price !== '' ? Number(l.price) : undefined })),
          date,
          start,
          notes: notes || undefined,
        });
        if (result.ok) {
          toast.success(`${priced.map((l) => l.pet?.name ?? l.newName.trim()).join(', ')} booked for ${formatDay(date)}, ${formatMinutes(start)}.`);
          router.refresh();
          onDone();
        } else toast.error(result.error);
      } catch {
        toast.error('That did not save. Check the connection and try again.');
      }
    });
  }

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 pb-6">
        <Field label="Client">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="bk-client"
              className={cn('h-11 pl-9', client && 'border-primary')}
              placeholder="Name, phone or pet"
              autoComplete="off"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setClientId(null);
                setLines(lines.map((l) => ({ ...l, petId: null })));
              }}
            />
            {client && (
              <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground" onClick={() => { setClientId(null); setQ(''); setLines(lines.map((l) => ({ ...l, petId: null }))); }}>
                Change
              </button>
            )}
          </div>
          {matches.length > 0 && (
            <ul className="divide-y rounded-xl border bg-card">
              {matches.map((c) => (
                <li key={c.id}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-accent" onClick={() => pickClient(c.id)}>
                    <span>
                      {c.name}
                      {c.phone ? <span className="text-muted-foreground"> · {c.phone}</span> : null}
                    </span>
                    <span className="text-xs text-muted-foreground">{c.pets.map((p) => p.name).join(', ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {creatingClient && (
            <div className="flex flex-col gap-2 rounded-xl border border-primary/30 bg-accent/50 p-3 text-sm">
              <p>
                {matches.length ? 'Not them? ' : ''}
                <b>{q.trim()}</b> will be added as a new client.
              </p>
              <Input id="bk-phone" type="tel" inputMode="tel" placeholder="Phone (optional)" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
            </div>
          )}
        </Field>

        {(client || creatingClient) && (
          <Field label={lines.length === 1 ? 'Pet and service' : `Pets and services · ${lines.length}`} hint={minutes ? `${formatDuration(minutes)} in all` : undefined}>
            <div className="flex flex-col gap-3">
              {priced.map((l, i) => (
                <div key={l.key} className="flex flex-col gap-3 rounded-xl border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Pet {lines.length > 1 ? i + 1 : ''}</span>
                    {lines.length > 1 && (
                      <button type="button" className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Remove this pet" onClick={() => { setLines(lines.filter((x) => x.key !== l.key)); setStart(null); }}>
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                  {client && client.pets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {client.pets.map((p) => (
                        <Chip key={p.id} selected={l.petId === p.id} onClick={() => update(l.key, { petId: p.id, newName: '', size: p.size })}>
                          <PetAvatar name={p.name} url={p.photoUrl} size="xs" className="mr-1.5" />
                          {p.name} <span className="text-xs opacity-80">· {sizeLabel(p.size)}</span>
                        </Chip>
                      ))}
                      <Chip selected={!l.petId && l.newName.length > 0} onClick={() => update(l.key, { petId: null })}>
                        New pet
                      </Chip>
                    </div>
                  )}
                  {!l.pet && <Input className="h-11" placeholder="Pet's name" value={l.newName} onChange={(e) => update(l.key, { newName: e.target.value })} aria-label="Pet's name" />}
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Size">
                    {SIZES.map((s) => (
                      <Chip key={s.value} className="px-3 py-1.5" selected={l.size === s.value} onClick={() => update(l.key, { size: s.value, price: '' })}>
                        {s.label}
                      </Chip>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Service">
                    {SERVICES.map((s) => (
                      <Chip key={s.id} className="px-3 py-1.5" selected={l.serviceId === s.id} onClick={() => update(l.key, { serviceId: s.id, price: '' })}>
                        {s.name} <span className="text-xs opacity-80">· {money(s.price[l.size])}</span>
                      </Chip>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">{formatDuration(l.minutes)} · $</span>
                    <Input type="number" inputMode="decimal" min={0} className="h-9 w-24" value={l.price !== '' ? l.price : l.suggested} onChange={(e) => update(l.key, { price: e.target.value })} aria-label="Price" />
                    {l.price !== '' && Number(l.price) !== l.suggested && <span className="text-xs text-muted-foreground">usual {money(l.suggested)}</span>}
                  </label>
                </div>
              ))}
              {lines.length < 6 && (
                <Button type="button" variant="outline" className="h-10 self-start" onClick={() => { setLines([...lines, { key: nextKey++, petId: null, newName: '', size: 'medium', serviceId: firstService, price: '' }]); setStart(null); }}>
                  <Plus /> Add another pet
                </Button>
              )}
            </div>
          </Field>
        )}

        <Field label="Day">
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {days.map((d) => {
              const n = minutes ? slotsFor(d, minutes, rules).filter((s) => s.free).length : 0;
              const isToday = d.date === context.today;
              return (
                <button
                  key={d.date}
                  type="button"
                  disabled={d.closed}
                  aria-pressed={date === d.date}
                  onClick={() => { setDate(d.date); setStart(null); }}
                  className={cn('flex h-[66px] w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] leading-none disabled:opacity-40', date === d.date ? 'border-primary bg-primary text-primary-foreground' : 'bg-card')}
                >
                  <span className={cn('text-[10px] uppercase tracking-wider', date === d.date ? 'opacity-85' : 'text-muted-foreground')}>{isToday ? 'Today' : weekdayShort(d.date)}</span>
                  <span className="font-display text-lg font-bold">{dayOfMonth(d.date)}</span>
                  <span className={cn('text-[10px]', date === d.date ? 'opacity-85' : 'text-muted-foreground')}>{d.closed ? 'closed' : n ? `${n} free` : 'full'}</span>
                </button>
              );
            })}
          </div>
        </Field>

        <Field label={`Time · ${formatDay(date)}`} hint={minutes ? `needs ${formatDuration(minutes)}` : undefined}>
          <div className="grid grid-cols-4 gap-2">
            {slots.map((s) => (
              <button
                key={s.start}
                type="button"
                disabled={!s.free}
                aria-pressed={start === s.start}
                onClick={() => setStart(s.start)}
                className={cn('h-10 rounded-lg border-[1.5px] text-sm font-semibold tabular-nums', start === s.start ? 'border-primary bg-primary text-primary-foreground' : 'bg-card', !s.free && 'border-transparent bg-muted text-muted-foreground line-through')}
              >
                {formatMinutes(s.start)}
              </button>
            ))}
            {slots.length === 0 && <p className="col-span-4 text-sm text-muted-foreground">{day?.closed ? 'Closed that day.' : minutes ? 'Nothing fits that day.' : 'Pick a service first.'}</p>}
          </div>
        </Field>

        <Field label="Notes">
          <Input id="bk-notes" className="h-11" placeholder="Optional" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        </Field>
      </div>

      <div className="flex flex-col gap-2 border-t px-5 pb-5 pt-3">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{start !== null ? `${formatDay(date)}, ${formatMinutes(start)} to ${formatMinutes(start + minutes)}` : 'Pick a time'}</span>
          <b className="font-display text-base text-foreground tabular-nums">{money(total)}</b>
        </div>
        <Button type="submit" className="h-11" disabled={!canSave || pending}>
          {pending && <Loader2 className="animate-spin" />}
          Book it
        </Button>
        {!canSave && (
          <p className="text-xs text-muted-foreground">
            {!client && !creatingClient ? 'Pick or type a client' : !priced.every((l) => l.ready) ? 'Pick or name every pet' : start === null ? 'Pick a time' : ''} to finish.
          </p>
        )}
      </div>
    </form>
  );
}
