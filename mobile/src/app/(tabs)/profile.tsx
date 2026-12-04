import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { PostCard } from '@/components/feed-post';
import { ProfilePhoto } from '@/components/profile-photo';
import { SidePanel } from '@/components/side-panel';
import { StudentProfile } from '@/components/student-profile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { usePosts } from '@/hooks/use-posts';
import { useTheme } from '@/hooks/use-theme';
import { signOut } from '@/lib/auth';
import { useCampuses } from '@/lib/campuses';
import { errorMessage } from '@/lib/error-message';
import { useSignedInStudent } from '@/lib/session';
import { profilePhotoUrl } from '@/lib/students';

/**
 * The signed-in Student's own profile and the Posts they have written.
 * A pencil on the photo opens Edit profile; the menu at the top right holds Settings and Sign out.
 */
export default function ProfileTab() {
  const student = useSignedInStudent();
  const theme = useTheme();
  const { state: campuses } = useCampuses();
  const [menuOpen, setMenuOpen] = useState(false);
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
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = student?.profile;
  if (!student || !profile) {
    return null;
  }

  const homeCampus =
    campuses.status === 'loaded'
      ? campuses.campuses.find((campus) => campus.id === student.homeCampusId)?.name
      : undefined;

  function openSettings() {
    setMenuOpen(false);
    router.push('/settings');
  }

  async function onSignOut() {
    setError(null);
    setSigningOut(true);
    try {
      await signOut();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not sign out.'));
      setSigningOut(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton
            icon={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' }}
            label="Open menu"
            onPress={() => setMenuOpen(true)}
          />
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          refreshControl={<RefreshControl refreshing={busy} onRefresh={() => reload()} />}>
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

      <SidePanel visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <View style={styles.panelTop}>
          <IconButton
            icon={{ ios: 'xmark', android: 'close', web: 'close' }}
            label="Close menu"
            onPress={() => setMenuOpen(false)}
          />
        </View>

        <View style={styles.panelIdentity}>
          <ProfilePhoto uri={profile.photoPath ? profilePhotoUrl(profile.photoPath) : null} size={52} />
          <View style={styles.panelName}>
            <ThemedText style={styles.panelNameText} numberOfLines={2}>
              {profile.name}
            </ThemedText>
            {homeCampus && (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {homeCampus}
              </ThemedText>
            )}
          </View>
        </View>

        <View style={[styles.panelSection, { borderTopColor: theme.backgroundSelected }]}>
          <MenuRow
            icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
            label="Settings"
            onPress={openSettings}
          />
        </View>

        <View style={[styles.panelBottom, { borderTopColor: theme.backgroundSelected }]}>
          {error && (
            <ThemedText themeColor="danger" accessibilityRole="alert" style={styles.panelError}>
              {error}
            </ThemedText>
          )}
          <MenuRow
            icon={{
              ios: 'rectangle.portrait.and.arrow.right',
              android: 'logout',
              web: 'logout',
            }}
            label="Sign out"
            busy={signingOut}
            onPress={onSignOut}
          />
        </View>
      </SidePanel>
    </ThemedView>
  );
}

type Icon = ComponentProps<typeof SymbolView>['name'];

/** A 44-point round icon button, used for the menu and its close button. */
function IconButton({ icon, label, onPress }: { icon: Icon; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: theme.backgroundElement }]}>
      <SymbolView name={icon} size={22} tintColor={theme.text} />
    </Pressable>
  );
}

/** One full-width choice in the menu panel. */
function MenuRow({
  icon,
  label,
  onPress,
  busy = false,
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: theme.backgroundElement }]}>
      <SymbolView name={icon} size={20} tintColor={theme.textSecondary} />
      <ThemedText style={styles.menuLabel}>{label}</ThemedText>
      {busy && <ActivityIndicator />}
    </Pressable>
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
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.two,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelTop: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.two,
  },
  panelIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
  },
  panelName: {
    flex: 1,
    gap: Spacing.half,
  },
  // The same serif as the Your Posts heading.
  panelNameText: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    letterSpacing: -0.4,
  },
  panelSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  panelBottom: {
    marginTop: 'auto',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  panelError: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  menuRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  menuLabel: {
    flex: 1,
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
