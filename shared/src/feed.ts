import type { PickedPhoto, Student } from './students';
import type { CunyClient } from './client';

const photos = (db: CunyClient) => db.storage.from('post-photos');
export const POST_PAGE_SIZE = 20;
type Cursor = { created_at: string; id: string };

function olderThan({ created_at, id }: Cursor) {
  return `created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`;
}

/**
 * A page of Posts on one Campus, newest first, starting after `before` if given.
 * Defaults to the Student's Home Campus; pass `campusId` to browse another Campus.
 * With `authorId`, only the Posts that Student wrote, as shown on their profile.
 * With `postId`, just that Post, on any Campus row-level security lets this Student see
 * (the Post screen, opened from Search or from a Post shared in a chat).
 */
export async function loadPosts(
  db: CunyClient,
  student: Student,
  {
    before,
    authorId,
    campusId,
    postId,
  }: { before?: Cursor; authorId?: string; campusId?: string; postId?: string } = {},
) {
  let query = db
    .from('posts')
    .select(
      `id, body, photo_path, photo_width, photo_height, created_at, author:students!posts_author_id_campus_id_fkey(id, name, photo_path),
      likes(count), mine:likes(student_id), myReports:post_reports(post_id), commentTotal:comments(count)`,
    )
    .eq('mine.student_id', student.id)
    // The comment count includes replies but not "Comment deleted" placeholders (#96).
    .is('commentTotal.deleted_at', null)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(POST_PAGE_SIZE);
  if (before) {
    query = query.or(olderThan(before));
  }
  query = postId ? query.eq('id', postId) : query.eq('campus_id', campusId ?? student.homeCampusId);
  if (authorId) {
    query = query.eq('author_id', authorId);
  }
  const { data } = await query.throwOnError();
  const paths = data.flatMap((post) => (post.photo_path ? [post.photo_path] : []));
  const urls = new Map<string, string>();
  if (paths.length) {
    const result = await photos(db).createSignedUrls(paths, 60 * 60);
    if (result.error) throw result.error;
    for (const photo of result.data) {
      if (photo.path && photo.signedUrl) urls.set(photo.path, photo.signedUrl);
    }
  }
  return data.map((post) => ({
    ...post,
    photoUrl: post.photo_path ? urls.get(post.photo_path) : undefined,
    // Older Posts have no saved size; their photo is measured once it loads.
    photoRatio:
      post.photo_width && post.photo_height ? post.photo_width / post.photo_height : undefined,
    commentCount: post.commentTotal[0].count,
    likeCount: post.likes[0].count,
    liked: post.mine.length > 0,
    // Row-level security only shows a Student their own reports.
    reported: post.myReports.length > 0,
  }));
}

export type FeedPost = Awaited<ReturnType<typeof loadPosts>>[number];

export async function publishPost(db: CunyClient, student: Student, body: string, photo: PickedPhoto | null) {
  let path: string | null = null;
  if (photo) {
    path = `${student.id}/${Date.now()}.${photo.mimeType.split('/')[1]}`;
    const bytes = await (await fetch(photo.uri)).arrayBuffer();
    const { error } = await photos(db).upload(path, bytes, { contentType: photo.mimeType });
    if (error) throw error;
  }
  const result = await db.from('posts').insert({
    campus_id: student.homeCampusId,
    body: body.trim(),
    photo_path: path,
    photo_width: photo?.width ?? null,
    photo_height: photo?.height ?? null,
  });
  if (result.error) {
    // Only discard the upload when Postgres definitively rejected the insert.
    if (path && result.status >= 400 && result.status < 500) await photos(db).remove([path]);
    throw result.error;
  }
}

/** Reports another Student's Post, with an optional reason. Reporting the same Post again does nothing. */
export async function reportPost(db: CunyClient, postId: string, reason: string | null) {
  await db
    .from('post_reports')
    .upsert({ post_id: postId, reason }, { onConflict: 'post_id,reporter_id', ignoreDuplicates: true })
    .throwOnError();
}

/** Deletes the signed-in Student's own Post, with its likes and comments, then its photo. */
export async function deletePost(db: CunyClient, post: Pick<FeedPost, 'id' | 'photo_path'>) {
  const { data } = await db.from('posts').delete().eq('id', post.id).select('id').throwOnError();
  if (data.length === 0) {
    throw new Error('You can only delete your own Posts.');
  }
  // The Post is gone either way; a photo left behind is only wasted storage.
  if (post.photo_path) await photos(db).remove([post.photo_path]);
}


export async function setLiked(db: CunyClient, postId: string, studentId: string, liked: boolean) {
  if (liked) {
    await db
      .from('likes')
      .upsert({ post_id: postId }, { ignoreDuplicates: true })
      .throwOnError();
  } else {
    await db
      .from('likes')
      .delete()
      .eq('post_id', postId)
      .eq('student_id', studentId)
      .throwOnError();
  }
}


