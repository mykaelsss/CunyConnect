import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CampusSwitcher } from '@/components/campus-switcher';
import { PostCard } from '@/components/feed-post';
import { ProfileMenu } from '@/components/profile-menu';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { usePosts } from '@/hooks/use-posts';
import { DEFAULT_CAMPUS_COLORS } from '@/lib/campus-colors';
import { useCampuses } from '@/lib/campuses';
import { useUnreadNotifications } from '@/lib/notifications';

export default function CampusFeed() {
  const { state: campuses } = useCampuses();
  // Null until the Student switches away; the feed starts on their Home Campus.
  const [viewedCampusId, setViewedCampusId] = useState<string | null>(null);
  const { student, posts, busy, hasMore, error, reload, loadOlder, updatePost, removePost, draftFor, setDraftFor } =
    usePosts({ campusId: viewedCampusId ?? undefined, fallbackError: 'Could not load the Campus Feed.' });

  const homeCampusId = student?.homeCampusId;
  const selectedCampusId = viewedCampusId ?? homeCampusId;
  const viewingHome = selectedCampusId === homeCampusId;
  // The banner wears the school colors of the Campus being viewed.
  const selectedCampus =
    campuses.status === 'loaded' ? campuses.campuses.find((campus) => campus.id === selectedCampusId) : undefined;
  const colors = selectedCampus?.colors ?? DEFAULT_CAMPUS_COLORS;
  const unread = useUnreadNotifications();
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
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshing={busy}
          onRefresh={() => reload()}
          ListHeaderComponent={
            <View style={[styles.header, { backgroundColor: colors.primary }]}>
              <View style={[styles.accent, { backgroundColor: colors.secondary }]} />
              <View style={styles.topRow}>
                <View style={styles.flex}>
                  {campuses.status === 'loaded' && selectedCampusId && homeCampusId && (
                    <CampusSwitcher
                      campuses={campuses.campuses}
                      selectedId={selectedCampusId}
                      homeCampusId={homeCampusId}
                      onSelect={setViewedCampusId}
                    />
                  )}
                </View>
                <NotificationBell unread={unread} badgeColor={colors.secondary} />
              </View>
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

/**
 * The notification bell (#96), on the banner's top row: white, filled when something is unread, with a count badge in
 * the Campus's second color. Opens the notifications list.
 */
function NotificationBell({ unread, badgeColor }: { unread: number; badgeColor: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unread} new` : 'Notifications'}
      onPress={() => router.push('/notifications')}
      hitSlop={4}
      style={({ pressed }) => [styles.bell, pressed && styles.pressed]}>
      <SymbolView
        name={{ ios: unread ? 'bell.fill' : 'bell', android: 'notifications', web: 'notifications' }}
        size={22}
        tintColor="#FFFFFF"
      />
      {unread > 0 && (
        <View style={[styles.badge, { backgroundColor: badgeColor }]}>
          <ThemedText style={styles.badgeText}>{unread > 9 ? '9+' : unread}</ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  menuBar: { alignItems: 'flex-start', paddingHorizontal: Spacing.two },
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#1A1A1A', fontSize: 11, lineHeight: 14, fontWeight: '700' },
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
