// Share to chat (#65): posts CUNYConnect's private answer to a Student's Section Chat question into that chat.
// The app calls it from the answer in the Student's Assistant Chat:
// `supabase.functions.invoke('share-assistant-answer', { body: { messageId } })`.
import { ASSISTANT } from '../_shared/assistant.ts';
import { postAsAssistant, stream } from '../_shared/assistant-server.ts';
import { isInSectionChat } from '../_shared/section-chat-server.ts';
import { database, serveForStudent } from '../_shared/server-function.ts';
import { findStudent } from '../_shared/students.ts';
import { shareAssistantAnswer, type ShareStart } from './handler.ts';

serveForStudent((studentId, body) =>
  shareAssistantAnswer(
    {
      async readAnswer(id) {
        const { message } = await stream.getMessage(id).catch(() => ({ message: undefined }));
        return message
          ? {
              id: message.id,
              cid: message.cid ?? '',
              authorId: message.user?.id ?? '',
              type: message.type ?? 'regular',
              text: message.text ?? '',
            }
          : null;
      },

      async startShare(answerMessageId, id) {
        const { data, error } = await database.rpc('start_assistant_share', { answer: answerMessageId, student: id });
        if (error) throw error;
        return data as ShareStart;
      },

      async releaseShare(answerMessageId) {
        const { error } = await database.rpc('release_assistant_share', { answer: answerMessageId });
        if (error) console.error(error); // the answer just can't be shared again
      },

      isInSectionChat,

      async studentName(id) {
        return (await findStudent(id))?.name ?? 'A Student';
      },

      postMessage: postAsAssistant,

      async markShared(answerMessageId, sharedMessageId) {
        await stream.partialUpdateMessage(answerMessageId, { set: { shared_message_id: sharedMessageId } }, ASSISTANT.id);
      },
    },
    studentId,
    body,
  ),
);
