import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useMessageContext, useMessageOperations } from 'stream-chat-expo';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/error-message';
import { useSignedInStudent } from '@/lib/session';
import {
  canTranslateChatMessage,
  isInAnotherLanguage,
  originalTextOf,
  readerLanguage,
  showOriginalChatMessage,
  translateChatMessage,
} from '@/lib/translate';

/**
 * A small Translate link inside someone else's message bubble (Stream's MessageContentBottomView), so Students
 * see they can translate without knowing about the long-press menu. Like the link under a Post.
 * It shows only when the server has found the message is in a language other than the reader's.
 * Once translated it reads "Translated with AI · Show original", since Claude does the translating.
 */
export function ChatTranslateLink() {
  const theme = useTheme();
  const { message, isMyMessage } = useMessageContext();
  const { updateMessage } = useMessageOperations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reader = readerLanguage(useSignedInStudent()?.preferredLanguage);

  const translated = originalTextOf(message) !== undefined;
  // Only on messages written in another language. The long-press menu still offers Translate on every message.
  if (!translated && !(canTranslateChatMessage(message, isMyMessage) && isInAnotherLanguage(message, reader))) {
    return null;
  }

  async function toggle() {
    setError(null);
    if (translated) {
      showOriginalChatMessage(message, updateMessage);
      return;
    }
    setBusy(true);
    try {
      await translateChatMessage(message, updateMessage);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not translate. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {translated ? (
          <ThemedText themeColor="textSecondary" style={styles.label}>
            Translated with AI ·
          </ThemedText>
        ) : (
          <SymbolView
            name={{ ios: 'translate', android: 'translate', web: 'translate' }}
            size={13}
            tintColor={theme.accent}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={translated ? 'Show original text' : 'Translate this message'}
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
          onPress={toggle}
          style={({ pressed }) => pressed && styles.pressed}>
          <ThemedText themeColor="accent" style={[styles.label, styles.link]}>
            {busy ? 'Translating…' : translated ? 'Show original' : 'Translate'}
          </ThemedText>
        </Pressable>
      </View>
      {error && (
        <ThemedText themeColor="danger" accessibilityRole="alert" style={styles.label}>
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Lines up with the message text, which Stream insets 12pt from the bubble's edge.
  container: { paddingHorizontal: 12, paddingBottom: 8, marginTop: -2, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontSize: 13, lineHeight: 17 },
  link: { fontWeight: '600' },
  pressed: { opacity: 0.65 },
});
