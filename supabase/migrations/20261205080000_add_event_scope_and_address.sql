-- Events can be for one Campus or for all of CUNY, and can have a street address for directions.
-- A CUNY-wide event shows in Trending on every Campus as well as in Trending CUNY-wide; a Campus event only on its
-- own Campus. Like adding a column with a default in a Rails migration, existing events become Campus events.

create type public.event_scope as enum ('campus', 'cuny');
comment on type public.event_scope is 'Who an event is for: Students of its Campus, or all of CUNY.';

alter table public.events
  add column scope public.event_scope not null default 'campus',
  add column address text check (address is null or length(trim(address)) between 1 and 200);

comment on column public.events.address is
  'A street address the Directions button hands to Maps, such as "199 Chambers St, New York, NY 10007".';

grant insert (scope, address), update (scope, address) on public.events to authenticated;

-- list_events returns the two new columns. Its result type changes, so it is dropped and created again.
drop function public.list_events(uuid);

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
  scope public.event_scope,
  address text,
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
    events.scope,
    events.address,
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
