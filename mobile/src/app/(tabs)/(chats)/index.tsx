import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChannelPaginator } from 'stream-chat';
import { ChannelList, useChatContext } from 'stream-chat-expo';

import { ProfileMenu } from '@/components/profile-menu';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { WithChat } from '@/lib/chat';

export default function ChatsTab() {
  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <ProfileMenu />
          <ThemedText type="subtitle" style={styles.title}>Chats</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New message"
            onPress={() => router.push('/find-students')}
            hitSlop={12}>
            <ThemedText themeColor="accent" type="smallBold">
              New message
            </ThemedText>
          </Pressable>
        </View>
        <WithChat>
          <MyChannels />
        </WithChat>
      </SafeAreaView>
    </ThemedView>
  );
}

/** Every channel the signed-in Student is a member of, newest message first, with unread counts. */
function MyChannels() {
  const { client } = useChatContext();

  // Like a Mongo query: channels where my id is in members, sorted by last_message_at desc.
  const paginator = useMemo(
    () =>
      new ChannelPaginator({
        client,
        id: 'my-chats',
        filters: { members: { $in: [client.userID!] } },
        sort: [{ field: 'last_message_at', direction: -1 }],
      }),
    [client],
  );

  // Registering the list is what makes it update live when messages arrive.
  useEffect(() => {
    client.channelManager.insertPaginator({ paginator });
    return () => {
      client.channelManager.removePaginator(paginator);
      paginator.dispose();
    };
  }, [client, paginator]);

  // Coming back to this tab refreshes the list, so a Section Chat joined from My Sections shows up without a pull to refresh.
  // Stream's added-to-channel event alone does not reliably add it.
  // A background refresh (keepPreviousItems + silent), not reload(): reload() empties the list first, which flashed
  // blank on every switch to this tab. This re-queries the first page while the current channels stay on screen.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void paginator.executeQuery({ reset: 'yes', keepPreviousItems: true, silent: true });
    }, [paginator]),
  );

  return (
    <ChannelList
      paginator={paginator}
      onSelect={(channel) => router.push({ pathname: '/chat/[cid]', params: { cid: channel.cid } })}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { flex: 1 },
  header: {
    gap: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
