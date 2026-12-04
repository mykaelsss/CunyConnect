import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { errorMessage } from '@/lib/error-message';
import { loadPosts, POST_PAGE_SIZE, type FeedPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';

/**
 * Pages of Posts on the signed-in Student's Home Campus, reloaded whenever the screen comes into view.
 * With `authorId`, only that Student's Posts. Also keeps each Post's unsent comment draft.
 */
export function usePosts({ authorId, fallbackError }: { authorId?: string; fallbackError: string }) {
  const student = useSignedInStudent();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [busy, setBusy] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(
    async (before?: FeedPost) => {
      if (!student) return;
      const current = ++request.current;
      setBusy(true);
      setError(null);
      try {
        const page = await loadPosts(student, { before, authorId });
        if (current !== request.current) return;
        setPosts((previous) => (before ? [...previous, ...page] : page));
        setHasMore(page.length === POST_PAGE_SIZE);
      } catch (cause) {
        if (current === request.current) setError(errorMessage(cause, fallbackError));
      } finally {
        if (current === request.current) setBusy(false);
      }
    },
    [student, authorId, fallbackError],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        request.current++;
      };
    }, [load]),
  );

  const updatePost = useCallback((id: string, update: (current: FeedPost) => FeedPost) => {
    // A read already in flight may contain the state before this interaction.
    request.current++;
    setBusy(false);
    setPosts((previous) => previous.map((post) => (post.id === id ? update(post) : post)));
  }, []);

  const removePost = useCallback((id: string) => {
    request.current++;
    setBusy(false);
    setPosts((previous) => previous.filter((post) => post.id !== id));
  }, []);

  const loadOlder = useCallback(() => load(posts[posts.length - 1]), [load, posts]);

  const draftFor = (id: string) => drafts[id] ?? '';
  const setDraftFor = (id: string) => (text: string) =>
    setDrafts((previous) => ({ ...previous, [id]: text }));

  return {
    student,
    posts,
    busy,
    hasMore,
    error,
    reload: load,
    loadOlder,
    updatePost,
    removePost,
    draftFor,
    setDraftFor,
  };
}
