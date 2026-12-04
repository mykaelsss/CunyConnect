import { describe, expect, it } from 'vitest';

import { createFakeChatAdapter } from '../functions/_shared/chat.ts';
import type { ChatStudent } from '../functions/_shared/chat-students.ts';
import { handleGetChatToken } from '../functions/get-chat-token/handler.ts';
import { startDirectMessage } from '../functions/start-direct-message/handler.ts';
import { ServerFunctionError } from '../functions/_shared/validation.ts';

// These test the server functions' logic directly with the fake Stream adapter and an in-memory set of Students,
// like a Rails service object spec with doubles, so no Stream account is needed.

const STORAGE_URL = 'http://127.0.0.1:54321';
const HUNTER = 'c0000000-0000-4000-8000-000000000001';
const BMCC = 'c0000000-0000-4000-8000-000000000002';

const ana: ChatStudent = {
  id: 'a0000000-0000-4000-8000-0000000000a1',
  homeCampusId: HUNTER,
  name: 'Ana Rivera',
  photoPath: 'a0000000-0000-4000-8000-0000000000a1/1.jpg',
};
const ben: ChatStudent = { id: 'a0000000-0000-4000-8000-0000000000b2', homeCampusId: HUNTER, name: 'Ben Lee', photoPath: null };
const cam: ChatStudent = { id: 'a0000000-0000-4000-8000-0000000000c3', homeCampusId: BMCC, name: 'Cam Diaz', photoPath: null };

function deps() {
  const students = new Map([ana, ben, cam].map((student) => [student.id, student]));
  return {
    chat: createFakeChatAdapter(),
    findStudent: async (id: string) => students.get(id) ?? null,
    storageUrl: STORAGE_URL,
  };
}

/** The status and message a handler refused with. */
async function refusal(promise: Promise<unknown>): Promise<{ status: number; message: string }> {
  const error = await promise.then(
    () => {
      throw new Error('Expected the request to be refused, but it succeeded.');
    },
    (error: unknown) => error,
  );
  if (!(error instanceof ServerFunctionError)) {
    throw error;
  }
  return { status: error.status, message: error.message };
}

describe('Start Direct Message', () => {
  it('creates a Direct Message channel with exactly the two Students', async () => {
    const { chat, ...rest } = deps();

    const { cid } = await startDirectMessage(ana.id, { studentId: ben.id }, { chat, ...rest });

    const channelId = cid.replace('messaging:', '');
    expect([...chat.channels.get(channelId)!].sort()).toEqual([ana.id, ben.id].sort());
  });

  it('returns the same channel when started twice, from either side', async () => {
    const shared = deps();

    const first = await startDirectMessage(ana.id, { studentId: ben.id }, shared);
    const again = await startDirectMessage(ana.id, { studentId: ben.id }, shared);
    const fromBen = await startDirectMessage(ben.id, { studentId: ana.id }, shared);

    expect(again.cid).toBe(first.cid);
    expect(fromBen.cid).toBe(first.cid);
    expect(shared.chat.channels.size).toBe(1);
  });

  it('refuses Students on different Home Campuses', async () => {
    const shared = deps();

    expect(await refusal(startDirectMessage(ana.id, { studentId: cam.id }, shared))).toEqual({
      status: 403,
      message: 'You can only message Students on your Home Campus.',
    });
    expect(shared.chat.channels.size).toBe(0);
  });

  it('refuses messaging yourself, a Student who does not exist, or a missing id', async () => {
    const shared = deps();

    expect((await refusal(startDirectMessage(ana.id, { studentId: ana.id }, shared))).status).toBe(400);
    expect(
      (await refusal(startDirectMessage(ana.id, { studentId: 'a0000000-0000-4000-8000-0000000000ff' }, shared))).status,
    ).toBe(404);
    expect((await refusal(startDirectMessage(ana.id, {}, shared))).status).toBe(400);
  });

  it('refuses a Student whom the other Student has blocked, but not the other way round', async () => {
    const shared = deps();
    shared.chat.block(ben.id, ana.id); // Ben blocks Ana from the chat UI

    expect(await refusal(startDirectMessage(ana.id, { studentId: ben.id }, shared))).toEqual({
      status: 403,
      message: 'You cannot message this Student.',
    });
    // Ben can still reach out to Ana himself, for example to unblock and make up.
    await expect(startDirectMessage(ben.id, { studentId: ana.id }, shared)).resolves.toHaveProperty('cid');
  });

  it('puts both Students in Stream with their profile name and photo', async () => {
    const shared = deps();

    await startDirectMessage(ana.id, { studentId: ben.id }, shared);

    expect(shared.chat.users.get(ana.id)).toEqual({
      id: ana.id,
      name: 'Ana Rivera',
      image: `${STORAGE_URL}/storage/v1/object/public/profile-photos/${ana.photoPath}`,
      home_campus_id: HUNTER,
    });
    expect(shared.chat.users.get(ben.id)).toEqual({ id: ben.id, name: 'Ben Lee', home_campus_id: HUNTER });
  });
});

describe("A Student's Stream user (used by Get Chat Token)", () => {
  // Get Chat Token's session checks are in get-chat-token.test.ts; this checks the profile fields it saves.
  const getUser = async (jwt: string) => (jwt === 'ana-session' ? { id: ana.id } : null);

  it('carries their profile name, photo and Home Campus', async () => {
    const shared = { ...deps(), getUser };
    const request = new Request('http://localhost/get-chat-token', {
      method: 'POST',
      headers: { Authorization: 'Bearer ana-session' },
    });

    const response = await handleGetChatToken(request, shared);

    expect(response.status).toBe(200);
    expect(shared.chat.users.get(ana.id)).toEqual({
      id: ana.id,
      name: 'Ana Rivera',
      image: `${STORAGE_URL}/storage/v1/object/public/profile-photos/${ana.photoPath}`,
      home_campus_id: HUNTER,
    });
  });
});
