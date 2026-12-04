-- Seed data for local development and tests.
-- Loaded by `supabase db reset` (and on the first `supabase start`) after all migrations.

-- Campuses
insert into public.campuses (name, short_code) values
  ('Hunter College', 'HTR'),
  ('Borough of Manhattan Community College', 'BMCC');

-- Pre-verified Students the test harness signs in as (supabase/tests/support/local-supabase.ts).
-- Creating the verified auth account creates the Student on the Home Campus named in its metadata
-- (see create_student_when_email_verified), and the update below fills in their profile.
-- The empty-string token columns matter: Supabase Auth fails to load users whose tokens are null.
with seeded (id, email, home_campus) as (
  values
    ('a0000000-0000-4000-8000-000000000001'::uuid, 'test.student@hunter.cuny.edu', 'HTR'),
    ('a0000000-0000-4000-8000-000000000002'::uuid, 'other.student@stu.bmcc.cuny.edu', 'BMCC')
)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000',
  seeded.id,
  'authenticated',
  'authenticated',
  seeded.email,
  -- Every seeded Student's password is cuny-connect-local (SEEDED_STUDENT_PASSWORD in the tests).
  extensions.crypt('cuny-connect-local', extensions.gen_salt('bf')),
  now(),
  '{"provider": "email", "providers": ["email"], "has_password": true}',
  jsonb_build_object('home_campus_id', campuses.id),
  now(),
  now(),
  '', '', '', ''
from seeded
join public.campuses on campuses.short_code = seeded.home_campus;

insert into auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select
  id,
  id,
  'email',
  jsonb_build_object('sub', id, 'email', email, 'email_verified', true),
  now(),
  now(),
  now()
from auth.users
where id in ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002');

update public.students set
  name = 'Test Student',
  major = 'Psychology',
  class_year = 2028,
  bio = 'The Student the tests sign in as.'
where id = 'a0000000-0000-4000-8000-000000000001';

update public.students set
  name = 'Other Student',
  major = 'Computer Science',
  class_year = 2027,
  bio = 'A second Student, on another Campus, for tests about other people''s data.'
where id = 'a0000000-0000-4000-8000-000000000002';
