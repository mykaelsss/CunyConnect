'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import { deletePost, reportPost, setLiked, type FeedPost } from '@cuny-connect/shared/feed';
import { snippetOf, stageShare } from '@cuny-connect/shared/share';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { postTimestamp } from '@cuny-connect/shared/timestamp';
import { EllipsisIcon, FlagIcon, HeartIcon, MessageCircleIcon, ShareIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { PostPhoto } from '@/components/post-photo';
import { ProfilePhoto } from '@/components/profile-photo';
import { TranslatableText } from '@/components/translatable-text';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { chooseOption, confirmDestructive } from '@/lib/confirm';
import { supabase } from '@/lib/supabase/browser';
import { cn } from '@/lib/utils';

const REPORT_REASONS = ['Spam or scam', 'Harassment or hate', 'Inappropriate content'];
const NO_REASON = 'Something else';

export function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();
}

export function PostCard({
  post,
  studentId,
  onChange,
  onDelete,
  onPressComments,
}: {
  post: FeedPost;
  studentId: string;
  onChange: (id: string, update: (current: FeedPost) => FeedPost) => void;
  /** Called once this Post has been deleted. */
  onDelete: (id: string) => void;
  /** On the Post's own page, jumps to the discussion instead of opening the Post. */
  onPressComments?: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAuthor = post.author.id === studentId;
  const authorName = post.author.name ?? 'Student';
  const postHref = onPressComments ? undefined : `/post/${post.id}`;

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not update this Post.'));
    } finally {
      setBusy(false);
    }
  }

  async function like() {
    const liked = !post.liked;
    await setLiked(supabase, post.id, studentId, liked);
    onChange(post.id, (current) =>
      current.liked === liked ? current : { ...current, liked, likeCount: current.likeCount + (liked ? 1 : -1) },
    );
  }

  async function removePost() {
    const confirmed = await confirmDestructive(
      'Delete this Post?',
      'Its likes and comments will be deleted too. You can’t undo this.',
      'Delete Post',
    );
    if (!confirmed) return;
    await deletePost(supabase, post);
    onDelete(post.id);
  }

  async function report() {
    const reason = await chooseOption('Report this Post?', `${authorName} won’t be told who reported it.`, [
      ...REPORT_REASONS,
      NO_REASON,
    ]);
    if (!reason) return;
    await reportPost(supabase, post.id, reason === NO_REASON ? null : reason);
    onChange(post.id, (current) => ({ ...current, reported: true }));
  }

  /** Opens "Share to" with this Post staged, so the Student can send it into a chat as a card. */
  function share() {
    stageShare({
      kind: 'post',
      id: post.id,
      title: authorName,
      snippet: snippetOf(post.body),
      imageUrl: post.author.photo_path ? profilePhotoUrl(supabase, post.author.photo_path) : undefined,
    });
    router.push('/share-to');
  }

  const action = 'flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-opacity hover:opacity-70';

  return (
    <article className="border-b pt-3.5 pb-1.5">
      <div className="flex items-center justify-between gap-2.5">
        <Link href={`/student/${post.author.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5">
          {post.author.photo_path ? (
            <ProfilePhoto uri={profilePhotoUrl(supabase, post.author.photo_path)} size={36} />
          ) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold text-primary">
              {initialsOf(authorName)}
            </span>
          )}
          <span className="truncate text-[15px] font-bold hover:underline">{authorName}</span>
        </Link>
        <time dateTime={post.created_at} title={new Date(post.created_at).toLocaleString()} className="text-sm text-muted-foreground">
          {postTimestamp(post.created_at)}
        </time>
        {(isAuthor || !post.reported) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={busy}
              aria-label="More options for this Post"
              className="-mr-3 flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
              <EllipsisIcon className="size-4.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isAuthor ? (
                <DropdownMenuItem variant="destructive" onSelect={() => act(removePost)}>
                  <Trash2Icon /> Delete Post
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => act(report)}>
                  <FlagIcon /> Report Post
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {post.reported && (
        <p className="text-sm text-muted-foreground">You reported this Post. Thanks for keeping CUNY Connect safe.</p>
      )}
      <TranslatableText text={post.body} target={{ postId: post.id }} canTranslate={!isAuthor} markdown href={postHref} />
      {post.photoUrl && <PostPhoto uri={post.photoUrl} ratio={post.photoRatio} href={postHref} />}
      <div className="flex flex-wrap gap-5.5">
        <button
          type="button"
          aria-pressed={post.liked}
          aria-label={`${post.liked ? 'Unlike' : 'Like'} post, ${post.likeCount} likes`}
          disabled={busy}
          onClick={() => act(like)}
          className={cn(action, post.liked && 'text-primary')}>
          <HeartIcon className="size-4.5" fill={post.liked ? 'currentColor' : 'none'} />
          {post.likeCount || 'Like'}
        </button>
        {onPressComments ? (
          <button type="button" onClick={onPressComments} className={action}>
            <MessageCircleIcon className="size-4.5" />
            <CommentCount count={post.commentCount} />
          </button>
        ) : (
          <Link href={`/post/${post.id}#comments`} className={action}>
            <MessageCircleIcon className="size-4.5" />
            <CommentCount count={post.commentCount} />
          </Link>
        )}
        <button type="button" aria-label="Share this Post to a chat" onClick={share} className={action}>
          <ShareIcon className="size-4.5" />
          Share
        </button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </article>
  );
}

function CommentCount({ count }: { count: number }) {
  return <>{count ? `${count} ${count === 1 ? 'comment' : 'comments'}` : 'Comment'}</>;
}
