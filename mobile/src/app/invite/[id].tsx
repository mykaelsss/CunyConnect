import { errorMessage } from '@cuny-connect/shared/error-message';
import { inviteClassmate, loadInviteCandidates, type InviteCandidate } from '@cuny-connect/shared/events';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

/**
 * Invite mutuals (Classmates from any of your Sections) to an event. Each person can only be invited once per event,
 * by anyone, so people who already have an invite (or are going) show that instead of an Invite button.
 */
export default function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { state, reload } = useAsyncData(() => loadInviteCandidates(supabase, id), [id], 'Could not load your mutuals.');
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function invite(person: InviteCandidate) {
    setSending(person.id);
    setError(null);
    try {
      await inviteClassmate(supabase, id, person.id);
      setSent((previous) => new Set(previous).add(person.id));
    } catch (cause) {
      setError(errorMessage(cause, `Could not invite ${person.name}.`));
    } finally {
      setSending(null);
    }
  }

  if (state.status === 'loading') {
    return (
      <ThemedView style={[styles.screen, styles.center]}>
        <ActivityIndicator />
      </ThemedView>
    );
  }
  if (state.status === 'error') {
    return (
      <ThemedView style={[styles.screen, styles.center]}>
        <ThemedText themeColor="danger">{state.message}</ThemedText>
        <Button label="Try again" variant="secondary" onPress={reload} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <FlatList
        data={state.data}
        keyExtractor={(person) => person.id}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          <View style={styles.header}>
            <ThemedText themeColor="textSecondary">
              Your mutuals are Students in any of your Sections. Each person can only be invited once, so nobody gets
              spammed.
            </ThemedText>
            {error && (
              <ThemedText themeColor="danger" accessibilityRole="alert">
                {error}
              </ThemedText>
            )}
          </View>
        }
        ListEmptyComponent={
          <ThemedText themeColor="textSecondary">
            No mutuals yet. Add your Sections in My Sections to find your Classmates.
          </ThemedText>
        }
        renderItem={({ item }) => {
          const invited = item.invited || sent.has(item.id);
          const label = item.going ? 'Going' : invited ? 'Invited' : 'Invite';
          const disabled = item.going || invited;
          return (
            <View style={styles.row}>
              <ProfilePhoto uri={item.photo_path ? profilePhotoUrl(supabase, item.photo_path) : null} size={44} />
              <ThemedText style={styles.name} numberOfLines={1}>
                {item.name}
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={disabled ? `${item.name}: ${label}` : `Invite ${item.name}`}
                accessibilityState={{ disabled }}
                disabled={disabled || sending !== null}
                onPress={() => invite(item)}
                style={({ pressed }) => [
                  styles.invite,
                  { backgroundColor: disabled ? theme.backgroundElement : theme.accent },
                  pressed && styles.pressed,
                ]}>
                {sending === item.id ? (
                  <ActivityIndicator color={theme.onAccent} />
                ) : (
                  <ThemedText type="smallBold" style={{ color: disabled ? theme.textSecondary : theme.onAccent }}>
                    {label}
                  </ThemedText>
                )}
              </Pressable>
            </View>
          );
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: 20 },
  content: { padding: 20, gap: Spacing.three },
  header: { gap: Spacing.two, marginBottom: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1 },
  invite: { minWidth: 84, minHeight: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  pressed: { opacity: 0.8 },
});
