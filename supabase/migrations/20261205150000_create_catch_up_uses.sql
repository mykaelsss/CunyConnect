-- Catch-up (#63): how many Catch-ups each Student has used today, so the server can enforce a daily limit.
-- Only the count is kept. The Catch-ups themselves, and the messages they summarize, are never stored.

create table public.catch_up_uses (
  student_id uuid not null references public.students (id) on delete cascade,
  -- A CUNY day: the count starts again at midnight in New York.
  day date not null,
  used integer not null check (used >= 0),
  primary key (student_id, day)
);

comment on table public.catch_up_uses is
  'How many Catch-ups each Student used each day. Only the catch-up server function reads and writes it.';

-- No grants and no policies: only the service role (the server function) can touch it.
alter table public.catch_up_uses enable row level security;
revoke all on public.catch_up_uses from anon, authenticated;

create function public.catch_up_today() returns date
language sql stable
set search_path = ''
as $$ select (now() at time zone 'America/New_York')::date $$;

-- Uses up one of today's Catch-ups, or returns false when the Student has none left.
-- One statement, so two requests at the same moment can't both take the last one.
create function public.claim_catch_up(student uuid, daily_limit integer) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if daily_limit < 1 then
    return false;
  end if;
  insert into public.catch_up_uses as uses (student_id, day, used)
  values (student, public.catch_up_today(), 1)
  on conflict (student_id, day) do update set used = uses.used + 1
    where uses.used < daily_limit;
  return found;
end;
$$;

-- Gives back a Catch-up that could not be made, such as when Claude failed.
create function public.release_catch_up(student uuid) returns void
language sql
set search_path = ''
as $$
  update public.catch_up_uses set used = greatest(used - 1, 0)
  where student_id = student and day = public.catch_up_today()
$$;

revoke execute on function public.catch_up_today(), public.claim_catch_up(uuid, integer), public.release_catch_up(uuid)
  from public, anon, authenticated;
grant execute on function public.claim_catch_up(uuid, integer), public.release_catch_up(uuid) to service_role;
