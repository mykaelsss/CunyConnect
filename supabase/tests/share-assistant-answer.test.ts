// Share to chat (#65): the rules, with fake services in place of Stream and the database.
import { describe, expect, it } from 'vitest';

import { ASSISTANT, type AssistantPost } from '../functions/_shared/assistant.ts';
import {
  shareAssistantAnswer,
  type AnswerMessage,
  type ShareServices,
} from '../functions/share-assistant-answer/handler.ts';

const ana = '00000000-0000-4000-8000-000000000001';
const bea = '00000000-0000-4000-8000-000000000002';
const sectionChat = 'messaging:section-htr-spring-2027-12345';
const answerText = 'You have PSYCH 10000 on Monday and Wednesday, 10:00 to 11:15, in HW 615.';

/** Ana's private answer to her question q1, and an ordinary Assistant Chat reply that was never a Section Chat question. */
const answers: AnswerMessage[] = [
  { id: 'answer-1', cid: `messaging:assistant-${ana}`, authorId: ASSISTANT.id, type: 'regular', text: answerText },
  { id: 'chat-reply', cid: `messaging:assistant-${ana}`, authorId: ASSISTANT.id, type: 'regular', text: 'Hi!' },
  { id: 'anas-own', cid: `messaging:assistant-${ana}`, authorId: ana, type: 'regular', text: 'Thanks' },
];

function fakeServices(options: { enrolled?: boolean; failPost?: boolean } = {}) {
  const shared = new Set<string>();
  const posts: AssistantPost[] = [];
  const marked: [string, string][] = [];
  const services: ShareServices = {
    async readAnswer(id) {
      return answers.find((answer) => answer.id === id) ?? null;
    },
    async startShare(answerId, studentId) {
      if (answerId !== 'answer-1' || studentId !== ana) return { status: 'not-found' };
      if (shared.has(answerId)) return { status: 'already-shared' };
      shared.add(answerId);
      return { status: 'sharing', questionMessageId: 'q1', sectionCid: sectionChat };
    },
    async releaseShare(answerId) {
      shared.delete(answerId);
    },
    async isInSectionChat(cid, studentId) {
      return (options.enrolled ?? true) && cid === sectionChat && studentId === ana;
    },
    async studentName(id) {
      return id === ana ? 'Ana' : 'Bea';
    },
    async postMessage(post) {
      if (options.failPost) throw new Error('Stream is down');
      posts.push(post);
    },
    async markShared(answerId, sharedMessageId) {
      marked.push([answerId, sharedMessageId]);
    },
  };
  return { services, posts, shared, marked };
}

describe('Share to chat', () => {
  it('posts the unchanged answer into the Section Chat, quoting the question and naming the Student', async () => {
    const fake = fakeServices();

    const result = await shareAssistantAnswer(fake.services, ana, { messageId: 'answer-1' });

    expect(fake.posts).toEqual([
      {
        id: expect.any(String),
        cid: sectionChat,
        text: `@Ana shared my answer:\n\n${answerText}`,
        quotedMessageId: 'q1',
        mentionedId: ana,
        data: { shared_by: ana },
      },
    ]);
    // Where the app takes the Student back to.
    expect(result).toEqual({ cid: sectionChat, messageId: fake.posts[0].id });
    expect(fake.marked).toEqual([['answer-1', fake.posts[0].id]]);
  });

  it('shares each answer once', async () => {
    const fake = fakeServices();

    await shareAssistantAnswer(fake.services, ana, { messageId: 'answer-1' });
    const again = shareAssistantAnswer(fake.services, ana, { messageId: 'answer-1' });

    await expect(again).rejects.toMatchObject({ status: 409, message: 'You already shared this answer.' });
    expect(fake.posts).toHaveLength(1);
  });

  it('refuses a Student who has left the Section, and lets them try again later', async () => {
    const fake = fakeServices({ enrolled: false });

    await expect(shareAssistantAnswer(fake.services, ana, { messageId: 'answer-1' })).rejects.toMatchObject({
      status: 403,
      message: 'You are no longer in that Section, so you cannot share into its chat.',
    });
    expect(fake.posts).toEqual([]);
    expect(fake.shared.size).toBe(0);
  });

  it("refuses another Student's answer, and messages that are not a private answer", async () => {
    const fake = fakeServices();

    for (const messageId of ['chat-reply', 'anas-own', 'missing']) {
      await expect(shareAssistantAnswer(fake.services, ana, { messageId })).rejects.toMatchObject({ status: 404 });
    }
    await expect(shareAssistantAnswer(fake.services, bea, { messageId: 'answer-1' })).rejects.toMatchObject({
      status: 404,
    });
    expect(fake.posts).toEqual([]);
  });

  it('can be shared again when posting fails', async () => {
    const fake = fakeServices({ failPost: true });

    await expect(shareAssistantAnswer(fake.services, ana, { messageId: 'answer-1' })).rejects.toThrow('Stream is down');

    expect(fake.shared.size).toBe(0);
  });

  it('asks for a message id', async () => {
    const fake = fakeServices();
    await expect(shareAssistantAnswer(fake.services, ana, {})).rejects.toMatchObject({ status: 400 });
  });
});
