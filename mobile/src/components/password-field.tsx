import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/**
 * A password input the Student can reveal to check what they typed,
 * which catches typos without making them type a new password twice.
 */
export function PasswordField({
  label = 'Password',
  isNew,
  hint,
  ...rest
}: Omit<ComponentProps<typeof TextInput>, 'secureTextEntry'> & {
  label?: string;
  /** True when choosing a password, so password managers offer to generate and save one. */
  isNew?: boolean;
  hint?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.field}>
      <TextField
        label={label}
        hint={hint}
        secureTextEntry={!revealed}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        textContentType={isNew ? 'newPassword' : 'password'}
        {...rest}
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => setRevealed(!revealed)}
        hitSlop={Spacing.two}
        style={styles.toggle}>
        <ThemedText type="smallBold" themeColor="accent">
          {revealed ? 'Hide password' : 'Show password'}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.one,
  },
  toggle: {
    alignSelf: 'flex-start',
  },
});
