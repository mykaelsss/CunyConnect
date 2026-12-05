import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import type { Translation } from '@/lib/translate';

/** A translation shown under the original text (#17): a thin line, a "Translated" label, then the translation. */
export function TranslationBlock({ translation }: { translation: Translation }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.block, { borderTopColor: theme.backgroundSelected }]}
      accessibilityLiveRegion="polite">
      {translation.status === 'loading' && (
        <ThemedText type="small" themeColor="textSecondary">
          Translating…
        </ThemedText>
      )}
      {translation.status === 'same' && (
        <ThemedText type="small" themeColor="textSecondary">
          Already in your language.
        </ThemedText>
      )}
      {translation.status === 'error' && (
        <ThemedText type="small" themeColor="danger">
          {translation.message}
        </ThemedText>
      )}
      {translation.status === 'done' && (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Translated
          </ThemedText>
          <ThemedText style={styles.text}>{translation.text}</ThemedText>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 6, paddingTop: 6, gap: 2 },
  text: { fontSize: 16, lineHeight: 22 },
});
