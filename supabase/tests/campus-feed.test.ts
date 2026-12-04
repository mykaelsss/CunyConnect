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
      'author:students!posts_author_id_campus_id_fkey(id), likes(count), mine:likes(student_id), comments(body, students(id, name))',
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

it('refuses a photo size that is missing a half, is not positive, or has no photo', async () => {
  const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
  const campus_id = await campusId('HTR');
  const photo_path = `${SEEDED_STUDENT_ID}/${crypto.randomUUID()}.png`;
  for (const size of [
    { photo_path, photo_width: 800 },
    { photo_path, photo_width: 0, photo_height: 600 },
    { photo_width: 800, photo_height: 600 },
  ]) {
    const { error } = await author.from('posts').insert({ campus_id, body: 'Sized', ...size });
    expect(error?.code).toBe('23514');
  }
});
