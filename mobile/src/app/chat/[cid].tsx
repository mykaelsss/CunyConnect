import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Channel as StreamChannel } from 'stream-chat';
import { Channel, MessageComposer, MessageList, messageActions, useChatContext } from 'stream-chat-expo';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { WithChat } from '@/lib/chat';
import { withTranslate } from '@/lib/translate';

/** Stream's long-press menu plus Translate (#17). Defined once, so Channel gets the same function every render. */
const messageActionsWithTranslate = withTranslate(messageActions);

/** One conversation. The route is /chat/messaging:test-chat, like /chats/:cid in Rails routes. */
export default function ChatScreen() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <WithChat>
          <Conversation cid={cid} />
        </WithChat>
      </SafeAreaView>
    </ThemedView>
  );
}

function Conversation({ cid }: { cid: string }) {
  const { client } = useChatContext();
  // A cid is "type:id", e.g. "messaging:test-chat". client.channel reuses the instance the list already loaded.
  const channel = useMemo(() => {
    const [type, id] = cid.split(':');
    return client.channel(type, id);
  }, [client, cid]);

  return (
    <>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
          <ThemedText themeColor="accent">‹ Chats</ThemedText>
        </Pressable>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.headerTitle}>
          {channelTitle(channel, client.userID)}
        </ThemedText>
      </View>
      <Channel channel={channel} messageActions={messageActionsWithTranslate}>
        <MessageList />
        <MessageComposer />
      </Channel>
    </>
  );
}

/**
 * A named channel (such as a Section Chat) shows its name. A Direct Message has no name,
 * so it shows the other Student's name instead, like the Chats list does.
 */
function channelTitle(channel: StreamChannel, myId: string | undefined): string {
  const name = (channel.data as { name?: string } | undefined)?.name;
  if (name) {
    return name;
  }
  const others = Object.values(channel.state.members)
    .filter((member) => member.user_id !== myId)
    .map((member) => member.user?.name)
    .filter((memberName): memberName is string => !!memberName);
  return others.length > 0 ? others.join(', ') : 'Chat';
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  headerTitle: { flex: 1 },
});
