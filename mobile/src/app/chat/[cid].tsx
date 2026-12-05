import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Channel,
  MessageComposer,
  MessageList,
  messageActions,
  useChannelPreviewDisplayName,
  useChatContext,
  WithComponents,
} from 'stream-chat-expo';

import { MessageTranslation } from '@/components/message-translation';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { WithChat } from '@/lib/chat';
import { useChatAlerts } from '@/lib/chat-alerts';
import { setChatReader, useReaderLanguage, withTranslate } from '@/lib/translate';

/** Stream's long-press menu plus Translate / Hide translation (#17). Defined once, so Channel gets the same function every render. */
const messageActionsWithTranslate = withTranslate(messageActions);

/** Puts the translation under each message's text, inside its bubble. Read once at mount, so it's a constant. */
const translationComponents = { MessageContentBottomView: MessageTranslation };

/** One conversation. The route is /chat/messaging:test-chat, like /chats/:cid in Rails routes. */
export default function ChatScreen() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  const { setOpenChat } = useChatAlerts();
  // While this chat is on screen, its new messages raise no banner. Focus, not mount, so a screen pushed on top clears it.
  useFocusEffect(
    useCallback(() => {
      setOpenChat(cid);
      return () => setOpenChat(null);
    }, [cid, setOpenChat]),
  );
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
  // The same title as the Chats list: a Section Chat's name, or the other Student's name in a Direct Message.
  // It updates once the channel loads, which matters when the Message button opens a chat the list never loaded.
  const title = useChannelPreviewDisplayName(channel).trim() || 'Chat';
  setChatReader(useReaderLanguage());

  return (
    <>
      <View style={styles.header}>
        {/* "Back", not "Chats": a banner or a Message button can open a chat from any screen. */}
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
          <ThemedText themeColor="accent">‹ Back</ThemedText>
        </Pressable>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.headerTitle}>
          {title}
        </ThemedText>
      </View>
      <WithComponents overrides={translationComponents}>
        <Channel channel={channel} messageActions={messageActionsWithTranslate}>
          <MessageList />
          <MessageComposer />
        </Channel>
      </WithComponents>
    </>
  );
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
