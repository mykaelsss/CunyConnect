import { getDocumentAsync } from 'expo-document-picker';
import { Link, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';
import type { Channel } from 'stream-chat';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TranslatableText } from '@/components/translatable-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAssistantQuestions } from '@/lib/assistant';
import { conversationName } from '@/lib/browser-chat';
import { WithChat } from '@/lib/chat';
import { useConnectedChatClient } from '@/lib/chat-platform';
import { useChatAlerts } from '@/lib/chat-alerts';
import { takeJump } from '@/lib/chat-library';
import { errorMessage } from '@/lib/error-message';
import { isWebLink } from '@/lib/post-markdown';
import { sharedItemOf } from '@/lib/share';

type ChatMessage = NonNullable<Channel['messagePaginator']['items']>[number];
const MESSAGE_PAGE = 30;

export default function WebChat() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  const { setOpenChat } = useChatAlerts();
  useFocusEffect(useCallback(() => {
    setOpenChat(cid);
    return () => setOpenChat(null);
  }, [cid, setOpenChat]));

  return (
    <ThemedView style={styles.screen}>
      <WithChat><Conversation key={cid} cid={cid} /></WithChat>
    </ThemedView>
  );
}

function Conversation({ cid }: { cid: string }) {
  const client = useConnectedChatClient();
  const theme = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const jump = useRef<string | null>(null);
  const followNewest = useRef(true);
  const channel = useMemo(() => {
    const [type, id] = cid.split(':');
    return client.channel(type, id);
  }, [cid, client]);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [hasNewer, setHasNewer] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [paging, setPaging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useAssistantQuestions(channel, client.userID);

  useFocusEffect(useCallback(() => {
    let active = true;
    let ready = false;
    const paginator = channel.messagePaginator;
    const update = () => {
      if (active && ready) {
        setMessages([...(paginator.items ?? [])]);
        setHasOlder(paginator.hasMoreTail);
        setHasNewer(paginator.hasMoreHead);
      }
    };
    const unsubscribe = paginator.state.subscribe(update);
    const subscription = channel.on('message.new', () => {
      void channel.markRead().catch(() => {});
    });
    async function load() {
      try {
        await channel.watch({ messages: { limit: MESSAGE_PAGE } });
        if (!active) return;
        const target = takeJump(cid);
        if (target && await channel.messagePaginator.jumpToMessage(target) && active) {
          jump.current = target;
        }
        if (!active) return;
        ready = true;
        update();
        void channel.markRead().catch(() => {});
      } catch (cause) {
        if (active) setError(errorMessage(cause, 'Could not load this conversation.'));
      }
    }
    void load();
    return () => {
      active = false;
      subscription.unsubscribe();
      unsubscribe();
    };
  }, [channel, cid]));

  async function loadMessages(direction: 'tailward' | 'headward') {
    if (paging) return;
    setPaging(true);
    setError(null);
    followNewest.current = false;
    try {
      await channel.messagePaginator.executeQuery({ direction });
      const queryError = channel.messagePaginator.state.getLatestValue().lastQueryError;
      if (queryError) throw queryError;
    } catch (cause) {
      setError(errorMessage(cause, 'Could not load messages.'));
    } finally {
      setPaging(false);
    }
  }

  async function attachFile() {
    try {
      const result = await getDocumentAsync({ multiple: false });
      if (result.canceled) return;
      const [selected] = result.assets;
      if (selected?.uri.startsWith('blob:')) URL.revokeObjectURL(selected.uri);
      if (selected?.file) setAttachment(selected.file);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not open the file picker.'));
    }
  }

  async function send() {
    const text = draft.trim();
    if (sending || (!text && !attachment)) return;
    setSending(true);
    setError(null);
    followNewest.current = true;
    try {
      if (hasNewer) await channel.watch({ messages: { limit: MESSAGE_PAGE } });
      const attachments = [];
      if (attachment) {
        const image = attachment.type.startsWith('image/');
        const upload = image
          ? await channel.uploadImage({ file: attachment })
          : await channel.uploadFile({ file: attachment });
        if (!upload.file) throw new Error('Could not upload the attachment.');
        attachments.push({
          ...(image ? { type: 'image', image_url: upload.file } : { type: 'file', asset_url: upload.file }),
          title: attachment.name,
          custom: { mime_type: attachment.type, file_size: attachment.size },
        });
      }
      await channel.sendMessage({ message: { text, attachments } });
      setDraft('');
      setAttachment(null);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send the message.'));
    } finally {
      setSending(false);
    }
  }

  function showSearchResult(event: LayoutChangeEvent, id: string) {
    if (jump.current === id) {
      followNewest.current = false;
      jump.current = null;
      scroll.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - Spacing.three), animated: false });
    }
  }

  return (
    <View style={styles.conversation}>
      <View style={[styles.header, { borderColor: theme.backgroundSelected }]}>
        <Button label="Back" variant="secondary" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/(chats)')} />
        <Link href={{ pathname: '/chat-details/[cid]', params: { cid } }} style={styles.title}>
          {conversationName(channel)}
        </Link>
      </View>
      <ScrollView
        ref={scroll}
        style={styles.screen}
        contentContainerStyle={styles.messages}
        onContentSizeChange={() => {
          if (followNewest.current && !jump.current) scroll.current?.scrollToEnd({ animated: false });
        }}
        onScroll={({ nativeEvent }) => {
          followNewest.current = nativeEvent.contentSize.height - nativeEvent.contentOffset.y - nativeEvent.layoutMeasurement.height < 80;
        }}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled">
        {!messages && !error && <ActivityIndicator accessibilityLabel="Loading messages" />}
        {messages?.length === 0 && <ThemedText themeColor="textSecondary">No messages yet.</ThemedText>}
        {hasOlder && <Button label={paging ? 'Loading…' : 'Older messages'} onPress={() => loadMessages('tailward')} disabled={paging} variant="secondary" />}
        {messages?.map((message) => {
          const mine = message.user?.id === client.userID;
          const deleted = message.type === 'deleted';
          const shared = sharedItemOf(message);
          return (
            <View key={message.id} onLayout={(event) => showSearchResult(event, message.id)} style={[
              styles.message,
              { alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? theme.backgroundSelected : theme.backgroundElement },
            ]}>
              <ThemedText type="smallBold">{mine ? 'You' : message.user?.name ?? 'Student'}</ThemedText>
              {deleted ? (
                <ThemedText type="small" themeColor="textSecondary">Message deleted</ThemedText>
              ) : (
                <>
                  {shared ? (
                    <Link href={shared.kind === 'post'
                      ? { pathname: '/post/[id]', params: { id: shared.id } }
                      : { pathname: '/event/[id]', params: { id: shared.id } }}>
                      <ThemedText themeColor="accent">{shared.title}</ThemedText>
                    </Link>
                  ) : message.text && <TranslatableText text={message.text} target={{ messageId: message.id }} canTranslate={!mine} />}
                  {message.attachments?.map((attachment, index) => {
                    const url = attachment.asset_url ?? attachment.image_url ?? attachment.title_link;
                    const title = attachment.title ?? (attachment.image_url ? 'View image' : 'Attachment');
                    return url && isWebLink(url) ? (
                      <Link key={index} href={url as `https://${string}`} target="_blank" rel="noopener noreferrer">
                        <ThemedText type="smallBold" themeColor="accent">{title}</ThemedText>
                      </Link>
                    ) : <ThemedText key={index} type="small">{title}</ThemedText>;
                  })}
                </>
              )}
            </View>
          );
        })}
        {hasNewer && <Button label="Newer messages" onPress={() => loadMessages('headward')} disabled={paging} variant="secondary" />}
      </ScrollView>
      {error && <ThemedText accessibilityRole="alert" themeColor="danger" style={styles.error}>{error}</ThemedText>}
      {messages && (
        <View style={[styles.composer, { borderColor: theme.backgroundSelected }]}>
          {attachment && (
            <View style={styles.composerRow}>
              <ThemedText type="small" numberOfLines={1} style={styles.title}>{attachment.name}</ThemedText>
              <Button label="Remove file" variant="secondary" disabled={sending} onPress={() => setAttachment(null)} />
            </View>
          )}
          <View style={styles.composerRow}>
            {channel.data?.own_capabilities?.includes('upload-file') && (
              <Button label="Attach" variant="secondary" disabled={sending} onPress={attachFile} />
            )}
            <TextInput
              accessibilityLabel="Message"
              placeholder="Write a message…"
              placeholderTextColor={theme.textSecondary}
              value={draft}
              onChangeText={setDraft}
              editable={!sending}
              multiline
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
            <Button label={sending ? 'Sending…' : 'Send'} onPress={send} disabled={sending || (!draft.trim() && !attachment)} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  conversation: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { flex: 1, minWidth: 0 },
  messages: { padding: Spacing.three, gap: Spacing.two },
  message: { maxWidth: '85%', padding: Spacing.two, gap: Spacing.one, borderRadius: 12 },
  composer: { gap: Spacing.two, padding: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  input: { flex: 1, minWidth: 0, minHeight: 44, maxHeight: 120, padding: Spacing.two, fontSize: 16, borderRadius: 10 },
  error: { paddingHorizontal: Spacing.three },
});
