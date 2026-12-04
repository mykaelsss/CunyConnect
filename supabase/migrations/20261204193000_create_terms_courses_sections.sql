-- A Term is one academic period, such as Spring 2027, in which Sections are offered (see GLOSSARY.md).
create table public.terms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name ~ '^(Spring|Summer|Fall|Winter) [0-9]{4}$')
);

comment on table public.terms is 'One academic period, such as Spring 2027, in which Sections are offered.';

alter table public.terms enable row level security;

-- Terms, Courses and Sections are reference data loaded by the seed from CUNY Global Class Search.
-- Any signed-in Student can read them for every Campus; there are no write policies.
create policy "Signed-in Students can read Terms"
  on public.terms
  for select
  to authenticated
  using (true);

-- A Course is a catalog subject and number offered by a Campus, such as PSYCH 10000.
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references public.campuses (id) on delete cascade,
  subject text not null check (subject ~ '^[A-Z&]{2,8}$'),
  number text not null check (length(trim(number)) > 0),
  title text not null check (length(trim(title)) > 0),
  unique (campus_id, subject, number)
);

comment on table public.courses is 'A catalog subject and number offered by a Campus, such as PSYCH 10000.';
comment on column public.courses.subject is 'Catalog subject as Global Search shows it, such as PSYCH or CSC.';
comment on column public.courses.number is 'Catalog number as text, since some carry letters, such as 10000 or 101H.';

alter table public.courses enable row level security;

create policy "Signed-in Students can read Courses"
  on public.courses
  for select
  to authenticated
  using (true);

-- A Section is one specific offering of a Course in a Term.
-- It repeats its Course's campus_id, kept equal by the composite foreign key,
-- so that a Section can be identified by Campus + Term + class number.
alter table public.courses add unique (id, campus_id);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null,
  campus_id uuid not null references public.campuses (id) on delete cascade,
  term_id uuid not null references public.terms (id) on delete cascade,
  class_number integer not null check (class_number > 0),
  section_code text not null check (length(trim(section_code)) > 0),
  instructor text check (length(trim(instructor)) > 0),
  instruction_mode text not null check (instruction_mode in ('in_person', 'online', 'hybrid')),
  foreign key (course_id, campus_id) references public.courses (id, campus_id) on delete cascade,
  unique (campus_id, term_id, class_number)
);

create index sections_course_id_term_id_idx on public.sections (course_id, term_id);

comment on table public.sections is 'One specific offering of a Course in a Term, identified by Campus + Term + class number.';
comment on column public.sections.class_number is 'The class number CUNYfirst and Global Search show, unique within a Campus and Term.';
comment on column public.sections.section_code is 'The section as Global Search shows it, such as 01-LEC.';
comment on column public.sections.instructor is 'Instructor names, comma-separated; null while the instructor is TBA.';

alter table public.sections enable row level security;

create policy "Signed-in Students can read Sections"
  on public.sections
  for select
  to authenticated
  using (true);

-- A regular weekly meeting of a Section. A Section with no rows here meets at times still TBA,
-- or not at all (fully asynchronous online Sections).
create table public.section_meetings (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id) on delete cascade,
  days text[] not null check (
    cardinality(days) > 0 and days <@ array['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
  ),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  room text check (length(trim(room)) > 0)
);

create index section_meetings_section_id_idx on public.section_meetings (section_id);

comment on table public.section_meetings is 'A regular weekly meeting of a Section: its days, times and room.';
comment on column public.section_meetings.days is 'Weekdays as Global Search abbreviates them: Mo, Tu, We, Th, Fr, Sa, Su.';
comment on column public.section_meetings.room is 'Null when the room is TBA or the meeting is online.';

alter table public.section_meetings enable row level security;

create policy "Signed-in Students can read Section meetings"
  on public.section_meetings
  for select
  to authenticated
  using (true);
