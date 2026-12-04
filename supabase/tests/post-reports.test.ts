import { expect, it, onTestFinished } from 'vitest';

import {
  campusId,
  OTHER_SEEDED_STUDENT_EMAIL,
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  serviceRoleClient,
  signInAsStudent,
} from './support/local-supabase';

/** A Post by the seeded Hunter Student, deleted (with its reports) after the test. */
async function hunterPost(body: string): Promise<string> {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const { data: post } = await author
    .from('posts')
    .insert({ campus_id: await campusId('HTR'), body })
    .select('id')
    .single()
    .throwOnError();
  onTestFinished(async () => {
    await serviceRoleClient().from('posts').delete().eq('id', post.id).throwOnError();
  });
  return post.id;
}

it('stores a report of a Post with the reporting Student and an optional reason', async () => {
  const postId = await hunterPost('Selling answers to the midterm');
  const reporter = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);

  await reporter.from('post_reports').insert({ post_id: postId, reason: 'Cheating' }).throwOnError();

  const { data } = await serviceRoleClient()
    .from('post_reports')
    .select('post_id, reporter_id, reason')
    .eq('post_id', postId)
    .throwOnError();
  expect(data).toEqual([{ post_id: postId, reporter_id: OTHER_SEEDED_STUDENT_ID, reason: 'Cheating' }]);
});

it('stores a report without a reason, once per Student', async () => {
  const postId = await hunterPost('Free pizza, DM me your password');
  const reporter = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const report = () =>
    reporter
      .from('post_reports')
      .upsert({ post_id: postId }, { onConflict: 'post_id,reporter_id', ignoreDuplicates: true })
      .throwOnError();

  await report();
  await report();

  const { data } = await reporter.from('post_reports').select('post_id, reason').throwOnError();
  expect(data).toEqual([{ post_id: postId, reason: null }]);
});

it('does not let a Student read another Student’s reports', async () => {
  const postId = await hunterPost('Anyone want my old textbook?');
  const reporter = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  await reporter.from('post_reports').insert({ post_id: postId, reason: 'Spam' }).throwOnError();

  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const { data } = await author.from('post_reports').select().eq('post_id', postId).throwOnError();

  expect(data).toEqual([]);
});

it('does not let a Student report their own Post or report as someone else', async () => {
  const postId = await hunterPost('My own Post');
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);

  const own = await author.from('post_reports').insert({ post_id: postId });
  expect(own.error?.code).toBe('42501');

  const reporter = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const forged = await reporter
    .from('post_reports')
    .insert({ post_id: postId, reporter_id: 'a0000000-0000-4000-8000-000000000001' });
  expect(forged.error?.code).toBe('42501');
});
