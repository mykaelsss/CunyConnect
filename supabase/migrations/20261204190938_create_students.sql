-- A Student is a person with a verified CUNY email who has an account with a Home Campus (see GLOSSARY.md).
create type public.student_type as enum (
  'freshman',
  'transfer',
  'international',
  'returning_adult',
  'student_parent'
);

comment on type public.student_type is
  'The situation a Student describes themselves as being in.';

create table public.students (
  id uuid primary key references auth.users (id) on delete cascade,
  home_campus_id uuid not null references public.campuses (id),
  -- The profile is empty until the Student sets it up right after their first sign-in.
  name text check (name is null or (length(trim(name)) > 0 and length(name) <= 80)),
  -- A path inside the profile-photos Storage bucket, always within the Student's own folder.
  photo_path text check (photo_path is null or photo_path like id::text || '/%'),
  major text check (major is null or (length(trim(major)) > 0 and length(major) <= 80)),
  class_year smallint check (class_year between 2000 and 2100),
  bio text check (bio is null or length(bio) <= 500),
  student_type public.student_type,
  transferred_from_campus_id uuid references public.campuses (id),
  created_at timestamptz not null default now(),

  constraint transferred_from_only_for_transfer_students
    check (transferred_from_campus_id is null or student_type = 'transfer'),
  constraint transferred_from_another_campus
    check (transferred_from_campus_id is distinct from home_campus_id)
);

comment on table public.students is
  'A person with a verified CUNY email who has an account with a Home Campus.';
comment on column public.students.name is 'Null until the Student sets up their profile.';
comment on column public.students.class_year is 'The year the Student expects to graduate.';
comment on column public.students.photo_path is
  'Path of the profile photo in the profile-photos Storage bucket, under the Student''s id.';

alter table public.students enable row level security;

-- Any signed-in Student can read any Student's profile, on any Campus.
-- A Student can edit their own profile, but never their id or Home Campus: those are set at sign-up.
-- Students are only ever created by the trigger below, and deleted with their auth account.
revoke all on public.students from anon, authenticated;
grant select on public.students to authenticated;
grant update (name, photo_path, major, class_year, bio, student_type, transferred_from_campus_id)
  on public.students to authenticated;

create policy "Signed-in Students can read every Student"
  on public.students
  for select
  to authenticated
  using (true);

create policy "Students can update their own profile"
  on public.students
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- A Student exists once their email is verified: either when they type in their first code,
-- or straight away for accounts created already verified (the seeded and demo Students).
-- Their Home Campus comes from the sign-up request, which check_new_student_sign_up has already validated.
create function public.create_student_when_email_verified()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.students (id, home_campus_id)
  values (new.id, (new.raw_user_meta_data ->> 'home_campus_id')::uuid)
  on conflict (id) do nothing;
  return null;
end;
$$;

revoke execute on function public.create_student_when_email_verified() from authenticated, anon, public;

create trigger create_student_when_email_verified
  after insert or update of email_confirmed_at on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute function public.create_student_when_email_verified();
