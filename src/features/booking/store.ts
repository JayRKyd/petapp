import 'server-only';
import { supabaseServer } from '@/lib/supabase/server';
import type { Database } from '@/lib/database.types';
import type { Size } from './rules';

type PetUpdate = Database['public']['Tables']['pets']['Update'];
type AppointmentUpdate = Database['public']['Tables']['appointments']['Update'];

/**
 * The business's records, read and written through the server's database
 * connection. Every screen goes through the functions here; nothing else
 * touches the tables. A visit can hold several pets (appointment_pets), but
 * the screens still work with one pet per visit for now, so the functions
 * here read and write the first row of each visit. Multi-pet visits are the
 * next step.
 */
export interface Client {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  createdAt: string;
}

export interface Pet {
  id: string;
  clientId: string;
  name: string;
  breed: string | null;
  size: Size;
  notes: string | null;
  photoPath: string | null;
}

export type AppointmentStatus = 'new' | 'confirmed' | 'arrived' | 'done' | 'no_show' | 'cancelled';

/** One pet in a visit with its service. A visit with two baths and a groom has three. */
export interface VisitPet {
  id: string;
  petId: string;
  serviceId: string;
  size: Size;
  minutes: number;
  price: number;
  doneAt: string | null;
}

export interface Appointment {
  id: string;
  code: string;
  date: string;
  /** Minutes after midnight. */
  start: number;
  /** Total for the visit: the pets' minutes added up. */
  minutes: number;
  pets: VisitPet[];
  /** The first pet's service, size and id; price is the visit total. Kept for screens that show one line per visit. */
  serviceId: string;
  size: Size;
  price: number;
  clientId: string;
  petId: string;
  notes: string | null;
  /** 'new' is an online booking the owner has not looked at yet. */
  status: AppointmentStatus;
  source: 'online' | 'owner';
  createdAt: string;
}

export interface Payment {
  id: string;
  appointmentId: string;
  amount: number;
  paidOn: string;
  method: 'cash' | 'card' | 'transfer' | null;
}

const APPOINTMENT_COLUMNS = 'id, code, client_id, date, start_minutes, minutes, status, source, notes, created_at, appointment_pets(id, pet_id, service_id, size, minutes, price, done_at)';

type AppointmentRow = {
  id: string;
  code: string;
  client_id: string;
  date: string;
  start_minutes: number;
  minutes: number;
  status: string;
  source: string;
  notes: string | null;
  created_at: string;
  appointment_pets: { id: string; pet_id: string; service_id: string; size: string; minutes: number; price: number; done_at: string | null }[];
};

function toAppointment(r: AppointmentRow): Appointment {
  const first = r.appointment_pets[0];
  return {
    id: r.id,
    code: r.code,
    date: r.date,
    start: r.start_minutes,
    minutes: r.minutes,
    pets: r.appointment_pets.map((p) => ({ id: p.id, petId: p.pet_id, serviceId: p.service_id, size: p.size as Size, minutes: p.minutes, price: Number(p.price), doneAt: p.done_at })),
    serviceId: first?.service_id ?? '',
    size: (first?.size ?? 'medium') as Size,
    price: r.appointment_pets.reduce((s, p) => s + Number(p.price), 0),
    clientId: r.client_id,
    petId: first?.pet_id ?? '',
    notes: r.notes,
    status: r.status as AppointmentStatus,
    source: r.source as 'online' | 'owner',
    createdAt: r.created_at,
  };
}

const toClient = (r: { id: string; name: string; phone: string | null; notes: string | null; created_at: string }): Client => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  notes: r.notes,
  createdAt: r.created_at,
});

const toPet = (r: { id: string; client_id: string; name: string; breed: string | null; size: string; notes: string | null; photo_path: string | null }): Pet => ({
  id: r.id,
  clientId: r.client_id,
  name: r.name,
  breed: r.breed,
  size: r.size as Size,
  notes: r.notes,
  photoPath: r.photo_path,
});

const digits = (phone: string) => phone.replace(/\D/g, '');

export async function listClients(): Promise<Client[]> {
  const { data, error } = await supabaseServer().from('clients').select('*').order('name');
  if (error) throw error;
  return data.map(toClient);
}

export async function getClient(id: string): Promise<Client | null> {
  const { data } = await supabaseServer().from('clients').select('*').eq('id', id).maybeSingle();
  return data ? toClient(data) : null;
}

/** A returning client, matched on the last seven digits of the number they typed. */
export async function findClientByPhone(phone: string): Promise<Client | null> {
  const key = digits(phone);
  if (key.length < 7) return null;
  const { data, error } = await supabaseServer().from('clients').select('*').not('phone', 'is', null);
  if (error) throw error;
  const match = data.find((c) => c.phone && digits(c.phone).endsWith(key.slice(-7)));
  return match ? toClient(match) : null;
}

export async function createClient(input: { name: string; phone: string | null; notes?: string | null }): Promise<Client> {
  const { data, error } = await supabaseServer().from('clients').insert({ name: input.name, phone: input.phone, notes: input.notes ?? null }).select('*').single();
  if (error) throw error;
  return toClient(data);
}

export async function updateClient(id: string, patch: Partial<Omit<Client, 'id' | 'createdAt'>>): Promise<Client | null> {
  const { data, error } = await supabaseServer().from('clients').update(patch).eq('id', id).select('*').maybeSingle();
  if (error) throw error;
  return data ? toClient(data) : null;
}

export async function listPets(clientId?: string): Promise<Pet[]> {
  let q = supabaseServer().from('pets').select('*').order('name');
  if (clientId) q = q.eq('client_id', clientId);
  const { data, error } = await q;
  if (error) throw error;
  return data.map(toPet);
}

export async function getPet(id: string): Promise<Pet | null> {
  const { data } = await supabaseServer().from('pets').select('*').eq('id', id).maybeSingle();
  return data ? toPet(data) : null;
}

export async function createPet(input: Omit<Pet, 'id' | 'photoPath'>): Promise<Pet> {
  const { data, error } = await supabaseServer()
    .from('pets')
    .insert({ client_id: input.clientId, name: input.name, breed: input.breed, size: input.size, notes: input.notes })
    .select('*')
    .single();
  if (error) throw error;
  return toPet(data);
}

export async function updatePet(id: string, patch: Partial<Omit<Pet, 'id' | 'clientId'>>): Promise<Pet | null> {
  const row: PetUpdate = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.breed !== undefined) row.breed = patch.breed;
  if (patch.size !== undefined) row.size = patch.size;
  if (patch.notes !== undefined) row.notes = patch.notes;
  if (patch.photoPath !== undefined) row.photo_path = patch.photoPath;
  const { data, error } = await supabaseServer().from('pets').update(row).eq('id', id).select('*').maybeSingle();
  if (error) throw error;
  return data ? toPet(data) : null;
}

export async function listAppointments(from: string, to: string): Promise<Appointment[]> {
  const { data, error } = await supabaseServer()
    .from('appointments')
    .select(APPOINTMENT_COLUMNS)
    .gte('date', from)
    .lte('date', to)
    .order('date')
    .order('start_minutes');
  if (error) throw error;
  return (data as AppointmentRow[]).map(toAppointment);
}

export async function listAllAppointments(): Promise<Appointment[]> {
  const { data, error } = await supabaseServer().from('appointments').select(APPOINTMENT_COLUMNS).order('date').order('start_minutes');
  if (error) throw error;
  return (data as AppointmentRow[]).map(toAppointment);
}

export async function getAppointment(id: string): Promise<Appointment | null> {
  const { data } = await supabaseServer().from('appointments').select(APPOINTMENT_COLUMNS).eq('id', id).maybeSingle();
  return data ? toAppointment(data as AppointmentRow) : null;
}

export type NewVisitPet = Omit<VisitPet, 'id' | 'doneAt'>;
export interface NewAppointment {
  date: string;
  start: number;
  clientId: string;
  pets: NewVisitPet[];
  notes: string | null;
  status: AppointmentStatus;
  source: 'online' | 'owner';
}

export async function createAppointment(input: NewAppointment): Promise<Appointment> {
  const db = supabaseServer();
  if (!input.pets.length) throw new Error('A visit needs at least one pet');
  const minutes = input.pets.reduce((s, p) => s + p.minutes, 0);
  const { data: seq, error: seqError } = await db.rpc('next_appointment_code');
  if (seqError) throw seqError;
  const { data: created, error } = await db
    .from('appointments')
    .insert({
      code: `PS-${seq}`,
      client_id: input.clientId,
      date: input.date,
      start_minutes: input.start,
      minutes,
      status: input.status,
      source: input.source,
      notes: input.notes,
    })
    .select('id')
    .single();
  if (error) throw error;
  const { error: petError } = await db.from('appointment_pets').insert(
    input.pets.map((p) => ({ appointment_id: created.id, pet_id: p.petId, service_id: p.serviceId, size: p.size, minutes: p.minutes, price: p.price })),
  );
  if (petError) {
    await db.from('appointments').delete().eq('id', created.id);
    throw petError;
  }
  return (await getAppointment(created.id))!;
}

export async function updateAppointment(id: string, patch: Partial<Omit<Appointment, 'id' | 'code' | 'createdAt'>>): Promise<Appointment | null> {
  const row: AppointmentUpdate = { updated_at: new Date().toISOString() };
  if (patch.date !== undefined) row.date = patch.date;
  if (patch.start !== undefined) row.start_minutes = patch.start;
  if (patch.minutes !== undefined) row.minutes = patch.minutes;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.notes !== undefined) row.notes = patch.notes;
  const { error } = await supabaseServer().from('appointments').update(row).eq('id', id);
  if (error) throw error;
  return getAppointment(id);
}

export async function listPayments(): Promise<Payment[]> {
  const { data, error } = await supabaseServer().from('payments').select('*').order('paid_on').order('created_at');
  if (error) throw error;
  return data.map((p) => ({ id: p.id, appointmentId: p.appointment_id, amount: Number(p.amount), paidOn: p.paid_on, method: p.method as Payment['method'] }));
}

export async function createPayment(input: Omit<Payment, 'id'>): Promise<Payment> {
  const { data, error } = await supabaseServer()
    .from('payments')
    .insert({ appointment_id: input.appointmentId, amount: input.amount, paid_on: input.paidOn, method: input.method })
    .select('*')
    .single();
  if (error) throw error;
  return { id: data.id, appointmentId: data.appointment_id, amount: Number(data.amount), paidOn: data.paid_on, method: data.method as Payment['method'] };
}

export async function deletePayment(id: string): Promise<boolean> {
  const { count, error } = await supabaseServer().from('payments').delete({ count: 'exact' }).eq('id', id);
  if (error) throw error;
  return !!count;
}

/** True when removed; 'has_appointments' when the record is referenced and must stay. */
export async function deleteClient(id: string): Promise<boolean | 'has_appointments'> {
  const db = supabaseServer();
  const { count } = await db.from('appointments').select('*', { count: 'exact', head: true }).eq('client_id', id);
  if (count) return 'has_appointments';
  const { count: removed, error } = await db.from('clients').delete({ count: 'exact' }).eq('id', id);
  if (error) throw error;
  return !!removed;
}

export async function deletePet(id: string): Promise<boolean | 'has_appointments'> {
  const db = supabaseServer();
  const { count } = await db.from('appointment_pets').select('*', { count: 'exact', head: true }).eq('pet_id', id);
  if (count) return 'has_appointments';
  const { count: removed, error } = await db.from('pets').delete({ count: 'exact' }).eq('id', id);
  if (error) throw error;
  return !!removed;
}

/** Marks one pet in a visit finished (or not). */
export async function setVisitPetDone(id: string, done: boolean): Promise<void> {
  const { error } = await supabaseServer().from('appointment_pets').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id);
  if (error) throw error;
}

/** Uploads a pet's photo and records its path. Replaces any photo the pet had. */
export async function savePetPhoto(petId: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const db = supabaseServer();
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${petId}/${Date.now()}.${ext}`;
  const { error } = await db.storage.from('pet-photos').upload(path, bytes, { contentType, upsert: true });
  if (error) throw error;
  const old = await getPet(petId);
  await updatePet(petId, { photoPath: path });
  if (old?.photoPath && old.photoPath !== path) await db.storage.from('pet-photos').remove([old.photoPath]);
  return path;
}

export async function removePetPhoto(petId: string): Promise<void> {
  const db = supabaseServer();
  const pet = await getPet(petId);
  if (pet?.photoPath) await db.storage.from('pet-photos').remove([pet.photoPath]);
  await updatePet(petId, { photoPath: null });
}

/** The public address of a pet's photo, or null. */
export function petPhotoUrl(photoPath: string | null): string | null {
  if (!photoPath) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base}/storage/v1/object/public/pet-photos/${photoPath}` : null;
}
