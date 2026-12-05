import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet } from 'react-native';

import { AnnouncementCard } from '@/components/club-rows';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { requestJump } from '@/lib/chat-library';
import { clubChatCid } from '@/lib/clubs';
import { loadAnnouncements, type Announcement } from '@/lib/club-tools';

/** Every Announcement in a Club Chat, newest first. Tap one to see it in the chat. Route: /club-announcements/<clubId>. */
export default function ClubAnnouncementsScreen() {
  const { clubId } = useLocalSearchParams<{ clubId: string }>();
  const [items, setItems] = useState<Announcement[] | null>(null);
  useEffect(() => {
    loadAnnouncements(clubId)
      .then(setItems)
      .catch(() => setItems([]));
  }, [clubId]);

  const cid = clubChatCid(clubId);
  return (
    <ThemedView style={styles.screen}>
      <FlatList
        data={items ?? []}
        keyExtractor={(item) => item.messageId}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          items === null ? (
            <ActivityIndicator />
          ) : (
            <ThemedText themeColor="textSecondary">No announcements yet.</ThemedText>
          )
        }
        renderItem={({ item }) => (
          <AnnouncementCard
            item={item}
            lines={12}
            onPress={() => {
              requestJump(cid, item.messageId);
              router.dismissTo({ pathname: '/chat/[cid]', params: { cid } });
            }}
          />
        )}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: Spacing.three, gap: Spacing.two },
});
