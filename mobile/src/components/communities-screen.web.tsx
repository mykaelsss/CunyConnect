import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Channel } from 'stream-chat';

import { Button } from '@/components/button';
import { ProfileMenu } from '@/components/profile-menu';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { conversationName } from '@/lib/browser-chat';
import { WithChat } from '@/lib/chat';
import { useConnectedChatClient } from '@/lib/chat-platform';

const CHANNEL_PAGE = 25;

export default function WebCommunities() {
  return (
    <ThemedView style={styles.screen}>
      <WithChat><ConversationList /></WithChat>
    </ThemedView>
  );
}

function ConversationList() {
  const client = useConnectedChatClient();
  const theme = useTheme();
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [error, setError] = useState(false);
  const [limit, setLimit] = useState(CHANNEL_PAGE);

  useFocusEffect(useCallback(() => {
    if (!client.userID) return;
    const studentId = client.userID;
    let active = true;
    let request = 0;
    async function load() {
      const current = ++request;
      try {
        const rows: Channel[] = [];
        for (let offset = 0; offset < limit; offset += CHANNEL_PAGE) {
          const page = await client.queryChannelsAndHydrate({
            filter_conditions: { members: { $in: [studentId] } },
            sort: [{ field: 'last_message_at', direction: -1 }],
            offset,
            limit: CHANNEL_PAGE,
            watch: true,
            state: true,
            message_limit: 1,
          });
          if (!active || current !== request) return;
          rows.push(...page);
          if (page.length < CHANNEL_PAGE) break;
        }
        if (active && current === request) {
          setChannels(Array.from(new Map(rows.map((channel) => [channel.cid, channel])).values()));
          setError(false);
        }
      } catch {
        if (active && current === request) setError(true);
      }
    }
    void load();
    const subscription = client.on((event) => {
      if (['message.new', 'notification.message_new', 'notification.added_to_channel', 'notification.removed_from_channel'].includes(event.type)) {
        void load();
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client, limit]));

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.identity}>
          <ProfileMenu />
          <ThemedText type="subtitle">Communities</ThemedText>
        </View>
        <Link href="/find-students" asChild>
          <ThemedText type="smallBold" themeColor="accent">New message</ThemedText>
        </Link>
      </View>
      {error ? (
        <ThemedText accessibilityRole="alert" themeColor="danger">Could not load conversations. Refresh the page to try again.</ThemedText>
      ) : channels === null ? (
        <ActivityIndicator accessibilityLabel="Loading conversations" />
      ) : channels.length === 0 ? (
        <ThemedText themeColor="textSecondary">Your Section Chats, Club Chats, and Direct Messages will appear here.</ThemedText>
      ) : channels.map((channel) => {
        const latest = channel.messagePaginator.latestMessage;
        const unread = channel.countUnread();
        return (
          <Link key={channel.cid} href={{ pathname: '/chat/[cid]', params: { cid: channel.cid } }} asChild>
            <Pressable style={[styles.row, { borderColor: theme.backgroundSelected }]}>
              <ThemedText type="smallBold">{conversationName(channel)}{unread > 0 ? ` · ${unread} unread` : ''}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {latest?.text || (latest?.attachments?.length ? 'Attachment' : 'Open conversation')}
              </ThemedText>
            </Pressable>
          </Link>
        );
      })}
      {channels && channels.length >= limit && (
        <Button label="Older conversations" variant="secondary" onPress={() => setLimit((current) => current + CHANNEL_PAGE)} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth, padding: Spacing.four, gap: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.two },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  row: { flexDirection: 'column', paddingVertical: Spacing.three, borderBottomWidth: StyleSheet.hairlineWidth, gap: Spacing.one },
});
