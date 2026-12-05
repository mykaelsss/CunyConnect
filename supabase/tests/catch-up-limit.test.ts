// Catch-up (#63): the daily limit, counted in the database so the server enforces it.
import { beforeEach, expect, it } from 'vitest';

import { SEEDED_STUDENT_EMAIL, SEEDED_STUDENT_ID, serviceRoleClient, signInAsStudent } from './support/local-supabase';

const claim = (dailyLimit: number) =>
  serviceRoleClient().rpc('claim_catch_up', { student: SEEDED_STUDENT_ID, daily_limit: dailyLimit }).throwOnError();

beforeEach(async () => {
  await serviceRoleClient().from('catch_up_uses').delete().eq('student_id', SEEDED_STUDENT_ID).throwOnError();
});

it('lets a Student claim Catch-ups up to the daily limit, and no more', async () => {
  const answers = [];
  for (let i = 0; i < 4; i++) {
    answers.push((await claim(3)).data);
  }
  expect(answers).toEqual([true, true, true, false]);
});

it('counts claims made at the same moment one at a time', async () => {
  const answers = await Promise.all(Array.from({ length: 6 }, () => claim(3)));
  expect(answers.filter(({ data }) => data === true)).toHaveLength(3);
});

it('gives back a released Catch-up', async () => {
  await claim(1);
  await serviceRoleClient().rpc('release_catch_up', { student: SEEDED_STUDENT_ID }).throwOnError();
  expect((await claim(1)).data).toBe(true);
});

it('does not let a Student claim, release or read Catch-ups themselves', async () => {
  const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

  const claimed = await student.rpc('claim_catch_up', { student: SEEDED_STUDENT_ID, daily_limit: 100 });
  const released = await student.rpc('release_catch_up', { student: SEEDED_STUDENT_ID });
  const read = await student.from('catch_up_uses').select('*');

  expect(claimed.error).not.toBeNull();
  expect(released.error).not.toBeNull();
  expect(read.error).not.toBeNull();
});
