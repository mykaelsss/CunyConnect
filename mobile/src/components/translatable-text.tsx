import { Pressable, StyleSheet, type StyleProp, type TextStyle, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TranslationBlock } from '@/components/translation-block';
import { shouldAutoTranslate } from '@/lib/language-guess';
import {
  hideTranslation,
  showTranslation,
  useReaderLanguage,
  useTranslation,
  type TranslationTarget,
} from '@/lib/translate';

/**
 * The text of a Post or comment (#17). If it doesn't look like it's in the reader's language, its translation
 * appears underneath on its own, with a small "Hide translation" link. Text that already looks like the
 * reader's language shows no link at all, so same-language posts aren't cluttered with a "Translate" prompt.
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
  const reader = useReaderLanguage();
  const auto = canTranslate && shouldAutoTranslate(text, reader);
  const { translation, shown } = useTranslation(canTranslate ? target : null, text, auto);

  return (
    <View>
      <ThemedText style={style}>{text}</ThemedText>
      {translation && <TranslationBlock translation={translation} />}
      {canTranslate && (auto || shown) && (
        <Pressable
          accessibilityRole="button"
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
          onPress={() => (shown ? hideTranslation(target, text) : showTranslation(target, text))}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="accent">
            {shown ? 'Hide translation' : 'Translate'}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start', marginTop: 2, marginBottom: 4 },
  pressed: { opacity: 0.65 },
});
