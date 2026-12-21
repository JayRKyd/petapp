import 'server-only';
import { addDays, addMonths, todayISO, weekStartOf, type ISODate } from '@/lib/dates';
import { serviceById, type Service, type Size } from '@/features/booking/rules';
import type { DayAvailability, SlotRules } from '@/features/booking/slots';
import { dayFor, getSettings, listOverrides } from '@/features/settings/queries';
import type { DayOverride, Settings } from '@/features/settings/types';
import {
  petPhotoUrl,
  listAllAppointments,
  listAppointments,
  listClients,
  listPayments,
  listPets,
  type Appointment,
  type AppointmentStatus,
  type Client,
  type Pet,
} from '@/features/booking/store';

/** An appointment with everything the owner's screens show about it. */
export interface Visit {
  id: string;
  code: string;
  date: ISODate;
  start: number;
  end: number;
  minutes: number;
  service: string;
  size: Size;
  price: number;
  paid: number;
  /** Still to collect. Only once the job is done; before that nothing is owed yet. */
  owed: number;
  /** Price minus what has been paid, whatever the status. */
  balance: number;
  payments: { id: string; amount: number; paidOn: ISODate; method: string | null }[];
  client: { id: string; name: string; phone: string | null };
  /** The first pet; `pets` has all of them. */
  pet: { id: string; name: string; breed: string | null; notes: string | null; photoUrl: string | null };
  pets: { id: string; petId: string; name: string; service: string; size: Size; minutes: number; price: number; photoUrl: string | null; notes: string | null; done: boolean }[];
  /** 'Milo', or 'Dice, Bella and Simba'. */
  petNames: string;
  /** 'Full groom', or '2 bath & brush, 1 full groom'. */
  summary: string;
  notes: string | null;
  status: AppointmentStatus;
  source: 'online' | 'owner';
  createdAt: string;
}

export interface DayData {
  today: ISODate;
  date: ISODate;
  /** Opening and closing that day, or null when closed. */
  hours: { opens: number; closes: number } | null;
  visits: Visit[];
  /** Online bookings not yet looked at, whatever day they are for. */
  requests: Visit[];
  /** The day after, for the box at the side. */
  tomorrow: { date: ISODate; closed: boolean; visits: Visit[] };
  counts: { booked: number; done: number; owed: number; owing: number; takings: number };
}

export interface WeekData {
  today: ISODate;
  /** The Monday. */
  weekStart: ISODate;
  days: { date: ISODate; closed: boolean; opens: number; closes: number; override: DayOverride | null; visits: Visit[] }[];
  /** Earliest opening and latest closing across the week, for the grid. */
  opens: number;
  closes: number;
}

export interface ClientRow {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  createdAt: string;
  pets: (Pet & { photoUrl: string | null; usual: string | null })[];
  visits: number;
  last: ISODate | null;
  next: ISODate | null;
  spent: number;
  owed: number;
  history: Visit[];
}

export interface MoneyData {
  today: ISODate;
  /** 'YYYY-MM' being shown. */
  month: string;
  /** Takings from jobs done in the month, and how many. */
  takings: number;
  jobs: number;
  /** Visits booked from today on, whatever month: price and count. */
  ahead: { amount: number; count: number };
  /** Still to collect on finished jobs, all time. */
  owed: number;
  outstanding: Visit[];
  /** Twelve months ending with the shown month, oldest first. */
  months: { month: string; takings: number; jobs: number }[];
  byService: { name: string; jobs: number; taken: number }[];
  /** Newest first. */
  payments: { id: string; visitId: string; amount: number; paidOn: ISODate; method: string | null; clientName: string; petNames: string }[];
  /** The month of the first visit on record, so empty months read as "no records" rather than zero. */
  firstMonth: string | null;
}

export interface BookingContext {
  today: ISODate;
  clients: (Client & { pets: (Pet & { photoUrl: string | null })[] })[];
  /** Today onwards, for the owner; further ahead than clients can book. */
  days: DayAvailability[];
  rules: SlotRules;
  services: Service[];
  settings: Settings;
}

const round = (n: number) => Math.round(n * 100) / 100;

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'Pet';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** 'Full groom' for one; '2 bath & brush, 1 full groom' for several. */
function summarise(services: string[]): string {
  if (services.length <= 1) return services[0] ?? '';
  const counts = new Map<string, number>();
  for (const s of services) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()].map(([s, n]) => `${n} ${s.toLowerCase()}`).join(', ');
}

async function build(appointments: Appointment[]): Promise<Visit[]> {
  const [clients, pets, payments, settings] = await Promise.all([listClients(), listPets(), listPayments(), getSettings()]);
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const petById = new Map(pets.map((p) => [p.id, p]));
  return appointments.map((a) => {
    const client = clientById.get(a.clientId);
    const pet = petById.get(a.petId);
    const pays = payments.filter((p) => p.appointmentId === a.id).sort((x, y) => x.paidOn.localeCompare(y.paidOn));
    const paid = round(pays.reduce((s, p) => s + p.amount, 0));
    const balance = Math.max(0, round(a.price - paid));
    const visitPets = a.pets.map((vp) => {
      const p = petById.get(vp.petId);
      return { id: vp.id, petId: vp.petId, name: p?.name ?? 'Pet', service: serviceById(settings.services, vp.serviceId)?.name ?? vp.serviceId, size: vp.size, minutes: vp.minutes, price: vp.price, photoUrl: petPhotoUrl(p?.photoPath ?? null), notes: p?.notes ?? null, done: !!vp.doneAt };
    });
    return {
      id: a.id,
      code: a.code,
      date: a.date,
      start: a.start,
      end: a.start + a.minutes,
      minutes: a.minutes,
      service: serviceById(settings.services, a.serviceId)?.name ?? a.serviceId,
      size: a.size,
      price: a.price,
      paid,
      owed: a.status === 'done' ? balance : 0,
      balance,
      payments: pays.map((p) => ({ id: p.id, amount: p.amount, paidOn: p.paidOn, method: p.method })),
      client: { id: a.clientId, name: client?.name ?? 'Unknown client', phone: client?.phone ?? null },
      pet: { id: a.petId, name: pet?.name ?? 'Pet', breed: pet?.breed ?? null, notes: pet?.notes ?? null, photoUrl: petPhotoUrl(pet?.photoPath ?? null) },
      pets: visitPets,
      petNames: joinNames(visitPets.map((p) => p.name)),
      summary: summarise(visitPets.map((p) => p.service)),
      notes: a.notes,
      status: a.status,
      source: a.source,
      createdAt: a.createdAt,
    };
  });
}

export async function getDay(date?: ISODate): Promise<DayData> {
  const today = todayISO();
  const d = date ?? today;
  const next = addDays(d, 1);
  const [all, settings, overrides] = await Promise.all([build(await listAllAppointments()), getSettings(), listOverrides(d, next)]);
  const visits = all.filter((v) => v.date === d && v.status !== 'cancelled').sort((a, b) => a.start - b.start);
  const requests = all.filter((v) => v.status === 'new' && v.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const done = visits.filter((v) => v.status === 'done');
  const day = dayFor(d, settings, overrides, []);
  const tomorrow = dayFor(next, settings, overrides, []);
  return {
    today,
    date: d,
    hours: day.closed ? null : { opens: day.opens, closes: day.closes },
    visits,
    requests,
    tomorrow: { date: next, closed: tomorrow.closed, visits: all.filter((v) => v.date === next && v.status !== 'cancelled').sort((a, b) => a.start - b.start) },
    counts: {
      booked: visits.filter((v) => v.status !== 'no_show').length,
      done: done.length,
      takings: round(done.reduce((s, v) => s + v.paid, 0)),
      owed: round(done.reduce((s, v) => s + v.owed, 0)),
      owing: new Set(done.filter((v) => v.owed > 0).map((v) => v.client.id)).size,
    },
  };
}

export { weekStartOf, addMonths };

export async function getWeek(weekStart?: ISODate): Promise<WeekData> {
  const today = todayISO();
  const start = weekStart ?? weekStartOf(today);
  const end = addDays(start, 6);
  const [visitsAll, settings, overrides] = await Promise.all([build(await listAppointments(start, end)), getSettings(), listOverrides(start, end)]);
  const visits = visitsAll.filter((v) => v.status !== 'cancelled');
  const days = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const day = dayFor(d, settings, overrides, []);
    days.push({ date: d, closed: day.closed, opens: day.opens, closes: day.closes, override: overrides.find((o) => o.date === d) ?? null, visits: visits.filter((v) => v.date === d) });
  }
  const open = days.filter((d) => !d.closed);
  // The grid spans the week's widest hours, rounded to whole hours, and always
  // shows any visit that falls outside them. A week with no open days shows 9 to 5.
  const starts = [...open.map((d) => d.opens), ...visits.map((v) => v.start)];
  const ends = [...open.map((d) => d.closes), ...visits.map((v) => v.end)];
  const opens = starts.length ? Math.floor(Math.min(...starts) / 60) * 60 : 9 * 60;
  const closes = ends.length ? Math.max(Math.ceil(Math.max(...ends) / 60) * 60, opens + 60) : 17 * 60;
  return { today, weekStart: start, days, opens, closes };
}

export async function getClients(): Promise<{ today: ISODate; clients: ClientRow[] }> {
  const today = todayISO();
  const [clients, pets, visits] = await Promise.all([listClients(), listPets(), build(await listAllAppointments())]);
  const rows: ClientRow[] = clients.map((c) => {
    const history = visits.filter((v) => v.client.id === c.id && v.status !== 'cancelled').sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start);
    const done = history.filter((v) => v.status === 'done');
    const upcoming = history.filter((v) => v.date >= today && v.status !== 'done' && v.status !== 'no_show');
    // The service a pet has had most often, for "Full groom usually".
    const usualFor = (petId: string): string | null => {
      const counts = new Map<string, number>();
      for (const v of done) for (const p of v.pets) if (p.petId === petId) counts.set(p.service, (counts.get(p.service) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    };
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      notes: c.notes,
      createdAt: c.createdAt,
      pets: pets.filter((p) => p.clientId === c.id).map((p) => ({ ...p, photoUrl: petPhotoUrl(p.photoPath), usual: usualFor(p.id) })),
      visits: done.length,
      last: done[0]?.date ?? null,
      next: upcoming.length ? upcoming[upcoming.length - 1].date : null,
      spent: round(done.reduce((s, v) => s + v.paid, 0)),
      owed: round(done.reduce((s, v) => s + v.owed, 0)),
      history,
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return { today, clients: rows };
}

export async function getMoney(month?: string): Promise<MoneyData> {
  const today = todayISO();
  const shown = month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7);
  const visits = await build(await listAllAppointments());
  const done = visits.filter((v) => v.status === 'done');
  const sum = (list: Visit[]) => round(list.reduce((s, v) => s + v.paid, 0));
  const inMonth = (m: string) => done.filter((v) => v.date.slice(0, 7) === m);
  const monthJobs = inMonth(shown);

  const months = [];
  for (let i = 11; i >= 0; i--) {
    const m = addMonths(shown, -i);
    const jobs = inMonth(m);
    months.push({ month: m, takings: sum(jobs), jobs: jobs.length });
  }

  const byService = new Map<string, { jobs: number; taken: number }>();
  for (const v of monthJobs) {
    // Spread what was paid across the visit's pets by their share of the price.
    for (const p of v.pets) {
      const share = v.price > 0 ? v.paid * (p.price / v.price) : 0;
      const row = byService.get(p.service) ?? { jobs: 0, taken: 0 };
      row.jobs += 1;
      row.taken += share;
      byService.set(p.service, row);
    }
  }

  const aheadVisits = visits.filter((v) => v.date >= today && (v.status === 'confirmed' || v.status === 'new' || v.status === 'arrived'));
  const byVisit = new Map(visits.map((v) => [v.id, v]));
  const payments = visits
    .flatMap((v) => v.payments.map((p) => ({ ...p, visitId: v.id })))
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
    .slice(0, 8)
    .map((p) => {
      const v = byVisit.get(p.visitId)!;
      return { id: p.id, visitId: v.id, amount: p.amount, paidOn: p.paidOn, method: p.method, clientName: v.client.name, petNames: v.petNames };
    });
  const first = visits.map((v) => v.date).sort()[0] ?? null;

  return {
    today,
    month: shown,
    takings: sum(monthJobs),
    jobs: monthJobs.length,
    ahead: { amount: round(aheadVisits.reduce((s, v) => s + v.price, 0)), count: aheadVisits.length },
    owed: round(done.reduce((s, v) => s + v.owed, 0)),
    outstanding: done.filter((v) => v.owed > 0).sort((a, b) => a.date.localeCompare(b.date)),
    months,
    byService: [...byService.entries()].map(([name, r]) => ({ name, jobs: r.jobs, taken: round(r.taken) })).sort((a, b) => b.taken - a.taken),
    payments,
    firstMonth: first ? first.slice(0, 7) : null,
  };
}

/** What the owner's booking sheet needs: every client with their pets, and the calendar from today. */
export async function getBookingContext(): Promise<BookingContext> {
  const today = todayISO();
  const last = addDays(today, 60);
  const [clients, pets, booked, settings, overrides] = await Promise.all([listClients(), listPets(), listAppointments(today, last), getSettings(), listOverrides(today, last)]);
  const days: DayAvailability[] = [];
  for (let d = today; d <= last; d = addDays(d, 1)) {
    const busy = booked.filter((a) => a.date === d && a.status !== 'cancelled' && a.status !== 'no_show').map((a) => [a.start, a.start + a.minutes] as [number, number]);
    days.push(dayFor(d, settings, overrides, busy));
  }
  return {
    today,
    clients: clients.map((c) => ({ ...c, pets: pets.filter((p) => p.clientId === c.id).map((p) => ({ ...p, photoUrl: petPhotoUrl(p.photoPath) })) })).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
    days,
    rules: { step: settings.booking.slotStepMinutes, capacity: settings.booking.capacity },
    services: settings.services,
    settings,
  };
}
