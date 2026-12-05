import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { InCommon } from '@/components/in-common';
import { StudentProfile } from '@/components/student-profile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { startDirectMessage } from '@/lib/direct-messages';
import { errorMessage } from '@/lib/error-message';
import { useSignedInStudent } from '@/lib/session';
import { getStudent, type Student } from '@/lib/students';

/** Another Student's profile, opened by tapping them, such as in a Section's list of Classmates. */
export default function StudentProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, reload } = useAsyncData(() => getStudent(id), [id], 'Could not load this profile.');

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
              <StudentProfile profile={state.data.profile} homeCampusId={state.data.homeCampusId} />
              <MessageButton student={state.data} />
              <InCommon studentId={state.data.id} />
            </>
          ) : (
            <ThemedText themeColor="textSecondary">This Student has not set up their profile yet.</ThemedText>
          ))}
      </ScrollView>
    </ThemedView>
  );
}

/**
 * Starts (or reopens) a Direct Message with this Student and opens it.
 * Only shown for another Student on your Home Campus; the server function refuses anyone else anyway.
 */
function MessageButton({ student }: { student: Student }) {
  const me = useSignedInStudent();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!me || me.id === student.id || me.homeCampusId !== student.homeCampusId) {
    return null;
  }

  const onPress = async () => {
    setBusy(true);
    setError(null);
    try {
      const cid = await startDirectMessage(student.id);
      router.push({ pathname: '/chat/[cid]', params: { cid } });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not open a Direct Message.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.error}>
      <Button label="Message" onPress={onPress} busy={busy} />
      {error && (
        <ThemedText themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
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
