-- Events: things happening on a Campus that Students can go to, star as Interested, and invite Classmates to
-- (see GLOSSARY.md). The Events tab lists them as My Events, Trending on the Student's Home Campus, Trending
-- CUNY-wide and Recently viewed.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid(),
  -- Always the host's Home Campus, so "Trending at BMCC" means events hosted at BMCC.
  campus_id uuid not null references public.campuses,
  title text not null check (length(trim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 2000),
  location text not null check (length(trim(location)) between 1 and 160),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at > starts_at),
  -- Who the event is from when it is not just the host, such as "BMCC Coding Club".
  host_label text check (host_label is null or length(trim(host_label)) between 1 and 80),
  -- A path in the public event-posters bucket, always inside the host's own folder.
  poster_path text check (poster_path is null or poster_path like host_id::text || '/%'),
  created_at timestamptz not null default now(),
  foreign key (host_id, campus_id) references public.students (id, home_campus_id) on delete cascade
);

create index events_campus_starts_at on public.events (campus_id, starts_at);
create index events_starts_at on public.events (starts_at);

-- Going: the Student plans to attend.
create table public.event_attendees (
  event_id uuid not null references public.events on delete cascade,
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, student_id)
);
create index event_attendees_student on public.event_attendees (student_id);

-- Interested: the star on an event card.
create table public.event_interests (
  event_id uuid not null references public.events on delete cascade,
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, student_id)
);
create index event_interests_student on public.event_interests (student_id);

-- An Invite from one Student to a Classmate. Each Student can be invited to an event only once, by anyone,
-- so nobody gets spammed: the unique constraint is the rule, like `validates :invitee_id, uniqueness: { scope: :event_id }`
-- in Rails, except the database enforces it even if two Students invite at the same moment.
create table public.event_invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  inviter_id uuid not null default auth.uid() references public.students on delete cascade,
  invitee_id uuid not null references public.students on delete cascade,
  created_at timestamptz not null default now(),
  constraint event_invites_once_per_student unique (event_id, invitee_id),
  constraint event_invites_not_yourself check (inviter_id <> invitee_id)
);
create index event_invites_invitee on public.event_invites (invitee_id);

-- When each Student last opened each event, for Recently viewed.
create table public.event_views (
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  event_id uuid not null references public.events on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (student_id, event_id)
);
create index event_views_recent on public.event_views (student_id, viewed_at desc);

-- Whether the signed-in Student shares a Section with another Student, which makes them Classmates
-- ("mutuals" in the Events tab). Security definer so policies can ask it without the enrollments policy in the way.
create function public.is_classmate(other_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments mine
    join public.enrollments theirs on theirs.section_id = mine.section_id
    where mine.student_id = (select auth.uid())
      and theirs.student_id = is_classmate.other_id
      and theirs.student_id <> mine.student_id
  );
$$;
revoke execute on function public.is_classmate(uuid) from public, anon;
grant execute on function public.is_classmate(uuid) to authenticated;

alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.event_interests enable row level security;
alter table public.event_invites enable row level security;
alter table public.event_views enable row level security;
revoke all on public.events, public.event_attendees, public.event_interests, public.event_invites, public.event_views
  from anon, authenticated;

-- Every signed-in Student can see every event, on any Campus. Only the host changes or deletes it.
grant select, delete on public.events to authenticated;
grant insert (campus_id, title, description, location, starts_at, ends_at, host_label, poster_path),
  update (title, description, location, starts_at, ends_at, host_label, poster_path)
  on public.events to authenticated;
create policy "Students can see events" on public.events for select to authenticated using (true);
create policy "Students can host events" on public.events for insert to authenticated
  with check (host_id = (select auth.uid()));
create policy "Hosts can edit their events" on public.events for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
create policy "Hosts can delete their events" on public.events for delete to authenticated
  using (host_id = (select auth.uid()));

-- Who is going and who starred an event is visible to everyone, like likes on Posts.
grant select, insert (event_id), delete on public.event_attendees, public.event_interests to authenticated;
create policy "Students can see who is going" on public.event_attendees for select to authenticated using (true);
create policy "Students can say they are going" on public.event_attendees for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students can change their mind about going" on public.event_attendees for delete to authenticated
  using (student_id = (select auth.uid()));
create policy "Students can see who is interested" on public.event_interests for select to authenticated using (true);
create policy "Students can star events" on public.event_interests for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students can unstar events" on public.event_interests for delete to authenticated
  using (student_id = (select auth.uid()));

-- An Invite is seen only by the two Students in it, and only goes to a Classmate. Invites cannot be taken back
-- or deleted by Students, so deleting and re-sending cannot get around "once per Student".
grant select, insert (event_id, invitee_id) on public.event_invites to authenticated;
create policy "Students see Invites they sent or got" on public.event_invites for select to authenticated
  using ((select auth.uid()) in (inviter_id, invitee_id));
create policy "Students invite their Classmates" on public.event_invites for insert to authenticated
  with check (inviter_id = (select auth.uid()) and public.is_classmate(invitee_id));

-- Each Student's views are private to them. They are recorded with record_event_view below.
grant select on public.event_views to authenticated;
create policy "Students see their own views" on public.event_views for select to authenticated
  using (student_id = (select auth.uid()));

-- Marks an event as just viewed by the signed-in Student, for Recently viewed.
create function public.record_event_view(event_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.event_views (student_id, event_id)
  values ((select auth.uid()), record_event_view.event_id)
  on conflict (student_id, event_id) do update set viewed_at = now();
$$;
revoke execute on function public.record_event_view(uuid) from public, anon;
grant execute on function public.record_event_view(uuid) to authenticated;

-- Every upcoming or ongoing event (or just one, with only_event_id), with what the Events tab shows on its card:
-- counts, whether the signed-in Student is going, starred it, was invited (and by whom), when they last viewed it,
-- and which of their Classmates are going. Runs as the signed-in Student, so row-level security still applies.
create function public.list_events(only_event_id uuid default null)
returns table (
  id uuid,
  title text,
  description text,
  location text,
  starts_at timestamptz,
  ends_at timestamptz,
  host_label text,
  poster_path text,
  host_id uuid,
  host_name text,
  campus_id uuid,
  campus_short_code text,
  going_count integer,
  interested_count integer,
  going boolean,
  interested boolean,
  invited_by text,
  viewed_at timestamptz,
  mutuals_going jsonb,
  mutuals_going_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select (select auth.uid()) as id
  ),
  classmates as (
    select distinct theirs.student_id
    from public.enrollments mine
    join public.enrollments theirs on theirs.section_id = mine.section_id
    where mine.student_id = (select id from me) and theirs.student_id <> mine.student_id
  )
  select
    events.id,
    events.title,
    events.description,
    events.location,
    events.starts_at,
    events.ends_at,
    events.host_label,
    events.poster_path,
    events.host_id,
    host.name,
    events.campus_id,
    campuses.short_code,
    (select count(*) from public.event_attendees a where a.event_id = events.id)::integer,
    (select count(*) from public.event_interests i where i.event_id = events.id)::integer,
    exists (select 1 from public.event_attendees a where a.event_id = events.id and a.student_id = (select id from me)),
    exists (select 1 from public.event_interests i where i.event_id = events.id and i.student_id = (select id from me)),
    (
      select inviter.name
      from public.event_invites invite
      join public.students inviter on inviter.id = invite.inviter_id
      where invite.event_id = events.id and invite.invitee_id = (select id from me)
    ),
    (select v.viewed_at from public.event_views v where v.event_id = events.id and v.student_id = (select id from me)),
    coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'photo_path', s.photo_path) order by a.created_at)
      from (
        select a.student_id, a.created_at
        from public.event_attendees a
        join classmates c on c.student_id = a.student_id
        where a.event_id = events.id
        order by a.created_at
        limit 3
      ) a
      join public.students s on s.id = a.student_id
    ), '[]'::jsonb),
    (
      select count(*)
      from public.event_attendees a
      join classmates c on c.student_id = a.student_id
      where a.event_id = events.id
    )::integer
  from public.events
  join public.campuses on campuses.id = events.campus_id
  join public.students host on host.id = events.host_id
  where (only_event_id is null and coalesce(events.ends_at, events.starts_at + interval '6 hours') > now())
     or events.id = only_event_id
  order by events.starts_at;
$$;
revoke execute on function public.list_events(uuid) from public, anon;
grant execute on function public.list_events(uuid) to authenticated;

-- The signed-in Student's Classmates, for the Invite screen, with whether each is already invited to the event
-- (by anyone, which the Student could not otherwise see) or already going. Security definer for that reason,
-- but it only ever answers about the caller's own Classmates.
create function public.event_invite_candidates(event_id uuid)
returns table (id uuid, name text, photo_path text, invited boolean, going boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.name,
    s.photo_path,
    exists (select 1 from public.event_invites i where i.event_id = event_invite_candidates.event_id and i.invitee_id = s.id),
    exists (select 1 from public.event_attendees a where a.event_id = event_invite_candidates.event_id and a.student_id = s.id)
  from public.students s
  where s.name is not null
    and s.id in (
      select theirs.student_id
      from public.enrollments mine
      join public.enrollments theirs on theirs.section_id = mine.section_id
      where mine.student_id = (select auth.uid()) and theirs.student_id <> mine.student_id
    )
  order by s.name;
$$;
revoke execute on function public.event_invite_candidates(uuid) from public, anon;
grant execute on function public.event_invite_candidates(uuid) to authenticated;

-- Posters are public images, like profile photos: one folder per host, named by their Student id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-posters', 'event-posters', true, 5 * 1024 * 1024,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

create policy "Students can upload their own event posters" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-posters' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Students can see their own event posters" on storage.objects for select to authenticated
  using (bucket_id = 'event-posters' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Students can remove their own event posters" on storage.objects for delete to authenticated
  using (bucket_id = 'event-posters' and (storage.foldername(name))[1] = (select auth.uid())::text);
