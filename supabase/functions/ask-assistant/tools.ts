// Assistant actions (#15): the tools Claude may use in a Student's Assistant Chat, and only there (ADR 0003).
// Each one runs with the Student's own permissions (ADR 0002): it reaches only the Section Chats they are in, and
// it reads only their own Schedule, never a Classmate's.
import { findFreeTimes } from './free-times.ts';
import type { AssistantServices, StudentSchedule } from './handler.ts';
import { sectionResources } from './resources.ts';

/** A tool Claude can call. `run` answers what Claude reads back, or throws an AssistantToolError it is told about. */
export type AssistantTool = {
  name: string;
  description: string;
  /** JSON Schema of the input. */
  inputSchema: Record<string, unknown>;
  run(input: Record<string, unknown>): Promise<unknown>;
};

/** A tool call that cannot be done, with a message Claude reads and can pass on to the Student. */
export class AssistantToolError extends Error {}

/** A message Claude drafted for one of the Student's Section Chats. It is posted only when they tap Send. */
export type AssistantDraft = {
  id: string;
  studentId: string;
  sectionCid: string;
  /** The Section Chat's name, such as "PSYCH 10000 · Introduction to Psychology". */
  sectionName: string;
  text: string;
};

export const draftSettings = {
  /** Drafts per answer, so one question cannot fill the Assistant Chat with them. */
  maxDrafts: 2,
  maxLength: 1000,
};

/**
 * The tools for one answer in the Student's Assistant Chat, and the drafts Claude makes with them.
 * A Student with no Sections gets no tools, since every one of them works on a Section Chat.
 */
export function assistantTools(
  services: Pick<AssistantServices, 'now' | 'chatHistory' | 'blockedStudentIds'>,
  studentId: string,
  schedule: StudentSchedule,
): { tools: AssistantTool[]; drafts: AssistantDraft[] } {
  const drafts: AssistantDraft[] = [];
  const chats = [...new Set(schedule.sections.map((section) => section.chatCid))];
  if (chats.length === 0) return { tools: [], drafts };

  const sectionChatInput = {
    type: 'string',
    enum: chats,
    description: "One of the Student's Section Chats: the chatCid of a Section in their schedule.",
  };
  /** The Section a tool call names, as long as the Student is in it. */
  const sectionOf = (input: Record<string, unknown>) => {
    const section = schedule.sections.find((candidate) => candidate.chatCid === input.sectionChat);
    if (!section) throw new AssistantToolError('That is not one of your Section Chats.');
    return section;
  };

  const tools: AssistantTool[] = [
    {
      name: 'find_free_times',
      description:
        "Finds times in the next seven days when the Student has no class, for a study group for one of their Sections. " +
        'It reads only the Student\'s own Schedule, never a Classmate\'s, so it cannot say when Classmates are free. ' +
        "The first times are right before or after the Section's meetings. Times are in New York.",
      inputSchema: {
        type: 'object',
        properties: {
          sectionChat: sectionChatInput,
          minutes: { type: 'integer', minimum: 30, maximum: 180, description: 'How long the study group meets. 60 if not said.' },
        },
        required: ['sectionChat'],
        additionalProperties: false,
      },
      async run(input) {
        const section = sectionOf(input);
        const minutes = typeof input.minutes === 'number' ? Math.min(180, Math.max(30, Math.round(input.minutes))) : 60;
        return {
          section: section.course,
          times: findFreeTimes({ sections: schedule.sections, sectionChat: section.chatCid, minutes, now: services.now() }),
        };
      },
    },
    {
      name: 'search_resources',
      description:
        "Searches the Resources shared in one of the Student's Section Chats: its pinned syllabus and course book, " +
        'and the files and links people shared. It does not search what people wrote.',
      inputSchema: {
        type: 'object',
        properties: {
          sectionChat: sectionChatInput,
          query: { type: 'string', description: 'Words in the title or address, such as "midterm". Leave out to list them all.' },
        },
        required: ['sectionChat'],
        additionalProperties: false,
      },
      async run(input) {
        const section = sectionOf(input);
        const [history, blocked] = await Promise.all([
          services.chatHistory(section.chatCid, studentId),
          services.blockedStudentIds(studentId),
        ]);
        const blockedIds = new Set(blocked);
        const shared = sectionResources(
          history.filter((message) => !blockedIds.has(message.user?.id ?? '')),
          typeof input.query === 'string' ? input.query : null,
        );
        return { section: section.course, ...shared };
      },
    },
    {
      name: 'draft_message',
      description:
        "Drafts a message for one of the Student's Section Chats. It is shown to the Student with a Send button and is " +
        'posted, by CUNYConnect naming the Student, only if they tap Send. It is never posted for them otherwise, ' +
        `even if they say yes in this chat. At most ${draftSettings.maxDrafts} drafts per answer.`,
      inputSchema: {
        type: 'object',
        properties: {
          sectionChat: sectionChatInput,
          text: { type: 'string', maxLength: draftSettings.maxLength, description: 'The message, written as the Student.' },
        },
        required: ['sectionChat', 'text'],
        additionalProperties: false,
      },
      async run(input) {
        const section = sectionOf(input);
        const text = typeof input.text === 'string' ? input.text.trim() : '';
        if (!text) throw new AssistantToolError('Write the message to draft.');
        if (text.length > draftSettings.maxLength) {
          throw new AssistantToolError(`Keep the message under ${draftSettings.maxLength} characters.`);
        }
        if (drafts.length >= draftSettings.maxDrafts) {
          throw new AssistantToolError(`You can draft at most two messages for one answer.`);
        }
        drafts.push({ id: crypto.randomUUID(), studentId, sectionCid: section.chatCid, sectionName: section.course, text });
        return { status: 'drafted', note: 'The Student sees it with a Send button. Nothing is posted until they tap Send.' };
      },
    },
  ];
  return { tools, drafts };
}
