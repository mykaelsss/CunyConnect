'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  describeNotification,
  loadNotifications,
  markNotificationsRead,
  type Notification,
} from '@cuny-connect/shared/notifications';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { postTimestamp } from '@cuny-connect/shared/timestamp';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { PageSpinner } from '@/components/page-spinner';
import { ProfilePhoto } from '@/components/profile-photo';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';
import { cn } from '@/lib/utils';

/**
 * The signed-in Student's notifications, newest first: who commented on their Posts, replied to their comments,
 * or liked either. Opening the list marks everything read; the dots show what was new when it opened.
 * Each one opens the Post at that comment.
 */
export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  useRefetchOnFocus(() => setReloads((n) => n + 1));

  useEffect(() => {
    let live = true;
    loadNotifications(supabase).then(
      (loaded) => {
        if (!live) return;
        setNotifications(loaded);
        setError(null);
        if (loaded.some((item) => !item.read)) void markNotificationsRead(supabase).catch(() => {});
      },
      (cause) => live && setError(errorMessage(cause, 'Could not load your notifications.')),
    );
    return () => {
      live = false;
    };
  }, [reloads]);

  return (
    <main className="mx-auto w-full max-w-170 pb-10 md:pt-6">
      <title>Notifications · CUNY Connect</title>
      <h1 className="px-4 py-2 text-2xl font-semibold">Notifications</h1>
      {error ? (
        <p role="alert" className="p-8 text-center text-muted-foreground">
          {error}
        </p>
      ) : !notifications ? (
        <PageSpinner />
      ) : notifications.length === 0 ? (
        <div className="flex flex-col gap-2 p-8 text-center">
          <p className="font-semibold">No notifications yet</p>
          <p className="text-sm text-muted-foreground">
            When someone comments on your Posts, replies to you, or likes what you wrote, it shows up here.
          </p>
        </div>
      ) : (
        <ul>
          {notifications.map((item) => {
            const name = item.actor.name ?? 'A Student';
            const what = describeNotification(item);
            const timestamp = postTimestamp(item.createdAt);
            const href = `/post/${item.postId}${item.commentId ? `?comment=${item.commentId}` : ''}`;
            return (
              <li key={item.id}>
                <Link
                  href={href}
                  aria-label={`${item.read ? '' : 'New. '}${name}${what}${item.snippet ? `: ${item.snippet}` : ''}. ${timestamp}`}
                  className={cn(
                    'flex min-h-16 items-center gap-4 px-4 py-2 transition-colors hover:bg-accent md:rounded-xl',
                    !item.read && 'bg-muted',
                  )}>
                  <ProfilePhoto
                    uri={item.actor.photoPath ? profilePhotoUrl(supabase, item.actor.photoPath) : null}
                    size={44}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span>
                      <strong>{name}</strong>
                      {what}
                    </span>
                    {!!item.snippet && <span className="truncate text-sm text-muted-foreground">{item.snippet}</span>}
                    <span className="text-sm text-muted-foreground">{timestamp}</span>
                  </span>
                  <span className={cn('size-2.25 shrink-0 rounded-full', !item.read && 'bg-primary')} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
