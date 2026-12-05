-- The Assistant (#64): how many questions each Student has asked it today, so the server can enforce a daily limit,
-- and which @CUNYConnect mentions it has already answered, so one mention never gets two replies.
-- The daily count is shared by @CUNYConnect in a Section Chat and the Assistant Chat.
-- Questions and answers themselves are not stored here: they live in the chat.

create table public.assistant_question_uses (
  student_id uuid not null references public.students (id) on delete cascade,
  -- A CUNY day: the count starts again at midnight in New York.
  day date not null,
  used integer not null check (used >= 0),
  primary key (student_id, day)
);

comment on table public.assistant_question_uses is
  'How many questions each Student asked the Assistant each day. Only server functions read and write it.';

create table public.assistant_answers (
  -- The Stream id of the message that mentioned @CUNYConnect.
  message_id text primary key check (length(message_id) between 1 and 255),
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.assistant_answers is
  'Each @CUNYConnect mention the Assistant has answered, or is answering now, so it is answered only once.';

-- No grants and no policies: only the service role (the server functions) can touch them.
alter table public.assistant_question_uses enable row level security;
alter table public.assistant_answers enable row level security;
revoke all on public.assistant_question_uses, public.assistant_answers from anon, authenticated;

create function public.assistant_today() returns date
language sql stable
set search_path = ''
as $$ select (now() at time zone 'America/New_York')::date $$;

-- Uses up one of today's questions, or returns false when the Student has none left.
-- One statement, so two requests at the same moment can't both take the last one.
create function public.claim_assistant_question(student uuid, daily_limit integer) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if daily_limit < 1 then
    return false;
  end if;
  insert into public.assistant_question_uses as uses (student_id, day, used)
  values (student, public.assistant_today(), 1)
  on conflict (student_id, day) do update set used = uses.used + 1
    where uses.used < daily_limit;
  return found;
end;
$$;

-- Gives back a question that could not be answered, such as when Claude failed.
create function public.release_assistant_question(student uuid) returns void
language sql
set search_path = ''
as $$
  update public.assistant_question_uses set used = greatest(used - 1, 0)
  where student_id = student and day = public.assistant_today()
$$;

-- Marks a mention as being answered, or returns false when it already was, even by a request at the same moment.
create function public.start_assistant_answer(message text, student uuid) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  insert into public.assistant_answers (message_id, student_id) values (message, student)
  on conflict (message_id) do nothing;
  return found;
end;
$$;

-- Lets a mention be answered again, after a reply that could not be made.
create function public.forget_assistant_answer(message text) returns void
language sql
set search_path = ''
as $$
  delete from public.assistant_answers where message_id = message
$$;

revoke execute on function
  public.assistant_today(),
  public.claim_assistant_question(uuid, integer),
  public.release_assistant_question(uuid),
  public.start_assistant_answer(text, uuid),
  public.forget_assistant_answer(text)
  from public, anon, authenticated;
grant execute on function
  public.claim_assistant_question(uuid, integer),
  public.release_assistant_question(uuid),
  public.start_assistant_answer(text, uuid),
  public.forget_assistant_answer(text)
  to service_role;
