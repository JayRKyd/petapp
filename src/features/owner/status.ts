import type { AppointmentStatus } from '@/features/booking/store';

/**
 * How each status reads and looks, shared by every owner screen. The same
 * tones are used for pills, Today cards and Schedule blocks: a request is
 * warm, booked is blush, in now is hot pink, done is rose, a no-show is red.
 */
export const STATUS: Record<AppointmentStatus, { label: string; pill: string; block: string }> = {
  new: { label: 'Request', pill: 'bg-warn-soft text-warn', block: 'bg-warn-soft text-foreground border-warn/30 border-l-warn' },
  confirmed: { label: 'Booked', pill: 'bg-accent text-accent-foreground', block: 'bg-accent text-foreground border-accent-foreground/20 border-l-accent-foreground' },
  arrived: { label: 'In', pill: 'bg-primary text-primary-foreground', block: 'bg-primary text-primary-foreground border-primary border-l-primary-foreground/70' },
  done: { label: 'Done', pill: 'bg-muted text-muted-foreground', block: 'bg-muted text-muted-foreground border-input/60 border-l-input' },
  no_show: { label: 'No show', pill: 'bg-bad-soft text-bad', block: 'bg-bad-soft text-bad line-through border-bad/30 border-l-bad' },
  cancelled: { label: 'Cancelled', pill: 'bg-muted text-muted-foreground line-through', block: 'hidden' },
};

export function money(n: number): string {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** 'in 40 min', 'in 1 h 10 min', '40 min left', '3 h ago'. Minutes are since midnight, business time. */
export function relativeMinutes(from: number, to: number, mode: 'until' | 'ago' | 'left' = 'until'): string {
  const n = Math.abs(to - from);
  const h = Math.floor(n / 60);
  const m = n % 60;
  const span = h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  if (mode === 'left') return `${span} left`;
  if (mode === 'ago') return `${span} ago`;
  return `in ${span}`;
}

/** 'today', 'yesterday', '3 days ago', '6 weeks ago' */
export function daysAgo(n: number): string {
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n < 14) return `${n} days ago`;
  if (n < 70) return `${Math.round(n / 7)} weeks ago`;
  return `${Math.round(n / 30)} months ago`;
}

/** 'tomorrow', 'in 3 days', 'in 2 weeks' */
export function daysAhead(n: number): string {
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n < 14) return `in ${n} days`;
  return `in ${Math.round(n / 7)} weeks`;
}

/** 'DK' for Deandra Knowles, 'B' for Blatch. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((p) => /^[a-z0-9]/i.test(p));
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
