import type { SupabaseClient } from '@supabase/supabase-js';
import { expect, it, onTestFinished } from 'vitest';

import {
  campusId,
  OTHER_SEEDED_STUDENT_EMAIL,
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
  serviceRoleClient,
  signInAsStudent,
} from './support/local-supabase';

it('refuses a Post outside its author’s Home Campus', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const { error } = await author.from('posts').insert({
    campus_id: await campusId('BMCC'),
    body: 'Wrong Campus',
  });
  expect(error?.code).toBe('23503');
});

it('lets another Student like, unlike and comment on a Post', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const { data: post } = await author
    .from('posts')
    .insert({ campus_id: await campusId('HTR'), body: 'Anyone going to the library?' })
    .select('id')
    .single()
    .throwOnError();
  onTestFinished(async () => {
    await serviceRoleClient().from('posts').delete().eq('id', post.id).throwOnError();
  });

  const like = () =>
    reader.from('likes').upsert({ post_id: post.id }, { ignoreDuplicates: true }).throwOnError();
  await like();
  await like();
  await reader.from('comments').insert({ post_id: post.id, body: 'I am!' }).throwOnError();
  const { data } = await author
    .from('posts')
    .select(
      'author:students!posts_author_id_campus_id_fkey(id), likes(count), mine:likes(student_id), comments(body, students!comments_author_id_fkey(id, name))',
    )
    .eq('mine.student_id', SEEDED_STUDENT_ID)
    .eq('id', post.id)
    .single()
    .throwOnError();
  expect(data).toEqual({
    author: { id: SEEDED_STUDENT_ID },
    likes: [{ count: 1 }],
    mine: [],
    comments: [{ body: 'I am!', students: { id: OTHER_SEEDED_STUDENT_ID, name: 'Other Student' } }],
  });

  await reader.from('likes').delete().eq('post_id', post.id).throwOnError();
  const { data: likes } = await author.from('likes').select().eq('post_id', post.id).throwOnError();
  expect(likes).toEqual([]);
});

it('lets a Student browse another Campus’s Posts newest first and like and comment on them', async () => {
  // The seeded Hunter Student browses BMCC, where only the BMCC Student can publish.
  const visitor = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const local = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const bmcc = await campusId('BMCC');
  const older = await local
    .from('posts')
    .insert({ campus_id: bmcc, body: 'Earlier on the waterfront' })
    .select('id')
    .single()
    .throwOnError();
  const newer = await local
    .from('posts')
    .insert({ campus_id: bmcc, body: 'Study group forming now' })
    .select('id')
    .single()
    .throwOnError();
  onTestFinished(async () => {
    await serviceRoleClient()
      .from('posts')
      .delete()
      .in('id', [older.data.id, newer.data.id])
      .throwOnError();
  });

  const { data: feed } = await visitor
    .from('posts')
    .select('id, body')
    .eq('campus_id', bmcc)
    .in('id', [older.data.id, newer.data.id])
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .throwOnError();
  expect(feed.map((post) => post.body)).toEqual(['Study group forming now', 'Earlier on the waterfront']);

  await visitor.from('likes').upsert({ post_id: newer.data.id }, { ignoreDuplicates: true }).throwOnError();
  await visitor.from('comments').insert({ post_id: newer.data.id, body: 'Count me in' }).throwOnError();

  const { data: interactions } = await local
    .from('posts')
    .select('likes(count), comments(body, author:students!comments_author_id_fkey(id))')
    .eq('id', newer.data.id)
    .single()
    .throwOnError();
  expect(interactions).toEqual({
    likes: [{ count: 1 }],
    comments: [{ body: 'Count me in', author: { id: SEEDED_STUDENT_ID } }],
  });
});

it('shows a Post with a photo and zero likes to another signed-in Student', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const bucket = author.storage.from('post-photos');
  const path = `${SEEDED_STUDENT_ID}/${crypto.randomUUID()}.png`;
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  expect((await bucket.upload(path, png, { contentType: 'image/png' })).error).toBeNull();
  onTestFinished(async () => {
    await bucket.remove([path]);
  });
  const { data: post } = await author
    .from('posts')
    .insert({
      campus_id: await campusId('HTR'),
      body: 'On campus today',
      photo_path: path,
      photo_width: 1,
      photo_height: 1,
    })
    .select('id')
    .single()
    .throwOnError();
  onTestFinished(async () => {
    await serviceRoleClient().from('posts').delete().eq('id', post.id).throwOnError();
  });

  const { data } = await reader
    .from('posts')
    .select('photo_path, photo_width, photo_height, likes(count)')
    .eq('id', post.id)
    .single()
    .throwOnError();
  expect(data).toEqual({ photo_path: path, photo_width: 1, photo_height: 1, likes: [{ count: 0 }] });
  const { data: urls, error } = await reader.storage
    .from('post-photos')
    .createSignedUrls([path], 60);
  expect(error).toBeNull();
  const url = urls?.[0].signedUrl;
  if (!url) throw new Error('Post photo has no signed URL');
  const response = await fetch(url);
  expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
});

/** A Post by the seeded Hunter Student, cleaned up after the test if it still exists. */
async function postByAuthor(author: SupabaseClient, body: string): Promise<string> {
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

async function commentOn(student: SupabaseClient, postId: string, body: string): Promise<string> {
  const { data } = await student
    .from('comments')
    .insert({ post_id: postId, body })
    .select('id')
    .single()
    .throwOnError();
  return data.id;
}

async function postExists(postId: string): Promise<boolean> {
  const { data } = await serviceRoleClient().from('posts').select('id').eq('id', postId).throwOnError();
  return data.length > 0;
}

async function commentBodies(postId: string): Promise<string[]> {
  const { data } = await serviceRoleClient()
    .from('comments')
    .select('body')
    .eq('post_id', postId)
    .order('created_at')
    .throwOnError();
  return data.map((comment) => comment.body);
}

it('lets a Student delete their own Post, along with its comments', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const postId = await postByAuthor(author, 'Selling a calculator');
  await commentOn(reader, postId, 'How much?');

  const { data: deleted } = await author.from('posts').delete().eq('id', postId).select('id').throwOnError();

  expect(deleted).toEqual([{ id: postId }]);
  expect(await postExists(postId)).toBe(false);
  expect(await commentBodies(postId)).toEqual([]);
});

it('does not let a Student delete another Student’s Post', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const postId = await postByAuthor(author, 'Study group at 5');

  const { data: deleted } = await reader.from('posts').delete().eq('id', postId).select('id').throwOnError();

  expect(deleted).toEqual([]);
  expect(await postExists(postId)).toBe(true);
});

it('lets a Student delete their own comment, and the Post’s author delete any comment on it', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const postId = await postByAuthor(author, 'Who has the notes?');
  const readersFirst = await commentOn(reader, postId, 'Me');
  const readersSecond = await commentOn(reader, postId, 'Ask the TA');
  await commentOn(author, postId, 'Thanks');

  await reader.from('comments').delete().eq('id', readersFirst).throwOnError();
  await author.from('comments').delete().eq('id', readersSecond).throwOnError();

  expect(await commentBodies(postId)).toEqual(['Thanks']);
});

it('does not let a Student delete someone else’s comment on a Post they did not write', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const postId = await postByAuthor(author, 'Lost my ID card');
  const authorsComment = await commentOn(author, postId, 'Found it!');

  const { data: deleted } = await reader
    .from('comments')
    .delete()
    .eq('id', authorsComment)
    .select('id')
    .throwOnError();

  expect(deleted).toEqual([]);
  expect(await commentBodies(postId)).toEqual(['Found it!']);
});

it('refuses a photo size that is missing a half, is not positive, or has no photo', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const campus_id = await campusId('HTR');
  const photo_path = `${SEEDED_STUDENT_ID}/${crypto.randomUUID()}.png`;
  onTestFinished(async () => {
    // Removes any Post the check wrongly accepted.
    await serviceRoleClient().from('posts').delete().eq('body', 'Sized').throwOnError();
  });
  for (const size of [
    { photo_path, photo_width: 800 },
    { photo_path, photo_width: 0, photo_height: 600 },
    { photo_width: 800, photo_height: 600 },
  ]) {
    const { error } = await author.from('posts').insert({ campus_id, body: 'Sized', ...size });
    expect(error?.code).toBe('23514');
  }
});
