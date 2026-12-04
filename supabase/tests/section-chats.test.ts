import { beforeEach, describe, expect, it } from 'vitest';

import { createFakeChatAdapter, type FakeChatAdapter } from '../functions/_shared/chat.ts';
import {
  joinSectionChat,
  leaveSectionChat,
  SECTION_CHAT_CREATOR,
  type SectionForChat,
  sectionChatId,
  toSectionForChat,
} from '../functions/_shared/section-chat.ts';

// Unit tests: no database or Stream, just the Section Chat rules run against the in-memory fake chat adapter.

const psych: SectionForChat = {
  campusShortCode: 'HTR',
  termName: 'Spring 2027',
  classNumber: 12345,
  courseSubject: 'PSYCH',
  courseNumber: '10000',
  courseTitle: 'Introduction to Psychology',
};
const ana = { id: 'a0000000-0000-4000-8000-00000000000a', name: 'Ana' };
const ben = { id: 'a0000000-0000-4000-8000-00000000000b', name: 'Ben' };

describe('Section Chats', () => {
  let chat: FakeChatAdapter;
  beforeEach(() => {
    chat = createFakeChatAdapter();
  });

  it('derives one channel id per Section from Campus, Term and class number', () => {
    expect(sectionChatId(psych)).toBe('section-htr-spring-2027-12345');
    expect(sectionChatId({ ...psych, classNumber: 54321 })).not.toBe(sectionChatId(psych));
    expect(sectionChatId({ ...psych, termName: 'Fall 2026' })).not.toBe(sectionChatId(psych));
    expect(sectionChatId({ ...psych, campusShortCode: 'BMCC' })).not.toBe(sectionChatId(psych));
    expect(sectionChatId(psych)).toMatch(/^[a-z0-9-]{1,64}$/); // what Stream allows in an id
  });

  it('creates the Section Chat, named for its Course, the first time a Student adds the Section', async () => {
    await joinSectionChat(chat, psych, ana);

    const id = sectionChatId(psych);
    expect(chat.membersOf(id)).toEqual([ana.id]);
    expect(chat.channelData(id)).toEqual({
      name: 'PSYCH 10000 · Introduction to Psychology',
      created_by_id: SECTION_CHAT_CREATOR.id,
    });
    expect(chat.user(ana.id)).toEqual(ana);
    expect(chat.user(SECTION_CHAT_CREATOR.id)).toBeDefined();
  });

  it("puts a second Student who adds the Section into the same chat, as the first Student's Classmate", async () => {
    await joinSectionChat(chat, psych, ana);
    await joinSectionChat(chat, psych, ben);

    expect(chat.membersOf(sectionChatId(psych))).toEqual([ana.id, ben.id].sort());
  });

  it('keeps the chat unchanged when a Student adds the same Section twice', async () => {
    await joinSectionChat(chat, psych, ana);
    await joinSectionChat(chat, psych, ana);

    expect(chat.membersOf(sectionChatId(psych))).toEqual([ana.id]);
  });

  it('gives a different Section of the same Course its own chat', async () => {
    const otherSection = { ...psych, classNumber: 12346 };
    await joinSectionChat(chat, psych, ana);
    await joinSectionChat(chat, otherSection, ben);

    expect(chat.membersOf(sectionChatId(psych))).toEqual([ana.id]);
    expect(chat.membersOf(sectionChatId(otherSection))).toEqual([ben.id]);
  });

  it('takes a Student out of the chat when they remove the Section, leaving their Classmates in it', async () => {
    await joinSectionChat(chat, psych, ana);
    await joinSectionChat(chat, psych, ben);

    await leaveSectionChat(chat, psych, ana.id);

    expect(chat.membersOf(sectionChatId(psych))).toEqual([ben.id]);
  });

  it('never makes a Student the Section Chat creator, so none can change its members', async () => {
    await joinSectionChat(chat, psych, ana);

    expect(chat.channelData(sectionChatId(psych))?.created_by_id).toBe(SECTION_CHAT_CREATOR.id);
    expect(chat.membersOf(sectionChatId(psych))).not.toContain(SECTION_CHAT_CREATOR.id);
  });

  it('reads a Section selected with its Campus, Term and Course', () => {
    const row = {
      class_number: 12345,
      campuses: { short_code: 'HTR' },
      terms: { name: 'Spring 2027' },
      courses: { subject: 'PSYCH', number: '10000', title: 'Introduction to Psychology' },
    };
    expect(toSectionForChat(row)).toEqual(psych);
  });
});
