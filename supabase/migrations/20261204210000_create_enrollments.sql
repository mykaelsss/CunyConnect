-- An enrollment is a Student in a Section. Students enrolled in the same Section are Classmates (see GLOSSARY.md).
-- Supabase is the source of truth for enrollment; the add-section and remove-section server functions are
-- the only way it changes, so Section Chat membership on Stream can follow it (see docs/adr/0001).

-- Targets for the composite foreign keys below, which keep each enrollment on the Student's Home Campus.
alter table public.students add unique (id, home_campus_id);
alter table public.sections add unique (id, campus_id);

create table public.enrollments (
  student_id uuid not null,
  section_id uuid not null,
  campus_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (student_id, section_id),
  foreign key (student_id, campus_id) references public.students (id, home_campus_id) on delete cascade,
  foreign key (section_id, campus_id) references public.sections (id, campus_id) on delete cascade
);

create index enrollments_section_id_idx on public.enrollments (section_id);

comment on table public.enrollments is
  'A Student in a Section, always on their Home Campus. Changed only by the add-section and remove-section server functions.';
comment on column public.enrollments.campus_id is
  'Both the Student''s Home Campus and the Section''s Campus, so a Student can only enroll on their Home Campus.';

-- Whether the signed-in Student is enrolled in a Section.
-- Security definer, so the enrollments policy can ask it without recursing into itself.
create function public.is_enrolled_in(section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments
    where enrollments.section_id = is_enrolled_in.section_id
      and enrollments.student_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_enrolled_in(uuid) from public, anon;
grant execute on function public.is_enrolled_in(uuid) to authenticated;

alter table public.enrollments enable row level security;

-- A Student sees a Section's enrollments, and so its Classmates, only while enrolled in it themselves.
-- Students cannot write enrollments directly: the server functions do, with the service role.
revoke all on public.enrollments from anon, authenticated;
grant select on public.enrollments to authenticated;

create policy "Students see the enrollments of Sections they are enrolled in"
  on public.enrollments
  for select
  to authenticated
  using (public.is_enrolled_in(section_id));
