import { startDirectMessage } from '@cuny-connect/shared/direct-messages';
import { errorMessage } from '@cuny-connect/shared/error-message';
import type { Student } from '@cuny-connect/shared/students';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/**
 * A small accent-tinted pill under another Student's name that starts (or reopens) a Direct Message.
 * Only shown for another Student on your Home Campus; the server function refuses anyone else anyway.
 */
export function MessageStudentButton({ student }: { student: Student }) {
  const me = useSignedInStudent();
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!me || me.id === student.id || me.homeCampusId !== student.homeCampusId) {
    return null;
  }

  const firstName = student.profile?.name.split(' ')[0] ?? '';
  const label = firstName ? `Message ${firstName}` : 'Message';

  const onPress = async () => {
    setBusy(true);
    setError(null);
    try {
      const cid = await startDirectMessage(supabase, student.id);
      router.push({ pathname: '/chat/[cid]', params: { cid } });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not open a Direct Message.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy }}
        disabled={busy}
        onPress={onPress}
        style={({ pressed }) => [
          styles.pill,
          { backgroundColor: theme.accent + '1F', borderColor: theme.accent + '40' },
          pressed && styles.pressed,
        ]}>
        {busy ? (
          <ActivityIndicator color={theme.accent} />
        ) : (
          <SymbolView
            name={{ ios: 'bubble.left.fill', android: 'chat_bubble', web: 'chat_bubble' }}
            size={15}
            tintColor={theme.accent}
          />
        )}
        <ThemedText type="smallBold" themeColor="accent">
          {label}
        </ThemedText>
      </Pressable>
      {error && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.7,
  },
});
