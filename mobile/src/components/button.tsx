import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** Primary is the filled call to action; secondary is a plain text button. */
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  /** Shows a spinner and ignores presses while an action is running. */
  busy?: boolean;
};

export function Button({ label, onPress, variant = 'primary', disabled, busy }: ButtonProps) {
  const theme = useTheme();
  const inactive = disabled || busy;
  const primary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && { backgroundColor: theme.accent },
        { opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
      ]}>
      {busy ? (
        <ActivityIndicator color={primary ? theme.onAccent : theme.accent} />
      ) : (
        <ThemedText themeColor={primary ? 'onAccent' : 'accent'} type="smallBold">
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    padding: Spacing.three,
    borderRadius: 12,
  },
});
