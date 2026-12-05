create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  categories text[] not null default '{}',
  directory_url text not null,
  directory_status text not null check (directory_status in ('listed', 'inactive', 'suspended')),
  meeting_mode text check (meeting_mode in ('in_person', 'online', 'hybrid')),
  unique (campus_id, name)
);

comment on column public.clubs.meeting_mode is 'Null when the directory does not publish a meeting format.';

create table public.club_meetings (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  days text[] not null check (
    cardinality(days) > 0 and days <@ array['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
  ),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  unique (club_id, days, start_time, end_time)
);

comment on table public.club_meetings is 'Published weekly meeting times in New York time. A Club with no rows has no verified meeting time.';

alter table public.clubs enable row level security;
alter table public.club_meetings enable row level security;

grant select on public.clubs, public.club_meetings to authenticated;
grant all on public.clubs, public.club_meetings to service_role;

create policy "Signed-in Students can read Clubs"
  on public.clubs for select to authenticated using (true);

create policy "Signed-in Students can read Club meetings"
  on public.club_meetings for select to authenticated using (true);
