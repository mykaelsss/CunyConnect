import { getStudent } from '@cuny-connect/shared/students';
import { Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { InCommon } from '@/components/in-common';
import { MessageStudentButton } from '@/components/message-student-button';
import { StudentProfile } from '@/components/student-profile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { supabase } from '@/lib/supabase';

/** Another Student's profile, opened by tapping them, such as in a Section's list of Classmates. */
export default function StudentProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, reload } = useAsyncData(() => getStudent(supabase, id), [id], 'Could not load this profile.');

  const name = state.status === 'loaded' ? state.data.profile?.name : undefined;

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: name ?? 'Profile' }} />
      {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        {state.status === 'loading' && <ActivityIndicator />}
        {state.status === 'error' && (
          <View style={styles.error}>
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {state.message}
            </ThemedText>
            <Button label="Try again" variant="secondary" onPress={reload} />
          </View>
        )}
        {state.status === 'loaded' &&
          (state.data.profile ? (
            <>
              <StudentProfile
                profile={state.data.profile}
                homeCampusId={state.data.homeCampusId}
                action={<MessageStudentButton student={state.data} />}
              />
              <InCommon studentId={state.data.id} />
            </>
          ) : (
            <ThemedText themeColor="textSecondary">This Student has not set up their profile yet.</ThemedText>
          ))}
      </ScrollView>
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
  error: {
    gap: Spacing.two,
  },
});
