import { errorMessage } from '@cuny-connect/shared/error-message';
import { preferredLanguages, savePreferredLanguage } from '@cuny-connect/shared/students';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ChoiceChip } from '@/components/choice-chip';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import {
  setAppearancePreference,
  useAppearancePreference,
  type AppearancePreference,
} from '@/lib/appearance';
import { useSession, useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

const appearanceOptions: { value: AppearancePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Opened from the Profile tab. Appearance belongs to this device; Translate language is saved on the Student's account. */
export default function Settings() {
  const appearance = useAppearancePreference();

  return (
    <ThemedView style={styles.screen}>
      {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <View style={styles.group}>
          <ThemedText type="smallBold">Appearance</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            System matches your phone&apos;s light or dark setting.
          </ThemedText>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {appearanceOptions.map((option) => (
              <ChoiceChip
                key={option.value}
                label={option.label}
                selected={appearance === option.value}
                onPress={() => setAppearancePreference(option.value)}
              />
            ))}
          </View>
        </View>

        <TranslateLanguage />
      </ScrollView>
    </ThemedView>
  );
}

/** The language Translate turns chat messages into. Each press saves straight away, like the Appearance chips. */
function TranslateLanguage() {
  const student = useSignedInStudent();
  const { reloadStudent } = useSession();
  // Shown selected at once, before the save finishes, so the chips feel as quick as Appearance.
  const [selected, setSelected] = useState<string | null>(student?.preferredLanguage ?? null);
  const [error, setError] = useState<string | null>(null);
  if (!student) {
    return null;
  }
  const studentId = student.id;

  async function choose(language: string | null) {
    const previous = selected;
    setSelected(language);
    setError(null);
    try {
      await savePreferredLanguage(supabase, studentId, language);
      await reloadStudent();
    } catch (cause) {
      setSelected(previous);
      setError(errorMessage(cause, 'Could not save your language.'));
    }
  }

  return (
    <View style={styles.group}>
      <ThemedText type="smallBold">Translate messages into</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Hold a chat message and tap Translate. Phone language uses your phone&apos;s setting.
      </ThemedText>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        <ChoiceChip
          label="Phone language"
          selected={selected === null}
          onPress={() => void choose(null)}
        />
        {preferredLanguages.map((language) => (
          <ChoiceChip
            key={language}
            label={language}
            selected={selected === language}
            onPress={() => void choose(selected === language ? null : language)}
          />
        ))}
      </View>
      {error && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    gap: Spacing.four,
  },
  group: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
