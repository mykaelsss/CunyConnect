import type { CampusColors } from '@cuny-connect/shared/campus-colors';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** Primary is the filled call to action; secondary is a plain text button. */
  variant?: 'primary' | 'secondary';
  campusColors?: CampusColors;
  disabled?: boolean;
  /** Shows a spinner and ignores presses while an action is running. */
  busy?: boolean;
};

export function Button({ label, onPress, variant = 'primary', campusColors, disabled, busy }: ButtonProps) {
  const theme = useTheme();
  const inactive = disabled || busy;
  const primary = variant === 'primary';
  const palette = primary ? campusColors : undefined;
  const labelColor = palette ? readableTextColor(palette.primary) : primary ? theme.onAccent : theme.accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && { backgroundColor: palette?.primary ?? theme.accent },
        { opacity: disabled && !busy ? 0.4 : pressed ? 0.8 : 1 },
      ]}>
      {palette ? <View style={[styles.campusStripe, { backgroundColor: palette.secondary }]} /> : null}
      {busy ? (
        <ActivityIndicator color={labelColor} />
      ) : (
        <ThemedText style={[styles.label, { color: labelColor }]} type="smallBold">
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

function readableTextColor(background: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const srgb = Number.parseInt(background.slice(start, start + 2), 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.179 ? '#000000' : '#FFFFFF';
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    padding: Spacing.three,
    borderRadius: 12,
    overflow: 'hidden',
  },
  label: {
    textAlign: 'center',
  },
  campusStripe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
  },
});
