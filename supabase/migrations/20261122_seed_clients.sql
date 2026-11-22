-- Applied to the PetApp project on 2026-11-22.
-- The owner's handwritten client list. Sizes are guesses; the owner corrects them on the Clients screen.
with c as (
  insert into public.clients (name, phone) values
    ('Basil & Keila Sands', null),
    ('Khamia Moss', null),
    ('Sandra Smith', null),
    ('Samantha Saunders', null),
    ('Anna Cooper', null),
    ('Aurelia Pinder', null),
    ('Kendra Russell', null),
    ('Phillis', null),
    ('TC Luxury Escape', null),
    ('Susan Hepburn', null),
    ('Mr Been', null),
    ('Mr Wilson', null),
    ('Teniel Capron', null),
    ('Kevinique Russell', null),
    ('Jacqueline Cox', null),
    ('Ms Blatch', null),
    ('Shanrika Bain', null),
    ('Micheallate Williams', null),
    ('(name to fill in)', null),
    ('Lanette Moxey', null),
    ('Nancy Pollard', null),
    ('Natasha Golaz', null)
  returning id, name
)
insert into public.pets (client_id, name, size)
select c.id, p.pet, p.size
from c
join (values
  ('Basil & Keila Sands', 'Dice', 'medium'),
  ('Khamia Moss', 'JD', 'small'),
  ('Sandra Smith', 'Bella', 'small'),
  ('Samantha Saunders', 'Simba', 'medium'),
  ('Anna Cooper', 'Brutus', 'large'),
  ('Aurelia Pinder', 'Milo', 'small'),
  ('Kendra Russell', 'Bella (Bea)', 'small'),
  ('Phillis', 'Gracie', 'small'),
  ('TC Luxury Escape', 'Chloe', 'small'),
  ('Susan Hepburn', 'Titus', 'large'),
  ('Mr Been', 'Genna', 'medium'),
  ('Mr Wilson', 'JR', 'medium'),
  ('Teniel Capron', 'Shadow', 'medium'),
  ('Kevinique Russell', 'Mimmi', 'small'),
  ('Kevinique Russell', 'Shadow', 'medium'),
  ('Jacqueline Cox', 'Star', 'small'),
  ('Ms Blatch', 'Henry', 'medium'),
  ('Shanrika Bain', 'Page', 'small'),
  ('Micheallate Williams', 'Prince', 'medium'),
  ('(name to fill in)', 'Cookie', 'small'),
  ('Lanette Moxey', 'Skye', 'small'),
  ('Nancy Pollard', 'Bubbles', 'small'),
  ('Nancy Pollard', 'Brandy', 'small'),
  ('Natasha Golaz', 'Mia', 'small')
) as p(client, pet, size) on p.client = c.name;
