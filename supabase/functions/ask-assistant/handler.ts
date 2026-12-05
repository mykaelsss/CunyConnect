// @CUNYConnect (#64): a Student mentions the Assistant in a Section Chat and it replies in that chat.
// The rules, with every outside service passed in, so tests can swap in fakes.
// Everyone in the chat reads the reply, so it may use only what every member can already see (ADR 0003):
// the chat's recent messages, the Section's details, and the Campus's Clubs and Events. Never a Schedule.
import { ServerFunctionError } from '../_shared/validation.ts';

export const assistantSettings = {
  /** How many of the chat's latest messages the Assistant reads, the question included. */
  recentMessages: 30,
  /** Questions each Student may ask the Assistant a day, shared with the Assistant Chat. */
  dailyQuestions: 20,
  /** How often the chat is told again that CUNYConnect is typing. Stream hides the indicator 7 seconds after the last one. */
  typingEveryMs: 3_000,
};

/** The Stream user the Assistant posts as. Students see it as CUNYConnect. */
export const ASSISTANT = { id: 'cuny-connect-assistant', name: 'CUNYConnect' };

/** Where the Assistant's profile picture lives: public app-images bucket, file in supabase/storage/app-images. */
export const ASSISTANT_IMAGE_PATH = 'app-images/cuny-connect-assistant.png';

/** The Assistant as Stream should show it, with its picture loaded from the Supabase URL the app reaches. */
export function assistantChatUser(storageUrl: string) {
  return { ...ASSISTANT, image: `${storageUrl}/storage/v1/object/public/${ASSISTANT_IMAGE_PATH}` };
}

/** "@CUNYConnect" as its own word, not inside an email address such as help@CUNYConnect.edu. */
const mentionPattern = /(?<![\w@.])@cunyconnect(?![\w@])/i;

export function mentionsAssistant(text: string): boolean {
  return mentionPattern.test(text);
}

/** A chat message as Stream returns it, reduced to what the Assistant needs. */
export type ChatMessage = {
  id: string;
  /** The chat it is in, such as "messaging:section-htr-spring-2027-12345". */
  cid: string;
  /** Stream's message type: "regular", "reply", "deleted", "system", "error" and so on. */
  type: string;
  text: string;
  /** ISO timestamp. */
  createdAt: string;
  authorId: string;
  authorName: string;
};

/** What every member of a Section Chat can see about its Section. */
export type SectionDetails = {
  campusId: string;
  campusName: string;
  term: string;
  /** Such as "PSYCH 10000 · Introduction to Psychology". */
  course: string;
  sectionCode: string;
  instructor: string | null;
  instructionMode: string;
  meetings: { days: string[]; startTime: string; endTime: string; room: string | null }[];
};

export type ClubInfo = { name: string; categories: string[]; meetingMode: string | null; description: string };

export type EventInfo = {
  title: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  host: string | null;
  description: string;
};

/** Everything Claude gets for one question. All of it is visible to every member of the chat. */
export type AssistantQuestion = {
  askerName: string;
  question: string;
  messages: { from: string; at: string; text: string }[];
  section: SectionDetails;
  clubs: ClubInfo[];
  events: EventInfo[];
};

export type AssistantServices = {
  readMessage(messageId: string): Promise<ChatMessage | null>;
  /** The Section a Section Chat belongs to, or null when the Student is not enrolled in it. */
  sectionForChat(cid: string, studentId: string): Promise<SectionDetails | null>;
  /** Up to `limit` messages of a chat, oldest first, ending with the message `upToMessageId`. */
  recentMessages(cid: string, upToMessageId: string, limit: number): Promise<ChatMessage[]>;
  blockedStudentIds(studentId: string): Promise<string[]>;
  campusClubs(campusId: string): Promise<ClubInfo[]>;
  /** Upcoming Events for Students of this Campus: its own and CUNY-wide ones. */
  campusEvents(campusId: string): Promise<EventInfo[]>;
  /** Marks a mention as being answered, or answers false when it already was. */
  startAnswer(messageId: string, studentId: string): Promise<boolean>;
  /** Lets a mention be answered again, after a reply that could not be made. */
  forgetAnswer(messageId: string): Promise<void>;
  /** Uses up one of today's questions, or answers false when none are left. */
  claimQuestion(studentId: string, dailyLimit: number): Promise<boolean>;
  releaseQuestion(studentId: string): Promise<void>;
  /** Asks Claude. */
  answer(question: AssistantQuestion): Promise<string>;
  postReply(reply: { cid: string; text: string; quotedMessageId: string; mentionedId: string }): Promise<void>;
  /** Shows, or stops showing, "CUNYConnect is typing" to everyone in the chat. */
  typing(cid: string, typing: boolean): Promise<void>;
};

/**
 * Shows CUNYConnect typing in the chat until the returned function is called.
 * The indicator is only a courtesy, so a failure to show it is logged and never stops the answer.
 */
function showTyping(services: AssistantServices, cid: string): () => Promise<void> {
  // One event at a time, in order, so a late "typing" can never arrive after "stopped typing".
  let sent: Promise<void> = Promise.resolve();
  const send = (typing: boolean) =>
    (sent = sent.then(() =>
      services.typing(cid, typing).catch((error) => console.warn('Could not show CUNYConnect typing:', error)),
    ));
  void send(true);
  const again = setInterval(() => void send(true), assistantSettings.typingEveryMs);
  return () => {
    clearInterval(again);
    return send(false);
  };
}

/** Messages Students wrote, as opposed to deleted ones, system notices ("Ana joined") and errors. */
const readableTypes = new Set(['regular', 'reply']);

/** Section Chats only: Direct Messages start with "dm-" and Club chats with "club-". */
const sectionChatPattern = /^messaging:section-/;

export type AskResult = { status: 'answered' | 'already-answered' | 'ignored' };

export async function askAssistant(
  services: AssistantServices,
  studentId: string,
  body: Record<string, unknown>,
): Promise<AskResult> {
  const messageId = body.messageId;
  if (typeof messageId !== 'string' || !/^[\w-]{1,255}$/.test(messageId)) {
    throw new ServerFunctionError(400, 'Send the messageId of the message that mentions @CUNYConnect.');
  }
  const question = await services.readMessage(messageId);
  if (!question) {
    throw new ServerFunctionError(404, 'That message does not exist.');
  }
  // Only the Student who wrote a message can ask about it. The Assistant is never a Student, so its own
  // replies, which may name @CUNYConnect, can never set off another reply.
  if (question.authorId !== studentId) {
    throw new ServerFunctionError(403, 'You can only ask about your own message.');
  }
  // A question is a message in the main chat. Thread replies ("reply") are not, since the answer goes to the main chat.
  if (
    !sectionChatPattern.test(question.cid) ||
    question.type !== 'regular' ||
    !mentionsAssistant(question.text)
  ) {
    return { status: 'ignored' };
  }
  const section = await services.sectionForChat(question.cid, studentId);
  if (!section) {
    throw new ServerFunctionError(403, 'You are not in that Section Chat.');
  }

  // Marked first, so a second call for the same mention never spends a question or posts a second reply.
  if (!(await services.startAnswer(messageId, studentId))) {
    return { status: 'already-answered' };
  }
  if (!(await services.claimQuestion(studentId, assistantSettings.dailyQuestions))) {
    await services.forgetAnswer(messageId);
    throw new ServerFunctionError(
      429,
      `You have asked CUNYConnect ${assistantSettings.dailyQuestions} questions today, the most for one day. You can ask more tomorrow.`,
    );
  }

  const stopTyping = showTyping(services, question.cid);
  try {
    const [recent, blocked, clubs, events] = await Promise.all([
      services.recentMessages(question.cid, messageId, assistantSettings.recentMessages),
      services.blockedStudentIds(studentId),
      services.campusClubs(section.campusId),
      services.campusEvents(section.campusId),
    ]);
    const blockedIds = new Set(blocked);
    const messages = recent
      .filter(
        (message) =>
          readableTypes.has(message.type) && message.text.trim().length > 0 && !blockedIds.has(message.authorId),
      )
      .map((message) => ({ from: message.authorName, at: message.createdAt, text: message.text }));

    const answer = await services.answer({
      askerName: question.authorName,
      question: question.text,
      messages,
      section,
      clubs,
      events,
    });
    await services.postReply({
      cid: question.cid,
      text: `@${question.authorName} ${answer}`,
      quotedMessageId: messageId,
      mentionedId: studentId,
    });
  } catch (error) {
    await Promise.all([services.releaseQuestion(studentId), services.forgetAnswer(messageId)]);
    throw error;
  } finally {
    await stopTyping();
  }
  return { status: 'answered' };
}
