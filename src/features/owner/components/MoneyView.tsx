'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { addMonths, dayOfMonth, diffDays, formatDay } from '@/lib/dates';
import type { MoneyData } from '../queries';
import { daysAgo, money } from '../status';
import { ClientAvatar } from './bits';
import { Card, PageHeader, Stat, Stepper } from './PageHeader';
import { VisitSheet } from './VisitSheet';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'December 2026' */
function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}
function daysIn(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** The month's four numbers, takings by month, what each service brought in, and who still owes. */
export function MoneyView({ data }: { data: MoneyData }) {
  const { today, month, takings, jobs, ahead, owed, outstanding, months, byService, payments, firstMonth } = data;
  const [visitId, setVisitId] = useState<string | null>(null);
  const visit = outstanding.find((v) => v.id === visitId) ?? null;
  const thisMonth = month === today.slice(0, 7);
  const range = thisMonth ? `1 to ${dayOfMonth(today)}` : `1 to ${daysIn(month)}`;
  const owingClients = new Set(outstanding.map((v) => v.client.id)).size;
  const topService = byService[0];

  return (
    <div className="flex w-full flex-col gap-5 px-4 py-5 md:px-6 md:py-6">
      <PageHeader title="Money" subtitle={`${monthLabel(month)} · ${range}`}>
        <Stepper prevHref={`/money?month=${addMonths(month, -1)}`} nextHref={`/money?month=${addMonths(month, 1)}`} currentHref="/money" currentLabel="This month" showCurrent={thisMonth} prevLabel="Previous month" nextLabel="Next month" />
        <Link href="/settings" className="flex h-9 items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-sm font-semibold hover:bg-accent md:hidden">
          <Settings className="size-4" /> Settings
        </Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Taken" value={money(takings)} hint={`${jobs} job${jobs === 1 ? '' : 's'} done`} tone="good" />
        <Stat label="Booked ahead" value={money(ahead.amount)} hint={ahead.count ? `${ahead.count} visit${ahead.count === 1 ? '' : 's'} to come` : 'nothing booked ahead'} />
        <Stat label="Owed" value={money(owed)} hint={owed > 0 ? `${owingClients} client${owingClients === 1 ? '' : 's'}` : 'everyone has paid'} tone={owed > 0 ? 'bad' : undefined} />
        <Stat label="Per job" value={jobs ? money(Math.round(takings / jobs)) : '—'} hint={thisMonth ? 'average, this month' : `average, ${SHORT[Number(month.slice(5)) - 1]}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Taken by month" aside="last 12 months">
            <Chart months={months} current={month} firstMonth={firstMonth} />
          </Card>

          <div className="overflow-hidden rounded-[14px] border bg-card">
            <div className="grid grid-cols-[minmax(0,1.5fr)_52px_84px_84px] items-center gap-2.5 border-b bg-band px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <span>By service</span>
              <span className="text-right">Jobs</span>
              <span className="text-right">Taken</span>
              <span className="text-right">Share</span>
            </div>
            {byService.length === 0 ? (
              <p className="px-3.5 py-5 text-center text-sm text-muted-foreground">No jobs done {thisMonth ? 'yet this month' : 'that month'}.</p>
            ) : (
              byService.map((s) => (
                <div key={s.name} className="grid min-h-11 grid-cols-[minmax(0,1.5fr)_52px_84px_84px] items-center gap-2.5 border-b px-3.5 py-2 text-sm last:border-b-0">
                  <span className="truncate font-semibold">{s.name}</span>
                  <span className="text-right tabular-nums text-muted-foreground">{s.jobs}</span>
                  <span className="text-right font-bold tabular-nums">{money(s.taken)}</span>
                  <span className="flex items-center justify-end gap-2">
                    <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${takings > 0 ? Math.round((s.taken / takings) * 100) : 0}%` }} />
                    </span>
                  </span>
                </div>
              ))
            )}
            {topService && byService.length > 1 && (
              <p className="border-t px-3.5 py-2 text-xs text-muted-foreground">
                {topService.name} is {Math.round((topService.taken / Math.max(1, takings)) * 100)}% of the month.
              </p>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Still owed" aside={owed > 0 ? money(owed) : undefined}>
            {outstanding.length === 0 ? (
              <p className="py-2 text-center text-sm text-muted-foreground">Everyone has paid.</p>
            ) : (
              <div className="flex flex-col">
                {outstanding.map((v, i) => (
                  <button key={v.id} type="button" onClick={() => setVisitId(v.id)} className={cn('grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-2.5 py-2 text-left hover:bg-accent/30', i > 0 && 'border-t')}>
                    <ClientAvatar name={v.client.name} photoUrl={v.pet.photoUrl} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold">{v.client.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {v.petNames} · {formatDay(v.date)} · paid {money(v.paid)} of {money(v.price)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-bold tabular-nums text-bad">{money(v.owed)}</span>
                      <span className="block text-[11px] font-semibold text-muted-foreground">{daysAgo(diffDays(v.date, today))}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <p className="pt-1 text-xs text-muted-foreground">Money is owed only once a job is done. Tap a line to record a payment.</p>
          </Card>

          <div className="overflow-hidden rounded-[14px] border bg-card">
            <div className="grid grid-cols-[minmax(0,1fr)_72px_64px] items-center gap-2.5 border-b bg-band px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <span>Recent payments</span>
              <span className="text-right">Amount</span>
              <span className="text-right">How</span>
            </div>
            {payments.length === 0 ? (
              <p className="px-3.5 py-5 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              payments.map((p) => (
                <div key={p.id} className="grid min-h-11 grid-cols-[minmax(0,1fr)_72px_64px] items-center gap-2.5 border-b px-3.5 py-2 text-sm last:border-b-0">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {p.clientName} <span className="font-normal text-muted-foreground">· {p.petNames}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">{formatDay(p.paidOn)}</span>
                  </span>
                  <span className="text-right font-bold tabular-nums">{money(p.amount)}</span>
                  <span className="text-right text-xs font-semibold capitalize text-muted-foreground">{p.method ?? '—'}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <VisitSheet visit={visit} today={today} onClose={() => setVisitId(null)} />
    </div>
  );
}

/** Twelve bars to scale with a faint grid; the shown month in hot pink, the others in rose. */
function Chart({ months, current, firstMonth }: { months: MoneyData['months']; current: string; firstMonth: string | null }) {
  const W = 640, H = 220, L = 44, R = 10, T = 22, B = 34;
  const max = Math.max(100, ...months.map((m) => m.takings));
  const step = max <= 500 ? 100 : max <= 2000 ? 500 : max <= 5000 ? 1000 : 2500;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const slot = (W - L - R) / months.length;
  const bw = Math.min(34, slot * 0.68);
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const label = (m: string) => `${SHORT[Number(m.slice(5)) - 1]}${m.slice(5) === '01' ? ` ${m.slice(2, 4)}` : ''}`;
  return (
    <div className="flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Takings by month for the twelve months ending ${monthLabel(current)}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" className="fill-muted-foreground" fontSize={10} fontWeight={700}>
              {v >= 1000 ? `$${v / 1000}k` : `$${v}`}
            </text>
          </g>
        ))}
        {months.map((m, i) => {
          const x = L + i * slot + (slot - bw) / 2;
          const isCurrent = m.month === current;
          const before = firstMonth ? m.month < firstMonth : false;
          return (
            <g key={m.month}>
              <title>{`${monthLabel(m.month)}: ${before ? 'before records began' : `${money(m.takings)} from ${m.jobs} job${m.jobs === 1 ? '' : 's'}`}`}</title>
              {m.takings > 0 && <rect x={x} y={y(m.takings)} width={bw} height={y(0) - y(m.takings)} rx={4} className={cn(isCurrent ? 'fill-primary' : 'fill-input')} />}
              {isCurrent && m.takings > 0 && (
                <text x={x + bw / 2} y={y(m.takings) - 6} textAnchor="middle" fontSize={11} fontWeight={700} className="fill-primary tabular-nums">
                  {money(m.takings)}
                </text>
              )}
              <text x={x + bw / 2} y={H - B + 16} textAnchor="middle" fontSize={10} fontWeight={700} className={cn(isCurrent ? 'fill-accent-foreground' : 'fill-muted-foreground')}>
                {label(m.month)}
              </text>
            </g>
          );
        })}
      </svg>
      {firstMonth && months[0].month < firstMonth && <p className="text-xs text-muted-foreground">Records start {monthLabel(firstMonth)}. Earlier months are empty, not zero.</p>}
      {months.every((m) => m.takings === 0) && <p className="text-xs text-muted-foreground">Nothing taken yet. Bars appear as jobs are marked done and paid.</p>}
    </div>
  );
}
