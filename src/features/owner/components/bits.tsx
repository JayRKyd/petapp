'use client';

import { cn } from '@/lib/utils';
import type { AppointmentStatus } from '@/features/booking/store';
import { STATUS, initials, money } from '../status';

export function StatusPill({ status, className }: { status: AppointmentStatus; className?: string }) {
  return <span className={cn('whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold', STATUS[status].pill, className)}>{STATUS[status].label}</span>;
}

/** "Owes $45": warm while the pet is still here, red once the job is done. */
export function OwesPill({ owed, done, className }: { owed: number; done: boolean; className?: string }) {
  if (owed <= 0) return null;
  return <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold', done ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn', className)}>Owes {money(owed)}</span>;
}

/** "Paid" in green, or "Owes $10" in red, for a finished visit. */
export function PaidPill({ paid, price, done, className }: { paid: number; price: number; done: boolean; className?: string }) {
  if (!done) return null;
  const left = Math.max(0, Math.round((price - paid) * 100) / 100);
  return left > 0 ? <OwesPill owed={left} done className={className} /> : <span className={cn('whitespace-nowrap rounded-full bg-ok-soft px-2 py-0.5 text-xs font-bold text-ok', className)}>Paid</span>;
}

/** A tappable choice. Pink when picked. */
export function Chip({ selected, onClick, children, className, disabled }: { selected: boolean; onClick: () => void; children: React.ReactNode; className?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn('rounded-full border px-3.5 py-2 text-sm transition-colors disabled:opacity-40', selected ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent', className)}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</span>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

const AVATAR = { xs: 'size-5 text-[10px]', sm: 'size-8 text-xs', md: 'size-9 text-xs', lg: 'size-11 text-sm', xl: 'size-20 text-xl' } as const;

/** The pet's photo, or its initial on a blush circle until there is one. */
export function PetAvatar({ name, url, size = 'sm', className }: { name: string; url: string | null; size?: keyof typeof AVATAR; className?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} className={cn('inline-block shrink-0 rounded-full object-cover', AVATAR[size], className)} />
  ) : (
    <span className={cn('inline-grid shrink-0 place-items-center rounded-full bg-accent font-display font-bold text-accent-foreground [[aria-checked=true]>&]:bg-primary-foreground/25 [[aria-checked=true]>&]:text-primary-foreground', AVATAR[size], className)} aria-hidden>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/** A client's initials on a blush circle, or their first pet's photo when there is one. */
export function ClientAvatar({ name, photoUrl, size = 'md', className }: { name: string; photoUrl?: string | null; size?: keyof typeof AVATAR; className?: string }) {
  return photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photoUrl} alt="" className={cn('inline-block shrink-0 rounded-full object-cover', AVATAR[size], className)} />
  ) : (
    <span className={cn('inline-grid shrink-0 place-items-center rounded-full bg-accent font-display font-bold text-accent-foreground', AVATAR[size], className)} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** A quiet dash where there is no value yet. */
export function Dash() {
  return <span className="text-input">—</span>;
}
