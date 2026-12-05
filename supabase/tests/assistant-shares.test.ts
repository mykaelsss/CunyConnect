// Share to chat (#65): each private answer to a Section Chat question can be shared once, kept in the database so the
// server enforces it.
import { beforeEach, expect, it } from 'vitest';

import {
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
  serviceRoleClient,
  signInAsStudent,
} from './support/local-supabase';

const sectionCid = 'messaging:section-htr-spring-2027-12345';

const startShare = (answer: string, student = SEEDED_STUDENT_ID) =>
  serviceRoleClient().rpc('start_assistant_share', { answer, student }).throwOnError();

beforeEach(async () => {
  const database = serviceRoleClient();
  await database.from('assistant_answers').delete().eq('student_id', SEEDED_STUDENT_ID).throwOnError();
  await database.rpc('start_assistant_answer', { message: 'question-1', student: SEEDED_STUDENT_ID }).throwOnError();
  await database
    .rpc('record_assistant_private_answer', { message: 'question-1', answer: 'answer-1', section_cid: sectionCid })
    .throwOnError();
});

it('shares a private answer once, and says where it was asked', async () => {
  expect((await startShare('answer-1')).data).toEqual({
    status: 'sharing',
    questionMessageId: 'question-1',
    sectionCid,
  });
  expect((await startShare('answer-1')).data).toEqual({ status: 'already-shared' });
});

it('shares once even when asked to at the same moment', async () => {
  const results = await Promise.all(Array.from({ length: 4 }, () => startShare('answer-1')));
  expect(results.filter(({ data }) => data.status === 'sharing')).toHaveLength(1);
});

it("does not find another Student's answer, or one that does not exist", async () => {
  expect((await startShare('answer-1', OTHER_SEEDED_STUDENT_ID)).data).toEqual({ status: 'not-found' });
  expect((await startShare('answer-2')).data).toEqual({ status: 'not-found' });
});

it('can share again after a share that could not be posted', async () => {
  await startShare('answer-1');
  await serviceRoleClient().rpc('release_assistant_share', { answer: 'answer-1' }).throwOnError();
  expect((await startShare('answer-1')).data).toMatchObject({ status: 'sharing' });
});

it('does not let a Student record, share or release answers themselves', async () => {
  const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

  const results = await Promise.all([
    student.rpc('record_assistant_private_answer', { message: 'question-1', answer: 'mine', section_cid: sectionCid }),
    student.rpc('start_assistant_share', { answer: 'answer-1', student: SEEDED_STUDENT_ID }),
    student.rpc('release_assistant_share', { answer: 'answer-1' }),
  ]);

  for (const { error } of results) {
    expect(error).not.toBeNull();
  }
  expect((await startShare('answer-1')).data).toMatchObject({ status: 'sharing' });
});
