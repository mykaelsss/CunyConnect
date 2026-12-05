import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CampusSwitcher } from '@/components/campus-switcher';
import { PostCard } from '@/components/feed-post';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { usePosts } from '@/hooks/use-posts';
import { useCampuses } from '@/lib/campuses';

export default function CampusFeed() {
  const { state: campuses } = useCampuses();
  // Null until the Student switches away; the feed starts on their Home Campus.
  const [viewedCampusId, setViewedCampusId] = useState<string | null>(null);
  const { student, posts, busy, hasMore, error, reload, loadOlder, updatePost, removePost, draftFor, setDraftFor } =
    usePosts({ campusId: viewedCampusId ?? undefined, fallbackError: 'Could not load the Campus Feed.' });

  const homeCampusId = student?.homeCampusId;
  const selectedCampusId = viewedCampusId ?? homeCampusId;
  const viewingHome = selectedCampusId === homeCampusId;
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
          onRefresh={() => reload()}
          ListHeaderComponent={
            <View style={styles.header}>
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
                      tintColor="#182E6B"
                    />
                    <ThemedText type="smallBold" style={styles.composeLabel}>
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
  campusName: { color: '#E0E8FF', flexShrink: 1 },
  visiting: { color: '#CEDAFF', flexShrink: 1, textAlign: 'right' },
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
