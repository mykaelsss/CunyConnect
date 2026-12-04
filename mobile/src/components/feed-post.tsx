import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/error-message';
import { addComment, COMMENT_PAGE_SIZE, loadComments, setLiked, type FeedPost } from '@/lib/feed';

function Author({ author }: { author: FeedPost['author'] }) {
  return (
    <ThemedText
      accessibilityRole="link"
      themeColor="accent"
      type="smallBold"
      onPress={() => router.push({ pathname: '/student/[id]', params: { id: author.id } })}>
      {author.name ?? 'Student'}
    </ThemedText>
  );
}

export function PostCard({
  post,
  studentId,
  onChange,
  draft,
  setDraft,
}: {
  post: FeedPost;
  studentId: string;
  onChange: (id: string, update: (current: FeedPost) => FeedPost) => void;
  draft: string;
  setDraft: (text: string) => void;
}) {
  const theme = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  async function comment() {
    const added = await addComment(post.id, draft);
    setDraft('');
    onChange(post.id, (current) =>
      current.comments.some((item) => item.id === added.id)
        ? current
        : {
            ...current,
            comments: [added, ...current.comments],
          },
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Author author={post.author} />
      <ThemedText type="small" themeColor="textSecondary">
        {new Date(post.created_at).toLocaleString()}
      </ThemedText>
      <ThemedText>{post.body}</ThemedText>
      {post.photoUrl && (
        <Image
          accessibilityLabel="Post photo"
          source={post.photoUrl}
          style={styles.photo}
          contentFit="contain"
        />
      )}
      <Button
        variant="secondary"
        label={`${post.liked ? 'Unlike' : 'Like'} · ${post.likeCount}`}
        disabled={busy}
        onPress={() => act(like)}
      />
      {post.comments.map((item) => (
        <View key={item.id}>
          <Author author={item.author} />
          <ThemedText>{item.body}</ThemedText>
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
      <TextField label="Your comment" value={draft} editable={!busy} onChangeText={setDraft} />
      <Button label="Comment" disabled={busy || !draft.trim()} onPress={() => act(comment)} />
      {error && (
        <ThemedText themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two, padding: Spacing.three, borderRadius: 16 },
  photo: { width: '100%', height: 240 },
});
