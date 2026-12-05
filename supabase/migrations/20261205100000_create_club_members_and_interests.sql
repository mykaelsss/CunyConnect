-- My Clubs and Interested for the Clubs screen. Two join tables between Students and Clubs, like a Rails
-- `has_many :clubs, through: :club_memberships`: a row means "this Student joined / starred this Club".
-- Each Student adds and removes only their own rows; everyone signed in can read them (like Event stars).
create table public.club_members (
  club_id uuid not null references public.clubs on delete cascade,
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, student_id)
);
create index club_members_student on public.club_members (student_id);

create table public.club_interests (
  club_id uuid not null references public.clubs on delete cascade,
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, student_id)
);
create index club_interests_student on public.club_interests (student_id);

alter table public.club_members enable row level security;
alter table public.club_interests enable row level security;
revoke all on public.club_members, public.club_interests from anon, authenticated;
grant select, insert (club_id), delete on public.club_members, public.club_interests to authenticated;
grant all on public.club_members, public.club_interests to service_role;

create policy "Students can see Club members" on public.club_members for select to authenticated using (true);
create policy "Students can join Clubs" on public.club_members for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students can leave Clubs" on public.club_members for delete to authenticated
  using (student_id = (select auth.uid()));

create policy "Students can see who is interested in Clubs" on public.club_interests for select to authenticated
  using (true);
create policy "Students can star Clubs" on public.club_interests for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students can unstar Clubs" on public.club_interests for delete to authenticated
  using (student_id = (select auth.uid()));
