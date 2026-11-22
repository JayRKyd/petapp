import 'server-only';
import { addDays, todayISO } from '@/lib/dates';
import { dayFor, getSettings, listOverrides } from '@/features/settings/queries';
import type { BusinessSettings, Settings } from '@/features/settings/types';
import { hoursLine } from '@/features/settings/types';
import { listAppointments } from './store';
import type { Service } from './rules';
import type { DayAvailability, SlotRules } from './slots';

export interface Availability {
  today: string;
  /** Tomorrow onwards, as far ahead as online booking allows. */
  days: DayAvailability[];
  rules: SlotRules;
  services: Service[];
  business: BusinessSettings & { hoursLine: string };
  settings: Settings;
}

/** Which minutes are already taken on each day a client can book, and what can be booked. No names or details leave the server. */
export async function getAvailability(): Promise<Availability> {
  const today = todayISO();
  const settings = await getSettings();
  const first = addDays(today, 1);
  const last = addDays(today, settings.booking.aheadDays);
  const [booked, overrides] = await Promise.all([listAppointments(first, last), listOverrides(first, last)]);

  const days: DayAvailability[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const busy = booked.filter((a) => a.date === d && a.status !== 'cancelled' && a.status !== 'no_show').map((a) => [a.start, a.start + a.minutes] as [number, number]);
    days.push(dayFor(d, settings, overrides, busy));
  }
  return {
    today,
    days,
    rules: { step: settings.booking.slotStepMinutes, capacity: settings.booking.capacity },
    services: settings.services,
    business: { ...settings.business, hoursLine: hoursLine(settings.hours) },
    settings,
  };
}
