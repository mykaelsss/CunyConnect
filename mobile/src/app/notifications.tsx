import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/error-message';
import { describeNotification, loadNotifications, markNotificationsRead, type Notification } from '@/lib/notifications';
import { profilePhotoUrl } from '@/lib/students';
import { postTimestamp } from '@/lib/timestamp';

/**
 * The signed-in Student's notifications (#96), newest first: who commented on their Posts, replied to their comments,
 * or liked either. Opening the list marks everything read; the dots show what was new when it opened. Tapping one
 * opens the Post at that comment.
 */
export default function NotificationsScreen() {
  const theme = useTheme();
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadNotifications()
      .then((loaded) => {
        if (!live) return;
        setNotifications(loaded);
        if (loaded.some((item) => !item.read)) void markNotificationsRead().catch(() => {});
      })
      .catch((cause) => live && setError(errorMessage(cause, 'Could not load your notifications.')));
    return () => {
      live = false;
    };
  }, []);

  if (error) {
    return (
      <ThemedView style={[styles.screen, styles.message]}>
        <ThemedText accessibilityRole="alert">{error}</ThemedText>
      </ThemedView>
    );
  }
  if (!notifications) {
    return (
      <ThemedView style={[styles.screen, styles.message]}>
        <ActivityIndicator accessibilityLabel="Loading notifications" />
      </ThemedView>
    );
  }
  return (
    <ThemedView style={styles.screen}>
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        ListEmptyComponent={
          <View style={styles.message}>
            <ThemedText style={styles.emptyTitle}>No notifications yet</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              When someone comments on your Posts, replies to you, or likes what you wrote, it shows up here.
            </ThemedText>
          </View>
        }
        renderItem={({ item }) => {
          const name = item.actor.name ?? 'A Student';
          const what = describeNotification(item);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.read ? '' : 'New. '}${name}${what}${item.snippet ? `: ${item.snippet}` : ''}. ${postTimestamp(item.createdAt)}`}
              onPress={() =>
                router.push({
                  pathname: '/post/[id]',
                  params: { id: item.postId, ...(item.commentId && { comment: item.commentId }) },
                })
              }
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <ProfilePhoto uri={item.actor.photoPath ? profilePhotoUrl(item.actor.photoPath) : null} size={44} />
              <View style={styles.flex}>
                <ThemedText numberOfLines={2}>
                  <ThemedText style={styles.bold}>{name}</ThemedText>
                  {what}
                </ThemedText>
                {!!item.snippet && (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {item.snippet}
                  </ThemedText>
                )}
                <ThemedText type="small" themeColor="textSecondary">
                  {postTimestamp(item.createdAt)}
                </ThemedText>
              </View>
              {!item.read && <View style={[styles.dot, { backgroundColor: theme.accent }]} />}
            </Pressable>
          );
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.three },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  emptyTitle: { fontWeight: '700' },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two, minHeight: 64 },
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  pressed: { opacity: 0.65 },
});
