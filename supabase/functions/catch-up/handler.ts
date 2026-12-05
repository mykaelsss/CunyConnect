// Catch-up (#63): the rules, with every outside service passed in, so tests can swap in fakes.
// A Catch-up is a short private summary of the messages a Student has not read in one chat.
// It is only returned to the Student who asked: never posted to the chat and never saved.
import { ServerFunctionError } from '../_shared/validation.ts';

export const catchUpSettings = {
  /** The most unread messages one Catch-up reads, newest first. */
  maxMessages: 200,
  /** How many Catch-ups each Student gets a day. */
  dailyLimit: 20,
};

/** A chat message as Stream returns it, reduced to what a Catch-up needs. */
export type ChatMessage = {
  id: string;
  /** Stream's message type: "regular", "reply", "deleted", "system", "error" and so on. */
  type: string;
  text: string;
  /** ISO timestamp. */
  createdAt: string;
  authorId: string;
  authorName: string;
  mentionedIds: string[];
};

/** One message as Claude reads it. */
export type SummaryMessage = { from: string; at: string; text: string; mentionsReader: boolean };

export type SummaryRequest = { language: string; messages: SummaryMessage[] };

export type CatchUpServices = {
  /** The Student's Preferred Language, or null if they have not set one. */
  preferredLanguage(studentId: string): Promise<string | null>;
  /** The newest `limit` messages of a chat, oldest first, or null when the Student is not a member of it. */
  latestMessages(cid: string, studentId: string, limit: number): Promise<ChatMessage[] | null>;
  /** Students this Student has blocked in chat. */
  blockedStudentIds(studentId: string): Promise<string[]>;
  /** Uses up one of today's Catch-ups, or answers false when none are left. */
  claimCatchUp(studentId: string, dailyLimit: number): Promise<boolean>;
  /** Gives back a Catch-up that could not be made. */
  releaseCatchUp(studentId: string): Promise<void>;
  /** Asks Claude for the bullets. */
  summarize(request: SummaryRequest): Promise<string[]>;
};

/** Messages Students wrote, as opposed to deleted ones, system notices ("Ana joined") and errors. */
const summarizedTypes = new Set(['regular', 'reply']);

/** A Stream channel cid: Section Chats and Direct Messages are all "messaging" channels. */
const cidPattern = /^messaging:[\w!-]{1,64}$/;

const languagePattern = /^[\p{L} ()_-]{2,40}$/u;

export async function catchUp(services: CatchUpServices, studentId: string, body: Record<string, unknown>) {
  const cid = body.cid;
  if (typeof cid !== 'string' || !cidPattern.test(cid)) {
    throw new ServerFunctionError(400, 'Send the cid of the chat to catch up on.');
  }
  // When the Student last read the chat. The app notes it before opening the chat marks everything read.
  // Trusting it is safe: it only chooses which messages of a chat the Student is in to summarize.
  const since = typeof body.since === 'string' ? new Date(body.since) : null;
  if (!since || Number.isNaN(since.getTime())) {
    throw new ServerFunctionError(400, 'Send since, the time the chat was last read.');
  }
  // The phone's language, used when the Student has no Preferred Language, as Translate does.
  const requestedLanguage =
    typeof body.language === 'string' && languagePattern.test(body.language) ? body.language : null;
  const language = (await services.preferredLanguage(studentId)) ?? requestedLanguage ?? 'English';

  const { maxMessages } = catchUpSettings;
  const latest = await services.latestMessages(cid, studentId, maxMessages + 1);
  if (latest === null) {
    throw new ServerFunctionError(404, 'That chat does not exist.');
  }
  // One more message than a Catch-up reads is fetched: if even the oldest of them is unread, there were more.
  const truncated = latest.length > maxMessages && new Date(latest[0].createdAt) > since;
  // The reader's own messages are never unread to them.
  const unread = latest
    .filter((message) => new Date(message.createdAt) > since && message.authorId !== studentId)
    .slice(-maxMessages);
  const blocked = new Set(await services.blockedStudentIds(studentId));
  const readable = unread.filter(
    (message) =>
      summarizedTypes.has(message.type) && message.text.trim().length > 0 && !blocked.has(message.authorId),
  );
  const messages = readable.map((message) => ({
    from: message.authorName,
    at: message.createdAt,
    text: message.text,
    mentionsReader: message.mentionedIds.includes(studentId),
  }));

  if (messages.length === 0) {
    throw new ServerFunctionError(400, 'There are no new messages to catch up on.');
  }

  // Claimed only now, so a refused or empty request never costs the Student one of today's Catch-ups.
  if (!(await services.claimCatchUp(studentId, catchUpSettings.dailyLimit))) {
    throw new ServerFunctionError(
      429,
      `You have used all ${catchUpSettings.dailyLimit} of today’s Catch-ups. You can get more tomorrow.`,
    );
  }
  let bullets: string[];
  try {
    bullets = await services.summarize({ language, messages });
  } catch (error) {
    await services.releaseCatchUp(studentId);
    throw error;
  }
  return { bullets, language, messageCount: messages.length, truncated };
}
