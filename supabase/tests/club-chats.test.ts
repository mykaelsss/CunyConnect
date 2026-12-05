import { beforeEach, describe, expect, it } from 'vitest';

import { createFakeChatAdapter, type FakeChatAdapter } from '../functions/_shared/chat.ts';
import { clubChatId, joinClubChat, leaveClubChat } from '../functions/_shared/club-chat.ts';
import { SECTION_CHAT_CREATOR } from '../functions/_shared/section-chat.ts';

// Unit tests: the Club Chat rules against the in-memory fake chat adapter, no database or Stream.

const programming = { id: 'c0000000-0000-4000-8000-000000000001', name: 'Computer Programming Club' };
const ana = { id: 'a0000000-0000-4000-8000-00000000000a', name: 'Ana' };
const ben = { id: 'a0000000-0000-4000-8000-00000000000b', name: 'Ben' };

describe('Club Chats', () => {
  let chat: FakeChatAdapter;
  beforeEach(() => {
    chat = createFakeChatAdapter();
  });

  it('derives one Stream-safe channel id per Club', () => {
    expect(clubChatId(programming)).toBe('club-c0000000-0000-4000-8000-000000000001');
    expect(clubChatId(programming)).toMatch(/^[a-z0-9-]{1,64}$/);
  });

  it('creates the Club Chat, named for the Club and owned by CUNY Connect, for its first Member', async () => {
    await joinClubChat(chat, programming, ana);

    const id = clubChatId(programming);
    expect(chat.membersOf(id)).toEqual([ana.id]);
    expect(chat.channelData(id)).toEqual({ name: programming.name, created_by_id: SECTION_CHAT_CREATOR.id });
  });

  it('adds later Members to the same chat, and joining twice changes nothing', async () => {
    await joinClubChat(chat, programming, ana);
    await joinClubChat(chat, programming, ben);
    await joinClubChat(chat, programming, ben);

    expect(chat.membersOf(clubChatId(programming))).toEqual([ana.id, ben.id].sort());
  });

  it('takes a Student out of the chat', async () => {
    await joinClubChat(chat, programming, ana);
    await joinClubChat(chat, programming, ben);
    await leaveClubChat(chat, programming, ana.id);

    expect(chat.membersOf(clubChatId(programming))).toEqual([ben.id]);
  });
});
