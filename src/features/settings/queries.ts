import 'server-only';
import { supabaseServer } from '@/lib/supabase/server';
import type { Json } from '@/lib/database.types';
import type { DayAvailability } from '@/features/booking/slots';
import type { BookingSettings, BusinessSettings, DayOverride, ServiceSetting, Settings, WeekHours } from './types';

/** Used when a row is missing, so the app still runs on an empty settings table. */
const DEFAULTS: Settings = {
  business: { name: 'Bath & Boujie Pawlour', town: 'Freeport', phone: '', tagline: 'Only the finest for the furriest', payment: 'Pay at pickup, cash or card' },
  hours: { '0': null, '1': { opens: 540, closes: 1020 }, '2': { opens: 540, closes: 1020 }, '3': { opens: 540, closes: 1020 }, '4': { opens: 540, closes: 1020 }, '5': { opens: 540, closes: 1020 }, '6': { opens: 540, closes: 1020 } },
  booking: { aheadDays: 7, slotStepMinutes: 30, capacity: 1, autoConfirm: true },
  services: [],
};

export async function getSettings(): Promise<Settings> {
  const { data, error } = await supabaseServer().from('settings').select('key, value');
  if (error) throw error;
  const byKey = new Map(data.map((r) => [r.key, r.value]));
  return {
    business: { ...DEFAULTS.business, ...((byKey.get('business') as Partial<BusinessSettings> | undefined) ?? {}) },
    hours: { ...DEFAULTS.hours, ...((byKey.get('hours') as Partial<WeekHours> | undefined) ?? {}) },
    booking: { ...DEFAULTS.booking, ...((byKey.get('booking') as Partial<BookingSettings> | undefined) ?? {}) },
    services: ((byKey.get('services') as ServiceSetting[] | undefined) ?? DEFAULTS.services),
  };
}

export async function saveSetting(key: keyof Settings, value: Settings[keyof Settings]): Promise<void> {
  const { error } = await supabaseServer().from('settings').upsert({ key, value: value as unknown as Json, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function listOverrides(from: string, to: string): Promise<DayOverride[]> {
  const { data, error } = await supabaseServer().from('day_overrides').select('*').gte('date', from).lte('date', to).order('date');
  if (error) throw error;
  return data.map((r) => ({ date: r.date, closed: r.closed, opens: r.opens_minutes, closes: r.closes_minutes, note: r.note }));
}

export async function setOverride(o: DayOverride): Promise<void> {
  const { error } = await supabaseServer().from('day_overrides').upsert({ date: o.date, closed: o.closed, opens_minutes: o.opens, closes_minutes: o.closes, note: o.note });
  if (error) throw error;
}

export async function clearOverride(date: string): Promise<void> {
  const { error } = await supabaseServer().from('day_overrides').delete().eq('date', date);
  if (error) throw error;
}

/** The hours for one date: the override if there is one, else the weekday's hours. */
export function hoursFor(date: string, settings: Settings, overrides: DayOverride[]): { opens: number; closes: number } | null {
  const o = overrides.find((x) => x.date === date);
  const weekday = String(new Date(`${date}T12:00:00Z`).getUTCDay()) as keyof WeekHours;
  const weekly = settings.hours[weekday];
  if (o) {
    if (o.closed) return null;
    if (o.opens !== null && o.closes !== null) return { opens: o.opens, closes: o.closes };
  }
  return weekly;
}

/** A day on the calendar with its hours and what is already booked. */
export function dayFor(date: string, settings: Settings, overrides: DayOverride[], busy: [number, number][]): DayAvailability {
  const h = hoursFor(date, settings, overrides);
  return { date, closed: !h, opens: h?.opens ?? 0, closes: h?.closes ?? 0, busy };
}
