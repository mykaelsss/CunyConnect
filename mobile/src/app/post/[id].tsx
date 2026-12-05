import { loadPosts, type FeedPost } from '@cuny-connect/shared/feed';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CommentThread, type CommentView } from '@/components/comment-thread';
import { PostCard } from '@/components/feed-post';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/**
 * One Post on its own, with its likes and comments: opened from a Post in Search (#89), from a notification at the
 * comment it's about (`comment`, highlighted), or from "Continue this thread" (`thread`) (#96).
 * Row-level security and the Campus Feed's rules decide what loads, so it's the same Post as in the feed.
 */
export default function PostScreen() {
  const { id, comment, thread, section } = useLocalSearchParams<{
    id: string;
    comment?: string;
    thread?: string;
    section?: 'comments';
  }>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const commentsRef = useRef<CommentView>(null);
  const jumpedToDiscussion = useRef(false);
  const scrollToDiscussion = useCallback((animated: boolean) => {
    const discussion = commentsRef.current;
    if (!discussion || !content.current) return;
    discussion.measureLayout(content.current, (_x, y) => {
      scroll.current?.scrollTo({ y: Math.max(0, y), animated });
    });
  }, []);
  const onCommentsLayout = useCallback(() => {
    if (section !== 'comments' || comment || jumpedToDiscussion.current) return;
    jumpedToDiscussion.current = true;
    scrollToDiscussion(false);
  }, [comment, section, scrollToDiscussion]);

  // Scrolls the highlighted comment into view once, a little below the top.
  const scrolled = useRef(false);
  const scrollTo = useCallback((view: CommentView) => {
    if (scrolled.current || !content.current) return;
    scrolled.current = true;
    view.measureLayout(content.current, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 96), animated: true }));
  }, []);
  const student = useSignedInStudent();
  const { state } = useAsyncData(
    async () => (student ? ((await loadPosts(supabase, student, { postId: id }))[0] ?? null) : null),
    [student?.id, id],
    'Could not load this Post.',
  );
  // Likes, comments and deletes update this copy, as they update the feed's.
  const [edited, setEdited] = useState<FeedPost | null>(null);
  const [draft, setDraft] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const theme = useTheme();

  if (!student) return null;
  const post = edited ?? (state.status === 'loaded' ? state.data : null);

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        ref={scroll}
        style={styles.screen}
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
            <>
              <PostCard
                post={post}
                studentId={student.id}
                onChange={(_, update) => setEdited((current) => update(current ?? post))}
                onDelete={() => router.back()}
                onPressComments={() => scrollToDiscussion(true)}
              />
              <View ref={commentsRef} onLayout={onCommentsLayout} collapsable={false}>
                <CommentThread
                  postId={post.id}
                  postAuthorId={post.author.id}
                  draft={draft}
                  setDraft={setDraft}
                  composerOpen={composerOpen}
                  setComposerOpen={setComposerOpen}
                  onCountChange={(delta) => setEdited((current) => {
                    const base = current ?? post;
                    return { ...base, commentCount: Math.max(0, base.commentCount + delta) };
                  })}
                  rootId={thread}
                  highlightId={comment}
                  onHighlightLayout={scrollTo}
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>
      {post && state.status !== 'error' && (
        <SafeAreaView
          edges={['bottom', 'left', 'right']}
          style={[styles.composerFooter, { borderTopColor: theme.backgroundSelected }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={draft ? 'Continue writing your draft' : 'Write a comment'}
            onPress={() => setComposerOpen(true)}
            style={({ pressed }) => [
              styles.composerButton,
              { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
            ]}>
            <SymbolView
              name={{ ios: 'plus', android: 'add', web: 'add' }}
              size={17}
              tintColor={theme.accent}
            />
            <ThemedText numberOfLines={1} themeColor={draft ? 'text' : 'textSecondary'} style={styles.composerLabel}>
              {draft || 'Write a comment…'}
            </ThemedText>
          </Pressable>
        </SafeAreaView>
      )}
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
  composerFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  composerButton: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth - 2 * Spacing.three,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 16,
  },
  composerLabel: { flex: 1 },
});
