-- Translation (#17): a Student's Preferred Language, and a cache of Claude's translations of chat messages.

alter table public.students
  add column preferred_language text
    check (preferred_language is null or preferred_language ~ '^[[:alpha:] ()_-]{2,40}$');

comment on column public.students.preferred_language is
  'The language a Student wants messages translated into, such as Spanish or zh-Hans. Null means the device language.';

grant update (preferred_language) on public.students to authenticated;

-- One row per chat message and language, so a message is sent to Claude once however many Students translate it.
-- source_text lets an edited message be translated again.
create table public.message_translations (
  message_id text not null,
  language text not null,
  source_text text not null,
  translated_text text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, language)
);

comment on table public.message_translations is
  'Cached translations of Stream chat messages. Only the translate-message server function reads and writes it.';

-- No grants and no policies: only the service role (the server function) can touch it.
alter table public.message_translations enable row level security;
revoke all on public.message_translations from anon, authenticated;
