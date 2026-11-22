'use server';

import { z } from 'zod';
import { isISODate } from '@/lib/dates';
import { getAvailability } from './queries';
import { SIZES, serviceById, type Size } from './rules';
import { isFree } from './slots';
import { createAppointment, createClient, createPet, findClientByPhone, listPets, type NewVisitPet } from './store';

const petSchema = z.object({
  name: z.string().trim().min(1, "Enter your pet's name").max(60),
  breed: z.string().trim().max(60).optional(),
  size: z.enum(SIZES.map((s) => s.value) as [string, ...string[]]),
  serviceId: z.string(),
});

const schema = z.object({
  pets: z.array(petSchema).min(1, 'Add a pet').max(6, 'Up to six pets in one visit'),
  date: z.string().refine(isISODate, 'Pick a day'),
  start: z.coerce.number().int().min(0).max(24 * 60),
  name: z.string().trim().min(2, 'Enter your name').max(80),
  phone: z.string().trim().min(7, 'Enter a number we can reach you on').max(30),
  notes: z.string().trim().max(500).optional(),
});

export type BookingInput = z.input<typeof schema>;

export type BookingResult =
  | { ok: true; code: string; confirmed: boolean }
  | { ok: false; error: string; /** The time went while they were typing: send them back to pick another. */ slotGone?: boolean };

/**
 * A client books from the public page: one or more pets, each with a
 * service, in one visit. The slot is checked again here with the combined
 * duration, in case someone else took it meanwhile. A returning client is
 * matched by phone number so their pets' records carry over.
 */
export async function requestBooking(input: BookingInput): Promise<BookingResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the form' };
  const d = parsed.data;
  if (d.phone.replace(/\D/g, '').length < 7) return { ok: false, error: 'Enter a number we can reach you on' };
  const availability = await getAvailability();

  const lines = d.pets.map((p) => ({ ...p, service: serviceById(availability.services, p.serviceId) }));
  if (lines.some((l) => !l.service)) return { ok: false, error: 'Pick a service for every pet' };
  const minutes = lines.reduce((s, l) => s + l.service!.minutes[l.size as Size], 0);

  const day = availability.days.find((x) => x.date === d.date);
  if (!day) return { ok: false, error: 'That day is not open for online booking', slotGone: true };
  if (!isFree(day, d.start, minutes, availability.rules)) {
    return { ok: false, error: 'That time was just taken. Pick another one.', slotGone: true };
  }

  const client = (await findClientByPhone(d.phone)) ?? (await createClient({ name: d.name, phone: d.phone }));
  const existing = await listPets(client.id);
  const pets: NewVisitPet[] = [];
  for (const l of lines) {
    const size = l.size as Size;
    const pet = existing.find((p) => p.name.toLowerCase() === l.name.toLowerCase()) ?? (await createPet({ clientId: client.id, name: l.name, breed: l.breed || null, size, notes: null }));
    if (!existing.includes(pet)) existing.push(pet);
    pets.push({ petId: pet.id, serviceId: l.service!.id, size, minutes: l.service!.minutes[size], price: l.service!.price[size] });
  }

  const confirmed = availability.settings.booking.autoConfirm;
  const appointment = await createAppointment({
    date: d.date,
    start: d.start,
    clientId: client.id,
    pets,
    notes: d.notes || null,
    status: confirmed ? 'confirmed' : 'new',
    source: 'online',
  });
  return { ok: true, code: appointment.code, confirmed };
}
