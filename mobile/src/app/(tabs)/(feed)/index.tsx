import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CampusSwitcher } from '@/components/campus-switcher';
import { PostCard } from '@/components/feed-post';
import { ProfileMenu } from '@/components/profile-menu';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { useCommentScrollLock } from '@/hooks/use-comment-scroll-lock';
import { usePosts } from '@/hooks/use-posts';
import { DEFAULT_CAMPUS_COLORS } from '@/lib/campus-colors';
import { useCampuses } from '@/lib/campuses';

export default function CampusFeed() {
  const { state: campuses } = useCampuses();
  // Null until the Student switches away; the feed starts on their Home Campus.
  const [viewedCampusId, setViewedCampusId] = useState<string | null>(null);
  const { scrollEnabled, onCommentFocusChange } = useCommentScrollLock();
  const { student, posts, busy, hasMore, error, reload, loadOlder, updatePost, removePost, draftFor, setDraftFor } =
    usePosts({ campusId: viewedCampusId ?? undefined, fallbackError: 'Could not load the Campus Feed.' });

  const homeCampusId = student?.homeCampusId;
  const selectedCampusId = viewedCampusId ?? homeCampusId;
  const viewingHome = selectedCampusId === homeCampusId;
  // The banner wears the school colors of the Campus being viewed.
  const selectedCampus =
    campuses.status === 'loaded' ? campuses.campuses.find((campus) => campus.id === selectedCampusId) : undefined;
  const colors = selectedCampus?.colors ?? DEFAULT_CAMPUS_COLORS;
  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.menuBar}>
          <ProfileMenu />
        </View>
        <FlatList
          data={posts}
          keyExtractor={(post) => post.id}
          contentContainerStyle={styles.content}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshControl={<RefreshControl enabled={scrollEnabled} refreshing={busy} onRefresh={() => reload()} />}
          ListHeaderComponent={
            <View style={[styles.header, { backgroundColor: colors.primary }]}>
              <View style={[styles.accent, { backgroundColor: colors.secondary }]} />
              {campuses.status === 'loaded' && selectedCampusId && homeCampusId && (
                <CampusSwitcher
                  campuses={campuses.campuses}
                  selectedId={selectedCampusId}
                  homeCampusId={homeCampusId}
                  onSelect={setViewedCampusId}
                />
              )}
              <View style={styles.titleRow}>
                <ThemedText accessibilityRole="header" style={styles.title}>
                  Campus Feed
                </ThemedText>
                {viewingHome ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="New post"
                    onPress={() => router.push('/compose-post')}
                    style={({ pressed }) => [styles.compose, pressed && styles.pressed]}>
                    <SymbolView
                      name={{ ios: 'square.and.pencil', android: 'edit_square', web: 'edit_square' }}
                      size={17}
                      tintColor={colors.primary}
                    />
                    <ThemedText type="smallBold" style={{ color: colors.primary }}>
                      New post
                    </ThemedText>
                  </Pressable>
                ) : (
                  <ThemedText type="small" style={styles.visiting}>
                    Visiting. Read, like and comment.
                  </ThemedText>
                )}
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
                onDelete={removePost}
                draft={draftFor(item.id)}
                setDraft={setDraftFor(item.id)}
                onCommentFocusChange={onCommentFocusChange}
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
                onPress={loadOlder}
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
  menuBar: { alignItems: 'flex-start', paddingHorizontal: Spacing.two },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 680,
    paddingHorizontal: 20,
    paddingBottom: Spacing.five,
  },
  header: {
    borderRadius: 18,
    overflow: 'hidden',
    padding: 18,
    paddingTop: 22,
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
    gap: 12,
  },
  // A thin band of the school's second color along the top edge.
  accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  campusName: { color: 'rgba(255, 255, 255, 0.88)', flexShrink: 1 },
  visiting: { color: 'rgba(255, 255, 255, 0.82)', flexShrink: 1, textAlign: 'right' },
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
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 6,
  },
  pressed: { opacity: 0.8 },
});
