'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isISODate, todayISO } from '@/lib/dates';
import { SIZES, serviceById, type Size } from '@/features/booking/rules';
import { isFree } from '@/features/booking/slots';
import { dayFor, getSettings, listOverrides } from '@/features/settings/queries';
import {
  createAppointment,
  createClient,
  createPayment,
  createPet,
  deleteClient as removeClient,
  deletePet as removePet,
  deletePayment as removePayment,
  getAppointment,
  getPet,
  removePetPhoto,
  savePetPhoto,
  setVisitPetDone as setVisitPetDoneInStore,
  listAppointments,
  updateAppointment,
  updateClient,
  updatePet,
} from '@/features/booking/store';
import { getBookingContext } from './queries';

export type Result = { ok: true } | { ok: false; error: string };

function refresh() {
  revalidatePath('/', 'layout');
}

const statusSchema = z.enum(['confirmed', 'arrived', 'done', 'no_show']);

/** Confirm a request, mark the pet arrived, the job done, or the client a no-show. */
export async function setStatus(id: string, status: z.infer<typeof statusSchema>): Promise<Result> {
  if (!statusSchema.safeParse(status).success) return { ok: false, error: 'Unknown status' };
  const a = await getAppointment(id);
  if (!a) return { ok: false, error: 'Appointment not found' };
  if (a.status === 'cancelled') return { ok: false, error: 'This appointment was cancelled' };
  await updateAppointment(id, { status });
  refresh();
  return { ok: true };
}

export async function cancelAppointment(id: string): Promise<Result> {
  const a = await getAppointment(id);
  if (!a) return { ok: false, error: 'Appointment not found' };
  if (a.status === 'done') return { ok: false, error: 'A finished job cannot be cancelled' };
  await updateAppointment(id, { status: 'cancelled' });
  refresh();
  return { ok: true };
}

const paymentSchema = z.object({
  appointmentId: z.string(),
  amount: z.coerce.number().positive('Enter an amount above $0').max(10_000),
  method: z.enum(['cash', 'card', 'transfer']).optional(),
  paidOn: z.string().refine(isISODate).optional(),
});

export async function recordPayment(input: z.input<typeof paymentSchema>): Promise<Result> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the amount' };
  const a = await getAppointment(parsed.data.appointmentId);
  if (!a) return { ok: false, error: 'Appointment not found' };
  if (a.status === 'cancelled') return { ok: false, error: 'This appointment was cancelled' };
  await createPayment({ appointmentId: a.id, amount: Math.round(parsed.data.amount * 100) / 100, paidOn: parsed.data.paidOn ?? todayISO(), method: parsed.data.method ?? null });
  refresh();
  return { ok: true };
}

export async function deletePayment(id: string): Promise<Result> {
  if (!(await removePayment(id))) return { ok: false, error: 'That payment was already removed' };
  refresh();
  return { ok: true };
}

const visitPetSchema = z.object({
  petId: z.string().optional(),
  newPet: z.object({ name: z.string().trim().min(1, "Enter the pet's name").max(60), breed: z.string().trim().max(60).optional() }).optional(),
  size: z.enum(SIZES.map((s) => s.value) as [string, ...string[]]),
  serviceId: z.string(),
  /** The owner may change the price for this pet. */
  price: z.coerce.number().min(0).optional(),
});

const bookSchema = z.object({
  clientId: z.string().optional(),
  newClient: z.object({ name: z.string().trim().min(2, "Enter the client's name").max(80), phone: z.string().trim().max(30).optional() }).optional(),
  pets: z.array(visitPetSchema).min(1, 'Add a pet').max(6, 'Up to six pets in one visit'),
  date: z.string().refine(isISODate, 'Pick a day'),
  start: z.coerce.number().int().min(0).max(24 * 60),
  notes: z.string().trim().max(500).optional(),
});

export type OwnerBookInput = z.input<typeof bookSchema>;

/** The owner books for a walk-in or a phone call: one or more pets in one visit. Any free time today or later, confirmed straight away. */
export async function ownerBook(input: OwnerBookInput): Promise<Result & { id?: string }> {
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the form' };
  const d = parsed.data;
  const context = await getBookingContext();
  if (!d.clientId && !d.newClient) return { ok: false, error: 'Pick a client or type a new name' };
  if (d.date < todayISO()) return { ok: false, error: 'That day has passed' };
  const lines = d.pets.map((p) => ({ ...p, service: serviceById(context.services, p.serviceId) }));
  if (lines.some((l) => !l.service)) return { ok: false, error: 'Pick a service for every pet' };
  if (lines.some((l) => !l.petId && !l.newPet)) return { ok: false, error: 'Pick a pet or type its name' };
  const minutes = lines.reduce((s, l) => s + l.service!.minutes[l.size as Size], 0);

  const day = context.days.find((x) => x.date === d.date);
  if (!day) return { ok: false, error: 'Pick a day in the next 60 days' };
  if (!isFree(day, d.start, minutes, context.rules)) {
    return { ok: false, error: 'That time is taken, or the visit would run past closing' };
  }

  const clientId = d.clientId ?? (await createClient({ name: d.newClient!.name, phone: d.newClient!.phone || null })).id;
  const pets = [];
  for (const l of lines) {
    const size = l.size as Size;
    const petId = l.petId ?? (await createPet({ clientId, name: l.newPet!.name, breed: l.newPet!.breed || null, size, notes: null })).id;
    if (l.petId) await updatePet(l.petId, { size });
    pets.push({ petId, serviceId: l.service!.id, size, minutes: l.service!.minutes[size], price: l.price ?? l.service!.price[size] });
  }

  const a = await createAppointment({ date: d.date, start: d.start, clientId, pets, notes: d.notes || null, status: 'confirmed', source: 'owner' });
  refresh();
  return { ok: true, id: a.id };
}

/** Ticks one pet in a visit as finished, or unticks it. */
export async function setPetDone(visitPetId: string, done: boolean): Promise<Result> {
  await setVisitPetDoneInStore(visitPetId, done);
  refresh();
  return { ok: true };
}

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Saves a photo of a pet, sent as a form with one 'photo' file. The screen shrinks it before sending. */
export async function uploadPetPhoto(petId: string, form: FormData): Promise<Result> {
  const file = form.get('photo');
  if (!(file instanceof File)) return { ok: false, error: 'Pick a photo' };
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return { ok: false, error: 'Use a JPG, PNG or WebP photo' };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: 'That photo is over 5 MB' };
  if (!(await getPet(petId))) return { ok: false, error: 'Pet not found' };
  try {
    await savePetPhoto(petId, new Uint8Array(await file.arrayBuffer()), file.type);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'The photo did not save' };
  }
  refresh();
  return { ok: true };
}

export async function deletePetPhoto(petId: string): Promise<Result> {
  await removePetPhoto(petId);
  refresh();
  return { ok: true };
}

const moveSchema = z.object({ id: z.string(), date: z.string().refine(isISODate, 'Pick a day'), start: z.coerce.number().int().min(0).max(24 * 60) });

/** Move an appointment to another free time. */
export async function moveAppointment(input: z.input<typeof moveSchema>): Promise<Result> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the time' };
  const a = await getAppointment(parsed.data.id);
  if (!a) return { ok: false, error: 'Appointment not found' };
  const others = (await listAppointments(parsed.data.date, parsed.data.date)).filter((o) => o.id !== a.id && o.status !== 'cancelled' && o.status !== 'no_show');
  const [settings, overrides] = await Promise.all([getSettings(), listOverrides(parsed.data.date, parsed.data.date)]);
  const day = dayFor(parsed.data.date, settings, overrides, others.map((o) => [o.start, o.start + o.minutes] as [number, number]));
  if (!isFree(day, parsed.data.start, a.minutes, { step: settings.booking.slotStepMinutes, capacity: settings.booking.capacity })) {
    return { ok: false, error: 'That time is taken, or the job would run past closing' };
  }
  await updateAppointment(a.id, { date: parsed.data.date, start: parsed.data.start });
  refresh();
  return { ok: true };
}

const clientSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(2, 'Enter a name').max(80),
  phone: z.string().trim().max(30).nullable(),
  notes: z.string().trim().max(1000).nullable(),
});

const newClientSchema = clientSchema.omit({ id: true });

/** A client added by hand, before any booking. Pets are added from the client's card. */
export async function addClient(input: z.input<typeof newClientSchema>): Promise<Result & { id?: string }> {
  const parsed = newClientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the form' };
  const created = await createClient({ name: parsed.data.name, phone: parsed.data.phone || null, notes: parsed.data.notes || null });
  refresh();
  return { ok: true, id: created.id };
}

export async function saveClient(input: z.input<typeof clientSchema>): Promise<Result> {
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the form' };
  const { id, ...patch } = parsed.data;
  if (!(await updateClient(id, { ...patch, phone: patch.phone || null, notes: patch.notes || null }))) return { ok: false, error: 'Client not found' };
  refresh();
  return { ok: true };
}

const petSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1, "Enter the pet's name").max(60),
  breed: z.string().trim().max(60).nullable(),
  size: z.enum(SIZES.map((s) => s.value) as [string, ...string[]]),
  notes: z.string().trim().max(1000).nullable(),
});

export async function savePet(input: z.input<typeof petSchema>): Promise<Result> {
  const parsed = petSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the form' };
  const { id, ...patch } = parsed.data;
  if (!(await updatePet(id, { ...patch, size: patch.size as Size, breed: patch.breed || null, notes: patch.notes || null }))) return { ok: false, error: 'Pet not found' };
  refresh();
  return { ok: true };
}

/** Removes a client and their pets. Refused while they have an appointment on file, so history stays whole. */
export async function deleteClient(id: string): Promise<Result> {
  const r = await removeClient(id);
  if (r === 'has_appointments') return { ok: false, error: 'This client has appointments on file. Cancel or keep those; the client stays for the record.' };
  if (!r) return { ok: false, error: 'Client not found' };
  refresh();
  return { ok: true };
}

/** Removes a pet. Refused while it has an appointment on file. */
export async function deletePet(id: string): Promise<Result> {
  const r = await removePet(id);
  if (r === 'has_appointments') return { ok: false, error: 'This pet has appointments on file, so it stays for the record.' };
  if (!r) return { ok: false, error: 'Pet not found' };
  refresh();
  return { ok: true };
}
