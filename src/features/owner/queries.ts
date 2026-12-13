import 'server-only';
import { addDays, todayISO, type ISODate } from '@/lib/dates';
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
}

export interface DayData {
  today: ISODate;
  date: ISODate;
  visits: Visit[];
  /** Online bookings not yet looked at, whatever day they are for. */
  requests: Visit[];
  counts: { booked: number; done: number; owed: number; takings: number };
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
  pets: (Pet & { photoUrl: string | null })[];
  visits: number;
  last: ISODate | null;
  next: ISODate | null;
  spent: number;
  owed: number;
  history: Visit[];
}

export interface MoneyData {
  today: ISODate;
  takings: { today: number; week: number; month: number };
  jobs: { today: number; week: number; month: number };
  owed: number;
  outstanding: Visit[];
  /** Last 8 weeks, oldest first: takings from jobs done that week. */
  weeks: { weekStart: ISODate; takings: number; jobs: number }[];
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
    };
  });
}

export async function getDay(date?: ISODate): Promise<DayData> {
  const today = todayISO();
  const d = date ?? today;
  const all = await build(await listAllAppointments());
  const visits = all.filter((v) => v.date === d && v.status !== 'cancelled').sort((a, b) => a.start - b.start);
  const requests = all.filter((v) => v.status === 'new' && v.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const done = visits.filter((v) => v.status === 'done');
  return {
    today,
    date: d,
    visits,
    requests,
    counts: {
      booked: visits.filter((v) => v.status !== 'no_show').length,
      done: done.length,
      takings: round(done.reduce((s, v) => s + v.paid, 0)),
      owed: round(done.reduce((s, v) => s + v.owed, 0)),
    },
  };
}

/** The Monday on or before the date. */
export function weekStartOf(date: ISODate): ISODate {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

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
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      notes: c.notes,
      pets: pets.filter((p) => p.clientId === c.id).map((p) => ({ ...p, photoUrl: petPhotoUrl(p.photoPath) })),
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

export async function getMoney(): Promise<MoneyData> {
  const today = todayISO();
  const visits = await build(await listAllAppointments());
  const done = visits.filter((v) => v.status === 'done');
  const weekStart = weekStartOf(today);
  const monthStart = today.slice(0, 8) + '01';
  const sum = (list: Visit[]) => round(list.reduce((s, v) => s + v.paid, 0));
  const todayJobs = done.filter((v) => v.date === today);
  const weekJobs = done.filter((v) => v.date >= weekStart);
  const monthJobs = done.filter((v) => v.date >= monthStart);
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const ws = addDays(weekStart, -7 * i);
    const we = addDays(ws, 6);
    const jobs = done.filter((v) => v.date >= ws && v.date <= we);
    weeks.push({ weekStart: ws, takings: sum(jobs), jobs: jobs.length });
  }
  return {
    today,
    takings: { today: sum(todayJobs), week: sum(weekJobs), month: sum(monthJobs) },
    jobs: { today: todayJobs.length, week: weekJobs.length, month: monthJobs.length },
    owed: round(done.reduce((s, v) => s + v.owed, 0)),
    outstanding: done.filter((v) => v.owed > 0).sort((a, b) => a.date.localeCompare(b.date)),
    weeks,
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
