import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { StudentProfile } from '@/components/student-profile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { signOut } from '@/lib/auth';
import { errorMessage } from '@/lib/error-message';
import { useSignedInStudent } from '@/lib/session';

/** The signed-in Student's own profile, with ways to edit it and to sign out. */
export default function ProfileTab() {
  const student = useSignedInStudent();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = student?.profile;
  if (!student || !profile) {
    return null;
  }

  async function onSignOut() {
    setError(null);
    setSigningOut(true);
    try {
      await signOut();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not sign out.'));
      setSigningOut(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <StudentProfile profile={profile} homeCampusId={student.homeCampusId} />

          {error && (
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}

          <View style={styles.actions}>
            <Button label="Edit profile" onPress={() => router.push('/edit-profile')} />
            <Button label="Settings" variant="secondary" onPress={() => router.push('/settings')} />
            <Button label="Sign out" variant="secondary" onPress={onSignOut} busy={signingOut} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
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
    gap: Spacing.four,
    padding: Spacing.three,
  },
  actions: {
    gap: Spacing.one,
  },
});
