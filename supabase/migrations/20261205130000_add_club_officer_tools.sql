-- Officer tools for Club Chats: Club events, Announcements and the Email blast list.
--
-- Like a Rails `before_action :require_officer!`, except the database enforces it, so a Student cannot get around
-- the app's hidden buttons by calling the API directly. A Club's Officers are its club_members rows with an
-- officer_title; ordinary Members (null title) can see Club events and Announcements but not create them.

-- Whether the signed-in Student is an Officer (or, with officers_only false, any Member) of a Club.
-- Security definer so policies can ask it without club_members' own policy in the way.
create function public.is_club_member(club_id uuid, officers_only boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.club_members m
    where m.club_id = is_club_member.club_id
      and m.student_id = (select auth.uid())
      and (not is_club_member.officers_only or m.officer_title is not null)
  );
$$;
revoke execute on function public.is_club_member(uuid, boolean) from public, anon;
grant execute on function public.is_club_member(uuid, boolean) to authenticated;

-- An event can belong to a Club. Only that Club's Officers can create one for it, and it shows in the Events tab
-- like any other event, plus in the Club Chat's details.
alter table public.events add column club_id uuid references public.clubs on delete set null;
create index events_club on public.events (club_id, starts_at) where club_id is not null;
comment on column public.events.club_id is 'The Club hosting the event, set only by one of its Officers.';

grant insert (club_id) on public.events to authenticated;
drop policy "Students can host events" on public.events;
create policy "Students can host events" on public.events for insert to authenticated
  with check (host_id = (select auth.uid()) and (club_id is null or public.is_club_member(club_id, true)));

-- An Announcement: a Club Chat message an Officer tagged, kept here so the details screen can list them and so the
-- officer-only rule lives in the database. The text is a copy of the message's, like a counter cache in Rails.
create table public.club_announcements (
  club_id uuid not null references public.clubs on delete cascade,
  message_id text not null check (length(message_id) between 1 and 255),
  text text not null check (length(text) <= 5000),
  sender_name text check (sender_name is null or length(sender_name) <= 120),
  sent_at timestamptz not null default now(),
  tagged_by uuid not null default auth.uid() references public.students on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, message_id)
);
comment on table public.club_announcements is
  'Club Chat messages an Officer tagged as Announcements. Members see them in the chat''s details.';

alter table public.club_announcements enable row level security;
revoke all on public.club_announcements from anon, authenticated;
grant select, insert (club_id, message_id, text, sender_name, sent_at), delete on public.club_announcements to authenticated;
grant all on public.club_announcements to service_role;

create policy "Club Members see Announcements" on public.club_announcements for select to authenticated
  using (public.is_club_member(club_id));
create policy "Officers tag Announcements" on public.club_announcements for insert to authenticated
  with check (tagged_by = (select auth.uid()) and public.is_club_member(club_id, true));
create policy "Officers untag Announcements" on public.club_announcements for delete to authenticated
  using (public.is_club_member(club_id, true));

-- Email blasts an Officer sent from the Club Chat's details, sent by the send-club-email-blast server function
-- (which checks the sender is an Officer and reads Members' emails from auth.users with the service role). Students
-- never write here directly, like a Rails model only a background job creates. demo_count is how many recipients were
-- fictional demo or test addresses, which the function counts as delivered without sending, so nothing bounces.
create table public.club_email_blasts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  sender_id uuid not null references public.students on delete cascade,
  subject text not null check (length(trim(subject)) between 1 and 200),
  body text not null check (length(trim(body)) between 1 and 10000),
  recipient_count integer not null,
  sent_count integer not null,
  demo_count integer not null,
  created_at timestamptz not null default now()
);
create index club_email_blasts_club on public.club_email_blasts (club_id, created_at desc);

alter table public.club_email_blasts enable row level security;
revoke all on public.club_email_blasts from anon, authenticated;
grant select on public.club_email_blasts to authenticated;
grant all on public.club_email_blasts to service_role;
create policy "Officers see their Club's email blasts" on public.club_email_blasts for select to authenticated
  using (public.is_club_member(club_id, true));
