import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  describeNotification,
  loadNotifications,
  markNotificationsRead,
  type Notification,
} from '@cuny-connect/shared/notifications';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { postTimestamp } from '@cuny-connect/shared/timestamp';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

/**
 * The signed-in Student's notifications (#96), newest first: who commented on their Posts, replied to their comments,
 * or liked either. Opening the list marks everything read; the dots show what was new when it opened. Tapping one
 * opens the Post at that comment.
 */
export default function NotificationsScreen() {
  const theme = useTheme();
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      setError(null);
      loadNotifications(supabase)
        .then((loaded) => {
          if (!live) return;
          setNotifications(loaded);
          if (loaded.some((item) => !item.read)) void markNotificationsRead(supabase).catch(() => {});
        })
        .catch((cause) => live && setError(errorMessage(cause, 'Could not load your notifications.')));
      return () => {
        live = false;
      };
    }, []),
  );

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ThemedText accessibilityRole="header" type="subtitle" style={styles.header}>
          Notifications
        </ThemedText>
        {error || !notifications?.length ? (
          <View style={styles.message}>
            {error ? (
              <ThemedText accessibilityRole="alert" themeColor="textSecondary" style={styles.center}>
                {error}
              </ThemedText>
            ) : notifications ? (
              <>
                <ThemedText type="smallBold" style={styles.center}>No notifications yet</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                  When someone comments on your Posts, replies to you, or likes what you wrote, it shows up here.
                </ThemedText>
              </>
            ) : (
              <ActivityIndicator color={theme.accent} accessibilityLabel="Loading notifications" />
            )}
          </View>
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.content}
            renderItem={({ item }) => {
              const name = item.actor.name ?? 'A Student';
              const what = describeNotification(item);
              const timestamp = postTimestamp(item.createdAt);
              const backgroundColor = item.read ? theme.background : theme.backgroundElement;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.read ? '' : 'New. '}${name}${what}${item.snippet ? `: ${item.snippet}` : ''}. ${timestamp}`}
                  onPress={() =>
                    router.push({
                      pathname: '/post/[id]',
                      params: { id: item.postId, ...(item.commentId && { comment: item.commentId }) },
                    })
                  }
                  style={({ pressed }) => [
                    styles.row,
                    { backgroundColor: pressed ? theme.backgroundSelected : backgroundColor },
                  ]}>
                  <ProfilePhoto uri={item.actor.photoPath ? profilePhotoUrl(supabase, item.actor.photoPath) : null} size={44} />
                  <View style={styles.rowText}>
                    <ThemedText>
                      <ThemedText style={styles.bold}>{name}</ThemedText>
                      {what}
                    </ThemedText>
                    {!!item.snippet && (
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                        {item.snippet}
                      </ThemedText>
                    )}
                    <ThemedText type="small" themeColor="textSecondary">
                      {timestamp}
                    </ThemedText>
                  </View>
                  <View style={[styles.dot, { backgroundColor: item.read ? 'transparent' : theme.accent }]} />
                </Pressable>
              );
            }}
          />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.four },
  center: { textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: 64,
  },
  rowText: { flex: 1, minWidth: 0 },
  bold: { fontWeight: '700' },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
});
