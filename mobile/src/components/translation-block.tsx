import type { Translation } from '@cuny-connect/shared/translate';
import { StyleSheet, View } from 'react-native';

import { PostBody } from '@/components/post-body';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/** A translation shown under the original text (#17): a thin line, a "Translated" label, then the translation. */
export function TranslationBlock({
  translation,
  bubble,
  markdown = false,
}: {
  translation: Translation;
  /** True for a Post's translation, which keeps the Post's Markdown formatting (#84). */
  markdown?: boolean;
  bubble?: 'incoming' | 'outgoing';
}) {
  const theme = useTheme();
  const outgoing = bubble === 'outgoing';
  const labelColor = outgoing ? 'onAccent' : 'textSecondary';
  return (
    <View
      style={[
        styles.block,
        bubble && styles.bubble,
        { borderTopColor: outgoing ? theme.onAccent : theme.backgroundSelected },
      ]}
      accessibilityLiveRegion="polite">
      {translation.status === 'loading' && (
        <ThemedText type="small" themeColor={labelColor}>
          Translating…
        </ThemedText>
      )}
      {translation.status === 'same' && (
        <ThemedText type="small" themeColor={labelColor}>
          Already in your language.
        </ThemedText>
      )}
      {translation.status === 'error' && (
        <ThemedText type="small" themeColor={outgoing ? 'onAccent' : 'danger'}>
          {translation.message}
        </ThemedText>
      )}
      {translation.status === 'done' && (
        <>
          <ThemedText type="small" themeColor={labelColor}>
            Translated
          </ThemedText>
          {markdown ? (
            <PostBody markdown={translation.text} size="translation" />
          ) : (
            <ThemedText themeColor={outgoing ? 'onAccent' : 'text'} style={styles.text}>
              {translation.text}
            </ThemedText>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 6, paddingTop: 6, gap: 2 },
  // Stream renders the bottom view outside the padded message text container, and its bubble has no width of
  // its own: Stream caps only the text column (maxWidth 256, minus 4 padding a side, after the bubble's 8).
  // Without the same cap here a long translation widens the bubble past the screen edge instead of wrapping.
  bubble: { marginHorizontal: 12, marginTop: 0, paddingBottom: 8, maxWidth: 248 },
  text: { fontSize: 16, lineHeight: 22 },
});
