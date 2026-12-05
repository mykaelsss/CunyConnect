import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { postPlainText } from './post-markdown';
import { supabase } from './supabase';

/** What another Student did with the signed-in Student's Post or comment (#96). The database creates these. */
export type Notification = {
  id: string;
  kind: 'post_comment' | 'comment_reply' | 'post_like' | 'comment_like';
  actor: { id: string; name: string | null; photoPath: string | null };
  /** For likes: how many others liked it besides the latest liker. */
  othersCount: number;
  postId: string;
  commentId: string | null;
  /** The new comment, or the liked comment or Post, as one line of plain text. */
  snippet: string;
  createdAt: string;
  read: boolean;
};

/** How many notifications the list shows. */
const LIMIT = 50;
const notificationsReadListeners = new Set<() => void>();

export async function loadNotifications(): Promise<Notification[]> {
  const { data } = await supabase
    .from('notifications')
    .select(
      'id, kind, others_count, post_id, comment_id, created_at, read_at, actor:students!notifications_actor_id_fkey(id, name, photo_path), comment:comments(body), post:posts(body)',
    )
    .order('created_at', { ascending: false })
    .limit(LIMIT)
    .throwOnError();
  return data.map((row) => ({
    id: row.id,
    kind: row.kind as Notification['kind'],
    actor: { id: row.actor.id, name: row.actor.name, photoPath: row.actor.photo_path },
    othersCount: row.others_count,
    postId: row.post_id,
    commentId: row.comment_id,
    snippet: postPlainText(row.comment?.body ?? row.post?.body ?? ''),
    createdAt: row.created_at,
    read: row.read_at !== null,
  }));
}

export async function markNotificationsRead() {
  await supabase.rpc('mark_notifications_read').throwOnError();
  notificationsReadListeners.forEach((refresh) => refresh());
}

/** What a notification says after the actor's name, with its leading space: " and 2 others liked your comment". */
export function describeNotification(notification: Notification): string {
  const others = notification.othersCount
    ? ` and ${notification.othersCount} ${notification.othersCount === 1 ? 'other' : 'others'}`
    : '';
  switch (notification.kind) {
    case 'post_comment':
      return ' commented on your Post';
    case 'comment_reply':
      return ' replied to your comment';
    case 'post_like':
      return `${others} liked your Post`;
    case 'comment_like':
      return `${others} liked your comment`;
  }
}

/**
 * The unread count for the tab bar, refreshed on tab focus, when the app
 * returns to the foreground, and after the inbox marks notifications read.
 */
export function useUnreadNotifications() {
  const [count, setCount] = useState(0);
  const latestRequest = useRef(0);
  const refresh = useCallback(() => {
    const request = ++latestRequest.current;
    void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null)
      .then(({ count: unread, error }) => {
        if (request === latestRequest.current && !error) setCount(unread ?? 0);
      });
  }, []);
  useEffect(() => {
    notificationsReadListeners.add(refresh);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      notificationsReadListeners.delete(refresh);
      subscription.remove();
    };
  }, [refresh]);
  return { count, refresh };
}
