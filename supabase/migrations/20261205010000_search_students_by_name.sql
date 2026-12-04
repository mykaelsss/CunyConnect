-- Student search: a Student finds other Students on their own Home Campus by name, to open a Direct Message.
-- Like a Rails scope that always adds `where(home_campus_id: current_student.home_campus_id)`:
-- the Home Campus comes from the caller's session, never from the request, so the search can't be widened.
create function public.search_students(query text)
returns table (id uuid, name text, photo_path text, major text, class_year smallint)
language sql
stable
security invoker
set search_path = ''
as $$
  select students.id, students.name, students.photo_path, students.major, students.class_year
  from public.students
  where students.home_campus_id = (
      select me.home_campus_id from public.students as me where me.id = (select auth.uid())
    )
    and students.id <> (select auth.uid())
    and students.name is not null
    and length(trim(query)) > 0
    -- Escape LIKE's wildcards, so a search for "50%" matches that text rather than everything.
    and students.name ilike '%' || replace(replace(replace(trim(query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by students.name
  limit 50;
$$;

comment on function public.search_students(text) is
  'Students on the caller''s Home Campus whose name contains the query, excluding the caller.';

revoke execute on function public.search_students(text) from public, anon;
grant execute on function public.search_students(text) to authenticated;
