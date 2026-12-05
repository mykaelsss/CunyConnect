import { DEFAULT_CAMPUS_COLORS } from '@cuny-connect/shared/campus-colors';
import { type Campus } from '@cuny-connect/shared/campuses';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { canSignInAsTestStudent, signInAsTestStudent } from '@/lib/test-sign-in';

/** The first screen of the app: a Student picks their Home Campus before signing up. */
export default function CampusPicker() {
  const theme = useTheme();
  const { state, reload } = useCampuses(supabase);
  const [selected, setSelected] = useState<Campus | null>(null);
  const [signingInAsTest, setSigningInAsTest] = useState(false);
  const [testSignInError, setTestSignInError] = useState<string | null>(null);

  async function onSignInAsTest() {
    setTestSignInError(null);
    setSigningInAsTest(true);
    try {
      await signInAsTestStudent();
    } catch (cause) {
      setTestSignInError(errorMessage(cause, 'Could not sign in as the test Student.'));
      setSigningInAsTest(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safe}>
        <FlatList
          data={state.status === 'loaded' ? state.campuses : []}
          keyExtractor={(campus) => campus.id}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View style={styles.heading}>
              <ThemedText style={styles.title}>Pick your{'\n'}campus.</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.subtitle}>
                Your Sections, feed, and classmates all live here.
              </ThemedText>
              <View style={styles.signIn}>
                <Button
                  label="Already have an account? Sign in"
                  variant="secondary"
                  onPress={() => router.push({
                    pathname: '/sign-in',
                    params: selected ? {
                      campusPrimary: selected.colors.primary,
                      campusSecondary: selected.colors.secondary,
                    } : {},
                  })}
                />
              </View>
            </View>
          }
          ListEmptyComponent={
            state.status === 'loading' ? (
              <View style={styles.centered}>
                <ActivityIndicator color={theme.textSecondary} />
              </View>
            ) : state.status === 'error' ? (
              <View style={styles.centered}>
                <ThemedText themeColor="danger">Could not load campuses.</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {state.message}
                </ThemedText>
                <Pressable accessibilityRole="button" onPress={reload} style={styles.retry}>
                  <ThemedText themeColor="accent">Try again</ThemedText>
                </Pressable>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <CampusRow
              campus={item}
              selected={item.id === selected?.id}
              onPress={() => setSelected(item)}
            />
          )}
          ListFooterComponent={
            <View style={styles.footer}>
              <Button
                label={selected ? `Continue with ${selected.name}` : 'Continue'}
                campusColors={selected?.colors ?? DEFAULT_CAMPUS_COLORS}
                disabled={!selected}
                onPress={() =>
                  selected &&
                  router.push({
                    pathname: '/sign-up',
                    params: {
                      campusId: selected.id,
                      campusName: selected.name,
                      campusPrimary: selected.colors.primary,
                      campusSecondary: selected.colors.secondary,
                    },
                  })
                }
              />
              {canSignInAsTestStudent && (
                <>
                  <Button
                    label="Sign in as the test Student"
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
          }
        />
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
          backgroundColor: selected ? '#EDF2FF' : theme.backgroundElement,
          borderLeftColor: selected ? '#223D82' : 'transparent',
          opacity: pressed ? 0.75 : 1,
        },
      ]}>
      <View style={styles.rowText}>
        <ThemedText
          style={[styles.campusName, selected && styles.campusNameSelected]}>
          {campus.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {campus.shortCode}
        </ThemedText>
      </View>
      {selected && (
        <SymbolView
          name={{ ios: 'checkmark', android: 'check', web: 'check' }}
          size={15}
          tintColor="#223D82"
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  safe: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  heading: {
    paddingTop: Spacing.five,
    paddingBottom: Spacing.four,
    gap: Spacing.two,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 42,
    lineHeight: 50,
    fontWeight: '600',
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
  },
  signIn: {
    alignSelf: 'flex-start',
  },
  centered: {
    paddingVertical: Spacing.five,
    alignItems: 'center',
    gap: Spacing.two,
  },
  retry: {
    padding: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    paddingRight: Spacing.three,
    paddingLeft: 14,
    borderRadius: 12,
    borderLeftWidth: 3,
    marginBottom: Spacing.two,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  campusName: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '500',
  },
  campusNameSelected: {
    color: '#223D82',
    fontWeight: '600',
  },
  footer: {
    marginTop: Spacing.four,
    gap: Spacing.one,
  },
});
