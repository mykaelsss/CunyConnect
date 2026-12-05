import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { PostCard } from '@/components/feed-post';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { loadPost, type FeedPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';

/** One Post, opened from its card in a chat. Like GET /posts/:id in Rails. */
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const student = useSignedInStudent();
  const { state, reload } = useAsyncData(
    async () => (student ? loadPost(student, id) : null),
    [id, student?.id],
    'Could not load this Post.',
  );
  // Likes and comments made on this screen, shown until the next load replaces them.
  const [override, setOverride] = useState<{ base: typeof state; post: FeedPost | null } | null>(null);
  const loaded = state.status === 'loaded' ? state.data : null;
  const post = override && override.base === state ? override.post : loaded;
  const [draft, setDraft] = useState('');

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled">
        {state.status === 'loading' && <ActivityIndicator />}
        {state.status === 'error' && (
          <View style={styles.gap}>
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {state.message}
            </ThemedText>
            <Button label="Try again" variant="secondary" onPress={reload} />
          </View>
        )}
        {state.status === 'loaded' && !post && (
          <ThemedText themeColor="textSecondary">
            This Post was deleted, or it&apos;s on a Campus you can&apos;t see.
          </ThemedText>
        )}
        {post && student && (
          <PostCard
            post={post}
            studentId={student.id}
            onChange={(_, update) => setOverride({ base: state, post: update(post) })}
            onDelete={() => router.back()}
            draft={draft}
            setDraft={setDraft}
          />
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.three },
  gap: { gap: Spacing.three, paddingTop: Spacing.three },
});
