import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { canSignInAsTestStudent, signInAsTestStudent } from '@/lib/auth';
import { useCampuses, type Campus } from '@/lib/campuses';
import { errorMessage } from '@/lib/error-message';

/** The first screen of the app: a Student picks their Home Campus before signing up. */
export default function CampusPicker() {
  const theme = useTheme();
  const { state, reload } = useCampuses();
  const [selected, setSelected] = useState<Campus | null>(null);
  const [signingInAsTest, setSigningInAsTest] = useState(false);
  const [testSignInError, setTestSignInError] = useState<string | null>(null);

  async function onSignInAsTest() {
    setTestSignInError(null);
    setSigningInAsTest(true);
    try {
      // Once signed in, the root layout swaps this screen for the app.
      await signInAsTestStudent();
    } catch (cause) {
      setTestSignInError(errorMessage(cause, 'Could not sign in as the test Student.'));
      setSigningInAsTest(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.content}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Pick your Home Campus</ThemedText>
          <ThemedText themeColor="textSecondary">
            Your Sections, Posts and Direct Messages live on your Home Campus. You can still browse
            every other Campus.
          </ThemedText>
        </View>

        {state.status === 'loading' && (
          <View style={styles.centered}>
            <ActivityIndicator color={theme.textSecondary} />
          </View>
        )}

        {state.status === 'error' && (
          <View style={styles.centered}>
            <ThemedText themeColor="danger">Could not load Campuses.</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {state.message}
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={reload} style={styles.retry}>
              <ThemedText themeColor="accent">Try again</ThemedText>
            </Pressable>
          </View>
        )}

        {state.status === 'loaded' && (
          <FlatList
            data={state.campuses}
            keyExtractor={(campus) => campus.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <CampusRow
                campus={item}
                selected={item.id === selected?.id}
                onPress={() => setSelected(item)}
              />
            )}
          />
        )}

        <View style={styles.actions}>
          <Button
            label={selected ? `Continue with ${selected.name}` : 'Continue'}
            disabled={!selected}
            onPress={() =>
              selected &&
              router.push({
                pathname: '/sign-up',
                params: { campusId: selected.id, campusName: selected.name },
              })
            }
          />
          <Button
            label="Already a Student? Sign in"
            variant="secondary"
            onPress={() => router.push('/sign-in')}
          />
          {canSignInAsTestStudent && (
            <>
              <Button
                label="Sign in as the test Student (dev only)"
                variant="secondary"
                onPress={onSignInAsTest}
                busy={signingInAsTest}
              />
              {testSignInError && (
                <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
                  {testSignInError}
                </ThemedText>
              )}
            </>
          )}
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

function CampusRow({
  campus,
  selected,
  onPress,
}: {
  campus: Campus;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement,
          borderColor: selected ? theme.accent : 'transparent',
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <ThemedText style={styles.rowName}>{campus.name}</ThemedText>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {campus.shortCode}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  header: {
    gap: Spacing.two,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  retry: {
    padding: Spacing.two,
  },
  list: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 2,
  },
  rowName: {
    flex: 1,
  },
  actions: {
    gap: Spacing.one,
    marginTop: Spacing.three,
  },
});
