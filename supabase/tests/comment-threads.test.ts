import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, onTestFinished } from 'vitest';

import {
  campusId,
  OTHER_SEEDED_STUDENT_EMAIL,
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
  serviceRoleClient,
  signInAsStudent,
  signUpNewStudent,
} from './support/local-supabase';

type ThreadComment = {
  id: string;
  parent_id: string | null;
  body: string | null;
  deleted: boolean;
  author_id: string | null;
  like_count: number;
  liked: boolean;
};

describe('Threaded comments (#96)', () => {
  it('lets Students reply to comments at any depth, but only on the same Post', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const postId = await postByAuthor(author, 'Anyone taking CSC 331?');
    const otherPostId = await postByAuthor(author, 'Lost keys');
    const question = await commentOn(reader, postId, 'Which section?');
    const answer = await commentOn(author, postId, 'The Tuesday one', question);
    const followUp = await commentOn(reader, postId, 'Same!', answer);

    expect((await thread(author, postId)).map(({ id, parent_id }) => ({ id, parent_id }))).toEqual([
      { id: question, parent_id: null },
      { id: answer, parent_id: question },
      { id: followUp, parent_id: answer },
    ]);

    const { error } = await reader.from('comments').insert({ post_id: otherPostId, body: 'Wrong Post', parent_id: question });
    expect(error?.code).toBe('23503');
  });

  it('lets Students like comments once each, and puts the most-liked first at every level, then the oldest', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const { client: third } = await signUpNewStudent();
    const postId = await postByAuthor(author, 'Best study spot?');
    const library = await commentOn(reader, postId, 'Library');
    const lounge = await commentOn(reader, postId, 'Student lounge');
    const roof = await commentOn(reader, postId, 'The roof garden');
    const quiet = await commentOn(author, postId, 'Too quiet', library);
    const loud = await commentOn(author, postId, 'Too loud', library);

    await like(author, lounge);
    await like(author, lounge); // liking twice still counts once
    await like(third, lounge);
    await like(third, roof);
    await like(reader, loud);
    await like(reader, roof);
    await reader.from('comment_likes').delete().eq('comment_id', roof).throwOnError();

    const comments = await thread(author, postId);
    const level = (parentId: string | null) =>
      comments.filter((comment) => comment.parent_id === parentId).map(({ id, like_count, liked }) => ({ id, like_count, liked }));
    expect(level(null)).toEqual([
      { id: lounge, like_count: 2, liked: true },
      { id: roof, like_count: 1, liked: false },
      { id: library, like_count: 0, liked: false },
    ]);
    expect(level(library)).toEqual([
      { id: loud, like_count: 1, liked: false },
      { id: quiet, like_count: 0, liked: false },
    ]);
  });

  it('keeps a deleted comment with replies as an erased placeholder, and removes it once its replies are gone', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const postId = await postByAuthor(author, 'Selling my old textbook');
    const question = await commentOn(reader, postId, 'Is it the 3rd edition?');
    const reply = await commentOn(author, postId, 'Yes', question);
    const lonely = await commentOn(reader, postId, 'Never mind');
    await like(author, question);

    expect(await deleteComment(reader, question)).toBe('placeholder');
    expect(await deleteComment(reader, lonely)).toBe('removed');

    expect(await thread(author, postId)).toEqual([
      expect.objectContaining({ id: question, parent_id: null, body: null, deleted: true, author_id: null, like_count: 0 }),
      expect.objectContaining({ id: reply, parent_id: question, body: 'Yes', deleted: false }),
    ]);
    expect(await commentCount(author, postId)).toBe(1);
    // The erased text is gone from the database, not just hidden from the app.
    const { data: stored } = await serviceRoleClient().from('comments').select('body').eq('id', question).single().throwOnError();
    expect(stored.body).toBeNull();
    // A placeholder can't be liked or replied to.
    expect((await author.from('comment_likes').insert({ comment_id: question })).error).not.toBeNull();
    expect((await author.from('comments').insert({ post_id: postId, body: 'Hello?', parent_id: question })).error).not.toBeNull();

    expect(await deleteComment(author, reply)).toBe('removed');
    expect(await thread(author, postId)).toEqual([]);
  });

  it('lets a Post’s author delete any reply on it, and removes the whole thread with the Post', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const { client: third } = await signUpNewStudent();
    const postId = await postByAuthor(author, 'Roommate wanted');
    const question = await commentOn(reader, postId, 'How much is rent?');
    const reply = await commentOn(third, postId, 'Asking the same', question);
    await commentOn(reader, postId, 'Ha, twins', reply);

    expect(await deleteComment(author, reply)).toBe('placeholder');

    await author.from('posts').delete().eq('id', postId).throwOnError();
    const { data: left } = await serviceRoleClient().from('comments').select('id').eq('post_id', postId).throwOnError();
    expect(left).toEqual([]);
    const { data: notices } = await serviceRoleClient().from('notifications').select('id').eq('post_id', postId).throwOnError();
    expect(notices).toEqual([]);
  });

  it('keeps other Students’ replies when a commenter’s account is deleted', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const { client: leaver } = await signUpNewStudent();
    const leaverId = (await leaver.auth.getUser()).data.user!.id;
    const postId = await postByAuthor(author, 'Best bagels near campus?');
    const question = await commentOn(leaver, postId, 'Absolute Bagels');
    const reply = await commentOn(author, postId, 'Too far uptown', question);

    await serviceRoleClient().auth.admin.deleteUser(leaverId);

    expect((await thread(author, postId)).map(({ id, deleted }) => ({ id, deleted }))).toEqual([
      { id: question, deleted: true },
      { id: reply, deleted: false },
    ]);
  });

  it('lets only a comment’s author, or the Post’s author, delete it', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const { client: stranger } = await signUpNewStudent();
    const postId = await postByAuthor(author, 'Who wants to study?');
    const comment = await commentOn(reader, postId, 'Me');

    expect(await deleteComment(stranger, comment)).toBeNull();
    expect(await deleteComment(author, comment)).toBe('removed');
  });
});

describe('Notifications (#96)', () => {
  it('tells a Post’s author about comments and a comment’s author about replies, never about their own', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const postId = await postByAuthor(author, 'Free pizza in the lounge');
    const question = await commentOn(reader, postId, 'Still there?');
    const answer = await commentOn(author, postId, 'Yes, hurry', question);
    await commentOn(author, postId, 'Update: half left'); // on their own Post: no notification
    await commentOn(reader, postId, 'Omw', question); // a reply to their own comment: no notification

    expect(await notificationsAbout(author, postId)).toEqual([
      { kind: 'post_comment', actor_id: OTHER_SEEDED_STUDENT_ID, comment_id: question, others_count: 0, read: false },
    ]);
    expect(await notificationsAbout(reader, postId)).toEqual([
      { kind: 'comment_reply', actor_id: SEEDED_STUDENT_ID, comment_id: answer, others_count: 0, read: false },
    ]);

    // Nobody can see another Student's notifications, or create one.
    const { data: theirs } = await reader.from('notifications').select('id').eq('recipient_id', SEEDED_STUDENT_ID).throwOnError();
    expect(theirs).toEqual([]);
    const { error } = await reader
      .from('notifications')
      .insert({ recipient_id: SEEDED_STUDENT_ID, kind: 'post_like', post_id: postId, actor_id: OTHER_SEEDED_STUDENT_ID });
    expect(error).not.toBeNull();

    await reader.rpc('mark_notifications_read').throwOnError();
    expect((await notificationsAbout(reader, postId)).map((item) => item.read)).toEqual([true]);
    expect((await notificationsAbout(author, postId)).map((item) => item.read)).toEqual([false]);
  });

  it('groups likes into one notification with the latest liker, and takes it back as likes are removed', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const { client: third } = await signUpNewStudent();
    const thirdId = (await third.auth.getUser()).data.user!.id;
    const postId = await postByAuthor(author, 'Club fair today');
    const comment = await commentOn(reader, postId, 'See you there');
    await author.rpc('mark_notifications_read').throwOnError();

    await likePost(author, postId); // their own Post: no notification
    await likePost(reader, postId);
    await likePost(third, postId);
    await like(reader, comment); // their own comment: no notification
    await like(author, comment);

    const postLikes = async () => (await notificationsAbout(author, postId)).filter((item) => item.kind === 'post_like');
    expect(await postLikes()).toEqual([
      { kind: 'post_like', actor_id: thirdId, comment_id: null, others_count: 1, read: false },
    ]);
    expect((await notificationsAbout(reader, postId)).filter((item) => item.kind === 'comment_like')).toEqual([
      { kind: 'comment_like', actor_id: SEEDED_STUDENT_ID, comment_id: comment, others_count: 0, read: false },
    ]);

    await third.from('likes').delete().eq('post_id', postId).throwOnError();
    expect(await postLikes()).toEqual([
      { kind: 'post_like', actor_id: OTHER_SEEDED_STUDENT_ID, comment_id: null, others_count: 0, read: false },
    ]);
    await reader.from('likes').delete().eq('post_id', postId).throwOnError();
    expect(await postLikes()).toEqual([]);

    // Deleting the comment takes back the notifications about it.
    expect(await deleteComment(reader, comment)).toBe('removed');
    expect(await notificationsAbout(reader, postId)).toEqual([]);
    expect(await notificationsAbout(author, postId)).toEqual([]);
  });

  it('takes back notifications about a comment that becomes "Comment deleted"', async () => {
    const author = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const reader = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    const postId = await postByAuthor(author, 'Textbook swap');
    const comment = await commentOn(reader, postId, 'I have Calc II');
    await like(author, comment);
    await commentOn(author, postId, 'Trade you for Physics?', comment);

    expect(await deleteComment(reader, comment)).toBe('placeholder');

    expect(await notificationsAbout(author, postId)).toEqual([]);
    expect((await notificationsAbout(reader, postId)).map((item) => item.kind)).toEqual(['comment_reply']);
  });
});

async function notificationsAbout(student: SupabaseClient, postId: string) {
  const { data } = await student
    .from('notifications')
    .select('kind, actor_id, comment_id, others_count, read_at')
    .eq('post_id', postId)
    .order('created_at')
    .throwOnError();
  return data.map(({ read_at, ...rest }) => ({ ...rest, read: read_at !== null }));
}

async function deleteComment(student: SupabaseClient, commentId: string): Promise<string | null> {
  const { data } = await student.rpc('delete_comment', { comment: commentId }).throwOnError();
  return data as string | null;
}

async function commentCount(student: SupabaseClient, postId: string): Promise<number> {
  const { data } = await student
    .from('posts')
    .select('comments(count)')
    .is('comments.deleted_at', null)
    .eq('id', postId)
    .single()
    .throwOnError();
  return (data.comments as unknown as { count: number }[])[0].count;
}

async function likePost(student: SupabaseClient, postId: string) {
  await student.from('likes').upsert({ post_id: postId }, { ignoreDuplicates: true }).throwOnError();
}

async function like(student: SupabaseClient, commentId: string) {
  await student.from('comment_likes').upsert({ comment_id: commentId }, { ignoreDuplicates: true }).throwOnError();
}

async function thread(student: SupabaseClient, postId: string): Promise<ThreadComment[]> {
  const { data } = await student.rpc('post_comments', { post: postId }).throwOnError();
  return data as ThreadComment[];
}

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

async function commentOn(student: SupabaseClient, postId: string, body: string, parentId?: string): Promise<string> {
  const { data } = await student
    .from('comments')
    .insert({ post_id: postId, body, ...(parentId && { parent_id: parentId }) })
    .select('id')
    .single()
    .throwOnError();
  return data.id;
}
