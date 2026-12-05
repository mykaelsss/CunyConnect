-- Assistant Chat (#65): a Section Chat question that needs the asker's own information is answered privately, in their
-- Assistant Chat, and they may share that answer into the Section Chat once with Share to chat.
-- Each answered mention in assistant_answers now also notes the Assistant Chat message that answered it privately,
-- the Section Chat it came from, and when it was shared. The answer itself still lives only in the chat.

alter table public.assistant_answers
  -- The Stream id of the Assistant Chat message that answered the mention privately. Null for an answer in the chat.
  add column private_answer_id text unique check (length(private_answer_id) between 1 and 255),
  -- The Section Chat the mention was asked in, such as "messaging:section-htr-spring-2027-12345".
  add column section_cid text check (length(section_cid) between 1 and 255),
  -- When the Student shared the private answer into the Section Chat. Null until then.
  add column shared_at timestamptz,
  add constraint private_answers_know_their_chat check ((private_answer_id is null) = (section_cid is null)),
  add constraint only_private_answers_are_shared check (shared_at is null or private_answer_id is not null);

-- Notes which Assistant Chat message privately answers a mention, before that message is posted.
create function public.record_assistant_private_answer(message text, answer text, section_cid text) returns void
language sql
set search_path = ''
as $$
  update public.assistant_answers
  set private_answer_id = answer, section_cid = record_assistant_private_answer.section_cid
  where message_id = message
$$;

-- Marks a Student's private answer as shared, and returns where it was asked:
-- {"status": "sharing", "questionMessageId": ..., "sectionCid": ...}, or {"status": "already-shared"},
-- or {"status": "not-found"} for an answer that is not this Student's. One statement marks it, so two requests at the
-- same moment can't both share it.
create function public.start_assistant_share(answer text, student uuid) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  question text;
  chat text;
begin
  update public.assistant_answers set shared_at = now()
  where private_answer_id = answer and student_id = student and shared_at is null
  returning message_id, section_cid into question, chat;
  if found then
    return jsonb_build_object('status', 'sharing', 'questionMessageId', question, 'sectionCid', chat);
  end if;
  if exists (select 1 from public.assistant_answers where private_answer_id = answer and student_id = student) then
    return jsonb_build_object('status', 'already-shared');
  end if;
  return jsonb_build_object('status', 'not-found');
end;
$$;

-- Lets an answer be shared again, after a share that could not be posted.
create function public.release_assistant_share(answer text) returns void
language sql
set search_path = ''
as $$
  update public.assistant_answers set shared_at = null where private_answer_id = answer
$$;

revoke execute on function
  public.record_assistant_private_answer(text, text, text),
  public.start_assistant_share(text, uuid),
  public.release_assistant_share(text)
  from public, anon, authenticated;
grant execute on function
  public.record_assistant_private_answer(text, text, text),
  public.start_assistant_share(text, uuid),
  public.release_assistant_share(text)
  to service_role;
