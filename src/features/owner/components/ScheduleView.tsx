'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { addDays, dayOfMonth, formatDay, formatShort, weekStartOf, weekdayShort, type ISODate } from '@/lib/dates';
import { Button } from '@/components/ui/button';
import { formatMinutes } from '@/features/booking/slots';
import { sizeLabel } from '@/features/booking/rules';
import { setStatus } from '../actions';
import type { Visit, WeekData } from '../queries';
import { STATUS, money, relativeMinutes } from '../status';
import { PaidPill, StatusPill } from './bits';
import { PageHeader, Segmented, Stepper } from './PageHeader';
import { VisitSheet } from './VisitSheet';
import { useNowMinutes } from './useNow';
import { useSize } from './useSize';

type View = 'week' | 'day';
type Day = WeekData['days'][number];

const LEGEND: [Visit['status'], string][] = [
  ['new', 'Request'],
  ['confirmed', 'Booked'],
  ['arrived', 'In now'],
  ['done', 'Done'],
];
/** An hour is never squeezed below this; past it the grid stretches to fill the screen. */
const MIN_HOUR_PX = 60;
const MIN_HOUR_PX_DAY = 88;

/** 'Thursday, Dec 18' */
function longDay(date: ISODate): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** Visits that start at the same minute are one stack: the front one shows, the rest sit behind it with a +N. */
interface Group {
  key: string;
  start: number;
  end: number;
  items: Visit[];
}
function groupsFor(visits: Visit[]): Group[] {
  const live = visits.filter((v) => v.status !== 'cancelled').sort((a, b) => a.start - b.start || b.end - a.end);
  const groups: Group[] = [];
  for (const v of live) {
    const g = groups[groups.length - 1];
    if (g && g.start === v.start) {
      g.items.push(v);
      g.end = Math.max(g.end, v.end);
    } else groups.push({ key: v.id, start: v.start, end: v.end, items: [v] });
  }
  return groups;
}

/** Items that still overlap after stacking share the column side by side. */
function lanesFor<T extends { key: string; start: number; end: number }>(items: T[]): Map<string, { lane: number; lanes: number }> {
  const out = new Map<string, { lane: number; lanes: number }>();
  let cluster: { key: string; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    for (const c of cluster) out.set(c.key, { lane: c.lane, lanes: laneEnds.length });
    cluster = [];
    laneEnds = [];
    clusterEnd = -1;
  };
  for (const it of items) {
    if (cluster.length && it.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= it.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(it.end);
    } else laneEnds[lane] = it.end;
    cluster.push({ key: it.key, lane });
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  flush();
  return out;
}

function hrefFor(week: ISODate, view: View, day: ISODate): string {
  return `/schedule?week=${week}&view=${view}&day=${day}`;
}

/** Ref callback: brings the chosen day's chip into view in the phone's strip. */
function scrollSelectedIntoView(el: HTMLAnchorElement | null) {
  el?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/** The week as a calendar on a wide screen; a day at a time on a phone or with the Day toggle. */
export function ScheduleView({ data, view, day }: { data: WeekData; view: View; day: ISODate }) {
  const { today, weekStart, days } = data;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const now = useNowMinutes();
  const all = days.flatMap((d) => d.visits);
  const selected = all.find((v) => v.id === selectedId) ?? null;
  const thisWeek = days.some((d) => d.date === today);
  const booked = all.filter((v) => v.status !== 'no_show' && v.status !== 'cancelled');
  const weekTakings = all.filter((v) => v.status === 'done').reduce((s, v) => s + v.paid, 0);
  const current = days.find((d) => d.date === day) ?? days[0];
  const dayBooked = current.visits.filter((v) => v.status !== 'no_show' && v.status !== 'cancelled');
  const dayTotal = dayBooked.reduce((s, v) => s + v.price, 0);
  const span = dayBooked.length ? `${formatMinutes(Math.min(...dayBooked.map((v) => v.start)))} to ${formatMinutes(Math.max(...dayBooked.map((v) => v.end)))}` : null;

  const weekHeader = (
    <PageHeader title="Schedule" subtitle={`${formatShort(weekStart)} to ${formatShort(addDays(weekStart, 6))} · ${booked.length} booked · ${money(weekTakings)} taken so far`}>
      <ViewToggle view={view} week={weekStart} day={day} />
      <Stepper prevHref={hrefFor(addDays(weekStart, -7), 'week', addDays(day, -7))} nextHref={hrefFor(addDays(weekStart, 7), 'week', addDays(day, 7))} currentHref={hrefFor(weekStartOf(today), 'week', today)} currentLabel="This week" showCurrent={thisWeek} prevLabel="Previous week" nextLabel="Next week" />
    </PageHeader>
  );
  const dayHeader = (
    <PageHeader title={current.date === today ? 'Today' : longDay(current.date)} subtitle={current.closed && dayBooked.length === 0 ? `${longDay(current.date)} · closed` : `${current.date === today ? longDay(current.date) + ' · ' : ''}${dayBooked.length} booked${span ? ` · ${span}` : ''} · ${money(dayTotal)}`}>
      <ViewToggle view={view} week={weekStart} day={day} />
      <Stepper prevHref={hrefFor(weekStartOf(addDays(day, -1)), 'day', addDays(day, -1))} nextHref={hrefFor(weekStartOf(addDays(day, 1)), 'day', addDays(day, 1))} currentHref={hrefFor(weekStartOf(today), 'day', today)} currentLabel="Today" showCurrent={day === today} prevLabel="Previous day" nextLabel="Next day" />
    </PageHeader>
  );

  return (
    <div className="flex w-full flex-col gap-4 px-4 py-5 md:h-dvh md:px-6 md:py-5">
      <div className="hidden md:block">{view === 'week' ? weekHeader : dayHeader}</div>
      <div className="md:hidden">{dayHeader}</div>

      {/* Phone: pick a day, see it as a calendar. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:hidden">
        {days.map((d) => {
          const n = d.visits.filter((v) => v.status !== 'cancelled').length;
          return (
            <Link key={d.date} href={hrefFor(weekStart, 'day', d.date)} aria-current={day === d.date ? 'date' : undefined} ref={day === d.date ? scrollSelectedIntoView : undefined} className={cn('flex h-[64px] w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border leading-none', day === d.date ? 'border-primary bg-primary text-primary-foreground' : 'bg-card', d.closed && day !== d.date && 'opacity-50')}>
              <span className={cn('text-[10px] font-bold uppercase', day === d.date ? 'opacity-85' : 'text-muted-foreground')}>{d.date === today ? 'Today' : weekdayShort(d.date)}</span>
              <span className="font-display text-lg font-bold">{dayOfMonth(d.date)}</span>
              <span className={cn('text-[10px]', day === d.date ? 'opacity-85' : 'text-muted-foreground')}>{d.closed ? 'closed' : n || ''}</span>
            </Link>
          );
        })}
      </div>
      <div className="md:hidden">
        <DayCalendar day={current} today={today} now={now} onOpen={setSelectedId} />
      </div>

      <div className="hidden min-h-0 flex-1 flex-col md:flex">
        {view === 'week' ? (
          <WeekCalendar data={data} now={now} onOpen={setSelectedId} />
        ) : (
          <DayCalendar day={current} today={today} now={now} onOpen={setSelectedId} fill />
        )}
      </div>

      <VisitSheet visit={selected} today={today} onClose={() => setSelectedId(null)} />
    </div>
  );
}

/** Day or week. The phone always shows a day, so the toggle only appears on a wide screen. */
function ViewToggle({ view, week, day }: { view: View; week: ISODate; day: ISODate }) {
  const router = useRouter();
  return (
    <div className="hidden md:block">
      <Segmented value={view} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]} onChange={(v) => router.push(hrefFor(week, v, day))} label="Day or week" />
    </div>
  );
}

/* ------------------------------------------------------------------ week */

function WeekCalendar({ data, now, onOpen }: { data: WeekData; now: number; onOpen: (id: string) => void }) {
  const { today, weekStart, days, opens, closes } = data;
  const span = closes - opens;
  const hours: number[] = [];
  for (let m = opens; m < closes; m += 60) hours.push(m);
  const y = (m: number) => `${((m - opens) / span) * 100}%`;
  const columns = `56px ${days.map((d) => (d.closed ? '34px' : 'minmax(0, 1fr)')).join(' ')}`;
  const openCount = days.filter((d) => !d.closed).length;

  return (
    <>
      <div className="min-h-0 flex-1 overflow-auto rounded-[14px] border bg-card">
        <div className="grid min-h-full min-w-[820px] grid-rows-[auto_1fr]" style={{ gridTemplateColumns: columns }}>
          {/* Header row */}
          <div className="sticky top-0 z-20 border-b border-input bg-band" />
          {days.map((d) => {
            const isToday = d.date === today;
            const live = d.visits.filter((v) => v.status !== 'cancelled');
            const n = live.filter((v) => v.status !== 'no_show').length;
            const requests = live.filter((v) => v.status === 'new').length;
            if (d.closed) {
              return (
                <Link key={d.date} href={hrefFor(weekStart, 'day', d.date)} className="sticky top-0 z-20 flex flex-col items-center justify-center gap-1 border-b border-l border-input bg-band px-0.5 py-2 text-muted-foreground opacity-70 hover:opacity-100" title={`${formatDay(d.date)} · closed${requests ? ` · ${requests} request${requests === 1 ? '' : 's'}` : ''}`}>
                  <span className="text-[10px] font-bold uppercase tracking-wider">{weekdayShort(d.date)}</span>
                  <span className="font-display text-[13px] font-bold">{dayOfMonth(d.date)}</span>
                </Link>
              );
            }
            return (
              <Link key={d.date} href={hrefFor(weekStart, 'day', d.date)} className="sticky top-0 z-20 flex flex-col items-center gap-0.5 border-b border-l border-input bg-band px-2 pb-1.5 pt-2 hover:bg-accent/40" title={`Open ${formatDay(d.date)} on its own`}>
                <span className={cn('text-[11px] font-bold uppercase tracking-wider', isToday ? 'text-accent-foreground' : 'text-muted-foreground')}>{weekdayShort(d.date)}</span>
                <span className={cn('grid size-8 place-items-center rounded-full font-display text-[17px] font-bold', isToday && 'bg-primary text-primary-foreground')}>{dayOfMonth(d.date)}</span>
                <span className={cn('min-h-[16px] rounded-full px-2 text-[11px] font-bold tabular-nums', n > 0 ? 'bg-muted text-muted-foreground' : 'text-transparent')}>{n || '0'}</span>
              </Link>
            );
          })}

          {/* Gutter */}
          <div className="relative" style={{ minHeight: (span / 60) * MIN_HOUR_PX }}>
            {hours.map((h) => (
              <div key={h} className={cn('absolute right-2 text-[11px] font-bold tabular-nums text-muted-foreground', h === opens ? 'translate-y-1' : '-translate-y-1/2')} style={{ top: y(h) }}>
                {formatMinutes(h)}
              </div>
            ))}
          </div>

          {/* Day columns */}
          {days.map((d, i) => {
            const live = d.visits.filter((v) => v.status !== 'cancelled');
            if (d.closed) {
              const requests = live.filter((v) => v.status === 'new').length;
              return (
                <Link key={d.date} href={hrefFor(weekStart, 'day', d.date)} className="hatched relative border-l" style={{ minHeight: (span / 60) * MIN_HOUR_PX }} title={`${formatDay(d.date)} · closed`}>
                  <span className="absolute left-1/2 top-4 origin-center -translate-x-1/2 rotate-90 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Closed</span>
                  {requests > 0 && <span className="absolute left-1/2 top-1/2 size-2.5 -translate-x-1/2 rounded-full bg-warn shadow-[0_0_0_3px_var(--color-warn-soft)]" title={`${requests} request${requests === 1 ? '' : 's'}`} />}
                  {live.length > requests && <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-muted px-1.5 text-[10px] font-bold text-muted-foreground">{live.length - requests}</span>}
                </Link>
              );
            }
            const flipCard = i >= days.length - 2 || days.slice(i + 1).every((x) => x.closed);
            return <DayColumn key={d.date} day={d} live={live} today={today} now={now} opens={opens} closes={closes} hours={hours} flipCard={flipCard} openCount={openCount} onOpen={onOpen} />;
          })}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 px-0.5 pt-2 text-xs text-muted-foreground">
        {LEGEND.map(([status, label]) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span className={cn('inline-block h-2.5 w-3.5 rounded-[3px] border-l-[3px]', STATUS[status].block)} />
            {label}
          </span>
        ))}
        <span className="ml-auto">Rest on a block for details · click to open · click a day to see it on its own</span>
      </div>
    </>
  );
}

/** A lane narrower than this is too thin to read, so same-time visits stack instead of sitting side by side. */
const MIN_LANE_PX = 118;

/** One open day in the week grid. Measures its own width to decide between side-by-side lanes and stacks. */
function DayColumn({ day: d, live, today, now, opens, closes, hours, flipCard, openCount, onOpen }: { day: Day; live: Visit[]; today: ISODate; now: number; opens: number; closes: number; hours: number[]; flipCard: boolean; openCount: number; onOpen: (id: string) => void }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const span = closes - opens;
  const y = (m: number) => `${((m - opens) / span) * 100}%`;

  // Side by side when every lane would still be readable; otherwise same-start visits stack with a +N.
  const single = live.filter((v) => v.status !== 'cancelled').sort((a, b) => a.start - b.start || b.end - a.end).map((v) => ({ key: v.id, start: v.start, end: v.end, items: [v] }) as Group);
  const singleLanes = lanesFor(single);
  const widest = Math.max(1, ...[...singleLanes.values()].map((l) => l.lanes));
  const sideBySide = size.w === 0 || size.w / widest >= MIN_LANE_PX;
  const groups = sideBySide ? single : groupsFor(live);
  const lanes = sideBySide ? singleLanes : lanesFor(groups);

  return (
    <div ref={ref} className={cn('relative border-l', d.date === today && 'bg-band')} style={{ minHeight: (span / 60) * MIN_HOUR_PX }}>
      {d.opens > opens && <div className="hatched absolute inset-x-0 top-0" style={{ height: y(d.opens) }} />}
      {d.closes < closes && <div className="hatched absolute inset-x-0 bottom-0" style={{ top: y(d.closes) }} />}
      {hours.map((h) => (
        <div key={h} className="absolute inset-x-0 border-t" style={{ top: y(h) }} />
      ))}
      {hours.map((h) => (
        <div key={`${h}-half`} className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ top: y(h + 30) }} />
      ))}
      {live.length === 0 && <span className="absolute inset-x-0 top-[58%] text-center text-[11px] font-bold text-input">Nothing booked</span>}
      {d.date === today && now >= opens && now <= closes && (
        <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-primary" style={{ top: y(now) }}>
          <span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-primary" />
        </div>
      )}
      {groups.map((g) => {
        const { lane, lanes: count } = lanes.get(g.key) ?? { lane: 0, lanes: 1 };
        const front = g.items[0];
        const geometry = {
          top: `calc(${y(front.start)} + 1px)`,
          height: `calc(${((front.end - front.start) / span) * 100}% - 3px)`,
          left: `calc(${(lane / count) * 100}% + 4px)`,
          width: `calc(${100 / count}% - 8px)`,
        };
        return <WeekBlock key={g.key} group={g} style={geometry} today={today} date={d.date} now={now} flipCard={flipCard || (count > 1 && lane === count - 1 && openCount <= 3)} onOpen={onOpen} />;
      })}
    </div>
  );
}

/**
 * One block in the week. It shows as much as fits: always the pet's name and
 * the time, then the client, then service and price, then notes, as the block
 * gets wider and taller. Anything it cannot fit is in the hover card.
 */
function WeekBlock({ group, style, today, date, now, flipCard, onOpen }: { group: Group; style: React.CSSProperties; today: ISODate; date: ISODate; now: number; flipCard: boolean; onOpen: (id: string) => void }) {
  const [hover, setHover] = useState(false);
  const [ref, size] = useSize<HTMLButtonElement>();
  const v = group.items[0];
  const extra = group.items.length - 1;
  const wide = size.w >= 150;
  const oneLine = size.h < 34;
  const showClient = size.h >= 52;
  const showService = size.h >= 74 && size.w >= 120;
  const showNotes = size.h >= 112 && size.w >= 120 && !!(v.notes || v.pet.notes);
  const live = date === today && (v.status === 'arrived' || v.status === 'confirmed');
  const timing = v.status === 'arrived' && live && now < v.end ? relativeMinutes(now, v.end, 'left') : v.status === 'confirmed' && live && now < v.start ? relativeMinutes(now, v.start) : null;
  const sub = v.status === 'arrived' ? 'text-primary-foreground/85' : v.status === 'done' ? 'text-muted-foreground/90' : 'text-muted-foreground';

  return (
    <div className="absolute" style={style} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHover(false)}>
      <button
        ref={ref}
        type="button"
        onClick={() => onOpen(v.id)}
        className={cn('relative flex size-full flex-col items-stretch gap-px overflow-hidden rounded-md border border-l-[3px] text-left leading-[1.25] transition-[filter] hover:brightness-[0.97]', oneLine ? 'flex-row items-center gap-1.5 px-1.5' : 'px-2 py-1', STATUS[v.status].block)}
        aria-label={`${v.petNames}, ${formatMinutes(v.start)}, ${v.client.name}`}
      >
        <span className={cn('font-display font-bold', oneLine ? 'truncate text-[11px]' : wide ? 'truncate text-[13px]' : 'line-clamp-2 text-[12px]', extra > 0 && wide && !oneLine && 'pr-16')}>{v.petNames}</span>
        <span className={cn('flex items-center gap-1.5 text-[11px] font-semibold', sub)}>
          <span className="truncate">
            {oneLine ? formatMinutes(v.start) : wide ? `${formatMinutes(v.start)} to ${formatMinutes(v.end)}` : formatMinutes(v.start)}
            {timing && !oneLine ? ` · ${timing}` : ''}
          </span>
          {extra > 0 && !wide && !oneLine && <span className="shrink-0 rounded-full border border-input bg-card px-1.5 text-[10px] font-extrabold text-foreground">+{extra}</span>}
        </span>
        {showClient && <span className={cn('truncate text-[11px]', sub)}>{v.client.name}</span>}
        {showService && (
          <span className={cn('mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]', sub)}>
            <span className="truncate">{v.pets.length > 1 ? v.summary : `${v.service} · ${sizeLabel(v.size)}`}</span>
            <span className="font-bold tabular-nums">{money(v.price)}</span>
            {v.status === 'done' && <PaidPill paid={v.paid} price={v.price} done className="px-1.5 py-0 text-[10px]" />}
          </span>
        )}
        {showNotes && <span className={cn('mt-0.5 line-clamp-2 text-[11px] italic', sub)}>{v.notes ?? v.pet.notes}</span>}
        {extra > 0 && (oneLine || wide) && <span className={cn('rounded-full border border-input bg-card px-1.5 text-[10px] font-extrabold text-foreground', oneLine ? 'ml-auto shrink-0' : 'absolute right-1 top-1')}>+{extra} {group.items[1].petNames.split(/,| and /)[0]}</span>}
      </button>
      {hover && <HoverCard group={group} today={today} date={date} now={now} flip={flipCard} onOpen={onOpen} />}
    </div>
  );
}

/** What a block does not have room for, beside it. Also lists the pets stacked behind it. */
function HoverCard({ group, today, date, now, flip, onOpen }: { group: Group; today: ISODate; date: ISODate; now: number; flip: boolean; onOpen: (id: string) => void }) {
  return (
    <div className={cn('absolute top-0 z-30 flex w-[244px] flex-col gap-3 rounded-xl border border-input bg-card p-3 text-xs text-muted-foreground shadow-[0_12px_32px_rgb(58_22_48/0.18)]', flip ? 'right-[calc(100%+6px)]' : 'left-[calc(100%+6px)]')} role="dialog" aria-label="Visit details">
      {group.items.map((v, i) => (
        <HoverItem key={v.id} v={v} today={today} date={date} now={now} divider={i > 0} onOpen={onOpen} />
      ))}
    </div>
  );
}

function HoverItem({ v, today, date, now, divider, onOpen }: { v: Visit; today: ISODate; date: ISODate; now: number; divider: boolean; onOpen: (id: string) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const next = v.status === 'new' ? { label: 'Confirm', to: 'confirmed' as const } : v.status === 'confirmed' ? { label: 'Arrived', to: 'arrived' as const } : v.status === 'arrived' ? { label: 'Done', to: 'done' as const } : null;
  const live = date === today && (v.status === 'arrived' || v.status === 'confirmed');
  return (
    <div className={cn('flex flex-col gap-1', divider && 'border-t pt-3')}>
      <div className="flex items-center justify-between gap-2 text-foreground">
        <StatusPill status={v.status} />
        <b className="tabular-nums">{money(v.price)}</b>
      </div>
      <b className="font-display text-[13px] text-foreground">
        {v.petNames} · {v.client.name}
      </b>
      <span>
        {formatMinutes(v.start)} to {formatMinutes(v.end)} · {v.pets.length > 1 ? v.summary : `${v.service} · ${sizeLabel(v.size)}`}
        {live && v.status === 'arrived' && now < v.end ? ` · ${relativeMinutes(now, v.end, 'left')}` : live && v.status === 'confirmed' && now < v.start ? ` · ${relativeMinutes(now, v.start)}` : ''}
      </span>
      {(v.client.phone || v.notes) && <span>{[v.client.phone, v.notes].filter(Boolean).join(' · ')}</span>}
      {v.status === 'done' && <PaidPill paid={v.paid} price={v.price} done className="self-start" />}
      <div className="mt-1 flex gap-1.5">
        {next && date <= today && (
          <Button
            type="button"
            size="sm"
            className="h-8"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await setStatus(v.id, next.to);
                if (r.ok) {
                  toast.success(next.to === 'done' ? `${v.petNames} done.` : next.to === 'arrived' ? `${v.petNames} ${v.pets.length > 1 ? 'are' : 'is'} in.` : `${v.petNames} confirmed.`);
                  router.refresh();
                } else toast.error(r.error);
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            {next.label}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => onOpen(v.id)}>
          Open
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- day */

function DayCalendar({ day, today, now, onOpen, fill }: { day: Day; today: ISODate; now: number; onOpen: (id: string) => void; fill?: boolean }) {
  const live = day.visits.filter((v) => v.status !== 'cancelled');
  const starts = [...(day.closed ? [] : [day.opens]), ...live.map((v) => v.start)];
  const ends = [...(day.closed ? [] : [day.closes]), ...live.map((v) => v.end)];
  const opens = starts.length ? Math.floor(Math.min(...starts) / 60) * 60 : 9 * 60;
  const closes = ends.length ? Math.max(Math.ceil(Math.max(...ends) / 60) * 60, opens + 60) : 17 * 60;
  const span = closes - opens;
  const hours: number[] = [];
  for (let m = opens; m < closes; m += 60) hours.push(m);
  const y = (m: number) => `${((m - opens) / span) * 100}%`;
  const items = live.map((v) => ({ key: v.id, start: v.start, end: v.end, v })).sort((a, b) => a.start - b.start || b.end - a.end);
  const lanes = lanesFor(items);
  const n = live.filter((v) => v.status !== 'no_show').length;
  const pets = live.filter((v) => v.status !== 'no_show').reduce((s, v) => s + v.pets.length, 0);
  const owing = live.filter((v) => v.owed > 0).length;

  return (
    <div className={cn('flex flex-col', fill ? 'min-h-0 flex-1' : '')}>
      <div className={cn('overflow-auto rounded-[14px] border bg-card', fill && 'min-h-0 flex-1')}>
        <div className={cn('grid grid-cols-[56px_minmax(0,1fr)] grid-rows-[auto_1fr]', fill && 'min-h-full')}>
          <div className="sticky top-0 z-20 border-b border-input bg-band" />
          <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-l border-input bg-band px-3.5 py-2">
            <span className={cn('grid size-8 place-items-center rounded-full font-display text-[17px] font-bold', day.date === today && 'bg-primary text-primary-foreground')}>{dayOfMonth(day.date)}</span>
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{weekdayShort(day.date)}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
              {day.closed ? 'closed' : n === 0 ? 'nothing booked' : `${pets} pet${pets === 1 ? '' : 's'} · ${n} visit${n === 1 ? '' : 's'}${owing ? ` · ${owing} still owe${owing === 1 ? 's' : ''}` : ''}`}
            </span>
          </div>
          <div className="relative" style={{ minHeight: (span / 60) * MIN_HOUR_PX_DAY }}>
            {hours.map((h) => (
              <div key={h} className={cn('absolute right-2 text-[11px] font-bold tabular-nums text-muted-foreground', h === opens ? 'translate-y-1' : '-translate-y-1/2')} style={{ top: y(h) }}>
                {formatMinutes(h)}
              </div>
            ))}
          </div>
          <div className={cn('relative border-l', day.closed && 'hatched', day.date === today && !day.closed && 'bg-band')} style={{ minHeight: (span / 60) * MIN_HOUR_PX_DAY }}>
            {!day.closed && day.opens > opens && <div className="hatched absolute inset-x-0 top-0" style={{ height: y(day.opens) }} />}
            {!day.closed && day.closes < closes && <div className="hatched absolute inset-x-0 bottom-0" style={{ top: y(day.closes) }} />}
            {hours.map((h) => (
              <div key={h} className="absolute inset-x-0 border-t" style={{ top: y(h) }} />
            ))}
            {hours.map((h) => (
              <div key={`${h}-half`} className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ top: y(h + 30) }} />
            ))}
            {live.length === 0 && <span className="absolute inset-x-0 top-[48%] text-center text-sm font-bold text-input">{day.closed ? 'Closed' : 'Nothing booked'}</span>}
            {day.date === today && now >= opens && now <= closes && (
              <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-primary" style={{ top: y(now) }}>
                <span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-primary" />
              </div>
            )}
            {items.map(({ key, v }) => {
              const { lane, lanes: count } = lanes.get(key) ?? { lane: 0, lanes: 1 };
              const tall = v.end - v.start >= 60;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onOpen(v.id)}
                  className={cn('absolute flex flex-col items-stretch overflow-hidden rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-xs leading-snug shadow-[0_1px_2px_rgb(58_22_48/0.08)] transition-shadow hover:z-10 hover:shadow-md', STATUS[v.status].block)}
                  style={{
                    top: `calc(${y(v.start)} + 1px)`,
                    height: `calc(${((v.end - v.start) / span) * 100}% - 3px)`,
                    left: `calc(${(lane / count) * 100}% + 5px)`,
                    width: `calc(${100 / count}% - 10px)`,
                  }}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-display text-[14px] font-bold">{v.petNames}</span>
                    <span className="shrink-0 font-bold tabular-nums">{money(v.price)}</span>
                  </span>
                  <span className={cn('truncate font-semibold', v.status === 'arrived' ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
                    {formatMinutes(v.start)} to {formatMinutes(v.end)} · {v.client.name}
                  </span>
                  {tall && (
                    <span className={cn('mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5', v.status === 'arrived' ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
                      {v.pets.length > 1 ? v.summary : `${v.service} · ${sizeLabel(v.size)}`}
                      {v.status === 'done' ? <PaidPill paid={v.paid} price={v.price} done /> : v.status === 'arrived' && day.date === today && now < v.end ? <span>· {relativeMinutes(now, v.end, 'left')}</span> : null}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
