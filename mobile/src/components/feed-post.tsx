import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { PostPhoto } from '@/components/post-photo';
import { ProfilePhoto } from '@/components/profile-photo';
import { profilePhotoUrl } from '@/lib/students';
import { ThemedText } from '@/components/themed-text';
import { TranslatableText } from '@/components/translatable-text';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/error-message';
import { chooseOption, confirmDestructive } from '@/lib/confirm';
import { snippetOf, stageShare } from '@/lib/share';
import {
  addComment,
  COMMENT_PAGE_SIZE,
  deleteComment,
  deletePost,
  loadComments,
  reportPost,
  setLiked,
  type FeedPost,
} from '@/lib/feed';

/** When a Post was written, as the feed shows it: the time today, else the date. */
export function postTimestamp(value: string) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== today.getFullYear() && { year: 'numeric' }),
  });
}

const REPORT_REASONS = ['Spam or scam', 'Harassment or hate', 'Inappropriate content'];
const NO_REASON = 'Something else';

/** Opens "Share to" with this Post staged, so the Student can send it into a chat as a card. */
function sharePost(post: FeedPost) {
  stageShare({
    kind: 'post',
    id: post.id,
    title: post.author.name ?? 'Student',
    snippet: snippetOf(post.body),
    imageUrl: post.author.photo_path ? profilePhotoUrl(post.author.photo_path) : undefined,
  });
  router.push('/share-to');
}

function openAuthor(id: string) {
  router.push({ pathname: '/student/[id]', params: { id } });
}

/** The "…" button that opens a Post's or comment's menu: Delete on the Student's own, Report on others' Posts. */
function MoreButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
      <SymbolView
        name={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }}
        size={17}
        tintColor={theme.textSecondary}
      />
    </Pressable>
  );
}

export function PostCard({
  post,
  studentId,
  onChange,
  onDelete,
  draft,
  setDraft,
  commentsOpen = false,
}: {
  post: FeedPost;
  studentId: string;
  onChange: (id: string, update: (current: FeedPost) => FeedPost) => void;
  /** Called once this Post has been deleted. */
  onDelete: (id: string) => void;
  draft: string;
  setDraft: (text: string) => void;
  /** Show the comments from the start, as on the Post screen. */
  commentsOpen?: boolean;
}) {
  const theme = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showComments, setShowComments] = useState(commentsOpen || Boolean(draft));
  const isAuthor = post.author.id === studentId;
  const authorName = post.author.name ?? 'Student';
  const initials = authorName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();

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
    await setLiked(post.id, studentId, liked);
    onChange(post.id, (current) =>
      current.liked === liked
        ? current
        : {
            ...current,
            liked,
            likeCount: current.likeCount + (liked ? 1 : -1),
          },
    );
  }

  async function moreComments() {
    const cursor = post.comments[post.comments.length - 1];
    const next = await loadComments(post.id, cursor);
    onChange(post.id, (current) =>
      current.comments[current.comments.length - 1]?.id !== cursor.id
        ? current
        : {
            ...current,
            comments: [...current.comments, ...next],
            hasMoreComments: next.length === COMMENT_PAGE_SIZE,
          },
    );
  }

  async function removePost() {
    const confirmed = await confirmDestructive(
      'Delete this Post?',
      'Its likes and comments will be deleted too. You can’t undo this.',
      'Delete Post',
    );
    if (!confirmed) return;
    await deletePost(post);
    onDelete(post.id);
  }

  async function report() {
    const reason = await chooseOption(
      'Report this Post?',
      `${authorName} won’t be told who reported it.`,
      [...REPORT_REASONS, NO_REASON],
      'Report Post',
    );
    if (!reason) return;
    await reportPost(post.id, reason === NO_REASON ? null : reason);
    onChange(post.id, (current) => ({ ...current, reported: true }));
  }

  async function removeComment(commentId: string) {
    const confirmed = await confirmDestructive('Delete this comment?', 'You can’t undo this.', 'Delete comment');
    if (!confirmed) return;
    await deleteComment(commentId);
    onChange(post.id, (current) =>
      current.comments.some((item) => item.id === commentId)
        ? {
            ...current,
            comments: current.comments.filter((item) => item.id !== commentId),
            commentCount: current.commentCount - 1,
          }
        : current,
    );
  }

  async function comment() {
    const added = await addComment(post.id, draft);
    setDraft('');
    onChange(post.id, (current) =>
      current.comments.some((item) => item.id === added.id)
        ? current
        : {
            ...current,
            comments: [added, ...current.comments],
            commentCount: current.commentCount + 1,
          },
    );
  }

  return (
    <View style={[styles.post, { borderColor: theme.backgroundSelected }]}>
      <View style={styles.byline}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open ${authorName}'s profile`}
          onPress={() => openAuthor(post.author.id)}
          style={styles.author}>
          {post.author.photo_path ? (
            <ProfilePhoto uri={profilePhotoUrl(post.author.photo_path)} size={36} />
          ) : (
            <View style={[styles.initials, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="smallBold" themeColor="accent">
                {initials}
              </ThemedText>
            </View>
          )}
          <ThemedText type="smallBold" style={styles.name}>
            {authorName}
          </ThemedText>
        </Pressable>
        <ThemedText
          type="small"
          themeColor="textSecondary"
          accessibilityLabel={new Date(post.created_at).toLocaleString()}>
          {postTimestamp(post.created_at)}
        </ThemedText>
        {(isAuthor || !post.reported) && (
          <MoreButton
            label="More options for this Post"
            disabled={busy}
            onPress={() => act(isAuthor ? removePost : report)}
          />
        )}
      </View>
{post.reported && (
        <ThemedText type="small" themeColor="textSecondary">
          You reported this Post. Thanks for keeping CUNY Connect safe.
        </ThemedText>
      )}
      <TranslatableText
        text={post.body}
        target={{ postId: post.id }}
        canTranslate={!isAuthor}
        markdown
        style={styles.body}
      />
      {post.photoUrl && <PostPhoto uri={post.photoUrl} ratio={post.photoRatio} />}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${post.liked ? 'Unlike' : 'Like'} post, ${post.likeCount} likes`}
          accessibilityState={{ selected: post.liked, disabled: busy }}
          disabled={busy}
          onPress={() => act(like)}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <SymbolView
            name={{
              ios: post.liked ? 'heart.fill' : 'heart',
              android: 'favorite',
              web: 'favorite',
            }}
            size={18}
            tintColor={post.liked ? theme.accent : theme.textSecondary}
          />
          <ThemedText type="small" themeColor={post.liked ? 'accent' : 'textSecondary'}>
            {post.likeCount || 'Like'}
          </ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${showComments ? 'Hide' : 'Show'} comments, ${post.commentCount} total`}
          accessibilityState={{ expanded: showComments }}
          onPress={() => setShowComments((value) => !value)}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <SymbolView
            name={{
              ios: 'bubble.left',
              android: 'chat_bubble_outline',
              web: 'chat_bubble_outline',
            }}
            size={17}
            tintColor={showComments ? theme.accent : theme.textSecondary}
          />
          <ThemedText type="small" themeColor={showComments ? 'accent' : 'textSecondary'}>
            {post.commentCount
              ? `${post.commentCount} ${post.commentCount === 1 ? 'comment' : 'comments'}`
              : 'Comment'}
          </ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share this Post to a chat"
          onPress={() => sharePost(post)}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <SymbolView
            name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
            size={17}
            tintColor={theme.textSecondary}
          />
          <ThemedText type="small" themeColor="textSecondary">
            Share
          </ThemedText>
        </Pressable>
      </View>
      {showComments && (
        <View style={[styles.thread, { borderColor: theme.backgroundSelected }]}>
          {post.comments.map((item) => (
            <View key={item.id} style={styles.reply}>
              <View style={styles.replyText}>
                <ThemedText
                  accessibilityRole="link"
                  type="smallBold"
                  onPress={() => openAuthor(item.author.id)}>
                  {item.author.name ?? 'Student'}
                </ThemedText>
                <TranslatableText
                  text={item.body}
                  target={{ commentId: item.id }}
                  canTranslate={item.author.id !== studentId}
                />
              </View>
              {(isAuthor || item.author.id === studentId) && (
                <MoreButton
                  label={`More options for the comment by ${item.author.name ?? 'Student'}`}
                  disabled={busy}
                  onPress={() => act(() => removeComment(item.id))}
                />
              )}
            </View>
          ))}
          {post.hasMoreComments && (
            <Button
              label="More comments"
              variant="secondary"
              disabled={busy}
              onPress={() => act(moreComments)}
            />
          )}
          <View style={[styles.composer, { backgroundColor: theme.backgroundElement }]}>
            <TextInput
              accessibilityLabel="Your comment"
              placeholder="Write a comment…"
              placeholderTextColor={theme.textSecondary}
              value={draft}
              onChangeText={setDraft}
              multiline
              editable={!busy}
              style={[styles.input, { color: theme.text }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send comment"
              disabled={busy || !draft.trim()}
              accessibilityState={{ disabled: busy || !draft.trim() }}
              onPress={() => act(comment)}
              style={styles.send}>
              <SymbolView
                name={{
                  ios: 'arrow.up.circle.fill',
                  android: 'arrow_circle_up',
                  web: 'arrow_circle_up',
                }}
                size={28}
                tintColor={busy || !draft.trim() ? theme.textSecondary : theme.accent}
              />
            </Pressable>
          </View>
        </View>
      )}
      {error && (
        <ThemedText themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  post: { paddingTop: 14, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  byline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  author: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flexShrink: 1, fontSize: 15 },
  initials: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { fontSize: 17, lineHeight: 25, fontWeight: '400', marginVertical: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 22 },
  action: { minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  pressed: { opacity: 0.65 },
  thread: { gap: 12, borderLeftWidth: 2, marginVertical: 8, paddingLeft: 12 },
  reply: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  replyText: { flex: 1, gap: 2 },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: 14 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  send: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
