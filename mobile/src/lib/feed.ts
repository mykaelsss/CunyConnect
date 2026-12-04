import type { PickedPhoto, Student } from './students';
import { supabase } from './supabase';

const photos = supabase.storage.from('post-photos');
export const POST_PAGE_SIZE = 20;
export const COMMENT_PAGE_SIZE = 10;
const commentFields = 'id, body, created_at, author:students(id, name)';
type Cursor = { created_at: string; id: string };

export async function loadPosts(student: Student, before?: Cursor) {
  let query = supabase
    .from('posts')
    .select(
      `id, body, photo_path, created_at, author:students!posts_author_id_campus_id_fkey(id, name),
      likes(count), mine:likes(student_id), comments(${commentFields})`,
    )
    .eq('campus_id', student.homeCampusId)
    .eq('mine.student_id', student.id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .order('created_at', { referencedTable: 'comments', ascending: false })
    .order('id', { referencedTable: 'comments', ascending: false })
    .limit(COMMENT_PAGE_SIZE, { referencedTable: 'comments' })
    .limit(POST_PAGE_SIZE);
  if (before) {
    query = query.or(
      `created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`,
    );
  }
  const { data } = await query.throwOnError();
  const paths = data.flatMap((post) => (post.photo_path ? [post.photo_path] : []));
  const urls = new Map<string, string>();
  if (paths.length) {
    const result = await photos.createSignedUrls(paths, 60 * 60);
    if (result.error) throw result.error;
    for (const photo of result.data) {
      if (photo.path && photo.signedUrl) urls.set(photo.path, photo.signedUrl);
    }
  }
  return data.map((post) => ({
    ...post,
    photoUrl: post.photo_path ? urls.get(post.photo_path) : undefined,
    likeCount: post.likes[0].count,
    liked: post.mine.length > 0,
    hasMoreComments: post.comments.length === COMMENT_PAGE_SIZE,
  }));
}

export type FeedPost = Awaited<ReturnType<typeof loadPosts>>[number];

export async function publishPost(student: Student, body: string, photo: PickedPhoto | null) {
  let path: string | null = null;
  if (photo) {
    path = `${student.id}/${Date.now()}.${photo.mimeType.split('/')[1]}`;
    const bytes = await (await fetch(photo.uri)).arrayBuffer();
    const { error } = await photos.upload(path, bytes, { contentType: photo.mimeType });
    if (error) throw error;
  }
  const result = await supabase.from('posts').insert({
    campus_id: student.homeCampusId,
    body: body.trim(),
    photo_path: path,
  });
  if (result.error) {
    // Only discard the upload when Postgres definitively rejected the insert.
    if (path && result.status >= 400 && result.status < 500) await photos.remove([path]);
    throw result.error;
  }
}

export async function setLiked(postId: string, studentId: string, liked: boolean) {
  if (liked) {
    await supabase
      .from('likes')
      .upsert({ post_id: postId }, { ignoreDuplicates: true })
      .throwOnError();
  } else {
    await supabase
      .from('likes')
      .delete()
      .eq('post_id', postId)
      .eq('student_id', studentId)
      .throwOnError();
  }
}

export async function loadComments(postId: string, before: Cursor) {
  const { data } = await supabase
    .from('comments')
    .select(commentFields)
    .eq('post_id', postId)
    .or(
      `created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`,
    )
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(COMMENT_PAGE_SIZE)
    .throwOnError();
  return data;
}

export async function addComment(postId: string, body: string) {
  const { data } = await supabase
    .from('comments')
    .insert({ post_id: postId, body: body.trim() })
    .select(commentFields)
    .single()
    .throwOnError();
  return data;
}
