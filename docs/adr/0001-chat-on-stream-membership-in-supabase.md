# Chat runs on Stream, Section membership lives in Supabase

Section Chats and Direct Messages run on Stream Chat, while everything else (Students, Campuses, Courses, Sections, Posts) lives in Supabase.
Supabase is the source of truth for which Students are enrolled in which Section, and server-side functions mirror that enrollment into Stream channel membership and mint Stream user tokens, so the Stream secret never ships in the mobile app.
We chose Stream over building chat on Supabase Realtime because its React Native UI kit gives us threads, reactions, typing indicators, attachments, block and flag out of the box, which a three-person team cannot rebuild in a 31-hour hackathon.

## Consequences

- The app talks to two backends, and every change to Section enrollment must go through a server function so Stream membership never drifts from Supabase.
- Moving chat off Stream later means migrating message history and rebuilding the chat UI.
