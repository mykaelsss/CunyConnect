-- A Campus is one CUNY college, such as Hunter or BMCC (see GLOSSARY.md).
create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  short_code text not null unique check (short_code ~ '^[A-Z]{2,6}$')
);

comment on table public.campuses is 'One CUNY college, such as Hunter or BMCC.';
comment on column public.campuses.short_code is 'Short uppercase code for the Campus, such as HTR or BMCC.';

alter table public.campuses enable row level security;

-- Campuses are public reference data: a Student picks their Home Campus while signed out,
-- before entering their email, and every signed-in Student can browse every Campus.
-- There are no insert, update or delete policies, so only migrations and the seed change Campuses.
create policy "Anyone can read Campuses"
  on public.campuses
  for select
  to anon, authenticated
  using (true);
