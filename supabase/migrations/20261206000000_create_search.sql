-- Search (#89): the Search tab finds Students, Events, Posts, Clubs and Courses from one field, in one call.
-- Like a Rails scope that always adds `where(campus_id: current_student.home_campus_id)`: the Home Campus comes from
-- the caller's session, never from the request, so search shows exactly what browsing shows.
-- The app has no blocking yet. When it does, this must leave out Students who blocked the caller or whom the caller
-- blocked, along with their Posts and the Events they host, so search can't get around a block.

create function public.search_everything(query text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select students.id, students.home_campus_id from public.students where students.id = (select auth.uid())
  ),
  -- "contains" pattern, with LIKE's wildcards escaped so "50%" matches that text rather than everything.
  escaped as (
    select replace(replace(replace(trim(query), '\', '\\'), '%', '\%'), '_', '\_') as text
    where length(trim(query)) > 0
  ),
  q as (
    select '%' || escaped.text || '%' as pattern,
      -- The same without spaces, so "CSC331" and "CSC 331" both find CSC 331.
      '%' || regexp_replace(escaped.text, '\s+', '', 'g') || '%' as compact_pattern
    from escaped
  )
  select jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(found order by found.name)
      from (
        select students.id, students.name, students.photo_path, students.major, students.class_year
        from public.students, me, q
        where students.home_campus_id = me.home_campus_id
          and students.id <> me.id
          and students.name is not null
          and (students.name ilike q.pattern or students.major ilike q.pattern)
        order by students.name
        limit 20
      ) as found
    ), '[]'::jsonb),
    -- Events of the Home Campus and CUNY-wide ones, while not over: an Event with no end counts as on for six
    -- hours after it starts, the same cut-off as list_events on the Events tab.
    'events', coalesce((
      select jsonb_agg(found order by found.starts_at)
      from (
        select events.id, events.title, events.location, events.starts_at, events.ends_at, events.poster_path,
          events.scope
        from public.events
          join public.students as host on host.id = events.host_id,
          me, q
        where (events.campus_id = me.home_campus_id or events.scope = 'cuny')
          and coalesce(events.ends_at, events.starts_at + interval '6 hours') > now()
          and (events.title ilike q.pattern or events.description ilike q.pattern or events.location ilike q.pattern
            or events.host_label ilike q.pattern or host.name ilike q.pattern)
        order by events.starts_at
        limit 20
      ) as found
    ), '[]'::jsonb),
    -- Posts on the Home Campus's Campus Feed, newest first. The body is Markdown (#84); the app strips it for the row.
    'posts', coalesce((
      select jsonb_agg(found order by found.created_at desc)
      from (
        select posts.id, posts.body, posts.photo_path, posts.created_at,
          author.id as author_id, author.name as author_name, author.photo_path as author_photo_path
        from public.posts
          join public.students as author on author.id = posts.author_id,
          me, q
        where posts.campus_id = me.home_campus_id
          and posts.body ilike q.pattern
        order by posts.created_at desc
        limit 20
      ) as found
    ), '[]'::jsonb),
    -- Clubs the Home Campus's directory lists, as in the Club directory.
    'clubs', coalesce((
      select jsonb_agg(found order by found.name)
      from (
        select clubs.id, clubs.name, clubs.description, clubs.categories
        from public.clubs, me, q
        where clubs.campus_id = me.home_campus_id
          and clubs.directory_status = 'listed'
          and (clubs.name ilike q.pattern or clubs.description ilike q.pattern)
        order by clubs.name
        limit 20
      ) as found
    ), '[]'::jsonb),
    -- Courses in the Home Campus's catalog, by code ("CSC 331" or "csc331") or title.
    'courses', coalesce((
      select jsonb_agg(found order by found.subject, found.number)
      from (
        select courses.id, courses.subject, courses.number, courses.title
        from public.courses, me, q
        where courses.campus_id = me.home_campus_id
          and ((courses.subject || courses.number) ilike q.compact_pattern or courses.title ilike q.pattern)
        order by courses.subject, courses.number
        limit 20
      ) as found
    ), '[]'::jsonb)
  );
$$;

comment on function public.search_everything(text) is
  'Search (#89): Students, Events, Posts, Clubs and Courses the caller can browse whose text contains the query.';

revoke execute on function public.search_everything(text) from public, anon;
grant execute on function public.search_everything(text) to authenticated;
