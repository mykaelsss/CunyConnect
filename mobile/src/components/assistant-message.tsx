// What CUNYConnect's messages add inside their chat bubble (#65), through Stream's message content slots.
// - In the Student's Assistant Chat, a private answer to a Section Chat question says where it was asked and offers
//   Share to chat, once.
// - A draft in the Student's Assistant Chat can be sent to its Section Chat.
// - In a Section Chat, the note that an answer was sent privately links to the reader's own Assistant Chat.
import {
  ASSISTANT,
  askedInOf,
  assistantChatCid,
  assistantDraftOf,
  isSharedAnswer,
  sendAssistantDraft,
  sentPrivatelyTo,
  shareAssistantAnswer,
} from '@cuny-connect/shared/assistant';
import { requestJump } from '@cuny-connect/shared/chat-library';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useChatContext, useMessageContext } from 'stream-chat-expo';

import { MessageTranslation } from '@/components/message-translation';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

/** Stream's MessageContentTopView: "Asked in PSYCH 10000 · …" above a private answer. */
export function AssistantMessageTop() {
  const { message } = useMessageContext();
  const askedIn = message.user?.id === ASSISTANT.id ? askedInOf(message) : null;
  if (!askedIn) return null;
  return (
    <View style={styles.top}>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
        Asked in {askedIn.name}
      </ThemedText>
      {askedIn.question ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={styles.question}>
          “{askedIn.question}”
        </ThemedText>
      ) : null}
    </View>
  );
}

/** Stream's MessageContentBottomView: the translation, then whatever CUNYConnect's message offers. */
export function AssistantMessageBottom() {
  return (
    <>
      <MessageTranslation />
      <ShareToChat />
      <SendDraft />
      <OpenAssistantChat />
    </>
  );
}

/** Share to chat under a private answer in the Student's own Assistant Chat, or "Shared" once it is. */
function ShareToChat() {
  const theme = useTheme();
  const { client } = useChatContext();
  const { message } = useMessageContext();
  const [state, setState] = useState<'idle' | 'sharing' | 'shared'>('idle');
  const askedIn = message.user?.id === ASSISTANT.id ? askedInOf(message) : null;
  if (!askedIn || !client.userID || message.cid !== assistantChatCid(client.userID)) return null;

  if (state === 'shared' || isSharedAnswer(message)) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.bottom}>
        Shared to {askedIn.name}
      </ThemedText>
    );
  }

  const share = async () => {
    setState('sharing');
    try {
      const shared = await shareAssistantAnswer(supabase, message.id);
      setState('shared');
      // Back to the Section Chat, at the shared answer.
      requestJump(shared.cid, shared.messageId);
      router.dismissTo({ pathname: '/chat/[cid]', params: { cid: shared.cid } });
    } catch (cause) {
      setState('idle');
      Alert.alert("Couldn't share", cause instanceof Error ? cause.message : 'Check your connection and try again.');
    }
  };
  const confirm = () =>
    Alert.alert(`Share to ${askedIn.name}?`, 'Everyone in that chat will see this answer. You can share it once.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Share', onPress: () => void share() },
    ]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Share to ${askedIn.name}`}
      disabled={state === 'sharing'}
      onPress={confirm}
      hitSlop={6}
      style={({ pressed }) => [styles.bottom, styles.action, pressed && styles.pressed]}>
      {state === 'sharing' ? (
        <ActivityIndicator size="small" color={theme.accent} />
      ) : (
        <ThemedText type="smallBold" themeColor="accent">
          Share to chat
        </ThemedText>
      )}
    </Pressable>
  );
}

/** A private draft stays in the Assistant Chat until the Student confirms Send. */
function SendDraft() {
  const theme = useTheme();
  const { client } = useChatContext();
  const { message } = useMessageContext();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const draft = message.user?.id === ASSISTANT.id ? assistantDraftOf(message) : null;
  if (!draft || !client.userID || message.cid !== assistantChatCid(client.userID)) return null;

  if (state === 'sent' || draft.sent) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.bottom}>
        Sent to {draft.name}
      </ThemedText>
    );
  }

  const send = async () => {
    setState('sending');
    try {
      const sent = await sendAssistantDraft(supabase, message.id);
      setState('sent');
      requestJump(sent.cid, sent.messageId);
      router.dismissTo({ pathname: '/chat/[cid]', params: { cid: sent.cid } });
    } catch (cause) {
      setState('idle');
      Alert.alert("Couldn't send", cause instanceof Error ? cause.message : 'Check your connection and try again.');
    }
  };
  const label = `Send to ${draft.name}`;
  const confirm = () =>
    Alert.alert(`${label}?`, 'CUNYConnect will post this draft with your name for everyone in that chat to see.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send', onPress: () => void send() },
    ]);

  const sending = state === 'sending';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: sending, disabled: sending }}
      disabled={sending}
      onPress={confirm}
      hitSlop={6}
      style={({ pressed }) => [styles.bottom, styles.action, pressed && styles.pressed]}>
      {sending ? (
        <ActivityIndicator size="small" color={theme.accent} />
      ) : (
        <ThemedText type="smallBold" themeColor="accent">
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

/** Under CUNYConnect's "answered privately" note in a Section Chat: opens the reader's own Assistant Chat, never anyone else's. */
function OpenAssistantChat() {
  const { client } = useChatContext();
  const { message } = useMessageContext();
  const askerId = message.user?.id === ASSISTANT.id ? sentPrivatelyTo(message) : null;
  if (!askerId || !client.userID) return null;
  const mine = askerId === client.userID;
  const label = mine ? 'See your answer from CUNYConnect' : 'Ask CUNYConnect privately';
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => router.push({ pathname: '/chat/[cid]', params: { cid: assistantChatCid(client.userID!) } })}
      hitSlop={6}
      style={({ pressed }) => [styles.bottom, styles.action, pressed && styles.pressed]}>
      <ThemedText type="smallBold" themeColor="accent">
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Stream renders these views outside the padded message text container.
  top: { marginHorizontal: 12, marginTop: 8, gap: 2 },
  question: { fontStyle: 'italic' },
  bottom: { marginHorizontal: 12, paddingBottom: 8 },
  action: { minHeight: 28, justifyContent: 'center', alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
});
