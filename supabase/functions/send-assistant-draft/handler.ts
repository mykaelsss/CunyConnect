// Send to chat for Assistant drafts (#15): a Student posts a message the Assistant drafted for one of their Section
// Chats. CUNYConnect posts it, naming the Student, once per draft, and only while they are still in that Section.
// Nothing is ever posted for a Student without their tap: saying yes in the Assistant Chat does not send a draft.
import type { AssistantPost } from '../_shared/assistant.ts';
import { ServerFunctionError, uuidField } from '../_shared/validation.ts';

export type DraftSendStart =
  | { status: 'sending'; sectionCid: string; sectionName: string; text: string }
  | { status: 'already-sent' }
  | { status: 'not-found' };

export type DraftServices = {
  /** Marks the Student's draft as sent, once, and answers what to post where. */
  startSend(draftId: string, studentId: string): Promise<DraftSendStart>;
  /** Lets a draft be sent again, after a send that could not be posted. */
  releaseSend(draftId: string): Promise<void>;
  /** Whether the Student is still enrolled in the Section this Section Chat belongs to. */
  isInSectionChat(cid: string, studentId: string): Promise<boolean>;
  studentName(studentId: string): Promise<string>;
  postMessage(post: AssistantPost): Promise<void>;
  /** Notes on the draft's Assistant Chat message which Section Chat message sent it, so the app shows it as sent. */
  markSent(draftId: string, sentMessageId: string): Promise<void>;
};

/** Where the app takes the Student: the Section Chat, at the sent message. */
export type DraftSendResult = { cid: string; messageId: string };

export async function sendAssistantDraft(
  services: DraftServices,
  studentId: string,
  body: Record<string, unknown>,
): Promise<DraftSendResult> {
  const draftId = uuidField(body, 'draftId');

  // Only the Student the draft was made for can send it.
  const started = await services.startSend(draftId, studentId);
  if (started.status === 'not-found') {
    throw new ServerFunctionError(404, 'That draft cannot be sent.');
  }
  if (started.status === 'already-sent') {
    throw new ServerFunctionError(409, 'You already sent this message.');
  }

  const { sectionCid, text } = started;
  // Stream rejects duplicate message IDs. Keep this ID across retries, including when a post's response is lost.
  const sentMessageId = `assistant-draft-${draftId}`;
  try {
    if (!(await services.isInSectionChat(sectionCid, studentId))) {
      throw new ServerFunctionError(403, 'You are no longer in that Section, so you cannot send to its chat.');
    }
    const name = await services.studentName(studentId);
    await services.postMessage({
      id: sentMessageId,
      cid: sectionCid,
      text: `@${name} asked me to send this:\n\n${text}`,
      mentionedId: studentId,
      data: { sent_for: studentId },
    });
  } catch (error) {
    await services.releaseSend(draftId);
    throw error;
  }

  // Only how the app shows the draft; the send itself is recorded, so a failure here is logged.
  await services
    .markSent(draftId, sentMessageId)
    .catch((error) => console.error('Could not mark the draft as sent:', error));
  return { cid: sectionCid, messageId: sentMessageId };
}
