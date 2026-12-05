-- Assistant actions (#15): in a Student's Assistant Chat, the Assistant may draft a message for one of their Section
-- Chats. The draft shows with a "Send to <Section Chat>" button, and CUNYConnect posts it, naming the Student, only when
-- they tap Send. Each draft is kept here so the server posts it once, and only for the Student it was drafted for.
-- Only the Edge Functions, as service_role, reach this table.

create table public.assistant_drafts (
  -- Also the Stream id of the Assistant Chat message that shows the draft.
  id uuid primary key,
  student_id uuid not null references public.students (id) on delete cascade,
  -- Such as "messaging:section-htr-spring-2027-12345".
  section_cid text not null check (length(section_cid) between 1 and 255),
  -- Such as "PSYCH 10000 · Introduction to Psychology".
  section_name text not null check (length(section_name) between 1 and 255),
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  -- When the Student tapped Send. Null until then.
  sent_at timestamptz
);

create index assistant_drafts_student_id_idx on public.assistant_drafts (student_id);

alter table public.assistant_drafts enable row level security;
revoke all on table public.assistant_drafts from public, anon, authenticated;

-- Keeps a draft, before the Assistant Chat message that shows it is posted.
create function public.record_assistant_draft(
  draft uuid,
  student uuid,
  section_cid text,
  section_name text,
  body text
) returns void
language sql
set search_path = ''
as $$
  insert into public.assistant_drafts (id, student_id, section_cid, section_name, body)
  values (draft, student, section_cid, section_name, body)
$$;

-- Marks a Student's draft as sent, and returns what to post:
-- {"status": "sending", "sectionCid": ..., "sectionName": ..., "text": ...}, or {"status": "already-sent"},
-- or {"status": "not-found"} for a draft that is not this Student's. One statement marks it, so two requests at the
-- same moment can't both send it.
create function public.start_assistant_draft_send(draft uuid, student uuid) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  chat text;
  chat_name text;
  message text;
begin
  update public.assistant_drafts set sent_at = now()
  where id = draft and student_id = student and sent_at is null
  returning section_cid, section_name, body into chat, chat_name, message;
  if found then
    return jsonb_build_object('status', 'sending', 'sectionCid', chat, 'sectionName', chat_name, 'text', message);
  end if;
  if exists (select 1 from public.assistant_drafts where id = draft and student_id = student) then
    return jsonb_build_object('status', 'already-sent');
  end if;
  return jsonb_build_object('status', 'not-found');
end;
$$;

-- Lets a draft be sent again, after a send that could not be posted.
create function public.release_assistant_draft_send(draft uuid) returns void
language sql
set search_path = ''
as $$
  update public.assistant_drafts set sent_at = null where id = draft
$$;

revoke execute on function
  public.record_assistant_draft(uuid, uuid, text, text, text),
  public.start_assistant_draft_send(uuid, uuid),
  public.release_assistant_draft_send(uuid)
  from public, anon, authenticated;
grant execute on function
  public.record_assistant_draft(uuid, uuid, text, text, text),
  public.start_assistant_draft_send(uuid, uuid),
  public.release_assistant_draft_send(uuid)
  to service_role;
