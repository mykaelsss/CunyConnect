import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { PostCard } from '@/components/feed-post';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { useCampuses } from '@/lib/campuses';
import { errorMessage } from '@/lib/error-message';
import { loadPosts, POST_PAGE_SIZE, type FeedPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';

export default function CampusFeed() {
  const student = useSignedInStudent();
  const { state: campuses } = useCampuses();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [busy, setBusy] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(
    async (before?: FeedPost) => {
      if (!student) return;
      const current = ++request.current;
      setBusy(true);
      setError(null);
      try {
        const page = await loadPosts(student, before);
        if (current !== request.current) return;
        setPosts((previous) => (before ? [...previous, ...page] : page));
        setHasMore(page.length === POST_PAGE_SIZE);
      } catch (cause) {
        if (current === request.current)
          setError(errorMessage(cause, 'Could not load the Campus Feed.'));
      } finally {
        if (current === request.current) setBusy(false);
      }
    },
    [student],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        request.current++;
      };
    }, [load]),
  );

  function updatePost(id: string, update: (current: FeedPost) => FeedPost) {
    // A read already in flight may contain the state before this interaction.
    request.current++;
    setBusy(false);
    setPosts((previous) => previous.map((post) => (post.id === id ? update(post) : post)));
  }

  const campus =
    campuses.status === 'loaded' &&
    campuses.campuses.find((item) => item.id === student?.homeCampusId);
  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <FlatList
          data={posts}
          keyExtractor={(post) => post.id}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshing={busy}
          onRefresh={() => load()}
          ListHeaderComponent={
            <View style={styles.header}>
              {campus && (
                <View style={styles.campus}>
                  <SymbolView
                    name={{
                      ios: 'building.columns',
                      android: 'account_balance',
                      web: 'account_balance',
                    }}
                    size={16}
                    tintColor="#CEDAFF"
                  />
                  <ThemedText type="smallBold" style={styles.campusName}>
                    {campus.name}
                  </ThemedText>
                </View>
              )}
              <View style={styles.titleRow}>
                <ThemedText accessibilityRole="header" style={styles.title}>
                  Campus Feed
                </ThemedText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="New post"
                  onPress={() => router.push('/compose-post')}
                  style={({ pressed }) => [styles.compose, pressed && styles.pressed]}>
                  <SymbolView
                    name={{ ios: 'square.and.pencil', android: 'edit_square', web: 'edit_square' }}
                    size={17}
                    tintColor="#182E6B"
                  />
                  <ThemedText type="smallBold" style={styles.composeLabel}>
                    New post
                  </ThemedText>
                </Pressable>
              </View>
              {error && (
                <ThemedText accessibilityRole="alert" style={styles.campusName}>
                  {error}
                </ThemedText>
              )}
            </View>
          }
          renderItem={({ item }) =>
            student ? (
              <PostCard
                post={item}
                studentId={student.id}
                onChange={updatePost}
                draft={drafts[item.id] ?? ''}
                setDraft={(text) => setDrafts((previous) => ({ ...previous, [item.id]: text }))}
              />
            ) : null
          }
          ListEmptyComponent={
            <ThemedText>{busy ? 'Loading Posts…' : error ? '' : 'No Posts yet.'}</ThemedText>
          }
          ListFooterComponent={
            hasMore ? (
              <Button
                label="Older Posts"
                variant="secondary"
                disabled={busy}
                onPress={() => load(posts[posts.length - 1])}
              />
            ) : undefined
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 680,
    paddingHorizontal: 20,
    paddingBottom: Spacing.five,
  },
  header: {
    backgroundColor: '#223D82',
    borderRadius: 18,
    padding: 18,
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
    gap: 12,
  },
  campus: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  campusName: { color: '#E0E8FF', flexShrink: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    color: '#FFFFFF',
    fontFamily: Fonts.serif,
    fontSize: 32,
    lineHeight: 43,
    fontWeight: '600',
    letterSpacing: -1.2,
  },
  compose: {
    minHeight: 44,
    backgroundColor: '#EDF2FF',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 6,
  },
  composeLabel: { color: '#182E6B' },
  pressed: { opacity: 0.8 },
});
