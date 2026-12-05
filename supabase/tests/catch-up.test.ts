// Catch-up (#63) rules, with fake services in place of Claude, Stream and the database.
import { describe, expect, it } from 'vitest';

import {
  catchUp,
  catchUpSettings,
  type CatchUpServices,
  type ChatMessage,
  type SummaryRequest,
} from '../functions/catch-up/handler.ts';

const reader = '00000000-0000-4000-8000-000000000001';
const classmate = '00000000-0000-4000-8000-000000000002';
const cid = 'messaging:section-1';
const lastRead = new Date('2026-12-01T12:00:00Z');

/** A message `minutes` after the reader last read the chat (negative for before). */
function message(minutes: number, text: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: `msg-${minutes}`,
    type: 'regular',
    text,
    createdAt: new Date(lastRead.getTime() + minutes * 60_000).toISOString(),
    authorId: classmate,
    authorName: 'Ana',
    mentionedIds: [],
    ...overrides,
  };
}

function fakeServices(chat: ChatMessage[], options: { preferred?: string | null; members?: string[] } = {}) {
  const members = options.members ?? [reader, classmate];
  const summaries: SummaryRequest[] = [];
  const blocked = new Set<string>();
  const used = new Map<string, number>();
  let failSummary = false;
  const services: CatchUpServices = {
    async preferredLanguage() {
      return options.preferred ?? null;
    },
    async latestMessages(chatCid, studentId, limit) {
      if (chatCid !== cid || !members.includes(studentId)) return null;
      return chat.slice(-limit);
    },
    async blockedStudentIds() {
      return [...blocked];
    },
    async claimCatchUp(studentId, dailyLimit) {
      const count = used.get(studentId) ?? 0;
      if (count >= dailyLimit) return false;
      used.set(studentId, count + 1);
      return true;
    },
    async releaseCatchUp(studentId) {
      used.set(studentId, (used.get(studentId) ?? 1) - 1);
    },
    async summarize(request) {
      summaries.push(request);
      if (failSummary) throw new Error('Claude is down');
      return [`${request.messages.length} messages in ${request.language}`];
    },
  };
  return {
    services,
    summaries,
    used,
    block: (id: string) => blocked.add(id),
    failNextSummary: () => (failSummary = true),
  };
}

const body = { cid, since: lastRead.toISOString() };

describe('Catch-up', () => {
  it('summarizes only the messages after the last read, in the Preferred Language', async () => {
    const fake = fakeServices(
      [message(-5, 'Already read'), message(1, 'Quiz moved to Friday'), message(2, 'Who has the notes?')],
      { preferred: 'Spanish' },
    );

    const result = await catchUp(fake.services, reader, { ...body, language: 'fr-FR' });

    expect(result).toEqual({
      bullets: ['2 messages in Spanish'],
      language: 'Spanish',
      messageCount: 2,
      truncated: false,
    });
    expect(fake.summaries[0].messages.map((m) => m.text)).toEqual(['Quiz moved to Friday', 'Who has the notes?']);
  });

  it('leaves out deleted, system, photo-only and blocked Students’ messages, and the reader’s own', async () => {
    const blockedStudent = '00000000-0000-4000-8000-000000000003';
    const fake = fakeServices([
      message(1, 'Kept'),
      message(2, '', { type: 'deleted' }),
      message(3, 'Ana joined the chat', { type: 'system' }),
      message(4, '   '),
      message(5, 'Buy my essays', { authorId: blockedStudent, authorName: 'Spammer' }),
      message(6, 'My own reply', { authorId: reader, authorName: 'Me' }),
      message(7, '@Me can you share the slides?', { type: 'reply', mentionedIds: [reader] }),
    ]);
    fake.block(blockedStudent);

    const result = await catchUp(fake.services, reader, body);

    expect(fake.summaries[0].messages).toEqual([
      { from: 'Ana', at: message(1, '').createdAt, text: 'Kept', mentionsReader: false },
      { from: 'Ana', at: message(7, '').createdAt, text: '@Me can you share the slides?', mentionsReader: true },
    ]);
    expect(result.messageCount).toBe(2);
  });

  it('reads only the newest unread messages, and says when there were more', async () => {
    const { maxMessages } = catchUpSettings;
    const chat = Array.from({ length: maxMessages + 50 }, (_, i) => message(i + 1, `Message ${i + 1}`));
    const fake = fakeServices(chat);

    const result = await catchUp(fake.services, reader, body);

    expect(result).toMatchObject({ messageCount: maxMessages, truncated: true });
    const read = fake.summaries[0].messages;
    expect(read[0].text).toBe('Message 51');
    expect(read.at(-1)?.text).toBe(`Message ${maxMessages + 50}`);
  });

  it('does not say there were more when exactly the limit is unread', async () => {
    const { maxMessages } = catchUpSettings;
    const chat = [
      message(-1, 'Read before'),
      ...Array.from({ length: maxMessages }, (_, i) => message(i + 1, `Message ${i + 1}`)),
    ];
    const fake = fakeServices(chat);

    const result = await catchUp(fake.services, reader, body);

    expect(result).toMatchObject({ messageCount: maxMessages, truncated: false });
  });

  it('stops at the daily limit with a clear message', async () => {
    const fake = fakeServices([message(1, 'Quiz moved')]);
    for (let i = 0; i < catchUpSettings.dailyLimit; i++) {
      await catchUp(fake.services, reader, body);
    }

    await expect(catchUp(fake.services, reader, body)).rejects.toMatchObject({
      status: 429,
      message: `You have used all ${catchUpSettings.dailyLimit} of today’s Catch-ups. You can get more tomorrow.`,
    });
    expect(fake.summaries).toHaveLength(catchUpSettings.dailyLimit);
  });

  it('gives the Catch-up back when the summary fails', async () => {
    const fake = fakeServices([message(1, 'Quiz moved')]);
    fake.failNextSummary();

    await expect(catchUp(fake.services, reader, body)).rejects.toThrow('Claude is down');
    expect(fake.used.get(reader)).toBe(0);
  });

  it('does not use up a Catch-up when there is nothing to summarize', async () => {
    const fake = fakeServices([message(-1, 'Read before'), message(1, '', { type: 'deleted' })]);

    await expect(catchUp(fake.services, reader, body)).rejects.toMatchObject({ status: 400 });
    expect(fake.used.get(reader) ?? 0).toBe(0);
    expect(fake.summaries).toHaveLength(0);
  });

  it('refuses a request without a chat or a last-read time', async () => {
    const fake = fakeServices([message(1, 'Quiz moved')]);

    for (const bad of [
      { since: body.since },
      { cid: 'not a cid', since: body.since },
      { cid },
      { cid, since: 'yesterday-ish' },
    ]) {
      await expect(catchUp(fake.services, reader, bad)).rejects.toMatchObject({ status: 400 });
    }
    expect(fake.summaries).toHaveLength(0);
  });

  it('refuses a chat the Student is not in, without reading it or using up a Catch-up', async () => {
    const fake = fakeServices([message(1, 'Secret plans')], { members: [classmate] });

    await expect(catchUp(fake.services, reader, body)).rejects.toMatchObject({ status: 404 });
    expect(fake.summaries).toHaveLength(0);
    expect(fake.used.get(reader) ?? 0).toBe(0);
  });
});
