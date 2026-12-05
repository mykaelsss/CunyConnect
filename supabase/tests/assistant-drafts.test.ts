// Assistant drafts (#15): a message the Assistant drafted for a Section Chat is kept in the database, so the server
// posts it once, and only for the Student it was drafted for.
import { randomUUID } from 'node:crypto';

import { beforeEach, expect, it } from 'vitest';

import {
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
  serviceRoleClient,
  signInAsStudent,
} from './support/local-supabase';

const sectionCid = 'messaging:section-htr-spring-2027-12345';
const sectionName = 'PSYCH 10000 · Introduction to Psychology';
let draft: string;

const startSend = (id = draft, student = SEEDED_STUDENT_ID) =>
  serviceRoleClient().rpc('start_assistant_draft_send', { draft: id, student }).throwOnError();

beforeEach(async () => {
  const database = serviceRoleClient();
  await database.from('assistant_drafts').delete().eq('student_id', SEEDED_STUDENT_ID).throwOnError();
  draft = randomUUID();
  await database
    .rpc('record_assistant_draft', {
      draft,
      student: SEEDED_STUDENT_ID,
      section_cid: sectionCid,
      section_name: sectionName,
      body: 'Study group Monday at 11:15?',
    })
    .throwOnError();
});

it('sends a draft once, with its Section Chat and text', async () => {
  expect((await startSend()).data).toEqual({
    status: 'sending',
    sectionCid,
    sectionName,
    text: 'Study group Monday at 11:15?',
  });
  expect((await startSend()).data).toEqual({ status: 'already-sent' });
});

it('sends once even when asked to at the same moment', async () => {
  const results = await Promise.all(Array.from({ length: 4 }, () => startSend()));
  expect(results.filter(({ data }) => data.status === 'sending')).toHaveLength(1);
});

it("does not find another Student's draft, or one that does not exist", async () => {
  expect((await startSend(draft, OTHER_SEEDED_STUDENT_ID)).data).toEqual({ status: 'not-found' });
  expect((await startSend(randomUUID())).data).toEqual({ status: 'not-found' });
});

it('can send again after a send that could not be posted', async () => {
  await startSend();
  await serviceRoleClient().rpc('release_assistant_draft_send', { draft }).throwOnError();
  expect((await startSend()).data).toMatchObject({ status: 'sending' });
});

it('does not let a Student read, record, send or release drafts themselves', async () => {
  const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

  const results = await Promise.all([
    student.rpc('record_assistant_draft', {
      draft: randomUUID(),
      student: SEEDED_STUDENT_ID,
      section_cid: sectionCid,
      section_name: sectionName,
      body: 'mine',
    }),
    student.rpc('start_assistant_draft_send', { draft, student: SEEDED_STUDENT_ID }),
    student.rpc('release_assistant_draft_send', { draft }),
  ]);
  for (const { error } of results) {
    expect(error).not.toBeNull();
  }
  expect((await student.from('assistant_drafts').select()).data ?? []).toEqual([]);
  expect((await startSend()).data).toMatchObject({ status: 'sending' });
});
