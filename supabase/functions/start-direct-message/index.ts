// Start Direct Message: opens (creating if needed) the Direct Message between the calling Student and another.
// Called by the app as `supabase.functions.invoke('start-direct-message', { body: { studentId } })`.
// The logic is in handler.ts; this file only wires in the real Stream and database.
import { serveForStudent } from '../_shared/server-function.ts';
import { createStreamChatAdapter } from '../_shared/stream-chat.ts';
import { findStudent, storageUrl } from '../_shared/students.ts';
import { startDirectMessage } from './handler.ts';

const chat = createStreamChatAdapter(Deno.env.get('STREAM_API_KEY')!, Deno.env.get('STREAM_API_SECRET')!);

serveForStudent((studentId, body) => startDirectMessage(studentId, body, { chat, findStudent, storageUrl }));
