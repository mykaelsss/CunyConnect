import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import type { CommentView } from '@/components/comment-thread';
import { PostCard } from '@/components/feed-post';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useCommentScrollLock } from '@/hooks/use-comment-scroll-lock';
import { loadPosts, type FeedPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';

/**
 * One Post on its own, with its likes and comments: opened from a Post in Search (#89), from a notification at the
 * comment it's about (`comment`, highlighted), or from "Continue this thread" (`thread`) (#96).
 * Row-level security and the Campus Feed's rules decide what loads, so it's the same Post as in the feed.
 */
export default function PostScreen() {
  const { id, comment, thread } = useLocalSearchParams<{ id: string; comment?: string; thread?: string }>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const { scrollEnabled, onCommentFocusChange } = useCommentScrollLock();
  // Scrolls the highlighted comment into view once, a little below the top.
  const scrolled = useRef(false);
  const scrollTo = useCallback((view: CommentView) => {
    if (scrolled.current || !content.current) return;
    scrolled.current = true;
    view.measureLayout(content.current, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 96), animated: true }));
  }, []);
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
        ref={scroll}
        scrollEnabled={scrollEnabled}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}>
        <View ref={content} collapsable={false}>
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
            onCommentFocusChange={onCommentFocusChange}
            commentsOpen
            threadRootId={thread}
            highlightCommentId={comment}
            onHighlightLayout={scrollTo}
          />
        )}
        </View>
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
