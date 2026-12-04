import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { PostCard } from '@/components/feed-post';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { errorMessage } from '@/lib/error-message';
import { loadPost, type FeedPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';

/** One Post with its comments open, opened from a tile on the Profile tab. */
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const student = useSignedInStudent();
  // undefined while loading; null once it turns out the Post no longer exists.
  const [post, setPost] = useState<FeedPost | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!student) return;
    let active = true;
    loadPost(student, id).then(
      (result) => active && setPost(result),
      (cause) => active && setError(errorMessage(cause, 'Could not load this Post.')),
    );
    return () => {
      active = false;
    };
  }, [student, id, attempt]);

  return (
    <ThemedView style={styles.screen}>
      {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        {error ? (
          <>
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
            <Button label="Try again" variant="secondary" onPress={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }} />
          </>
        ) : post === undefined || !student ? (
          <ThemedText themeColor="textSecondary">Loading Post…</ThemedText>
        ) : post === null ? (
          <ThemedText themeColor="textSecondary">This Post was deleted.</ThemedText>
        ) : (
          <PostCard
            post={post}
            studentId={student.id}
            onChange={(_, update) => setPost((current) => (current ? update(current) : current))}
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
    gap: Spacing.three,
    paddingHorizontal: 20,
    paddingBottom: Spacing.five,
  },
});
