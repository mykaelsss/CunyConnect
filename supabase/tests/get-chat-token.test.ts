import { describe, expect, it, vi } from 'vitest';

import { createFakeChatAdapter } from '../functions/_shared/chat.ts';
import { type GetUser, handleGetChatToken } from '../functions/get-chat-token/handler.ts';

import {
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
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

    const response = await handleGetChatToken(tokenRequest(), chat, getUserFromSupabase);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'not signed in' });
    expect(upsertUser).not.toHaveBeenCalled();
  });

  it('refuses a caller whose JWT Supabase does not recognise', async () => {
    const chat = createFakeChatAdapter();
    const upsertUser = vi.spyOn(chat, 'upsertUser');

    const response = await handleGetChatToken(tokenRequest('not-a-real-jwt'), chat, getUserFromSupabase);

    expect(response.status).toBe(401);
    expect(upsertUser).not.toHaveBeenCalled();
  });

  it('returns a token for a signed-in Student and upserts them in Stream under their Supabase id', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const { data } = await student.auth.getSession();
    const jwt = data.session!.access_token;
    const chat = createFakeChatAdapter();
    const upsertUser = vi.spyOn(chat, 'upsertUser');

    const response = await handleGetChatToken(tokenRequest(jwt), chat, getUserFromSupabase);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ token: `fake-token-${SEEDED_STUDENT_ID}` });
    expect(upsertUser).toHaveBeenCalledOnce();
    expect(upsertUser).toHaveBeenCalledWith(expect.objectContaining({ id: SEEDED_STUDENT_ID }));
  });
});
