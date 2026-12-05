import { useState } from 'react';
import { Pressable, StyleSheet, type StyleProp, type TextStyle, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { errorMessage } from '@/lib/error-message';
import { fetchTranslation, type TranslationTarget } from '@/lib/translate';

/**
 * The text of a Post or comment, with a small "Translate" link under it (#17), like the Translate action in chats.
 * The translation lives in this component's state only, like toggling a React state flag: nothing is saved
 * on the Post. Tapping "Show original" switches back, and tapping "Translate" again reuses the translation.
 */
export function TranslatableText({
  text,
  target,
  canTranslate = true,
  style,
}: {
  text: string;
  target: TranslationTarget;
  /** False on the Student's own Post or comment: they wrote it, so they can read it. */
  canTranslate?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  // Remember which text the translation was made from, so an edited Post shows its new text.
  const [translation, setTranslation] = useState<{ from: string; text: string } | null>(null);
  const [showing, setShowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const translated = translation?.from === text ? translation.text : null;
  const showTranslation = showing && translated !== null;

  async function toggle() {
    setError(null);
    if (showTranslation) {
      setShowing(false);
      return;
    }
    if (translated !== null) {
      setShowing(true);
      return;
    }
    setBusy(true);
    try {
      setTranslation({ from: text, text: await fetchTranslation(target) });
      setShowing(true);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not translate. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <ThemedText style={style}>{showTranslation ? translated : text}</ThemedText>
      {canTranslate && (
        <View style={styles.row}>
          {showTranslation && (
            <ThemedText type="small" themeColor="textSecondary">
              Translated with AI ·
            </ThemedText>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showTranslation ? 'Show original text' : 'Translate'}
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
            onPress={toggle}
            style={({ pressed }) => pressed && styles.pressed}>
            <ThemedText type="small" themeColor="accent">
              {busy ? 'Translating…' : showTranslation ? 'Show original' : 'Translate'}
            </ThemedText>
          </Pressable>
        </View>
      )}
      {error && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  pressed: { opacity: 0.65 },
});
