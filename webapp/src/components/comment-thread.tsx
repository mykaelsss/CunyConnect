'use client';

import {
  addComment,
  buildThreads,
  deleteComment,
  loadComments,
  setCommentLiked,
  type ThreadComment,
} from '@cuny-connect/shared/comments';
import { errorMessage } from '@cuny-connect/shared/error-message';
import type { Student } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { TextAreaField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { confirmDestructive } from '@/lib/confirm';
import { supabase } from '@/lib/supabase/browser';

export function CommentThread({
  postId,
  authorId,
  student,
  countChange,
}: {
  postId: string;
  authorId: string;
  student: Student;
  countChange: (delta: number) => void;
}) {
  const params = useSearchParams();
  const highlight = params.get('comment');
  const root = params.get('thread');
  const section = params.get('section');
  const { state, reload } = useAsyncData(() => loadComments(supabase, postId), [postId], 'Could not load comments.');
  const loaded = state.status === 'loaded';
  const [parent, setParent] = useState<ThreadComment | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (loaded && (highlight || section === 'comments'))
      document.getElementById(highlight ? 'comment-' + highlight : 'comments')?.scrollIntoView({ block: 'center' });
  }, [loaded, highlight, section]);
  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
      reload();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not save the change.'));
    } finally {
      setBusy(false);
    }
  }
  const comments = loaded ? state.data : [];
  const threads = buildThreads(comments);
  function row(c: ThreadComment, depth: number): ReactNode {
    const replies = threads.get(c.id) ?? [];
    return (
      <article
        key={c.id}
        id={'comment-' + c.id}
        className={'space-y-1 border-l pl-3 py-2 ' + (highlight === c.id ? 'bg-accent' : '')}
      >
        {c.author && (
          <Link className="font-semibold" href={'/students/' + c.author.id}>
            {c.author.name ?? 'Student'}
          </Link>
        )}
        <p className="whitespace-pre-wrap">{c.deleted ? 'Comment deleted' : c.body}</p>
        {!c.deleted && (
          <div className="flex gap-3 text-sm text-primary">
            <button
              disabled={busy}
              aria-pressed={c.liked}
              onClick={() => act(() => setCommentLiked(supabase, c.id, student.id, !c.liked))}
            >
              {c.liked ? 'Unlike' : 'Like'} ({c.likeCount})
            </button>
            <button
              onClick={() => {
                setParent(c);
                field.current?.focus();
              }}
            >
              Reply
            </button>
            {(c.author?.id === student.id || authorId === student.id) && (
              <button
                disabled={busy}
                onClick={async () => {
                  if (await confirmDestructive('Delete this comment?', 'Its replies will stay.', 'Delete comment'))
                    await act(async () => {
                      await deleteComment(supabase, c.id);
                      countChange(-1);
                      if (parent?.id === c.id) setParent(null);
                    });
                }}
              >
                Delete
              </button>
            )}
          </div>
        )}
        {!!replies.length &&
          (depth >= 3 && !highlight ? (
            <Link href={'/post/' + postId + '?thread=' + c.id}>Continue this thread</Link>
          ) : (
            <details open>
              <summary>
                {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
              </summary>
              {replies.map((r) => row(r, depth + 1))}
            </details>
          ))}
      </article>
    );
  }
  return (
    <section id="comments" className="space-y-3">
      <h2 className="font-heading text-2xl">Comments</h2>
      {root && (
        <Link className="text-primary" href={'/post/' + postId + '?section=comments'}>
          View all comments
        </Link>
      )}
      {state.status === 'error' && (
        <p role="alert">
          {state.message} <button onClick={reload}>Retry</button>
        </p>
      )}
      {state.status === 'loading' && <p>Loading comments…</p>}
      {(root ? comments.filter((c) => c.id === root) : (threads.get(null) ?? [])).map((c) => row(c, 0))}
      {parent && <button onClick={() => setParent(null)}>Cancel reply</button>}
      <TextAreaField
        ref={field}
        label={parent ? 'Reply to ' + (parent.author?.name ?? 'Student') : 'Add a comment'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <Button
        disabled={busy || !draft.trim()}
        onClick={() =>
          act(async () => {
            await addComment(supabase, student, postId, draft, parent?.id ?? null);
            setDraft('');
            setParent(null);
            countChange(1);
          })
        }
      >
        Send
      </Button>
    </section>
  );
}
