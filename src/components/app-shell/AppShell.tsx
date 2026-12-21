'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, DollarSign, LogOut, Plus, Settings, Sun, Users } from 'lucide-react';
import { Wordmark } from '@/components/Wordmark';
import { cn } from '@/lib/utils';
import { BookSheet } from '@/features/owner/components/BookSheet';
import type { BookingContext } from '@/features/owner/queries';
import { signOut } from '@/app/sign-in/actions';

const NAV = [
  { href: '/today', label: 'Today', icon: Sun },
  { href: '/schedule', label: 'Schedule', icon: CalendarDays },
  { href: '/clients', label: 'Clients', icon: Users },
  { href: '/money', label: 'Money', icon: DollarSign },
];
const MORE = [{ href: '/settings', label: 'Settings', icon: Settings }];

/** A plum rail on a wide screen, tabs on a phone, and the New appointment sheet on both. */
export function AppShell({ context, children }: { context: BookingContext; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [booking, setBooking] = useState(false);
  const link = (active: boolean) => cn('flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors', active ? 'bg-rail-on text-rail-foreground' : 'text-rail-muted hover:bg-rail-on/60 hover:text-rail-foreground');

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[200px] shrink-0 flex-col gap-1 bg-rail px-3 py-5 text-rail-foreground md:flex">
        <div className="px-1 pb-4">
          <Wordmark name={context.settings.business.name} size="sm" onDark className="[&>span:last-child]:flex [&>span:last-child]:flex-col [&>span:last-child]:text-[0.9rem] [&_span]:ml-0" />
        </div>
        <button type="button" className="mb-2 flex h-10 items-center gap-2 rounded-[10px] bg-primary px-3 text-sm font-bold text-primary-foreground shadow-[0_4px_14px_rgb(230_0_126/0.35)] hover:brightness-110" onClick={() => setBooking(true)}>
          <Plus className="size-4" /> New appointment
        </button>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={link(pathname.startsWith(n.href))}>
            <n.icon className="size-4" /> {n.label}
          </Link>
        ))}
        <div className="mt-auto flex flex-col gap-1 border-t border-rail-line pt-3">
          {MORE.map((n) => (
            <Link key={n.href} href={n.href} className={link(pathname.startsWith(n.href))}>
              <n.icon className="size-4" /> {n.label}
            </Link>
          ))}
          <Link href="/book" target="_blank" className="rounded-lg px-3 py-2 text-xs text-rail-muted hover:text-rail-foreground">
            View the booking page
          </Link>
          <button
            type="button"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-rail-muted hover:text-rail-foreground"
            onClick={async () => {
              await signOut();
              router.replace('/sign-in');
            }}
          >
            <LogOut className="size-3.5" /> Sign out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 pb-[calc(72px+env(safe-area-inset-bottom,0px))] md:pb-0">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom,0px)] md:hidden" aria-label="Main">
        {NAV.slice(0, 2).map((n) => (
          <Tab key={n.href} {...n} active={pathname.startsWith(n.href)} />
        ))}
        <button type="button" onClick={() => setBooking(true)} className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold text-primary" aria-label="New appointment">
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_4px_14px_rgb(230_0_126/0.35)]">
            <Plus className="size-5" />
          </span>
          Book
        </button>
        {NAV.slice(2).map((n) => (
          <Tab key={n.href} {...n} active={pathname.startsWith(n.href)} />
        ))}
      </nav>

      <BookSheet open={booking} context={context} onClose={() => setBooking(false)} />
    </div>
  );
}

function Tab({ href, label, icon: Icon, active }: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; active: boolean }) {
  return (
    <Link href={href} className={cn('flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold', active ? 'text-primary' : 'text-muted-foreground')}>
      <Icon className="size-5" />
      {label}
    </Link>
  );
}
