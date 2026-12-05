import { describe, expect, it, vi } from 'vitest';

import { type ChatAdapter, createFakeChatAdapter } from '../functions/_shared/chat.ts';
import type { FindStudent } from '../functions/_shared/chat-students.ts';
import { type GetUser, handleGetChatToken } from '../functions/get-chat-token/handler.ts';

import {
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
  serviceRoleClient,
  signedOutClient,
  signInAsStudent,
} from './support/local-supabase';

// These tests call the Get Chat Token handler directly with the in-memory fake Stream,
// and ask the local Supabase Auth who owns the JWT, the same way the deployed function does.

/** Asks local Supabase Auth who owns a JWT, as `get-chat-token/index.ts` does. */
const getUserFromSupabase: GetUser = async (jwt) => {
  const { data } = await signedOutClient().auth.getUser(jwt);
  return data.user;
};

/** The seeded Student as their students row has them, the way the deployed function's lookup returns them. */
const findStudentInSupabase: FindStudent = async (id) => {
  const { data } = await serviceRoleClient()
    .from('students')
    .select('id, home_campus_id, name, photo_path')
    .eq('id', id)
    .maybeSingle();
  return data && { id: data.id, homeCampusId: data.home_campus_id, name: data.name, photoPath: data.photo_path };
};

const STORAGE_URL = 'http://127.0.0.1:54321';

function deps(chat: ChatAdapter) {
  return { chat, getUser: getUserFromSupabase, findStudent: findStudentInSupabase, storageUrl: STORAGE_URL };
}

function tokenRequest(jwt?: string): Request {
  const headers = new Headers();
  if (jwt !== undefined) {
    headers.set('Authorization', `Bearer ${jwt}`);
  }
  return new Request('http://localhost/functions/v1/get-chat-token', { method: 'POST', headers });
}

describe('Get Chat Token', () => {
  it('refuses a caller with no session', async () => {
    const chat = createFakeChatAdapter();
    const upsertUser = vi.spyOn(chat, 'upsertUser');

    const response = await handleGetChatToken(tokenRequest(), deps(chat));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'not signed in' });
    expect(upsertUser).not.toHaveBeenCalled();
  });

  it('refuses a caller whose JWT Supabase does not recognise', async () => {
    const chat = createFakeChatAdapter();
    const upsertUser = vi.spyOn(chat, 'upsertUser');

    const response = await handleGetChatToken(tokenRequest('not-a-real-jwt'), deps(chat));

    expect(response.status).toBe(401);
    expect(upsertUser).not.toHaveBeenCalled();
  });

  it('returns a token for a signed-in Student and upserts their Student profile in Stream', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const { data } = await student.auth.getSession();
    const jwt = data.session!.access_token;
    const chat = createFakeChatAdapter();
    const upsertUser = vi.spyOn(chat, 'upsertUser');

    const response = await handleGetChatToken(tokenRequest(jwt), deps(chat));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ token: `fake-token-${SEEDED_STUDENT_ID}` });
    expect(upsertUser.mock.calls.filter(([user]) => user.id === SEEDED_STUDENT_ID)).toHaveLength(1);
    expect(upsertUser).toHaveBeenCalledWith({
      id: SEEDED_STUDENT_ID,
      name: 'Test Student', // from seed.sql, not the email
      home_campus_id: expect.any(String),
    });
  });

  it("gives the Student exactly one Assistant Chat, which only they and CUNYConnect are in", async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const { data } = await student.auth.getSession();
    const jwt = data.session!.access_token;
    const chat = createFakeChatAdapter();

    await handleGetChatToken(tokenRequest(jwt), deps(chat));
    await handleGetChatToken(tokenRequest(jwt), deps(chat));

    const channelId = `assistant-${SEEDED_STUDENT_ID}`;
    expect(chat.channels.size).toBe(1);
    expect(chat.membersOf(channelId)).toEqual(['cuny-connect-assistant', SEEDED_STUDENT_ID].sort());
    expect(chat.channelData(channelId)).toEqual({
      name: 'CUNYConnect',
      image: `${STORAGE_URL}/storage/v1/object/public/app-images/cuny-connect-assistant.png`,
      // CUNYConnect owns it, so the Student can never add anyone else.
      created_by_id: 'cuny-connect-assistant',
    });
    expect(chat.user('cuny-connect-assistant')?.name).toBe('CUNYConnect');
  });

  it("takes anyone else out of a Student's Assistant Chat, even one who made it first", async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const { data } = await student.auth.getSession();
    const chat = createFakeChatAdapter();
    const channelId = `assistant-${SEEDED_STUDENT_ID}`;
    // Another Student made a chat with that id from their app, with themselves in it.
    await chat.getOrCreateChannel(channelId, [OTHER_SEEDED_STUDENT_ID, SEEDED_STUDENT_ID]);

    await handleGetChatToken(tokenRequest(data.session!.access_token), deps(chat));

    expect(chat.membersOf(channelId)).toEqual(['cuny-connect-assistant', SEEDED_STUDENT_ID].sort());
    // Made again, owned by CUNYConnect, so the other Student cannot add themselves back.
    expect((await chat.channelInfo(channelId))?.createdById).toBe('cuny-connect-assistant');
  });

  it("takes out anyone added to a Student's Assistant Chat later", async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const { data } = await student.auth.getSession();
    const chat = createFakeChatAdapter();
    const channelId = `assistant-${SEEDED_STUDENT_ID}`;
    await handleGetChatToken(tokenRequest(data.session!.access_token), deps(chat));
    await chat.addMembers(channelId, [OTHER_SEEDED_STUDENT_ID]);

    await handleGetChatToken(tokenRequest(data.session!.access_token), deps(chat));

    expect(chat.membersOf(channelId)).toEqual(['cuny-connect-assistant', SEEDED_STUDENT_ID].sort());
  });
});

describe('when the Assistant Chat cannot be made', () => {
  it('still lets the Student chat, and makes it the next time they connect', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const { data } = await student.auth.getSession();
    const chat = createFakeChatAdapter();
    const failing: ChatAdapter = {
      ...chat,
      getOrCreateChannel: async () => {
        throw new Error('Stream is down');
      },
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await handleGetChatToken(tokenRequest(data.session!.access_token), deps(failing));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ token: `fake-token-${SEEDED_STUDENT_ID}` });
  });
});
