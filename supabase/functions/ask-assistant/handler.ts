// The Assistant answering a Student, with every outside service passed in, so tests can swap in fakes.
// Two places to ask it:
// - @CUNYConnect in a Section Chat (#64). Everyone in the chat reads the reply, so it may use only what every member
//   can already see (ADR 0003): the chat's recent messages, the Section's details, and the Campus's Clubs and Events.
// - The Student's own Assistant Chat (#65), which may also use their Sections and Schedule, but never reads their
//   Section Chats or Direct Messages.
import { ASSISTANT, assistantChatCid, type AssistantPost } from '../_shared/assistant.ts';
import type { StreamMessage } from './resources.ts';
import { assistantTools, type AssistantDraft, type AssistantTool } from './tools.ts';
import { ServerFunctionError } from '../_shared/validation.ts';

export { ASSISTANT } from '../_shared/assistant.ts';

export const assistantSettings = {
  /** How many of the chat's latest messages the Assistant reads, the question included, in either chat. */
  recentMessages: 30,
  /** Questions each Student may ask the Assistant a day, shared with the Assistant Chat. */
  dailyQuestions: 20,
  /** How often the chat is told again that CUNYConnect is typing. Stream hides the indicator 7 seconds after the last one. */
  typingEveryMs: 3_000,
};

/** "@CUNYConnect" as its own word, not inside an email address such as help@CUNYConnect.edu. */
const mentionPattern = /(?<![\w@.])@cunyconnect(?![\w@])/i;

export function mentionsAssistant(text: string): boolean {
  return mentionPattern.test(text);
}

export { AssistantToolError, type AssistantDraft, type AssistantTool } from './tools.ts';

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

/** One of the Student's Sections, with its meeting times and its Section Chat. */
export type ScheduleSection = Omit<SectionDetails, 'campusId' | 'campusName'> & {
  /** The Section Chat's cid, such as "messaging:section-htr-spring-2027-12345". */
  chatCid: string;
};

/** The Student's Sections in every Term, on their Home Campus. Only ever shown to that Student. */
export type StudentSchedule = { campusId: string; campusName: string; sections: ScheduleSection[] };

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

/**
 * Everything Claude gets for a question answered privately, in the Student's Assistant Chat.
 * Their own information, and nothing about any other Student.
 */
export type PrivateQuestion = {
  studentName: string;
  question: string;
  /** The Section Chat the question was asked in, such as "PSYCH 10000 · Introduction to Psychology", or null. */
  askedIn: string | null;
  /** The Assistant Chat's recent messages, the Student's and CUNYConnect's. */
  messages: { from: string; at: string; text: string }[];
  schedule: StudentSchedule;
  clubs: ClubInfo[];
  events: EventInfo[];
};

export type AssistantServices = {
  now(): Date;
  readMessage(messageId: string): Promise<ChatMessage | null>;
  /** The Section a Section Chat belongs to, or null when the Student is not enrolled in it. */
  sectionForChat(cid: string, studentId: string): Promise<SectionDetails | null>;
  /** Up to `limit` messages of a chat, oldest first, ending with the message `upToMessageId`, or the latest when null. */
  recentMessages(cid: string, upToMessageId: string | null, limit: number): Promise<ChatMessage[]>;
  /** The Student's Sections and Schedule, or null when they are not a Student. */
  studentSchedule(studentId: string): Promise<StudentSchedule | null>;
  blockedStudentIds(studentId: string): Promise<string[]>;
  /** A Section Chat's latest messages, as Stream returns them, for its Resources. */
  chatHistory(cid: string, studentId: string): Promise<StreamMessage[]>;
  /** Saves a draft so it can be sent once, when the Student taps Send. */
  recordDraft(draft: AssistantDraft): Promise<void>;
  campusClubs(campusId: string): Promise<ClubInfo[]>;
  /** Upcoming Events for Students of this Campus: its own and CUNY-wide ones. */
  campusEvents(campusId: string): Promise<EventInfo[]>;
  /** Marks a mention as being answered, or answers false when it already was. */
  startAnswer(messageId: string, studentId: string): Promise<boolean>;
  /** Lets a mention be answered again, after a reply that could not be made. */
  forgetAnswer(messageId: string): Promise<void>;
  /** Notes which Assistant Chat message privately answers a Section Chat question, so it can be shared once. */
  recordPrivateAnswer(questionMessageId: string, answerMessageId: string, sectionCid: string): Promise<void>;
  /** Makes sure the Student has their Assistant Chat, and answers its cid. */
  openAssistantChat(studentId: string): Promise<string>;
  /** Uses up one of today's questions, or answers false when none are left. */
  claimQuestion(studentId: string, dailyLimit: number): Promise<boolean>;
  releaseQuestion(studentId: string): Promise<void>;
  /** Asks Claude, with only what the Section Chat's members can see. It also says whether the question needs the asker's own information. */
  answerInSection(question: AssistantQuestion): Promise<{ needsOwnInformation: boolean; text: string }>;
  /**
   * Asks Claude, with the Student's own information, for their Assistant Chat.
   * Claude may use the tools while it answers; an answer from a Section Chat mention gets none.
   */
  answerPrivately(question: PrivateQuestion, tools: AssistantTool[]): Promise<string>;
  postMessage(post: AssistantPost): Promise<void>;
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

export type AskResult = { status: 'answered' | 'answered-privately' | 'already-answered' | 'ignored' };

export async function askAssistant(
  services: AssistantServices,
  studentId: string,
  body: Record<string, unknown>,
): Promise<AskResult> {
  const messageId = body.messageId;
  if (typeof messageId !== 'string' || !/^[\w-]{1,255}$/.test(messageId)) {
    throw new ServerFunctionError(400, 'Send the messageId of the message that asks CUNYConnect.');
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
  // A question is a text message in the main chat. Thread replies ("reply") are not, since the answer goes to the main chat.
  if (question.type !== 'regular' || !question.text.trim()) {
    return { status: 'ignored' };
  }
  if (question.cid === assistantChatCid(studentId)) {
    return answerInAssistantChat(services, studentId, question);
  }
  if (sectionChatPattern.test(question.cid) && mentionsAssistant(question.text)) {
    return answerMention(services, studentId, question);
  }
  return { status: 'ignored' };
}

/**
 * Marks a question as being answered and uses up one of today's questions.
 * Answers false when the question was already answered; throws at the daily limit.
 */
async function startQuestion(services: AssistantServices, studentId: string, messageId: string): Promise<boolean> {
  // Marked first, so a second call for the same question never spends a question or posts a second reply.
  if (!(await services.startAnswer(messageId, studentId))) {
    return false;
  }
  if (!(await services.claimQuestion(studentId, assistantSettings.dailyQuestions))) {
    await services.forgetAnswer(messageId);
    throw new ServerFunctionError(
      429,
      `You have asked CUNYConnect ${assistantSettings.dailyQuestions} questions today, the most for one day. You can ask more tomorrow.`,
    );
  }
  return true;
}

/** Gives back the question and lets it be asked again, after an answer that could not be made. */
function undoQuestion(services: AssistantServices, studentId: string, messageId: string) {
  return Promise.all([services.releaseQuestion(studentId), services.forgetAnswer(messageId)]);
}

/** The chat messages Claude reads: text Students (or CUNYConnect) wrote, from no one the asker blocked. */
function readable(messages: ChatMessage[], blockedIds: Set<string> = new Set()) {
  return messages
    .filter(
      (message) =>
        readableTypes.has(message.type) && message.text.trim().length > 0 && !blockedIds.has(message.authorId),
    )
    .map((message) => ({ from: message.authorName, at: message.createdAt, text: message.text }));
}

/**
 * What Claude gets to answer a Student privately: their Assistant Chat, ending with `upToMessageId` (or its latest
 * message), their Schedule, and their Home Campus's Clubs and Events. Never a Section Chat or Direct Message.
 */
async function privateQuestion(
  services: AssistantServices,
  studentId: string,
  question: ChatMessage,
  askedIn: string | null,
  upToMessageId: string | null,
): Promise<PrivateQuestion> {
  const schedule = await services.studentSchedule(studentId);
  if (!schedule) {
    throw new ServerFunctionError(403, 'Only Students can ask CUNYConnect.');
  }
  const [recent, clubs, events] = await Promise.all([
    services.recentMessages(assistantChatCid(studentId), upToMessageId, assistantSettings.recentMessages),
    services.campusClubs(schedule.campusId),
    services.campusEvents(schedule.campusId),
  ]);
  return {
    studentName: question.authorName,
    question: question.text,
    askedIn,
    messages: readable(recent),
    schedule,
    clubs,
    events,
  };
}

/** A question the Student asked in their own Assistant Chat, answered there. */
async function answerInAssistantChat(
  services: AssistantServices,
  studentId: string,
  question: ChatMessage,
): Promise<AskResult> {
  if (!(await startQuestion(services, studentId, question.id))) {
    return { status: 'already-answered' };
  }
  const stopTyping = showTyping(services, question.cid);
  try {
    const [{ answer, drafts }] = await Promise.all([
      privateQuestion(services, studentId, question, null, question.id).then(async (q) => {
        const actions = assistantTools(services, studentId, q.schedule);
        return { answer: await services.answerPrivately(q, actions.tools), drafts: actions.drafts };
      }),
      // Makes sure only the Student and CUNYConnect are in the chat before anything private goes into it.
      services.openAssistantChat(studentId),
    ]);
    // Saved before they are shown, so every Send button shown can send its draft.
    for (const draft of drafts) await services.recordDraft(draft);
    await services.postMessage({ cid: question.cid, text: answer });
    for (const draft of drafts) {
      await services.postMessage({
        id: draft.id,
        cid: question.cid,
        text: draft.text,
        // The app shows a "Send to <Section Chat>" button under it.
        data: { assistant_draft: { cid: draft.sectionCid, name: draft.sectionName } },
      });
    }
  } catch (error) {
    await undoQuestion(services, studentId, question.id);
    throw error;
  } finally {
    await stopTyping();
  }
  return { status: 'answered' };
}

/** @CUNYConnect in a Section Chat: answered in the chat, with only what every member can see. */
async function answerMention(services: AssistantServices, studentId: string, question: ChatMessage): Promise<AskResult> {
  const section = await services.sectionForChat(question.cid, studentId);
  if (!section) {
    throw new ServerFunctionError(403, 'You are not in that Section Chat.');
  }
  if (!(await startQuestion(services, studentId, question.id))) {
    return { status: 'already-answered' };
  }

  /** Claude's note, in the language of the question, that the answer was sent privately. */
  let note: string;
  const stopTyping = showTyping(services, question.cid);
  try {
    const [recent, blocked, clubs, events] = await Promise.all([
      services.recentMessages(question.cid, question.id, assistantSettings.recentMessages),
      services.blockedStudentIds(studentId),
      services.campusClubs(section.campusId),
      services.campusEvents(section.campusId),
    ]);
    const answer = await services.answerInSection({
      askerName: question.authorName,
      question: question.text,
      messages: readable(recent, new Set(blocked)),
      section,
      clubs,
      events,
    });
    if (!answer.needsOwnInformation) {
      await services.postMessage({
        cid: question.cid,
        text: `@${question.authorName} ${answer.text}`,
        quotedMessageId: question.id,
        mentionedId: studentId,
      });
      return { status: 'answered' };
    }
    await answerPrivatelyFromSection(services, studentId, question, section);
    note = answer.text;
  } catch (error) {
    await undoQuestion(services, studentId, question.id);
    throw error;
  } finally {
    await stopTyping();
  }

  // The answer is in the Assistant Chat now, so a failed note never takes it back or spends another question.
  await services
    .postMessage({
      cid: question.cid,
      text: `@${question.authorName} ${note}`,
      quotedMessageId: question.id,
      mentionedId: studentId,
      // The app shows a link under it, which opens the reader's own Assistant Chat, whoever taps it.
      data: { sent_privately_to: studentId },
    })
    .catch((error) => console.error('Could not tell the Section Chat the answer was sent privately:', error));
  return { status: 'answered-privately' };
}

/**
 * Answers a Section Chat question that needs the asker's own information in their Assistant Chat instead (ADR 0003),
 * where they can read it first and choose to share it.
 */
async function answerPrivatelyFromSection(
  services: AssistantServices,
  studentId: string,
  question: ChatMessage,
  section: SectionDetails,
) {
  const [answer, cid] = await Promise.all([
        // No tools here: a mention never sets off an action (ADR 0003).
    privateQuestion(services, studentId, question, section.course, null).then((q) => services.answerPrivately(q, [])),
    services.openAssistantChat(studentId),
  ]);
  // Its id is chosen here and recorded before posting, so a posted answer can always be shared.
  const answerMessageId = crypto.randomUUID();
  await services.recordPrivateAnswer(question.id, answerMessageId, question.cid);
  await services.postMessage({
    id: answerMessageId,
    cid,
    text: answer,
    // The app shows where it was asked above the answer, and offers Share to chat.
    data: { asked_in: { cid: question.cid, name: section.course, question: question.text } },
  });
}
