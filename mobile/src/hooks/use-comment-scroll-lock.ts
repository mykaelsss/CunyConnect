import { useCallback, useState } from 'react';

export function useCommentScrollLock() {
  const [focusedPostId, setFocusedPostId] = useState<string | null>(null);
  const onCommentFocusChange = useCallback((postId: string, focused: boolean) => {
    setFocusedPostId((current) => {
      if (focused) return postId;
      return current === postId ? null : current;
    });
  }, []);

  return { scrollEnabled: focusedPostId === null, onCommentFocusChange };
}
