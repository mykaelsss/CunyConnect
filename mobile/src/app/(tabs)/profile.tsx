import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { signOut } from '@/lib/auth';
import { useCampuses } from '@/lib/campuses';
import { errorMessage } from '@/lib/error-message';
import { useSignedInStudent } from '@/lib/session';
import { profilePhotoUrl, studentTypeLabel } from '@/lib/students';

/** The signed-in Student's own profile, with ways to edit it and to sign out. */
export default function ProfileTab() {
  const student = useSignedInStudent();
  const { state: campuses } = useCampuses();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = student?.profile;
  if (!student || !profile) {
    return null;
  }

  const campusName = (id: string | null) =>
    campuses.status === 'loaded' ? campuses.campuses.find((campus) => campus.id === id)?.name : undefined;
  const homeCampus = campusName(student.homeCampusId);
  const transferredFrom = campusName(profile.transferredFromCampusId);
  const studentType = profile.studentType && studentTypeLabel(profile.studentType);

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
          <View style={styles.identity}>
            <View style={styles.photo}>
              <ProfilePhoto
                uri={profile.photoPath ? profilePhotoUrl(profile.photoPath) : null}
                size={112}
                accessibilityLabel={`Profile photo of ${profile.name}`}
              />
            </View>
            <ThemedText type="subtitle" style={styles.centered}>
              {profile.name}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.centered}>
              {profile.major} · Class of {profile.classYear}
            </ThemedText>
            {homeCampus && (
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.centered}>
                {homeCampus}
              </ThemedText>
            )}
          </View>

          {profile.bio !== '' && <ThemedText>{profile.bio}</ThemedText>}

          {studentType && (
            <ThemedText themeColor="textSecondary">
              {transferredFrom ? `${studentType} Student from ${transferredFrom}` : `${studentType} Student`}
            </ThemedText>
          )}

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
  identity: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: Spacing.four,
  },
  photo: {
    marginBottom: Spacing.two,
  },
  centered: {
    textAlign: 'center',
  },
  actions: {
    gap: Spacing.one,
  },
});
