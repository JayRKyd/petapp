'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDay } from '@/lib/dates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SIZES } from '@/features/booking/rules';
import { toHHMM, toMinutes } from '@/features/booking/slots';
import { Chip, Field } from '@/features/owner/components/bits';
import { PageHeader, Section } from '@/features/owner/components/PageHeader';
import { saveBooking, saveBusiness, saveDayOverride, saveHours, saveServices } from '../actions';
import { WEEKDAYS, fmtHour, hoursLine, type BookingSettings, type BusinessSettings, type DayOverride, type ServiceSetting, type Settings, type WeekHours } from '../types';

type Result = { ok: true } | { ok: false; error: string };

function useSave() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const run = (label: string, action: () => Promise<Result>, after?: () => void) =>
    startTransition(async () => {
      try {
        const r = await action();
        if (r.ok) {
          toast.success(label);
          after?.();
          router.refresh();
        } else toast.error(r.error);
      } catch {
        toast.error('That did not save. Check the connection and try again.');
      }
    });
  return { pending, run };
}

/** Everything the owner changes herself. Each block saves on its own. */
export function SettingsView({ settings, overrides, today }: { settings: Settings; overrides: DayOverride[]; today: string }) {
  return (
    <div className="flex w-full flex-col gap-6 px-4 py-5 md:px-6 md:py-6">
      <PageHeader title="Settings" subtitle="Hours, days off, what clients can book online, services and prices. Changes show on the booking page straight away." />
      <div className="grid gap-6 xl:grid-cols-2">
        <HoursBlock hours={settings.hours} />
        <DaysOffBlock overrides={overrides} today={today} hours={settings.hours} />
        <BookingBlock booking={settings.booking} />
        <BusinessBlock business={settings.business} />
        <div className="xl:col-span-2">
          <ServicesBlock services={settings.services} />
        </div>
      </div>
    </div>
  );
}

function Card({ children, onSave, pending, dirty }: { children: React.ReactNode; onSave: () => void; pending: boolean; dirty: boolean }) {
  return (
    <form
      className="flex flex-col gap-4 rounded-xl border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      {children}
      <div className="flex items-center gap-3">
        <Button type="submit" className="h-10" disabled={pending || !dirty}>
          {pending && <Loader2 className="animate-spin" />}
          Save
        </Button>
        {!dirty && <span className="text-xs text-muted-foreground">No changes</span>}
      </div>
    </form>
  );
}

function HoursBlock({ hours: initial }: { hours: WeekHours }) {
  const [hours, setHours] = useState<WeekHours>(initial);
  const { pending, run } = useSave();
  const dirty = JSON.stringify(hours) !== JSON.stringify(initial);
  const set = (d: keyof WeekHours, v: { opens: number; closes: number } | null) => setHours({ ...hours, [d]: v });
  return (
    <Section title="Opening hours" aside={<span className="text-xs text-muted-foreground">{hoursLine(hours)}</span>}>
      <Card onSave={() => run('Hours saved.', () => saveHours(hours))} pending={pending} dirty={dirty}>
        <div className="flex flex-col divide-y">
          {([1, 2, 3, 4, 5, 6, 0] as const).map((d) => {
            const key = String(d) as keyof WeekHours;
            const h = hours[key];
            return (
              <div key={d} className="grid grid-cols-[6.5rem_auto_minmax(0,1fr)] items-center gap-3 py-2 text-sm">
                <span className="font-medium">{WEEKDAYS[d]}</span>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" className="size-4" checked={!!h} onChange={(e) => set(key, e.target.checked ? { opens: 540, closes: 1020 } : null)} />
                  Open
                </label>
                {h ? (
                  <span className="flex items-center gap-2">
                    <Input type="time" className="h-9 w-[7.5rem]" step={900} value={toHHMM(h.opens)} onChange={(e) => e.target.value && set(key, { ...h, opens: toMinutes(e.target.value) })} aria-label={`${WEEKDAYS[d]} opens`} />
                    <span className="text-muted-foreground">to</span>
                    <Input type="time" className="h-9 w-[7.5rem]" step={900} value={toHHMM(h.closes)} onChange={(e) => e.target.value && set(key, { ...h, closes: toMinutes(e.target.value) })} aria-label={`${WEEKDAYS[d]} closes`} />
                  </span>
                ) : (
                  <span className="text-muted-foreground">Closed</span>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">An evening slot is just a later closing time on that day, for example Thursday to 8 PM.</p>
      </Card>
    </Section>
  );
}

function DaysOffBlock({ overrides, today, hours }: { overrides: DayOverride[]; today: string; hours: WeekHours }) {
  const { pending, run } = useSave();
  const [date, setDate] = useState('');
  const [mode, setMode] = useState<'closed' | 'hours'>('closed');
  const [opens, setOpens] = useState('09:00');
  const [closes, setCloses] = useState('13:00');
  const [note, setNote] = useState('');
  const upcoming = overrides.filter((o) => o.date >= today);
  const weekday = date ? WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] : null;
  const usual = date ? hours[String(new Date(`${date}T12:00:00Z`).getUTCDay()) as keyof WeekHours] : null;

  return (
    <Section title="Days off and one-off hours" count={upcoming.length}>
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing set. Pick a day below to close it or give it different hours.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {upcoming.map((o) => (
              <li key={o.date} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>
                  <span className="font-medium">{formatDay(o.date)}</span>
                  <span className="text-muted-foreground">
                    {' '}· {o.closed ? 'closed' : `${fmtHour(o.opens!)} to ${fmtHour(o.closes!)}`}
                    {o.note ? ` · ${o.note}` : ''}
                  </span>
                </span>
                <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => run(`${formatDay(o.date)} back to usual hours.`, () => saveDayOverride({ date: o.date, closed: false, opens: null, closes: null, note: null }))}>
                  Undo
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex flex-col gap-3 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!date) return toast.error('Pick a day');
            run(
              mode === 'closed' ? `${formatDay(date)} closed.` : `${formatDay(date)} open ${fmtHour(toMinutes(opens))} to ${fmtHour(toMinutes(closes))}.`,
              () => saveDayOverride({ date, closed: mode === 'closed', opens: mode === 'hours' ? toMinutes(opens) : null, closes: mode === 'hours' ? toMinutes(closes) : null, note: note || null }),
              () => {
                setDate('');
                setNote('');
              },
            );
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Day">
              <Input id="off-date" type="date" className="h-10" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Note" hint="optional">
              <Input id="off-note" className="h-10" placeholder="Holiday, dentist…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
            </Field>
          </div>
          {weekday && <p className="text-xs text-muted-foreground">{weekday}s are usually {usual ? `${fmtHour(usual.opens)} to ${fmtHour(usual.closes)}` : 'closed'}.</p>}
          <div className="flex flex-wrap gap-1.5">
            <Chip selected={mode === 'closed'} onClick={() => setMode('closed')}>Closed that day</Chip>
            <Chip selected={mode === 'hours'} onClick={() => setMode('hours')}>Different hours</Chip>
          </div>
          {mode === 'hours' && (
            <span className="flex items-center gap-2 text-sm">
              <Input type="time" className="h-9 w-[7.5rem]" step={900} value={opens} onChange={(e) => e.target.value && setOpens(e.target.value)} aria-label="Opens" />
              <span className="text-muted-foreground">to</span>
              <Input type="time" className="h-9 w-[7.5rem]" step={900} value={closes} onChange={(e) => e.target.value && setCloses(e.target.value)} aria-label="Closes" />
            </span>
          )}
          <Button type="submit" className="h-10 self-start" disabled={pending || !date}>
            {pending && <Loader2 className="animate-spin" />}
            {mode === 'closed' ? 'Close that day' : 'Set those hours'}
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">Anything already booked on a closed day stays on the Schedule for you to move.</p>
      </div>
    </Section>
  );
}

function BookingBlock({ booking: initial }: { booking: BookingSettings }) {
  const [b, setB] = useState(initial);
  const { pending, run } = useSave();
  const dirty = JSON.stringify(b) !== JSON.stringify(initial);
  return (
    <Section title="Online booking">
      <Card onSave={() => run('Booking settings saved.', () => saveBooking(b))} pending={pending} dirty={dirty}>
        <Field label="How far ahead clients can book" hint={`${b.aheadDays} day${b.aheadDays === 1 ? '' : 's'}`}>
          <div className="flex flex-wrap gap-1.5">
            {[3, 7, 14, 30].map((n) => (
              <Chip key={n} selected={b.aheadDays === n} onClick={() => setB({ ...b, aheadDays: n })}>
                {n === 7 ? '1 week' : n === 14 ? '2 weeks' : n === 30 ? '1 month' : `${n} days`}
              </Chip>
            ))}
            <Input type="number" min={1} max={90} className="h-9 w-20" value={b.aheadDays} onChange={(e) => setB({ ...b, aheadDays: Math.max(1, Math.min(90, Number(e.target.value) || 1)) })} aria-label="Days ahead" />
          </div>
        </Field>
        <Field label="Online bookings are">
          <div className="flex flex-wrap gap-1.5">
            <Chip selected={b.autoConfirm} onClick={() => setB({ ...b, autoConfirm: true })}>Confirmed straight away</Chip>
            <Chip selected={!b.autoConfirm} onClick={() => setB({ ...b, autoConfirm: false })}>Requests I confirm</Chip>
          </div>
          <p className="text-xs text-muted-foreground">{b.autoConfirm ? 'The client gets a confirmed time at once. You still see new ones on Today.' : 'The client is told you will confirm. The booking waits on Today until you do.'}</p>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Appointments start every">
            <div className="flex flex-wrap gap-1.5">
              {[15, 30, 60].map((n) => (
                <Chip key={n} className="px-3 py-1.5" selected={b.slotStepMinutes === n} onClick={() => setB({ ...b, slotStepMinutes: n })}>
                  {n} min
                </Chip>
              ))}
            </div>
          </Field>
          <Field label="Pets at the same time" hint="groomers working">
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3].map((n) => (
                <Chip key={n} className="px-3 py-1.5" selected={b.capacity === n} onClick={() => setB({ ...b, capacity: n })}>
                  {n}
                </Chip>
              ))}
            </div>
          </Field>
        </div>
      </Card>
    </Section>
  );
}

function BusinessBlock({ business: initial }: { business: BusinessSettings }) {
  const [v, setV] = useState(initial);
  const { pending, run } = useSave();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  return (
    <Section title="Business details" aside={<span className="text-xs text-muted-foreground">shown on the booking page</span>}>
      <Card onSave={() => run('Business details saved.', () => saveBusiness(v))} pending={pending} dirty={dirty}>
        <Field label="Name"><Input id="biz-name" className="h-10" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={80} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Town"><Input id="biz-town" className="h-10" value={v.town} onChange={(e) => setV({ ...v, town: e.target.value })} maxLength={60} /></Field>
          <Field label="Phone"><Input id="biz-phone" type="tel" className="h-10" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} maxLength={30} /></Field>
        </div>
        <Field label="Tagline" hint="under the name on the booking page">
          <Input id="biz-tagline" className="h-10" value={v.tagline} onChange={(e) => setV({ ...v, tagline: e.target.value })} maxLength={80} />
        </Field>
        <Field label="Payment line" hint="how clients pay">
          <Input id="biz-payment" className="h-10" value={v.payment} onChange={(e) => setV({ ...v, payment: e.target.value })} maxLength={120} />
        </Field>
      </Card>
    </Section>
  );
}

function ServicesBlock({ services: initial }: { services: ServiceSetting[] }) {
  const [list, setList] = useState(initial);
  const { pending, run } = useSave();
  const dirty = JSON.stringify(list) !== JSON.stringify(initial);
  const update = (i: number, patch: Partial<ServiceSetting>) => setList(list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const num = (v: string) => Math.max(0, Number(v) || 0);
  return (
    <Section title="Services and prices" count={list.length} aside={<span className="text-xs text-muted-foreground">by pet size</span>}>
      <Card onSave={() => run('Services saved.', () => saveServices(list))} pending={pending} dirty={dirty}>
        <div className="flex flex-col gap-3">
          {list.map((s, i) => (
            <div key={s.id} className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
                <Input className="h-10 font-semibold" value={s.name} placeholder="Service name" onChange={(e) => update(i, { name: e.target.value })} maxLength={60} aria-label="Service name" />
                <Button type="button" variant="ghost" size="sm" className="h-10 text-muted-foreground" disabled={list.length <= 1} onClick={() => setList(list.filter((_, j) => j !== i))} aria-label={`Remove ${s.name}`}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <textarea
                className="min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                value={s.description}
                placeholder={'What it includes, one thing per line:\nFull bath\nNail clipping'}
                onChange={(e) => update(i, { description: e.target.value })}
                maxLength={500}
                rows={3}
                aria-label="What it includes"
              />
              <div className="grid grid-cols-3 gap-3">
                {SIZES.map((z) => (
                  <div key={z.value} className="flex flex-col gap-1.5 rounded-md bg-muted/50 p-2.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{z.label}</span>
                    <label className="flex items-center gap-1.5 text-sm">
                      $<Input type="number" inputMode="decimal" min={0} className="h-9" value={s.price[z.value]} onChange={(e) => update(i, { price: { ...s.price, [z.value]: num(e.target.value) } })} aria-label={`${s.name} ${z.label} price`} />
                    </label>
                    <label className="flex items-center gap-1.5 text-sm">
                      <Input type="number" inputMode="numeric" min={5} step={5} className="h-9" value={s.minutes[z.value]} onChange={(e) => update(i, { minutes: { ...s.minutes, [z.value]: num(e.target.value) } })} aria-label={`${s.name} ${z.label} minutes`} />
                      <span className="text-xs text-muted-foreground">min</span>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          className={cn('h-10 self-start')}
          onClick={() => setList([...list, { id: `svc-${Date.now().toString(36)}`, name: '', description: '', price: { small: 0, medium: 0, large: 0 }, minutes: { small: 30, medium: 30, large: 30 } }])}
        >
          <Plus /> Add a service
        </Button>
        <p className="text-xs text-muted-foreground">Minutes set how much of the day a booking takes; price is what the client is quoted. Removing a service keeps past visits as they were.</p>
      </Card>
    </Section>
  );
}
