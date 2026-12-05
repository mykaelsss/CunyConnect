-- In common: on another Student's profile, what the signed-in Student shares with them.
-- Sections both were enrolled in (any Term), Clubs both are members of, and Events both said Going to.
-- Like a Rails method `current_student.in_common_with(other)`: the "me" side always comes from the session
-- (auth.uid()), never from the request, so a Student can only ever see their own overlap with someone.
-- Security definer because the enrollments policy hides Sections the caller is not in; every row returned
-- is still one the caller is in themselves, so nothing new is revealed.
create function public.profile_in_common(other_id uuid)
returns table (kind text, id uuid, label text, detail text)
language sql
stable
security definer
set search_path = ''
as $$
  select 'section', sections.id, courses.subject || ' ' || courses.number || ' · ' || courses.title, terms.name
  from public.enrollments as mine
  join public.enrollments as theirs on theirs.section_id = mine.section_id and theirs.student_id = other_id
  join public.sections on sections.id = mine.section_id
  join public.courses on courses.id = sections.course_id
  join public.terms on terms.id = sections.term_id
  where mine.student_id = (select auth.uid()) and other_id <> (select auth.uid())
  union all
  select 'club', clubs.id, clubs.name, null
  from public.club_members as mine
  join public.club_members as theirs on theirs.club_id = mine.club_id and theirs.student_id = other_id
  join public.clubs on clubs.id = mine.club_id
  where mine.student_id = (select auth.uid()) and other_id <> (select auth.uid())
  union all
  select 'event', events.id, events.title, to_char(events.starts_at at time zone 'America/New_York', 'Mon FMDD, YYYY')
  from public.event_attendees as mine
  join public.event_attendees as theirs on theirs.event_id = mine.event_id and theirs.student_id = other_id
  join public.events on events.id = mine.event_id
  where mine.student_id = (select auth.uid()) and other_id <> (select auth.uid())
  order by 1, 4 desc nulls last, 3;
$$;

comment on function public.profile_in_common(uuid) is
  'Sections, Clubs and Events (Going) that the caller shares with another Student.';

revoke execute on function public.profile_in_common(uuid) from public, anon;
grant execute on function public.profile_in_common(uuid) to authenticated;
