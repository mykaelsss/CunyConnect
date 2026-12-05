-- Club Officers and Join Requests.
--
-- A Club Member can hold an officer title (President, Vice President, ...). A null title means an ordinary Member.
-- Students no longer join or leave a Club themselves: they send a Join Request, which the Club's Officers approve
-- later (approval turns the request into a club_members row, server-side). Like Rails, where `has_many :memberships`
-- is written only by an admin action and a `join_requests` table holds what Students ask for.
alter table public.club_members
  add column officer_title text check (officer_title is null or length(trim(officer_title)) between 1 and 60);

comment on column public.club_members.officer_title is
  'The Member''s officer title, such as Vice President. Null for an ordinary Member. Officers'' Clubs sort first in My Clubs.';

drop policy "Students can join Clubs" on public.club_members;
drop policy "Students can leave Clubs" on public.club_members;
revoke insert, delete on public.club_members from authenticated;

create table public.club_join_requests (
  club_id uuid not null references public.clubs on delete cascade,
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, student_id)
);
create index club_join_requests_student on public.club_join_requests (student_id);

comment on table public.club_join_requests is
  'A Student asking to join a Club, shown to them as Pending approval until an Officer approves it.';

alter table public.club_join_requests enable row level security;
revoke all on public.club_join_requests from anon, authenticated;
grant select, insert (club_id) on public.club_join_requests to authenticated;
grant all on public.club_join_requests to service_role;

-- A Student sees their own requests; a Club's Officers see the requests to their Club.
create policy "Students see their own Join Requests, Officers their Club's" on public.club_join_requests
  for select to authenticated using (
    student_id = (select auth.uid())
    or exists (
      select 1 from public.club_members m
      where m.club_id = club_join_requests.club_id
        and m.student_id = (select auth.uid())
        and m.officer_title is not null
    )
  );

-- Only for a Club they are not already in.
create policy "Students can ask to join Clubs" on public.club_join_requests
  for insert to authenticated with check (
    student_id = (select auth.uid())
    and not exists (
      select 1 from public.club_members m
      where m.club_id = club_join_requests.club_id and m.student_id = (select auth.uid())
    )
  );
