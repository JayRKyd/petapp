'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isISODate } from '@/lib/dates';
import { clearOverride, saveSetting, setOverride } from './queries';

export type Result = { ok: true } | { ok: false; error: string };

const minutes = z.coerce.number().int().min(0).max(1439);
const sizePrices = z.object({ small: z.coerce.number().min(0), medium: z.coerce.number().min(0), large: z.coerce.number().min(0) });
const sizeMinutes = z.object({ small: z.coerce.number().int().min(5).max(600), medium: z.coerce.number().int().min(5).max(600), large: z.coerce.number().int().min(5).max(600) });

const businessSchema = z.object({
  name: z.string().trim().min(2, 'Enter the business name').max(80),
  town: z.string().trim().max(60),
  phone: z.string().trim().max(30),
  tagline: z.string().trim().max(80),
  payment: z.string().trim().max(120),
});
const hoursSchema = z.record(z.enum(['0', '1', '2', '3', '4', '5', '6']), z.object({ opens: minutes, closes: minutes }).nullable());
const bookingSchema = z.object({
  aheadDays: z.coerce.number().int().min(1, 'At least one day').max(90, 'At most 90 days'),
  slotStepMinutes: z.coerce.number().int().refine((n) => [15, 30, 60].includes(n), 'Pick 15, 30 or 60'),
  capacity: z.coerce.number().int().min(1).max(5),
  autoConfirm: z.boolean(),
});
const servicesSchema = z
  .array(
    z.object({
      id: z.string().trim().min(1).max(40),
      name: z.string().trim().min(1, 'Every service needs a name').max(60),
      description: z.string().trim().max(500),
      price: sizePrices,
      minutes: sizeMinutes,
    }),
  )
  .min(1, 'Keep at least one service');
const overrideSchema = z.object({
  date: z.string().refine(isISODate, 'Pick a day'),
  closed: z.boolean(),
  opens: minutes.nullable(),
  closes: minutes.nullable(),
  note: z.string().trim().max(120).nullable(),
});

function refresh() {
  revalidatePath('/', 'layout');
}

function fail(e: z.ZodError): Result {
  return { ok: false, error: e.issues[0]?.message ?? 'Check the form' };
}

export async function saveBusiness(input: z.input<typeof businessSchema>): Promise<Result> {
  const p = businessSchema.safeParse(input);
  if (!p.success) return fail(p.error);
  await saveSetting('business', p.data);
  refresh();
  return { ok: true };
}

export async function saveHours(input: z.input<typeof hoursSchema>): Promise<Result> {
  const p = hoursSchema.safeParse(input);
  if (!p.success) return fail(p.error);
  for (const [day, h] of Object.entries(p.data)) {
    if (h && h.closes <= h.opens) return { ok: false, error: `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][Number(day)]}: closing must be after opening` };
  }
  if (!Object.values(p.data).some(Boolean)) return { ok: false, error: 'Open on at least one day' };
  await saveSetting('hours', p.data as Parameters<typeof saveSetting>[1]);
  refresh();
  return { ok: true };
}

export async function saveBooking(input: z.input<typeof bookingSchema>): Promise<Result> {
  const p = bookingSchema.safeParse(input);
  if (!p.success) return fail(p.error);
  await saveSetting('booking', p.data);
  refresh();
  return { ok: true };
}

export async function saveServices(input: z.input<typeof servicesSchema>): Promise<Result> {
  const p = servicesSchema.safeParse(input);
  if (!p.success) return fail(p.error);
  const ids = new Set<string>();
  for (const s of p.data) {
    if (ids.has(s.id)) return { ok: false, error: 'Two services have the same id' };
    ids.add(s.id);
  }
  await saveSetting('services', p.data);
  refresh();
  return { ok: true };
}

/** Close a day, open it with different hours, or put it back to the weekly hours (closed=false, no hours). */
export async function saveDayOverride(input: z.input<typeof overrideSchema>): Promise<Result> {
  const p = overrideSchema.safeParse(input);
  if (!p.success) return fail(p.error);
  const o = p.data;
  if (!o.closed && (o.opens === null || o.closes === null)) {
    await clearOverride(o.date);
  } else {
    if (!o.closed && o.closes! <= o.opens!) return { ok: false, error: 'Closing must be after opening' };
    await setOverride(o);
  }
  refresh();
  return { ok: true };
}
