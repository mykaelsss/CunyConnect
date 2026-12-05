import { shouldAutoTranslate } from '@cuny-connect/shared/language-guess';
import { type TranslationTarget } from '@cuny-connect/shared/translate';
import { Pressable, StyleSheet, type StyleProp, type TextStyle, View } from 'react-native';

import { PostBody } from '@/components/post-body';
import { ThemedText } from '@/components/themed-text';
import { TranslationBlock } from '@/components/translation-block';
import { hideTranslation, showTranslation, useReaderLanguage, useTranslation } from '@/lib/translate';

/**
 * The text of a Post or comment (#17). If it doesn't look like it's in the reader's language, its translation
 * appears underneath on its own, with a small "Hide translation" link. Text that already looks like the
 * reader's language shows no link at all, so same-language posts aren't cluttered with a "Translate" prompt.
 */
export function TranslatableText({
  text,
  target,
  canTranslate = true,
  markdown = false,
  style,
  onBodyPress,
}: {
  text: string;
  target: TranslationTarget;
  /** False on the Student's own Post or comment: they wrote it, so they can read it. */
  canTranslate?: boolean;
  /** True for a Post's body, which is Markdown (#84) and shows with its formatting; comments stay plain. */
  markdown?: boolean;
  style?: StyleProp<TextStyle>;
  onBodyPress?: () => void;
}) {
  const reader = useReaderLanguage();
  const auto = canTranslate && shouldAutoTranslate(text, reader);
  const { translation, shown } = useTranslation(canTranslate ? target : null, text, auto);

  const body = markdown ? <PostBody markdown={text} /> : <ThemedText style={style}>{text}</ThemedText>;

  return (
    <View>
      {onBodyPress ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={text.trim() || 'Open Post'}
          accessibilityHint="Opens the Post and its discussion"
          onPress={onBodyPress}
          style={({ pressed }) => pressed && styles.pressed}>
          <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {body}
          </View>
        </Pressable>
      ) : body}
      {translation && <TranslationBlock translation={translation} markdown={markdown} />}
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
