-- Translation (#17) now covers Campus Feed Posts and comments too. They share the chat messages' cache:
-- message_id holds a Stream message id as before, or "post:<id>" / "comment:<id>".
comment on table public.message_translations is
  'Cached translations of chat messages, Posts and comments. Only the translate-message server function reads and writes it.';
comment on column public.message_translations.message_id is
  'A Stream message id, or post:<post id>, or comment:<comment id>.';
