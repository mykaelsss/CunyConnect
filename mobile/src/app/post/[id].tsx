import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { PostCard } from '@/components/feed-post';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { loadPosts, type FeedPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';

/**
 * One Post on its own, with its likes and comments: opened from a Post in Search (#89).
 * Row-level security and the Campus Feed's rules decide what loads, so it's the same Post as in the feed.
 */
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const student = useSignedInStudent();
  const { state } = useAsyncData(
    async () => (student ? ((await loadPosts(student, { postId: id }))[0] ?? null) : null),
    [student?.id, id],
    'Could not load this Post.',
  );
  // Likes, comments and deletes update this copy, as they update the feed's.
  const [edited, setEdited] = useState<FeedPost | null>(null);
  const [draft, setDraft] = useState('');

  if (!student) return null;
  const post = edited ?? (state.status === 'loaded' ? state.data : null);

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}>
        {state.status === 'loading' && !post ? (
          <ActivityIndicator accessibilityLabel="Loading the Post" />
        ) : state.status === 'error' ? (
          <ThemedText accessibilityRole="alert">{state.message}</ThemedText>
        ) : !post ? (
          <View style={styles.gone}>
            <ThemedText>This Post isn’t available. It may have been deleted.</ThemedText>
          </View>
        ) : (
          <PostCard
            post={post}
            studentId={student.id}
            onChange={(_, update) => setEdited(update(post))}
            onDelete={() => router.back()}
            draft={draft}
            setDraft={setDraft}
            commentsOpen
          />
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  gone: { paddingVertical: Spacing.four },
});
