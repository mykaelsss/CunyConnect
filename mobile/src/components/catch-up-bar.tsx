import {
  CATCH_UP_MIN_UNREAD,
  catchUpFailed,
  requestCatchUp,
  type CatchUp,
  type UnreadBoundary,
} from '@cuny-connect/shared/catch-up';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

type State =
  | { status: 'offered' }
  | { status: 'loading' }
  | { status: 'done'; catchUp: CatchUp }
  | { status: 'error'; message: string }
  | { status: 'dismissed' };

/**
 * Under the chat header (#63): offers a Catch-up when the Student opened the chat with many unread messages,
 * then shows it. Only this Student sees it, and it is gone when they leave the chat.
 */
export function CatchUpBar({ cid, boundary }: { cid: string; boundary: UnreadBoundary | null }) {
  const theme = useTheme();
  const [state, setState] = useState<State>({ status: 'offered' });

  if (!boundary || boundary.unread < CATCH_UP_MIN_UNREAD || state.status === 'dismissed') {
    return null;
  }

  const load = () => {
    setState({ status: 'loading' });
    requestCatchUp(supabase, cid, boundary).then(
      (catchUp) => setState({ status: 'done', catchUp }),
      (error: unknown) =>
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : catchUpFailed,
        }),
    );
  };
  const dismiss = () => setState({ status: 'dismissed' });

  const close = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close Catch-up"
      onPress={dismiss}
      hitSlop={10}
      style={({ pressed }) => pressed && styles.pressed}>
      <SymbolView
        name={{ ios: 'xmark', android: 'close', web: 'close' }}
        size={14}
        weight="semibold"
        tintColor={theme.textSecondary}
      />
    </Pressable>
  );
  const sparkle = (
    <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} size={16} tintColor={theme.accent} />
  );
  const unread = boundary.unread > 99 ? '99+' : String(boundary.unread);

  return (
    <View
      style={[styles.bar, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected }]}
      accessibilityLiveRegion="polite">
      {state.status === 'offered' && (
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${unread} unread messages. Catch me up.`}
            onPress={load}
            style={({ pressed }) => [styles.row, styles.grow, pressed && styles.pressed]}>
            {sparkle}
            <ThemedText type="small" style={styles.grow}>
              {unread} unread messages
            </ThemedText>
            <ThemedText type="smallBold" themeColor="accent">
              Catch me up
            </ThemedText>
          </Pressable>
          {close}
        </View>
      )}

      {state.status === 'loading' && (
        <View style={styles.row}>
          <ActivityIndicator size="small" color={theme.accent} />
          <ThemedText type="small" themeColor="textSecondary">
            Catching you up…
          </ThemedText>
        </View>
      )}

      {state.status === 'error' && (
        <View style={styles.row}>
          <ThemedText type="small" themeColor="danger" style={styles.grow}>
            {state.message}
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={load} hitSlop={8} style={({ pressed }) => pressed && styles.pressed}>
            <ThemedText type="smallBold" themeColor="accent">
              Try again
            </ThemedText>
          </Pressable>
          {close}
        </View>
      )}

      {state.status === 'done' && (
        <>
          <View style={styles.row}>
            {sparkle}
            <View style={styles.grow}>
              <ThemedText type="smallBold">Catch-up</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
                Only you can see this.
                {state.catchUp.truncated && ` It covers the newest ${state.catchUp.messageCount} unread messages.`}
              </ThemedText>
            </View>
            {close}
          </View>
          <ScrollView style={styles.bullets} contentContainerStyle={styles.bulletList}>
            {state.catchUp.bullets.map((bullet, index) => (
              <View key={index} style={styles.bulletRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  •
                </ThemedText>
                <ThemedText type="small" style={styles.grow}>
                  {bullet}
                </ThemedText>
              </View>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: Spacing.three,
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  grow: { flex: 1 },
  note: { fontSize: 13, lineHeight: 17 },
  // Long Catch-ups scroll inside the card, so the chat stays on screen.
  bullets: { maxHeight: 220 },
  bulletList: { gap: 6 },
  bulletRow: { flexDirection: 'row', gap: Spacing.two },
  pressed: { opacity: 0.7 },
});
