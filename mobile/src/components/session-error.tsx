import { signOut } from '@cuny-connect/shared/auth';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** Shown when a Student is signed in but their Student record could not be loaded. */
export function SessionError({ message }: { message: string }) {
  const { reloadStudent } = useSession();
  return (
    <ThemedView style={styles.screen}>
      <ThemedText type="subtitle">Could not load your profile</ThemedText>
      <ThemedText themeColor="textSecondary">{message}</ThemedText>
      <Button label="Try again" onPress={reloadStudent} />
      <Button label="Sign out" variant="secondary" onPress={() => signOut(supabase)} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
});
