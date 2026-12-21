'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { addDays, formatDay, type ISODate } from '@/lib/dates';
import { Button } from '@/components/ui/button';
import { formatMinutes } from '@/features/booking/slots';
import { sizeLabel } from '@/features/booking/rules';
import { cancelAppointment, setStatus } from '../actions';
import type { DayData, Visit } from '../queries';
import { money, relativeMinutes } from '../status';
import { ClientAvatar, PaidPill, PetAvatar, StatusPill } from './bits';
import { Empty, PageHeader, Section, Stat, Stepper } from './PageHeader';
import { VisitSheet } from './VisitSheet';
import { useNowMinutes } from './useNow';

/** 'Saturday, Dec 20' */
function longDay(date: ISODate): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** The day in order with the next step on each card, online requests at the side, and tomorrow under them. */
export function TodayView({ data }: { data: DayData }) {
  const { today, date, hours, visits, requests, tomorrow, counts } = data;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const now = useNowMinutes();
  const selected = [...visits, ...requests, ...tomorrow.visits].find((v) => v.id === selectedId) ?? null;
  const isToday = date === today;
  const upcoming = visits.filter((v) => v.status !== 'done' && v.status !== 'no_show');
  const finished = visits.filter((v) => v.status === 'done' || v.status === 'no_show');
  const inNow = visits.filter((v) => v.status === 'arrived');
  const toGo = upcoming.filter((v) => v.status !== 'arrived');
  const petsToCome = toGo.reduce((s, v) => s + v.pets.length, 0);
  const lastStart = toGo.length ? Math.max(...toGo.map((v) => v.start)) : null;

  return (
    <div className="flex w-full flex-col gap-5 px-4 py-5 md:px-6 md:py-6">
      <PageHeader title={isToday ? 'Today' : longDay(date)} subtitle={`${isToday ? longDay(date) : date < today ? 'A past day' : 'A day ahead'} · ${hours ? `open ${formatMinutes(hours.opens)} to ${formatMinutes(hours.closes)}` : 'closed'}`}>
        <Stepper prevHref={`/today?date=${addDays(date, -1)}`} nextHref={`/today?date=${addDays(date, 1)}`} currentHref="/today" currentLabel="Today" showCurrent={isToday} prevLabel="Previous day" nextLabel="Next day" />
      </PageHeader>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Booked" value={String(counts.booked)} hint={counts.booked === 0 ? (hours ? 'nothing booked' : 'closed') : [inNow.length ? `${inNow.length} in now` : null, toGo.length ? `${toGo.length} to go` : null, !inNow.length && !toGo.length ? 'all done' : null].filter(Boolean).join(' · ')} />
        <Stat label="Done" value={String(counts.done)} hint={counts.booked ? `of ${counts.booked}` : undefined} />
        <Stat label="Taken" value={money(counts.takings)} hint="from jobs done" tone="good" />
        <Stat label="Owed" value={money(counts.owed)} hint={counts.owed > 0 ? `${counts.owing} client${counts.owing === 1 ? '' : 's'}` : 'nothing outstanding'} tone={counts.owed > 0 ? 'bad' : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <div className="flex flex-col gap-6">
          <Section title={isToday ? 'Up next' : 'Booked'} count={upcoming.length} aside={petsToCome > 0 && lastStart !== null ? `${petsToCome} pet${petsToCome === 1 ? '' : 's'} still to come · last in at ${formatMinutes(lastStart)}` : undefined}>
            {upcoming.length === 0 ? <Empty>{visits.length ? 'Everything is done.' : hours ? `Nothing booked ${isToday ? 'today' : 'this day'}.` : 'Closed. Nothing booked.'}</Empty> : (
              <div className="flex flex-col gap-2">
                {upcoming.map((v) => (
                  <VisitCard key={v.id} visit={v} today={today} now={now} onOpen={() => setSelectedId(v.id)} />
                ))}
              </div>
            )}
          </Section>
          {finished.length > 0 && (
            <Section title="Finished" count={finished.length}>
              <div className="flex flex-col gap-2">
                {finished.map((v) => (
                  <VisitCard key={v.id} visit={v} today={today} now={now} onOpen={() => setSelectedId(v.id)} />
                ))}
              </div>
            </Section>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Section title="Online requests" count={requests.length} className={cn(requests.length && '[&_h2]:text-warn')}>
            {requests.length === 0 ? <Empty>No new online bookings. They wait here until you confirm them.</Empty> : (
              <div className="flex flex-col gap-2">
                {requests.map((v) => (
                  <RequestCard key={v.id} visit={v} onOpen={() => setSelectedId(v.id)} />
                ))}
              </div>
            )}
          </Section>

          <Section title={`${isToday ? 'Tomorrow' : 'The day after'} · ${formatDay(tomorrow.date)}`} count={tomorrow.visits.length || undefined}>
            {tomorrow.visits.length === 0 ? (
              <Empty>{tomorrow.closed ? 'Closed. Nothing booked.' : 'Nothing booked.'}</Empty>
            ) : (
              <div className="divide-y rounded-xl border bg-card">
                {tomorrow.visits.slice(0, 4).map((v) => (
                  <button key={v.id} type="button" onClick={() => setSelectedId(v.id)} className="grid w-full grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-2 text-left text-sm hover:bg-accent/40">
                    <span className="font-display font-bold tabular-nums">{formatMinutes(v.start)}</span>
                    <span className="min-w-0 truncate">
                      <b>{v.petNames}</b> <span className="text-muted-foreground">· {v.client.name}</span>
                    </span>
                    <StatusPill status={v.status} />
                  </button>
                ))}
                {tomorrow.visits.length > 4 && <p className="px-3.5 py-2 text-xs text-muted-foreground">and {tomorrow.visits.length - 4} more</p>}
                {tomorrow.closed && <p className="px-3.5 py-2 text-xs text-warn">Booked on a day marked closed.</p>}
              </div>
            )}
          </Section>
        </div>
      </div>

      <VisitSheet visit={selected} today={today} onClose={() => setSelectedId(null)} />
    </div>
  );
}

/** Time in its own column, the pet, who and what, and the next step on the right. */
function VisitCard({ visit: v, today, now, onOpen }: { visit: Visit; today: ISODate; now: number; onOpen: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const finished = v.status === 'done' || v.status === 'no_show';
  const isToday = v.date === today;
  const next = v.status === 'new' ? { label: 'Confirm', to: 'confirmed' as const } : v.status === 'confirmed' ? { label: 'Arrived', to: 'arrived' as const } : v.status === 'arrived' ? { label: 'Done', to: 'done' as const } : null;
  const when =
    v.status === 'arrived' ? (isToday && now < v.end ? `in now · ${relativeMinutes(now, v.end, 'left')}` : 'in now')
    : finished ? `to ${formatMinutes(v.end)}`
    : isToday && now < v.start ? relativeMinutes(now, v.start)
    : isToday && now >= v.start ? `due ${relativeMinutes(v.start, now, 'ago')}`
    : `to ${formatMinutes(v.end)}`;

  function advance() {
    if (!next) return;
    startTransition(async () => {
      const r = await setStatus(v.id, next.to);
      if (r.ok) {
        toast.success(next.to === 'done' ? `${v.petNames} done.${v.balance > 0 ? ` ${money(v.balance)} to collect.` : ''}` : next.to === 'arrived' ? `${v.petNames} ${v.pets.length > 1 ? 'are' : 'is'} in.` : `${v.petNames} confirmed.`);
        router.refresh();
      } else toast.error(r.error);
    });
  }

  return (
    <div className={cn('grid grid-cols-[3.9rem_2.25rem_minmax(0,1fr)] items-center gap-3 rounded-xl border px-3.5 py-3 sm:grid-cols-[3.9rem_2.25rem_minmax(0,1fr)_auto]', finished ? 'border-transparent bg-transparent text-muted-foreground' : 'bg-card', v.status === 'arrived' && 'border-primary shadow-[0_0_0_3px_var(--color-accent)]')}>
      <button type="button" onClick={onOpen} className="text-left">
        <span className="block font-display text-[15px] font-bold leading-tight tabular-nums">{formatMinutes(v.start)}</span>
        <span className={cn('block text-[11px] font-semibold', v.status === 'arrived' ? 'text-accent-foreground' : 'text-muted-foreground')}>{when}</span>
      </button>
      <button type="button" onClick={onOpen} aria-label={`Open ${v.petNames}`}>
        <PetAvatar name={v.pet.name} url={v.pet.photoUrl} size="md" className={cn(finished && 'opacity-60')} />
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 text-left">
        <span className={cn('block truncate font-display text-[15px] font-bold', !finished && 'text-foreground')}>
          {v.petNames} <span className="font-sans font-semibold text-muted-foreground">· {v.client.name}</span>
        </span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {v.pets.length > 1 ? v.summary : `${v.service} · ${sizeLabel(v.size)}`} · {money(v.price)}
          {v.owed > 0 && v.status === 'done' ? null : v.balance > 0 && v.paid > 0 ? <span className="font-bold text-warn"> · {money(v.paid)} paid so far</span> : null}
          {v.notes || v.pet.notes ? <span className="italic"> · {v.notes ?? v.pet.notes}</span> : null}
        </span>
      </button>
      <div className="col-span-3 flex items-center justify-end gap-2 sm:col-span-1">
        {finished ? (
          <>
            {v.status === 'done' && <span className="font-bold tabular-nums text-foreground">{money(v.paid)}</span>}
            {v.status === 'done' ? <PaidPill paid={v.paid} price={v.price} done /> : <StatusPill status={v.status} />}
          </>
        ) : (
          <>
            <StatusPill status={v.status} />
            {next && v.date <= today && (
              <Button type="button" size="sm" variant={v.status === 'arrived' ? 'default' : 'outline'} className="h-9 min-w-[5.5rem]" disabled={pending} onClick={advance}>
                {pending ? <Loader2 className="animate-spin" /> : next.to === 'done' ? <Check /> : null}
                {next.label}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** An online booking waiting for a yes, with Confirm right on the card. */
function RequestCard({ visit: v, onOpen }: { visit: Visit; onOpen: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [declining, setDeclining] = useState(false);
  const askedMs = Date.now() - new Date(v.createdAt).getTime();
  const askedH = Math.floor(askedMs / 3_600_000);
  const asked = askedH < 1 ? 'just now' : askedH < 24 ? `${askedH} h ago` : `${Math.floor(askedH / 24)} day${askedH < 48 ? '' : 's'} ago`;

  function act(label: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    startTransition(async () => {
      const r = await fn();
      if (r.ok) {
        toast.success(label);
        router.refresh();
      } else toast.error(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-l-[3px] border-l-warn bg-card px-3.5 py-3 text-sm">
      <button type="button" className="flex items-start gap-3 text-left" onClick={onOpen}>
        <ClientAvatar name={v.client.name} photoUrl={v.pet.photoUrl} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[15px] font-bold">
            {v.petNames} <span className="font-sans font-semibold text-muted-foreground">· {v.client.name}</span>
          </span>
          <span className="block text-[13px] text-muted-foreground">
            {formatDay(v.date)} · {formatMinutes(v.start)} · {v.pets.length > 1 ? v.summary : `${v.service} · ${sizeLabel(v.size)}`} · {money(v.price)}
          </span>
          {v.notes && <span className="block truncate text-[13px] italic text-muted-foreground">“{v.notes}”</span>}
        </span>
      </button>
      <span className="text-xs text-muted-foreground">
        Asked {asked}
        {v.client.phone ? ` · ${v.client.phone}` : ' · no phone given'}
      </span>
      {declining ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-bad-soft px-3 py-2 text-xs text-bad">
          <span>Decline this request? The time opens up again.</span>
          <Button type="button" size="sm" variant="destructive" className="h-8" disabled={pending} onClick={() => act('Request declined.', () => cancelAppointment(v.id))}>
            {pending && <Loader2 className="animate-spin" />}
            Yes, decline
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => setDeclining(false)}>
            Keep it
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button type="button" size="sm" className="h-9" disabled={pending} onClick={() => act(`${v.petNames} confirmed for ${formatDay(v.date)}.`, () => setStatus(v.id, 'confirmed'))}>
            {pending && <Loader2 className="animate-spin" />}
            Confirm
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-9" onClick={() => setDeclining(true)}>
            Decline
          </Button>
        </div>
      )}
    </div>
  );
}
