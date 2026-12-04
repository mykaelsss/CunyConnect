// Start Direct Message: the logic, with Stream and the database passed in so Vitest can test it with fakes.
import type { ChatAdapter } from '../_shared/chat.ts';
import { chatUserFor, type FindStudent } from '../_shared/chat-students.ts';
import { ServerFunctionError, uuidField } from '../_shared/validation.ts';

export type StartDirectMessageDeps = {
  chat: ChatAdapter;
  findStudent: FindStudent;
  /** The Supabase URL the app reaches, for profile photo links. */
  storageUrl: string;
};

/**
 * Returns the Direct Message channel between the calling Student and another Student on their Home Campus,
 * creating it the first time. Like `find_or_create_by` on a conversations table keyed by the pair.
 */
export async function startDirectMessage(
  studentId: string,
  body: Record<string, unknown>,
  { chat, findStudent, storageUrl }: StartDirectMessageDeps,
): Promise<{ cid: string }> {
  const otherStudentId = uuidField(body, 'studentId');
  if (otherStudentId === studentId) {
    throw new ServerFunctionError(400, 'You cannot message yourself.');
  }

  const [student, otherStudent] = await Promise.all([findStudent(studentId), findStudent(otherStudentId)]);
  if (!student) {
    throw new ServerFunctionError(403, 'Only Students can send Direct Messages.');
  }
  if (!otherStudent) {
    throw new ServerFunctionError(404, 'That Student does not exist.');
  }
  if (student.homeCampusId !== otherStudent.homeCampusId) {
    throw new ServerFunctionError(403, 'You can only message Students on your Home Campus.');
  }

  // Stream hides a blocked Student's messages from the blocker; also stop them starting a new Direct Message (#10).
  if ((await chat.blockedUserIds(otherStudentId)).includes(studentId)) {
    throw new ServerFunctionError(403, 'You cannot message this Student.');
  }

  // Stream needs both Students to exist as users before they can be channel members.
  await Promise.all([
    chat.upsertUser(chatUserFor(student, storageUrl)),
    chat.upsertUser(chatUserFor(otherStudent, storageUrl)),
  ]);
  const cid = await chat.getOrCreateChannel(
    await directMessageChannelId(studentId, otherStudentId),
    [studentId, otherStudentId],
  );
  return { cid };
}

/**
 * The same channel id for a pair whoever starts it, so starting twice reopens one conversation.
 * Two uuids side by side are longer than the 64 characters Stream allows, so the id is a hash of the pair.
 */
export async function directMessageChannelId(oneStudentId: string, otherStudentId: string): Promise<string> {
  const pair = [oneStudentId, otherStudentId].sort().join(':');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pair));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `dm-${hex.slice(0, 40)}`;
}
