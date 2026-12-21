'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The same header on every owner screen: title and a line under it on the left, controls on the right. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight md:text-[1.75rem]">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

/** Previous / current / next, as one control. */
export function Stepper({ prevHref, nextHref, currentHref, currentLabel, showCurrent, prevLabel, nextLabel }: { prevHref: string; nextHref: string; currentHref: string; currentLabel: string; showCurrent: boolean; prevLabel: string; nextLabel: string }) {
  const item = 'flex h-9 items-center justify-center px-2.5 text-sm font-semibold hover:bg-accent';
  return (
    <div className="flex overflow-hidden rounded-lg border border-input bg-card">
      <Link href={prevHref} className={cn(item, 'border-r')} aria-label={prevLabel}>
        <ChevronLeft className="size-4" />
      </Link>
      <Link href={currentHref} className={cn(item, 'border-r px-3.5', !showCurrent && 'text-muted-foreground')} aria-current={showCurrent ? 'date' : undefined}>
        {currentLabel}
      </Link>
      <Link href={nextHref} className={item} aria-label={nextLabel}>
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}

/** Two or more choices in one pill, the picked one in blush. Counts sit after the label. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="inline-flex gap-0.5 rounded-[10px] border border-input bg-card p-[3px]" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('whitespace-nowrap rounded-[7px] px-2.5 py-1.5 text-[13px] font-bold transition-colors', value === o.value ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted')}
        >
          {o.label}
          {o.count !== undefined ? <span className={cn('ml-1 font-semibold tabular-nums', value === o.value ? 'opacity-80' : 'opacity-60')}>{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** A figure with a label above and one line of context below. Sits on the page without a border. */
export function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: 'warn' | 'good' | 'bad'; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-card px-4 py-3 shadow-[0_1px_0_var(--color-border)]">
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={cn('font-display text-2xl font-bold tabular-nums leading-tight', tone === 'warn' && 'text-warn', tone === 'bad' && 'text-bad', tone === 'good' && 'text-primary')}>{value}</span>
      {hint ? <span className="truncate text-xs text-muted-foreground">{hint}</span> : <span className="text-xs">&nbsp;</span>}
    </div>
  );
}

/** A titled block with an optional count and a right-hand slot. */
export function Section({ title, count, aside, children, className }: { title: string; count?: number; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-2', className)}>
      <div className="flex items-baseline justify-between gap-3 px-0.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {title}
          {count !== undefined ? <span className="ml-1.5 font-semibold tabular-nums text-foreground/70">{count}</span> : null}
        </h2>
        {aside ? <span className="text-xs text-muted-foreground">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** A bordered card with a small uppercase heading, for the side panels. */
export function Card({ title, aside, children, className }: { title?: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-xl border bg-card px-3.5 py-3', className)}>
      {title ? (
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
          {aside ? <span className="text-xs font-semibold text-muted-foreground">{aside}</span> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export function Empty({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn('rounded-xl border border-dashed border-input px-4 py-5 text-center text-sm text-muted-foreground', className)}>{children}</p>;
}
