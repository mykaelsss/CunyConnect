import { router } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { PostCard } from '@/components/feed-post';
import { StudentProfile } from '@/components/student-profile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { usePosts } from '@/hooks/use-posts';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';

export default function ProfileScreen() {
  const student = useSignedInStudent();
  const theme = useTheme();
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
  const profile = student?.profile;
  if (!student || !profile) {
    return null;
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshControl={<RefreshControl refreshing={busy} onRefresh={() => reload()} />}
        >
          <StudentProfile
            profile={profile}
            homeCampusId={student.homeCampusId}
            onEdit={() => router.push('/edit-profile')}
          />

          <View style={[styles.posts, { borderTopColor: theme.backgroundSelected }]}>
            <ThemedText accessibilityRole="header" style={styles.postsTitle}>
              Your Posts
            </ThemedText>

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
  // The same serif voice as the Campus Feed title, one size down.
  postsTitle: {
    fontFamily: Fonts.serif,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '600',
    letterSpacing: -0.7,
  },
  postsMessage: {
    gap: Spacing.three,
  },
});
