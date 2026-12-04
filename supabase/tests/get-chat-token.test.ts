import { describe, expect, it, vi } from 'vitest';

import { type ChatAdapter, createFakeChatAdapter } from '../functions/_shared/chat.ts';
import type { FindStudent } from '../functions/_shared/chat-students.ts';
import { type GetUser, handleGetChatToken } from '../functions/get-chat-token/handler.ts';

import {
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
    expect(upsertUser).toHaveBeenCalledOnce();
    expect(upsertUser).toHaveBeenCalledWith({
      id: SEEDED_STUDENT_ID,
      name: 'Test Student', // from seed.sql, not the email
      home_campus_id: expect.any(String),
    });
  });
});
