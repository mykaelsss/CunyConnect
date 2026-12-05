import type { Student } from './students';
import type { CunyClient } from './client';

/** A comment or reply on a Post (#96). A deleted one that still has replies stays as a placeholder with no text or author. */
export type ThreadComment = {
  id: string;
  parentId: string | null;
  body: string | null;
  createdAt: string;
  deleted: boolean;
  author: { id: string; name: string | null; photoPath: string | null } | null;
  likeCount: number;
  liked: boolean;
};

type Row = {
  id: string;
  parent_id: string | null;
  body: string | null;
  created_at: string;
  deleted: boolean;
  author_id: string | null;
  author_name: string | null;
  author_photo_path: string | null;
  like_count: number;
  liked: boolean;
};

/** Every comment on a Post, most-liked first and then oldest within each level, for {@link buildThreads}. */
export async function loadComments(db: CunyClient, postId: string): Promise<ThreadComment[]> {
  const { data } = await db.rpc('post_comments', { post: postId }).throwOnError();
  return (data as Row[]).map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    body: row.body,
    createdAt: row.created_at,
    deleted: row.deleted,
    author: row.author_id ? { id: row.author_id, name: row.author_name, photoPath: row.author_photo_path } : null,
    likeCount: row.like_count,
    liked: row.liked,
  }));
}

/** Each comment's direct replies, keyed by its id; the Post's own comments are under `null`. Order is kept. */
export type Threads = Map<string | null, ThreadComment[]>;

export function buildThreads(comments: ThreadComment[]): Threads {
  const threads: Threads = new Map();
  for (const comment of comments) {
    const siblings = threads.get(comment.parentId);
    if (siblings) siblings.push(comment);
    else threads.set(comment.parentId, [comment]);
  }
  return threads;
}

/** How many replies sit under a comment, at every depth. */
export function replyCount(threads: Threads, commentId: string): number {
  return (threads.get(commentId) ?? []).reduce((sum, reply) => sum + 1 + replyCount(threads, reply.id), 0);
}

/** The comment's parent, its parent's parent, and so on up to the Post. */
export function ancestorsOf(comments: ThreadComment[], commentId: string): string[] {
  const byId = new Map(comments.map((comment) => [comment.id, comment]));
  const ancestors: string[] = [];
  let parentId = byId.get(commentId)?.parentId ?? null;
  while (parentId) {
    ancestors.push(parentId);
    parentId = byId.get(parentId)?.parentId ?? null;
  }
  return ancestors;
}

/** Comments on a Post, or replies to `parentId`. Returns the new comment as the thread shows it. */
export async function addComment(
  db: CunyClient,
  student: Student,
  postId: string,
  body: string,
  parentId: string | null,
): Promise<ThreadComment> {
  const { data } = await db
    .from('comments')
    .insert({ post_id: postId, body: body.trim(), parent_id: parentId })
    .select('id, body, created_at')
    .single()
    .throwOnError();
  return {
    id: data.id,
    parentId,
    body: data.body,
    createdAt: data.created_at,
    deleted: false,
    author: { id: student.id, name: student.profile?.name ?? null, photoPath: student.profile?.photoPath ?? null },
    likeCount: 0,
    liked: false,
  };
}

export async function setCommentLiked(db: CunyClient, commentId: string, studentId: string, liked: boolean) {
  if (liked) {
    await db.from('comment_likes').upsert({ comment_id: commentId }, { ignoreDuplicates: true }).throwOnError();
  } else {
    await db.from('comment_likes').delete().eq('comment_id', commentId).eq('student_id', studentId).throwOnError();
  }
}

/**
 * Deletes a comment the signed-in Student wrote, or one on a Post they wrote. One with replies stays as "Comment
 * deleted"; says which happened.
 */
export async function deleteComment(db: CunyClient, commentId: string): Promise<'removed' | 'placeholder'> {
  const { data } = await db.rpc('delete_comment', { comment: commentId }).throwOnError();
  if (data !== 'removed' && data !== 'placeholder') {
    throw new Error('You can only delete your own comments and comments on your Posts.');
  }
  return data;
}
