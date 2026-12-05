import { errorMessage } from '@cuny-connect/shared/error-message';
import { deletePost, reportPost, setLiked, type FeedPost } from '@cuny-connect/shared/feed';
import { snippetOf, stageShare } from '@cuny-connect/shared/share';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { postTimestamp } from '@cuny-connect/shared/timestamp';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PostPhoto } from '@/components/post-photo';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { TranslatableText } from '@/components/translatable-text';
import { useTheme } from '@/hooks/use-theme';
import { chooseOption, confirmDestructive } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';


const REPORT_REASONS = ['Spam or scam', 'Harassment or hate', 'Inappropriate content'];
const NO_REASON = 'Something else';

/** Opens "Share to" with this Post staged, so the Student can send it into a chat as a card. */
function sharePost(post: FeedPost) {
  stageShare({
    kind: 'post',
    id: post.id,
    title: post.author.name ?? 'Student',
    snippet: snippetOf(post.body),
    imageUrl: post.author.photo_path ? profilePhotoUrl(supabase, post.author.photo_path) : undefined,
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
  onPressComments,
}: {
  post: FeedPost;
  studentId: string;
  onChange: (id: string, update: (current: FeedPost) => FeedPost) => void;
  /** Called once this Post has been deleted. */
  onDelete: (id: string) => void;
  /** On the detail screen, jumps to the discussion within the current Post. */
  onPressComments?: () => void;
}) {
  const theme = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAuthor = post.author.id === studentId;
  const authorName = post.author.name ?? 'Student';
  const initials = authorName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();

  function openPost() {
    router.push({ pathname: '/post/[id]', params: { id: post.id } });
  }

  function openComments() {
    if (onPressComments) {
      onPressComments();
    } else {
      router.push({ pathname: '/post/[id]', params: { id: post.id, section: 'comments' } });
    }
  }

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
      current.liked === liked
        ? current
        : {
            ...current,
            liked,
            likeCount: current.likeCount + (liked ? 1 : -1),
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
    await deletePost(supabase, post);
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
    await reportPost(supabase, post.id, reason === NO_REASON ? null : reason);
    onChange(post.id, (current) => ({ ...current, reported: true }));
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
            <ProfilePhoto uri={profilePhotoUrl(supabase, post.author.photo_path)} size={36} />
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
        onBodyPress={onPressComments ? undefined : openPost}
      />
      {post.photoUrl && (
        <PostPhoto uri={post.photoUrl} ratio={post.photoRatio} onOpenPost={onPressComments ? undefined : openPost} />
      )}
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
          accessibilityRole={onPressComments ? 'button' : 'link'}
          accessibilityLabel={`Read comments, ${post.commentCount} total`}
          onPress={openComments}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <SymbolView
            name={{
              ios: 'bubble.left',
              android: 'chat_bubble_outline',
              web: 'chat_bubble_outline',
            }}
            size={17}
            tintColor={theme.textSecondary}
          />
          <ThemedText type="small" themeColor="textSecondary">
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 22 },
  action: { minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  pressed: { opacity: 0.65 },
  more: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
});
