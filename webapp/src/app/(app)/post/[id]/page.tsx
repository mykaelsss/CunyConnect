'use client';

import { loadPosts, type FeedPost } from '@cuny-connect/shared/feed';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useRouter, useParams } from 'next/navigation';
import { useState } from 'react';

import { CommentThread } from '@/components/comment-thread';
import { PostCard } from '@/components/feed-post';
import { PageColumn, PageHeader } from '@/components/page-header';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  return <Post key={id} id={id} />;
}

function Post({ id }: { id: string }) {
  const student = useSignedInStudent();
  const router = useRouter();
  const { state, reload } = useAsyncData(
    async () => (student ? (await loadPosts(supabase, student, { postId: id }))[0] : null),
    [student?.id, id],
    'Could not load Post.',
  );
  const [edited, setEdited] = useState<FeedPost | null>(null);
  const post = edited ?? (state.status === 'loaded' && state.data);
  return (
    <PageColumn>
      <PageHeader title="Post" />
      {state.status === 'loading' && <p>Loading Post…</p>}
      {state.status === 'error' && (
        <p role="alert">
          {state.message} <button onClick={reload}>Retry</button>
        </p>
      )}
      {state.status === 'loaded' && !post && <p>This Post is unavailable.</p>}
      {student && post && (
        <>
          <PostCard
            post={post}
            studentId={student.id}
            onChange={(_, update) => setEdited((prev) => update(prev ?? post))}
            onDelete={() => router.replace('/')}
            onPressComments={() => document.getElementById('comments')?.scrollIntoView()}
          />
          <CommentThread
            postId={id}
            authorId={post.author.id}
            student={student}
            countChange={(delta) =>
              setEdited((prev) => {
                const current = prev ?? post;
                return { ...current, commentCount: Math.max(0, current.commentCount + delta) };
              })
            }
          />
        </>
      )}
    </PageColumn>
  );
}
