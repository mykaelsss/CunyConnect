import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileForm } from '@/components/profile-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useSession, useSignedInStudent } from '@/lib/session';

/** Right after their first sign-in, a new Student sets up their profile before entering the app. */
export default function ProfileSetup() {
  const student = useSignedInStudent();
  const { reloadStudent } = useSession();
  if (!student) {
    return null;
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Set up your profile</ThemedText>
          <ThemedText themeColor="textSecondary">
            Classmates see this when they find you in a Section or a chat.
          </ThemedText>
        </View>
        {/* Once saved, the Student has a profile and the root layout takes them into the app. */}
        <ProfileForm student={student} submitLabel="Finish" onSaved={reloadStudent} />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
  },
});
