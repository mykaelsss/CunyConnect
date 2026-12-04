import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/**
 * A Student's round profile photo.
 * A Student without a photo gets a person icon instead, so the circle is never empty.
 */
export function ProfilePhoto({
  uri,
  size,
  accessibilityLabel,
}: {
  uri: string | null;
  size: number;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const circle = { width: size, height: size, borderRadius: size / 2 };

  if (uri) {
    return (
      <Image
        source={uri}
        style={circle}
        contentFit="cover"
        accessible={accessibilityLabel !== undefined}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  return (
    <View
      style={[styles.placeholder, circle, { backgroundColor: theme.backgroundElement }]}
      accessible={accessibilityLabel !== undefined}
      accessibilityLabel={accessibilityLabel}>
      <SymbolView
        name={{ ios: 'person.fill', android: 'person', web: 'person' }}
        size={size * 0.55}
        tintColor={theme.textSecondary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
