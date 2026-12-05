// Send to chat for Assistant drafts (#15): posts a message the Assistant drafted into the Student's Section Chat.
// The app calls it when the Student taps Send under the draft in their Assistant Chat:
// `supabase.functions.invoke('send-assistant-draft', { body: { draftId } })`.
import { ASSISTANT } from '../_shared/assistant.ts';
import { postAsAssistant, stream } from '../_shared/assistant-server.ts';
import { isInSectionChat } from '../_shared/section-chat-server.ts';
import { database, serveForStudent } from '../_shared/server-function.ts';
import { findStudent } from '../_shared/students.ts';
import { sendAssistantDraft, type DraftSendStart } from './handler.ts';

serveForStudent((studentId, body) =>
  sendAssistantDraft(
    {
      async startSend(draft, id) {
        const { data, error } = await database.rpc('start_assistant_draft_send', { draft, student: id });
        if (error) throw error;
        return data as DraftSendStart;
      },

      async releaseSend(draft) {
        const { error } = await database.rpc('release_assistant_draft_send', { draft });
        if (error) console.error(error); // the draft just can't be sent again
      },

      isInSectionChat,

      async studentName(id) {
        return (await findStudent(id))?.name ?? 'A Student';
      },

      async postMessage(post) {
        try {
          await postAsAssistant(post);
        } catch (error) {
          // Stream may have accepted the post before the response was lost, or on a previous attempt.
          const existing = post.id ? await stream.getMessage(post.id).catch(() => null) : null;
          if (existing?.message.cid !== post.cid || existing.message.user?.id !== ASSISTANT.id) throw error;
        }
      },

      async markSent(draft, sentMessageId) {
        // The draft's Assistant Chat message has the draft's id.
        await stream.partialUpdateMessage(draft, { set: { sent_message_id: sentMessageId } }, ASSISTANT.id);
      },
    },
    studentId,
    body,
  ),
);
