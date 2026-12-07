'use client';

import { useMemo, useState, useTransition } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Plus, X } from 'lucide-react';
import { Wordmark } from '@/components/Wordmark';
import { cn } from '@/lib/utils';
import { addDays, formatDay, weekdayShort, dayOfMonth } from '@/lib/dates';
import type { DayAvailability } from '../slots';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requestBooking } from '../actions';
import type { Availability } from '../queries';
import { SIZES, serviceById, sizeLabel, type Service, type Size } from '../rules';
import { firstFree, formatDuration, formatMinutes, slotsFor } from '../slots';

/** The owner writes what a service includes one item per line; on the card it reads as one line. */
function includesLine(description: string): string {
  const items = description.split(/\r?\n/).map((s) => s.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  return items.join(' · ');
}

type Step = 'service' | 'time' | 'details' | 'done';

/** One pet the client is booking in. The first is picked on the service step; more can be added there. */
interface PetLine {
  key: number;
  name: string;
  breed: string;
  size: Size;
  serviceId: string | null;
}

/**
 * The public booking page: size and service for each pet, day and time,
 * details, done. Built for a phone; on a wider screen a summary sits beside it.
 */
export function BookingFlow({ availability }: { availability: Availability }) {
  const { services, rules, business } = availability;
  const SERVICES = services;

  const [step, setStep] = useState<Step>('service');
  const [pets, setPets] = useState<PetLine[]>([{ key: 1, name: '', breed: '', size: 'medium', serviceId: null }]);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(true);
  const [pending, startTransition] = useTransition();

  const first = pets[0];
  const lines = pets.map((p) => ({ ...p, service: p.serviceId ? serviceById(services, p.serviceId) : null }));
  const allPicked = lines.every((l) => l.service);
  const service = lines[0].service;
  const minutes = lines.reduce((s, l) => s + (l.service ? l.service.minutes[l.size] : 0), 0);
  const price = lines.reduce((s, l) => s + (l.service ? l.service.price[l.size] : 0), 0);
  const day = date ? availability.days.find((d) => d.date === date) ?? null : null;
  const slots = useMemo(() => (day && allPicked && minutes ? slotsFor(day, minutes, rules) : []), [day, allPicked, minutes, rules]);
  const next = useMemo(() => (allPicked && minutes ? firstFree(availability.days, minutes, rules) : null), [availability.days, allPicked, minutes, rules]);
  const freeCount = (d: (typeof availability.days)[number]) => (allPicked && minutes ? slotsFor(d, minutes, rules).filter((s) => s.free).length : 0);

  const phoneOk = phone.replace(/\D/g, '').length >= 7;
  const detailsOk = name.trim().length >= 2 && phoneOk && pets.every((p) => p.name.trim().length >= 1);
  const when = date && start !== null ? `${formatDay(date)}, ${formatMinutes(start)}` : null;

  /** Any change to what is being booked changes how long it takes, so the time is picked again. */
  function updatePet(key: number, patch: Partial<PetLine>) {
    setPets(pets.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    setDate(null);
    setStart(null);
  }
  function addPet() {
    setPets([...pets, { key: Date.now(), name: '', breed: '', size: 'medium', serviceId: null }]);
    setDate(null);
    setStart(null);
  }
  function removePet(key: number) {
    setPets(pets.filter((p) => p.key !== key));
    setDate(null);
    setStart(null);
  }
  function go(to: Step) {
    setStep(to);
    setError(null);
    if (window.innerWidth < 768) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function book() {
    setTried(true);
    if (!allPicked || !date || start === null || !detailsOk) return;
    startTransition(async () => {
      try {
        const result = await requestBooking({
          pets: lines.map((l) => ({ name: l.name, breed: l.breed || undefined, size: l.size, serviceId: l.service!.id })),
          date,
          start,
          name,
          phone,
          notes: notes || undefined,
        });
        if (result.ok) {
          setCode(result.code);
          setConfirmed(result.confirmed);
          go('done');
        } else if (result.slotGone) {
          setStart(null);
          setError(result.error);
          go('time');
        } else setError(result.error);
      } catch {
        setError('That did not go through. Check your connection and try again.');
      }
    });
  }

  function again() {
    setStep('service');
    setPets([{ key: Date.now(), name: '', breed: '', size: 'medium', serviceId: null }]);
    setDate(null);
    setStart(null);
    setNotes('');
    setTried(false);
    setCode(null);
  }

  const stepIndex = { service: 1, time: 2, details: 3, done: 3 }[step];
  const label = summaryLabel(lines);
  const hint =
    step === 'service'
      ? allPicked && service
        ? `${label} · ${formatDuration(minutes)}`
        : pets.length > 1
          ? 'Pick a service for every pet'
          : 'Pick a service to carry on'
      : step === 'time'
        ? (when ?? 'Pick a day and time')
        : business.payment;
  const nextButton =
    step === 'service' ? (
      <Button type="button" className="h-12 text-base" disabled={!allPicked} onClick={() => go('time')}>
        Choose a time
      </Button>
    ) : step === 'time' ? (
      <Button type="button" className="h-12 text-base" disabled={!when} onClick={() => go('details')}>
        Your details
      </Button>
    ) : step === 'details' ? (
      <Button type="button" className="h-12 text-base" disabled={pending} onClick={book}>
        {pending && <Loader2 className="animate-spin" />}
        Book it
      </Button>
    ) : null;

  return (
    <>
      <div className="flex min-h-dvh w-full min-w-0 flex-col bg-card md:min-h-[560px] md:rounded-2xl md:border md:shadow-sm">
        <header className="flex flex-col gap-1.5 bg-gradient-to-b from-accent to-transparent px-5 pb-3 pt-6 md:hidden">
          <Wordmark name={business.name} size="sm" />
          <p className="text-sm text-muted-foreground">
            {business.town} · {business.hoursLine}
          </p>
        </header>
        {step !== 'done' && (
          <div className="flex gap-1.5 px-5 pb-4 md:pt-5" aria-hidden>
            {[1, 2, 3].map((n) => (
              <span key={n} className={cn('h-1.5 flex-1 rounded-full', n <= stepIndex ? 'bg-primary' : 'bg-border')} />
            ))}
          </div>
        )}

        <div className="flex flex-1 flex-col gap-5 px-5 pb-5 md:px-8 md:pb-8">
          {step === 'service' && (
            <>
              <h1 className="text-2xl font-semibold">{pets.length > 1 ? 'What do your pets need?' : 'What does your pet need?'}</h1>
              <div className="flex flex-col gap-2">
                <div className="text-xs font-bold text-muted-foreground">{pets.length > 1 ? 'Pet 1 · size' : 'Pet size'}</div>
                <SizePicker value={first.size} onChange={(v) => updatePet(first.key, { size: v })} tall />
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-xs font-bold text-muted-foreground">{pets.length > 1 ? 'Pet 1 · service' : 'Service'}</div>
                <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="Service">
                  {SERVICES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={first.serviceId === s.id}
                      onClick={() => updatePet(first.key, { serviceId: s.id })}
                      className={cn('flex w-full items-center justify-between gap-3 rounded-2xl border-[1.5px] px-4 py-3.5 text-left', first.serviceId === s.id ? 'border-primary bg-accent' : 'bg-card hover:border-muted-foreground')}
                    >
                      <span className="min-w-0">
                        <span className="block font-display text-base font-bold">{s.name}</span>
                        <span className="block text-sm text-muted-foreground">{includesLine(s.description)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-display text-lg font-bold tabular-nums">${s.price[first.size]}</span>
                        <span className="block text-xs text-muted-foreground">{formatDuration(s.minutes[first.size])}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {pets.slice(1).map((p, i) => (
                <div key={p.key} className="flex flex-col gap-2.5 rounded-2xl border p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground">Pet {i + 2}</span>
                    <button type="button" className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`Remove pet ${i + 2}`} onClick={() => removePet(p.key)}>
                      <X className="size-4" />
                    </button>
                  </div>
                  <SizePicker value={p.size} onChange={(v) => updatePet(p.key, { size: v })} />
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Pet ${i + 2} service`}>
                    {SERVICES.map((sv) => (
                      <button
                        key={sv.id}
                        type="button"
                        role="radio"
                        aria-checked={p.serviceId === sv.id}
                        onClick={() => updatePet(p.key, { serviceId: sv.id })}
                        className={cn('rounded-full border px-3 py-1.5 text-sm', p.serviceId === sv.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent')}
                      >
                        {sv.name} <span className="text-xs opacity-80">· ${sv.price[p.size]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {service && pets.length < 6 && (
                <button type="button" className="flex items-center gap-1.5 self-start text-sm font-semibold text-primary" onClick={addPet}>
                  <Plus className="size-4" /> Add another pet
                </button>
              )}
            </>
          )}

          {step === 'time' && service && (
            <>
              <button type="button" className="flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground" onClick={() => go('service')}>
                <ChevronLeft className="size-4" /> Change service
              </button>
              <h1 className="text-2xl font-semibold">Pick a day and time</h1>
              <p className="text-sm text-muted-foreground">
                {pets.length > 1 ? `${pets.length} pets take ${formatDuration(minutes)} together` : `${service.name} takes ${formatDuration(minutes)}`}. Only times with room for it are offered.
              </p>
              {error && <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
              {next && !(date && start !== null) && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-muted px-4 py-2.5 text-sm">
                  <span>
                    Next free: <b>{formatDay(next.date)}, {formatMinutes(next.start)}</b>
                  </span>
                  <button type="button" className="font-bold text-primary" onClick={() => { setDate(next.date); setStart(next.start); }}>
                    Take it
                  </button>
                </div>
              )}
              <div className="md:grid md:grid-cols-2 md:items-start md:gap-6">
                <div>
                  <div className="hidden md:block">
                    <MonthCalendar days={availability.days} selected={date} freeCount={freeCount} onPick={(d) => { setDate(d); setStart(null); }} />
                  </div>
                  <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:hidden">
                    {availability.days.map((d) => {
                      const n = freeCount(d);
                      return (
                        <button
                          key={d.date}
                          type="button"
                          disabled={d.closed}
                          aria-pressed={date === d.date}
                          onClick={() => { setDate(d.date); setStart(null); }}
                          className={cn(
                            'flex h-[72px] w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border-[1.5px] leading-none disabled:cursor-not-allowed disabled:opacity-40',
                            date === d.date ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
                          )}
                        >
                          <span className={cn('text-[10px] uppercase tracking-wider', date === d.date ? 'opacity-85' : 'text-muted-foreground')}>{weekdayShort(d.date)}</span>
                          <span className="font-display text-xl font-bold">{dayOfMonth(d.date)}</span>
                          <span className={cn('text-[10px]', date === d.date ? 'opacity-85' : 'text-muted-foreground')}>{d.closed ? 'closed' : n ? `${n} free` : 'full'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {day ? (
                  <div className="flex flex-col gap-2 md:mt-1">
                    <div className="text-xs font-bold text-muted-foreground">{formatDay(day.date)}</div>
                    <div className="grid grid-cols-3 gap-2 xl:grid-cols-4">
                      {slots.map((s) => (
                        <button
                          key={s.start}
                          type="button"
                          disabled={!s.free}
                          aria-pressed={start === s.start}
                          onClick={() => setStart(s.start)}
                          className={cn(
                            'h-11 rounded-xl border-[1.5px] font-semibold tabular-nums',
                            start === s.start ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
                            !s.free && 'border-transparent bg-muted text-muted-foreground line-through',
                          )}
                        >
                          {formatMinutes(s.start)}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-4 text-xs text-muted-foreground">
                      <span><i className="mr-1.5 inline-block size-2.5 rounded-[3px] border-[1.5px] align-[-1px]" />free</span>
                      <span><i className="mr-1.5 inline-block size-2.5 rounded-[3px] bg-muted align-[-1px]" />taken</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground md:mt-1 md:rounded-2xl md:border md:border-dashed md:p-6 md:text-center">Pick a day to see times.</p>
                )}
              </div>
            </>
          )}

          {step === 'details' && service && (
            <>
              <button type="button" className="flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground" onClick={() => go('time')}>
                <ChevronLeft className="size-4" /> Change time
              </button>
              <h1 className="text-2xl font-semibold">Your details</h1>
              <div className="grid grid-cols-2 gap-3 md:gap-4">
                <Field label="Your name" id="b-name" error={tried && name.trim().length < 2 ? 'Enter your name' : null}>
                  <Input id="b-name" className="h-11" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                </Field>
                <Field label="Phone" id="b-phone" error={tried && !phoneOk ? 'A number we can reach you on' : null}>
                  <Input id="b-phone" className="h-11" type="tel" inputMode="tel" autoComplete="tel" placeholder="242" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </Field>
              </div>
              {lines.map((p, i) => (
                <div key={p.key} className="grid grid-cols-2 gap-3 md:gap-4">
                  <Field
                    label={pets.length > 1 ? `Pet ${i + 1}'s name` : "Pet's name"}
                    hint={pets.length > 1 && p.service ? `${p.service.name} · ${sizeLabel(p.size)}` : undefined}
                    id={`b-pet-${i}`}
                    error={tried && !p.name.trim() ? 'Who are we grooming?' : null}
                  >
                    <Input id={`b-pet-${i}`} className="h-11" value={p.name} onChange={(e) => setPets(pets.map((x) => (x.key === p.key ? { ...x, name: e.target.value } : x)))} />
                  </Field>
                  <Field label="Breed" hint="optional" id={`b-breed-${i}`}>
                    <Input id={`b-breed-${i}`} className="h-11" placeholder="e.g. Shih Tzu" value={p.breed} onChange={(e) => setPets(pets.map((x) => (x.key === p.key ? { ...x, breed: e.target.value } : x)))} />
                  </Field>
                </div>
              ))}
              <Field label="Anything we should know?" hint="optional" id="b-notes">
                <textarea
                  id="b-notes"
                  className="min-h-[72px] w-full rounded-xl border bg-card px-3 py-2 text-sm"
                  placeholder="Nervous with clippers, matted behind the ears, allergies…"
                  value={notes}
                  maxLength={500}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
              <Summary label={label} price={price} when={when} minutes={minutes} />
              {error && <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            </>
          )}

          {step === 'done' && service && (
            <div className="flex flex-col items-center gap-4 pt-4 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-accent font-display text-3xl font-bold text-primary">✓</span>
              <h1 className="text-2xl font-semibold">{confirmed ? `You're booked, ${name.trim().split(' ')[0]}` : `Request sent, ${name.trim().split(' ')[0]}`}</h1>
              <p className="max-w-[34ch] text-muted-foreground">
                {joinNames(pets.map((p) => p.name.trim()))} {pets.length > 1 ? 'are' : 'is'} {confirmed ? 'in' : 'down'} for {pets.length > 1 ? label.toLowerCase() : `a ${service.name.toLowerCase()}`} on{' '}
                <b className="text-foreground">{when}</b>. {confirmed ? `We'll send a confirmation to ${phone} and a reminder the day before.` : `We'll confirm by message to ${phone} shortly.`}
              </p>
              <div className="w-full text-left">
                <Summary label={label} price={price} when={null} minutes={minutes} total />
              </div>
              <p className="text-sm text-muted-foreground">
                Booking code <code className="select-all rounded-md bg-muted px-2 py-0.5 font-mono text-foreground">{code}</code>
              </p>
              <p className="text-xs text-muted-foreground">To change or cancel, message us{business.phone ? ` on ${business.phone}` : ''} with that code.</p>
              <Button type="button" variant="ghost" onClick={again}>
                Book another visit
              </Button>
            </div>
          )}
        </div>

        {step !== 'done' && (
          <div className="sticky bottom-0 flex flex-col gap-2 border-t bg-card px-5 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 md:hidden">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{hint}</span>
              {price > 0 && <b className="font-display text-base text-foreground tabular-nums">${price}</b>}
            </div>
            {nextButton}
          </div>
        )}
        {step !== 'done' && (
          <div className="hidden items-center justify-between gap-4 border-t px-8 py-4 md:flex">
            <span className="text-sm text-muted-foreground">{hint}</span>
            <div className="w-56 [&>button]:w-full">{nextButton}</div>
          </div>
        )}
      </div>

      <aside className="sticky top-6 hidden flex-col gap-3 rounded-2xl border bg-card p-5 md:flex" aria-label="Your booking">
        <h2 className="text-base font-semibold">Your booking</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
          {pets.length > 1 ? (
            <>
              <dt className="text-muted-foreground">Pets</dt><dd className="text-right font-semibold">{pets.length}</dd>
              <dt className="text-muted-foreground">Services</dt><dd className="text-right font-semibold">{allPicked ? label : 'Pick for each pet'}</dd>
            </>
          ) : (
            <>
              <dt className="text-muted-foreground">Size</dt><dd className="text-right font-semibold">{sizeLabel(first.size)}</dd>
              <dt className="text-muted-foreground">Service</dt><dd className="text-right font-semibold">{service?.name ?? '–'}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Takes</dt><dd className="text-right font-semibold">{allPicked && minutes ? formatDuration(minutes) : '–'}</dd>
          <dt className="text-muted-foreground">When</dt><dd className="text-right font-semibold">{when ?? '–'}</dd>
          <dt className="text-muted-foreground">{pets.length > 1 ? 'Names' : 'Pet'}</dt><dd className="text-right font-semibold">{pets.some((p) => p.name.trim()) ? joinNames(pets.map((p) => p.name.trim() || '?')) : '–'}</dd>
          <dt className="text-muted-foreground">Price</dt><dd className="text-right font-semibold tabular-nums">{price > 0 ? `$${price}` : '–'}</dd>
        </dl>
        {step !== 'done' && <p className="border-t pt-3 text-xs text-muted-foreground">{business.payment}</p>}
      </aside>
    </>
  );
}

function SizePicker({ value, onChange, tall }: { value: Size; onChange: (v: Size) => void; tall?: boolean }) {
  return (
    <div className="grid grid-cols-3 overflow-hidden rounded-xl border" role="radiogroup" aria-label="Pet size">
      {SIZES.map((s) => (
        <button
          key={s.value}
          type="button"
          role="radio"
          aria-checked={value === s.value}
          onClick={() => onChange(s.value)}
          className={cn('flex flex-col items-center justify-center border-r leading-tight last:border-r-0', tall ? 'h-12' : 'h-10', value === s.value ? 'bg-primary text-primary-foreground' : 'bg-card hover:bg-accent')}
        >
          <span className="text-sm font-semibold">{s.label}</span>
          {tall && <span className={cn('text-[11px]', value === s.value ? 'opacity-85' : 'text-muted-foreground')}>{s.hint}</span>}
        </button>
      ))}
    </div>
  );
}

function Field({ label, hint, id, error, children }: { label: string; hint?: string; id: string; error?: string | null; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold text-muted-foreground">
        {label}
        {hint ? <span className="font-normal"> · {hint}</span> : null}
      </label>
      {children}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </div>
  );
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** 'Full groom · Medium' for one pet; '2 bath & brush, 1 full groom' for several. */
function summaryLabel(lines: { service: Service | null; size: Size }[]): string {
  if (lines.length === 1) return lines[0].service ? `${lines[0].service.name} · ${sizeLabel(lines[0].size)}` : '';
  const counts = new Map<string, number>();
  for (const l of lines) if (l.service) counts.set(l.service.name, (counts.get(l.service.name) ?? 0) + 1);
  return [...counts.entries()].map(([n, c]) => `${c} ${n.toLowerCase()}`).join(', ');
}

function Summary({ label, price, when, minutes, total }: { label: string; price: number; when: string | null; minutes: number; total?: boolean }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border px-4 py-3 text-sm">
      <div className="flex justify-between gap-3">
        <span>{label}</span>
        <b className="font-display tabular-nums">${price}</b>
      </div>
      <div className="flex justify-between gap-3 text-muted-foreground">
        <span>{when ?? 'Takes about'}</span>
        <span>{formatDuration(minutes)}</span>
      </div>
      {total && (
        <div className="flex justify-between gap-3 border-t pt-2 text-base">
          <span>Pay at pickup</span>
          <b className="font-display tabular-nums">${price}</b>
        </div>
      )}
    </div>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A month at a time, the way desktop booking sites do it. Days outside the
 * booking window are greyed out; open days show how many times are free.
 */
function MonthCalendar({
  days,
  selected,
  freeCount,
  onPick,
}: {
  days: DayAvailability[];
  selected: string | null;
  freeCount: (d: DayAvailability) => number;
  onPick: (date: string) => void;
}) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const months = useMemo(() => Array.from(new Set(days.map((d) => d.date.slice(0, 7)))), [days]);
  const [month, setMonth] = useState(() => (selected ? selected.slice(0, 7) : months[0]));
  const index = months.indexOf(month);
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const firstWeekday = new Date(`${first}T12:00:00Z`).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(addDays(first, d - 1));
  while (cells.length % 7) cells.push(null);

  return (
    <div className="flex flex-col gap-2 rounded-2xl border p-4">
      <div className="flex items-center justify-between">
        <button type="button" className="rounded-lg border p-1.5 disabled:opacity-30" disabled={index <= 0} onClick={() => setMonth(months[index - 1])} aria-label="Previous month">
          <ChevronLeft className="size-4" />
        </button>
        <div className="font-display text-base font-bold">
          {MONTHS[m - 1]} {y}
        </div>
        <button type="button" className="rounded-lg border p-1.5 disabled:opacity-30" disabled={index >= months.length - 1} onClick={() => setMonth(months[index + 1])} aria-label="Next month">
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => (
          <div key={w} className="py-1">{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, i) => {
          if (!date) return <div key={`empty-${i}`} />;
          const d = byDate.get(date);
          const n = d ? freeCount(d) : 0;
          const open = !!d && !d.closed && n > 0;
          const isSelected = date === selected;
          return (
            <button
              key={date}
              type="button"
              disabled={!open}
              aria-pressed={isSelected}
              onClick={() => onPick(date)}
              title={!d ? 'Not open for online booking' : d.closed ? 'Closed' : n ? `${n} free times` : 'Full'}
              className={cn(
                'flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] leading-none',
                isSelected ? 'border-primary bg-primary text-primary-foreground' : open ? 'bg-card hover:border-primary' : 'border-transparent text-muted-foreground/60',
              )}
            >
              <span className="font-display text-base font-bold">{dayOfMonth(date)}</span>
              <span className={cn('text-[10px]', isSelected ? 'opacity-85' : 'text-muted-foreground')}>{!d ? '' : d.closed ? 'closed' : n ? `${n} free` : 'full'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
