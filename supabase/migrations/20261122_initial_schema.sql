-- Applied to the PetApp project (swtvjasfallgxgpnycae) on 2026-11-22.
--
-- The grooming business: clients, their pets, appointments, payments, and
-- the settings the owner changes herself. Every table has RLS on with no
-- policies: only the server, using the service role key, reads or writes.
-- The browser never talks to the database directly.

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text null,
  notes text null,
  created_at timestamptz not null default now()
);
comment on table public.clients is 'A pet owner. Matched by phone number when they book online again.';
create index clients_phone_idx on public.clients (phone);

create table public.pets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  breed text null,
  size text not null check (size in ('small', 'medium', 'large')),
  notes text null,
  photo_path text null,
  created_at timestamptz not null default now()
);
comment on column public.pets.notes is 'Grooming notes: nervous with clippers, short on the body, and so on.';
comment on column public.pets.photo_path is 'Path in the pet-photos storage bucket, when a photo has been added.';
create index pets_client_id_idx on public.pets (client_id);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  client_id uuid not null references public.clients(id) on delete restrict,
  date date not null,
  start_minutes int not null check (start_minutes between 0 and 1439),
  minutes int not null check (minutes > 0),
  status text not null default 'confirmed' check (status in ('new', 'confirmed', 'arrived', 'done', 'no_show', 'cancelled')),
  source text not null default 'owner' check (source in ('online', 'owner')),
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.appointments is 'One visit. The pets in it, each with a service, are in appointment_pets; minutes is the total.';
comment on column public.appointments.code is 'What the client quotes to change or cancel, like PS-1041.';
comment on column public.appointments.status is 'new = booked online and not yet looked at by the owner.';
create index appointments_date_idx on public.appointments (date, start_minutes);
create index appointments_client_id_idx on public.appointments (client_id);

create table public.appointment_pets (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  pet_id uuid not null references public.pets(id) on delete restrict,
  service_id text not null,
  size text not null check (size in ('small', 'medium', 'large')),
  minutes int not null check (minutes > 0),
  price numeric(10, 2) not null check (price >= 0),
  done_at timestamptz null
);
comment on table public.appointment_pets is 'Each pet in a visit with its service, time and price. A visit with two baths and a groom has three rows.';
create index appointment_pets_appointment_id_idx on public.appointment_pets (appointment_id);
create index appointment_pets_pet_id_idx on public.appointment_pets (pet_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0),
  paid_on date not null,
  method text null check (method in ('cash', 'card', 'transfer')),
  created_at timestamptz not null default now()
);
comment on table public.payments is 'Money paid towards a visit. Several rows when paid in parts. Owed = price of the visit minus these.';
create index payments_appointment_id_idx on public.payments (appointment_id);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
comment on table public.settings is 'What the owner changes herself: business details, weekly hours, booking window, services and prices.';

create table public.day_overrides (
  date date primary key,
  closed boolean not null default false,
  opens_minutes int null check (opens_minutes between 0 and 1439),
  closes_minutes int null check (closes_minutes between 0 and 1439),
  note text null
);
comment on table public.day_overrides is 'A day that differs from the weekly hours: closed, or open different hours.';

alter table public.clients enable row level security;
alter table public.pets enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_pets enable row level security;
alter table public.payments enable row level security;
alter table public.settings enable row level security;
alter table public.day_overrides enable row level security;

-- Booking codes: PS-1001, PS-1002, ...
create sequence public.appointment_code_seq start 1001;

-- Starting settings. The owner changes these on the Settings screen.
insert into public.settings (key, value) values
  ('business', '{"name": "Paws & Suds Grooming", "town": "Freeport", "phone": "242 000 0000", "payment": "Pay at pickup, cash or card"}'),
  ('hours', '{"0": null, "1": {"opens": 540, "closes": 1020}, "2": {"opens": 540, "closes": 1020}, "3": {"opens": 540, "closes": 1020}, "4": {"opens": 540, "closes": 1020}, "5": {"opens": 540, "closes": 1020}, "6": {"opens": 540, "closes": 1020}}'),
  ('booking', '{"aheadDays": 7, "slotStepMinutes": 30, "capacity": 1, "autoConfirm": true}'),
  ('services', '[
    {"id": "bath", "name": "Bath & brush", "description": "Wash, condition, blow dry, brush out", "price": {"small": 45, "medium": 55, "large": 70}, "minutes": {"small": 45, "medium": 60, "large": 75}},
    {"id": "full", "name": "Full groom", "description": "Bath, haircut, nails, ears, pads", "price": {"small": 75, "medium": 95, "large": 120}, "minutes": {"small": 90, "medium": 120, "large": 150}},
    {"id": "deshed", "name": "De-shed treatment", "description": "Bath plus a deep brush out for heavy shedders", "price": {"small": 60, "medium": 75, "large": 95}, "minutes": {"small": 60, "medium": 75, "large": 90}},
    {"id": "nails", "name": "Nails & ears", "description": "Nail trim and file, ear clean", "price": {"small": 20, "medium": 20, "large": 25}, "minutes": {"small": 20, "medium": 20, "large": 25}}
  ]');

-- The next booking code number, PS-1001 upwards, handed out by the database so two bookings never share one.
create or replace function public.next_appointment_code()
returns bigint
language sql
security definer
set search_path = public
as $$
  select nextval('public.appointment_code_seq');
$$;
revoke all on function public.next_appointment_code() from public, anon, authenticated;
