import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { PostCard } from '@/components/feed-post';
import { Communities, Going, HomeHeading, IdCard } from '@/components/profile-homebase';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useCommentScrollLock } from '@/hooks/use-comment-scroll-lock';
import { useHomebase } from '@/hooks/use-homebase';
import { usePosts } from '@/hooks/use-posts';
import { useTheme } from '@/hooks/use-theme';
import { DEFAULT_CAMPUS_COLORS } from '@/lib/campus-colors';
import { useCampuses } from '@/lib/campuses';
import { useSignedInStudent } from '@/lib/session';
import { studentTypeLabel } from '@/lib/students';

/**
 * The signed-in Student's homebase: their ID card in their Home Campus's colors, the events they're going to,
 * their communities (this Term's Sections, Clubs and recent messages, with unread counts), then their Posts.
 */

export default function ProfileScreen() {
  const student = useSignedInStudent();
  const theme = useTheme();
  const { scrollEnabled, onCommentFocusChange } = useCommentScrollLock();
  const {
    posts,
    busy,
    hasMore,
    error: postsError,
    reload,
    loadOlder,
    updatePost,
    removePost,
    draftFor,
    setDraftFor,
  } = usePosts({ authorId: student?.id, fallbackError: 'Could not load your Posts.' });
  const homebase = useHomebase(student?.id);
  const { state: campuses } = useCampuses();
  const profile = student?.profile;
  if (!student || !profile) {
    return null;
  }
  const campusList = campuses.status === 'loaded' ? campuses.campuses : [];
  const homeCampus = campusList.find((campus) => campus.id === student.homeCampusId);
  const transferredFrom = campusList.find((campus) => campus.id === profile.transferredFromCampusId);
  const colors = homeCampus?.colors ?? DEFAULT_CAMPUS_COLORS;
  const refresh = () => {
    reload();
    homebase.reload();
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshControl={
            <RefreshControl enabled={scrollEnabled} refreshing={busy && posts.length > 0} onRefresh={refresh} />
          }
        >
          <IdCard
            profile={profile}
            campusName={homeCampus?.name}
            colors={colors}
            onEdit={() => router.push('/edit-profile')}
          />
          {(profile.bio !== '' || transferredFrom) && (
            <View style={styles.about}>
              {profile.bio !== '' && <ThemedText>{profile.bio}</ThemedText>}
              {transferredFrom && profile.studentType && (
                <ThemedText themeColor="textSecondary">
                  {studentTypeLabel(profile.studentType)} Student from {transferredFrom.name}
                </ThemedText>
              )}
            </View>
          )}

          {homebase.error && (
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {homebase.error}
            </ThemedText>
          )}
          <Going events={homebase.events} accent={colors.primary} />
          <Communities homebase={homebase} accent={colors.primary} />

          <View style={[styles.posts, { borderTopColor: theme.backgroundSelected }]}>
            <HomeHeading title="Your Posts" />

            {postsError && (
              <View style={styles.postsMessage}>
                <ThemedText themeColor="danger" accessibilityRole="alert">
                  {postsError}
                </ThemedText>
                <Button label="Try again" variant="secondary" onPress={() => reload()} />
              </View>
            )}

            <View>
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  studentId={student.id}
                  onChange={updatePost}
                  onDelete={removePost}
                  draft={draftFor(post.id)}
                  setDraft={setDraftFor(post.id)}
                  onCommentFocusChange={onCommentFocusChange}
                />
              ))}
            </View>

            {posts.length === 0 && !postsError && (
              <View style={styles.postsMessage}>
                {busy ? (
                  <ThemedText themeColor="textSecondary">Loading your Posts…</ThemedText>
                ) : (
                  <>
                    <ThemedText themeColor="textSecondary">
                      You haven’t posted yet. Posts you share on the Campus Feed show up here.
                    </ThemedText>
                    <Button label="New post" onPress={() => router.push('/compose-post')} />
                  </>
                )}
              </View>
            )}

            {hasMore && (
              <Button label="Older Posts" variant="secondary" disabled={busy} onPress={loadOlder} />
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.four,
    padding: Spacing.three,
    paddingBottom: Spacing.five,
  },
  posts: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.four,
    gap: Spacing.three,
  },
  about: {
    gap: Spacing.one,
  },
  postsMessage: {
    gap: Spacing.three,
  },
});
