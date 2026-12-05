// Send to chat for Assistant drafts (#15): the rules, with fake services in place of Stream and the database.
import { describe, expect, it } from 'vitest';

import type { AssistantPost } from '../functions/_shared/assistant.ts';
import { sendAssistantDraft, type DraftServices } from '../functions/send-assistant-draft/handler.ts';

const ana = '00000000-0000-4000-8000-000000000001';
const bea = '00000000-0000-4000-8000-000000000002';
const draft = '11111111-1111-4111-8111-111111111111';
const sectionChat = 'messaging:section-htr-spring-2027-12345';
const sectionName = 'PSYCH 10000 · Introduction to Psychology';
const text = 'Study group Monday at 11:15 or Wednesday at 9:00? Which works?';

function fakeServices(options: { enrolled?: boolean; failPost?: boolean; losePostResponse?: boolean } = {}) {
  const sent = new Set<string>();
  const posts: AssistantPost[] = [];
  const marked: [string, string][] = [];
  const services: DraftServices = {
    async startSend(id, studentId) {
      if (id !== draft || studentId !== ana) return { status: 'not-found' };
      if (sent.has(id)) return { status: 'already-sent' };
      sent.add(id);
      return { status: 'sending', sectionCid: sectionChat, sectionName, text };
    },
    async releaseSend(id) {
      sent.delete(id);
    },
    async isInSectionChat(cid, studentId) {
      return (options.enrolled ?? true) && cid === sectionChat && studentId === ana;
    },
    async studentName(id) {
      return id === ana ? 'Ana' : 'Bea';
    },
    async postMessage(post) {
      if (options.failPost) throw new Error('Stream is down');
      if (posts.some(({ id }) => id === post.id)) return;
      posts.push(post);
      if (options.losePostResponse) throw new Error('Stream response was lost');
    },
    async markSent(id, sentMessageId) {
      marked.push([id, sentMessageId]);
    },
  };
  return { services, posts, sent, marked };
}

describe('Send to chat for a draft', () => {
  it('posts the draft into its Section Chat as CUNYConnect, naming the Student', async () => {
    const fake = fakeServices();

    const result = await sendAssistantDraft(fake.services, ana, { draftId: draft });

    expect(fake.posts).toEqual([
      {
        id: expect.any(String),
        cid: sectionChat,
        text: `@Ana asked me to send this:\n\n${text}`,
        mentionedId: ana,
        data: { sent_for: ana },
      },
    ]);
    expect(result).toEqual({ cid: sectionChat, messageId: fake.posts[0].id });
    // The app shows the draft as sent.
    expect(fake.marked).toEqual([[draft, fake.posts[0].id]]);
  });

  it('sends each draft once', async () => {
    const fake = fakeServices();

    await sendAssistantDraft(fake.services, ana, { draftId: draft });
    await expect(sendAssistantDraft(fake.services, ana, { draftId: draft })).rejects.toMatchObject({ status: 409 });
    expect(fake.posts).toHaveLength(1);
  });

  it("does not send another Student's draft", async () => {
    const fake = fakeServices();

    await expect(sendAssistantDraft(fake.services, bea, { draftId: draft })).rejects.toMatchObject({ status: 404 });
    expect(fake.posts).toEqual([]);
  });

  it('does not send into a Section the Student has left, and lets them send it after rejoining', async () => {
    const fake = fakeServices({ enrolled: false });

    await expect(sendAssistantDraft(fake.services, ana, { draftId: draft })).rejects.toMatchObject({ status: 403 });
    expect(fake.posts).toEqual([]);
    expect(fake.sent.has(draft)).toBe(false);
  });

  it('can send again when the message could not be posted', async () => {
    const fake = fakeServices({ failPost: true });

    await expect(sendAssistantDraft(fake.services, ana, { draftId: draft })).rejects.toThrow('Stream is down');
    expect(fake.sent.has(draft)).toBe(false);
  });

  it('reuses the outgoing message ID when Stream accepted the post but the response was lost', async () => {
    const fake = fakeServices({ losePostResponse: true });

    await expect(sendAssistantDraft(fake.services, ana, { draftId: draft })).rejects.toThrow('Stream response was lost');
    const result = await sendAssistantDraft(fake.services, ana, { draftId: draft });

    expect(fake.posts).toHaveLength(1);
    expect(result.messageId).toBe(fake.posts[0].id);
    expect(fake.marked).toEqual([[draft, result.messageId]]);
  });

  it('asks for a draft id', async () => {
    const fake = fakeServices();

    for (const body of [{}, { draftId: 'not-a-uuid' }, { draftId: 42 }]) {
      await expect(sendAssistantDraft(fake.services, ana, body)).rejects.toMatchObject({ status: 400 });
    }
  });
});
