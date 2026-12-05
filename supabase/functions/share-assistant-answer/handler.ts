// Share to chat (#65): a Student posts CUNYConnect's private answer to their Section Chat question into that chat.
// The answer goes in exactly as CUNYConnect wrote it, quoting the question and naming the Student, once per answer.
// It is only ever the sharer's own answer, about their own information, never a Classmate's (ADR 0003).
import { ASSISTANT, assistantChatCid, type AssistantPost } from '../_shared/assistant.ts';
import { ServerFunctionError } from '../_shared/validation.ts';

/** A message in an Assistant Chat, reduced to what sharing needs. */
export type AnswerMessage = { id: string; cid: string; authorId: string; type: string; text: string };

export type ShareStart =
  | { status: 'sharing'; questionMessageId: string; sectionCid: string }
  | { status: 'already-shared' }
  | { status: 'not-found' };

export type ShareServices = {
  readAnswer(messageId: string): Promise<AnswerMessage | null>;
  /** Marks the Student's private answer as shared, once, and answers where it was asked. */
  startShare(answerMessageId: string, studentId: string): Promise<ShareStart>;
  /** Lets an answer be shared again, after a share that could not be posted. */
  releaseShare(answerMessageId: string): Promise<void>;
  /** Whether the Student is still enrolled in the Section this Section Chat belongs to. */
  isInSectionChat(cid: string, studentId: string): Promise<boolean>;
  studentName(studentId: string): Promise<string>;
  postMessage(post: AssistantPost): Promise<void>;
  /** Notes on the private answer which Section Chat message shared it, so the app can show it as shared. */
  markShared(answerMessageId: string, sharedMessageId: string): Promise<void>;
};

/** Where the app takes the Student back to: the Section Chat, at the shared answer. */
export type ShareResult = { cid: string; messageId: string };

const notFound = () => new ServerFunctionError(404, 'That answer cannot be shared.');

export async function shareAssistantAnswer(
  services: ShareServices,
  studentId: string,
  body: Record<string, unknown>,
): Promise<ShareResult> {
  const messageId = body.messageId;
  if (typeof messageId !== 'string' || !/^[\w-]{1,255}$/.test(messageId)) {
    throw new ServerFunctionError(400, 'Send the messageId of the answer to share.');
  }
  // Only a message CUNYConnect wrote, in the Student's own Assistant Chat, so no one can share another's answer.
  const answer = await services.readAnswer(messageId);
  if (
    !answer ||
    answer.cid !== assistantChatCid(studentId) ||
    answer.authorId !== ASSISTANT.id ||
    answer.type !== 'regular'
  ) {
    throw notFound();
  }

  const started = await services.startShare(messageId, studentId);
  if (started.status === 'not-found') {
    throw notFound();
  }
  if (started.status === 'already-shared') {
    throw new ServerFunctionError(409, 'You already shared this answer.');
  }

  const { questionMessageId, sectionCid } = started;
  const sharedMessageId = crypto.randomUUID();
  try {
    if (!(await services.isInSectionChat(sectionCid, studentId))) {
      throw new ServerFunctionError(403, 'You are no longer in that Section, so you cannot share into its chat.');
    }
    const name = await services.studentName(studentId);
    await services.postMessage({
      id: sharedMessageId,
      cid: sectionCid,
      text: `@${name} shared my answer:\n\n${answer.text}`,
      quotedMessageId: questionMessageId,
      mentionedId: studentId,
      data: { shared_by: studentId },
    });
  } catch (error) {
    await services.releaseShare(messageId);
    throw error;
  }

  // Only how the app shows the private answer; the share itself is recorded, so a failure here is logged.
  await services
    .markShared(messageId, sharedMessageId)
    .catch((error) => console.error('Could not mark the answer as shared:', error));
  return { cid: sectionCid, messageId: sharedMessageId };
}
