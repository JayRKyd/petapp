import type { Size } from '@/features/booking/rules';

/**
 * What the owner changes herself on the Settings screen. Stored as rows in
 * the settings table, one per key, as JSON. Shared by the server and the
 * screens, so nothing database-specific here.
 */
export interface BusinessSettings {
  name: string;
  town: string;
  phone: string;
  /** Under the name on the public page, e.g. "Only the finest for the furriest". */
  tagline: string;
  /** Shown to clients when they book: how and when they pay. */
  payment: string;
}

/** Opening and closing as minutes after midnight; null means closed that weekday. 0 = Sunday. */
export type WeekHours = Record<'0' | '1' | '2' | '3' | '4' | '5' | '6', { opens: number; closes: number } | null>;

export interface BookingSettings {
  /** How many days ahead clients can book online. */
  aheadDays: number;
  /** Appointments can start every this many minutes. */
  slotStepMinutes: number;
  /** How many pets can be in at once. */
  capacity: number;
  /** Online bookings are confirmed straight away; otherwise they wait for the owner. */
  autoConfirm: boolean;
}

export interface ServiceSetting {
  id: string;
  name: string;
  description: string;
  price: Record<Size, number>;
  minutes: Record<Size, number>;
}

export interface DayOverride {
  date: string;
  closed: boolean;
  /** Different hours for just that day; null keeps the weekday's hours. */
  opens: number | null;
  closes: number | null;
  note: string | null;
}

export interface Settings {
  business: BusinessSettings;
  hours: WeekHours;
  booking: BookingSettings;
  services: ServiceSetting[];
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** 'Mon to Sat, 9 AM to 5 PM', or 'Mon, Wed, Fri, 9 AM to 5 PM' when the open days are not a run. */
export function hoursLine(hours: WeekHours): string {
  const open = ([1, 2, 3, 4, 5, 6, 0] as const).filter((d) => hours[String(d) as keyof WeekHours]);
  if (open.length === 0) return 'Closed';
  const short = (d: number) => WEEKDAYS[d].slice(0, 3);
  const consecutive = open.every((d, i) => i === 0 || d === (open[i - 1] + 1) % 7 || (open[i - 1] === 6 && d === 0));
  const days = open.length === 7 ? 'Every day' : consecutive && open.length > 2 ? `${short(open[0])} to ${short(open[open.length - 1])}` : open.map(short).join(', ');
  // The most common hours are the headline; days that differ are listed after it.
  const counts = new Map<string, number>();
  for (const d of open) {
    const h = hours[String(d) as keyof WeekHours]!;
    const k = `${h.opens}-${h.closes}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const [usualKey] = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
  const [uo, uc] = usualKey.split('-').map(Number);
  const odd = open
    .filter((d) => {
      const h = hours[String(d) as keyof WeekHours]!;
      return `${h.opens}-${h.closes}` !== usualKey;
    })
    .map((d) => {
      const h = hours[String(d) as keyof WeekHours]!;
      return `${short(d)} ${h.opens === uo ? 'to ' + fmtHour(h.closes) : fmtHour(h.opens) + ' to ' + fmtHour(h.closes)}`;
    });
  return `${days}, ${fmtHour(uo)} to ${fmtHour(uc)}${odd.length ? ' · ' + odd.join(', ') : ''}`;
}

export function fmtHour(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'PM' : 'AM'}`;
}
