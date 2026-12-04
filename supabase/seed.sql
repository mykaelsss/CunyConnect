-- Seed data for local development and tests.
-- Loaded by `supabase db reset` (and on the first `supabase start`) after all migrations.

-- Campuses
insert into public.campuses (name, short_code) values
  ('Hunter College', 'HTR'),
  ('Borough of Manhattan Community College', 'BMCC');

-- The pre-verified Student the test harness signs in as (supabase/tests/support/local-supabase.ts).
-- Only the auth account exists for now; the Student profile and Home Campus arrive with sign-up (#4).
-- The empty-string token columns matter: Supabase Auth fails to load users whose tokens are null.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000',
  'a0000000-0000-4000-8000-000000000001',
  'authenticated',
  'authenticated',
  'test.student@hunter.cuny.edu',
  '',
  now(),
  '{"provider": "email", "providers": ["email"]}',
  '{}',
  now(),
  now(),
  '', '', '', ''
);

insert into auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'email',
  '{"sub": "a0000000-0000-4000-8000-000000000001", "email": "test.student@hunter.cuny.edu", "email_verified": true}',
  now(),
  now(),
  now()
);
