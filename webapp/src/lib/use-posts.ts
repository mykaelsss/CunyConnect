'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import { loadPosts, POST_PAGE_SIZE, type FeedPost } from '@cuny-connect/shared/feed';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';

/**
 * Pages of Posts on one Campus, loaded when the page opens and again when the browser tab comes back into view.
 * Defaults to the signed-in Student's Home Campus; pass `campusId` to browse another Campus.
 * With `authorId`, only that Student's Posts.
 */
export function usePosts({
  authorId,
  campusId,
  fallbackError,
}: {
  authorId?: string;
  campusId?: string;
  fallbackError: string;
}) {
  const student = useSignedInStudent();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [busy, setBusy] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped to read the first page again.
  const [reloads, setReloads] = useState(0);
  // Only the newest read may change the list: an older one finishing late would show stale Posts.
  const request = useRef(0);

  // Switching Campus or Student shows the loading state straight away, during render rather than in an effect.
  const query = `${student?.id}:${authorId}:${campusId}`;
  const [shownQuery, setShownQuery] = useState(query);
  if (shownQuery !== query) {
    setShownQuery(query);
    setBusy(true);
    setError(null);
  }

  const read = useCallback(
    (before?: FeedPost) => {
      if (!student) return () => {};
      const current = ++request.current;
      const isCurrent = () => current === request.current;
      loadPosts(supabase, student, { before, authorId, campusId }).then(
        (page) => {
          if (!isCurrent()) return;
          setPosts((previous) => (before ? [...previous, ...page] : page));
          setHasMore(page.length === POST_PAGE_SIZE);
          setError(null);
          setBusy(false);
        },
        (cause) => {
          if (!isCurrent()) return;
          setError(errorMessage(cause, fallbackError));
          setBusy(false);
        },
      );
      // Leaving the page drops a read still in flight.
      return () => {
        if (isCurrent()) request.current++;
      };
    },
    [student, authorId, campusId, fallbackError],
  );

  useEffect(() => read(), [read, reloads]);

  const reload = useCallback(() => {
    setBusy(true);
    setError(null);
    setReloads((n) => n + 1);
  }, []);
  useRefetchOnFocus(reload);

  const loadOlder = useCallback(() => {
    setBusy(true);
    setError(null);
    read(posts[posts.length - 1]);
  }, [read, posts]);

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

  return { student, posts, busy, hasMore, error, reload, loadOlder, updatePost, removePost };
}
