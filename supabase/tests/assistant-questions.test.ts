// The Assistant (#64): the daily question limit and answer-once record, kept in the database so the server enforces them.
import { beforeEach, expect, it } from 'vitest';

import { SEEDED_STUDENT_EMAIL, SEEDED_STUDENT_ID, serviceRoleClient, signInAsStudent } from './support/local-supabase';

const claim = (dailyLimit: number) =>
  serviceRoleClient()
    .rpc('claim_assistant_question', { student: SEEDED_STUDENT_ID, daily_limit: dailyLimit })
    .throwOnError();

const start = (message: string) =>
  serviceRoleClient().rpc('start_assistant_answer', { message, student: SEEDED_STUDENT_ID }).throwOnError();

beforeEach(async () => {
  const database = serviceRoleClient();
  await database.from('assistant_question_uses').delete().eq('student_id', SEEDED_STUDENT_ID).throwOnError();
  await database.from('assistant_answers').delete().eq('student_id', SEEDED_STUDENT_ID).throwOnError();
});

it('lets a Student ask questions up to the daily limit, and no more', async () => {
  const answers = [];
  for (let i = 0; i < 4; i++) {
    answers.push((await claim(3)).data);
  }
  expect(answers).toEqual([true, true, true, false]);
});

it('counts questions asked at the same moment one at a time', async () => {
  const answers = await Promise.all(Array.from({ length: 6 }, () => claim(3)));
  expect(answers.filter(({ data }) => data === true)).toHaveLength(3);
});

it('gives back a released question', async () => {
  await claim(1);
  await serviceRoleClient().rpc('release_assistant_question', { student: SEEDED_STUDENT_ID }).throwOnError();
  expect((await claim(1)).data).toBe(true);
});

it('answers each mention once, even when asked twice at the same moment', async () => {
  const answers = await Promise.all(Array.from({ length: 4 }, () => start('message-1')));
  expect(answers.filter(({ data }) => data === true)).toHaveLength(1);
  expect((await start('message-2')).data).toBe(true);
});

it('can answer a forgotten mention again', async () => {
  await start('message-1');
  await serviceRoleClient().rpc('forget_assistant_answer', { message: 'message-1' }).throwOnError();
  expect((await start('message-1')).data).toBe(true);
});

it('does not let a Student claim questions, mark answers or read either table themselves', async () => {
  const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

  const results = await Promise.all([
    student.rpc('claim_assistant_question', { student: SEEDED_STUDENT_ID, daily_limit: 100 }),
    student.rpc('release_assistant_question', { student: SEEDED_STUDENT_ID }),
    student.rpc('start_assistant_answer', { message: 'message-1', student: SEEDED_STUDENT_ID }),
    student.rpc('forget_assistant_answer', { message: 'message-1' }),
    student.from('assistant_question_uses').select('*'),
    student.from('assistant_answers').select('*'),
  ]);

  for (const { error } of results) {
    expect(error).not.toBeNull();
  }
});
