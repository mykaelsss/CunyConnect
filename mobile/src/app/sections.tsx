import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ProfilePhoto } from '@/components/profile-photo';
import { CourseHeading, SectionDetails } from '@/components/section-details';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/error-message';
import { groupByTerm, listMySections, removeSection, type MySection } from '@/lib/sections';
import { useSignedInStudent } from '@/lib/session';
import { profilePhotoUrl } from '@/lib/students';

/** The Sections the Student has added, grouped by Term, with the Classmates in each. */
export default function MySectionsTab() {
  const student = useSignedInStudent();
  const studentId = student?.id;
  const { state, reload } = useAsyncData(
    () => (studentId ? listMySections(studentId) : Promise.resolve([])),
    [studentId],
    'Could not load your Sections.',
  );

  // Coming back from Add Section, or from another tab, shows the Sections as they are now.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reload();
    }, [reload]),
  );

  if (!student) {
    return null;
  }
  const noSectionsYet = state.status === 'loaded' && state.data.length === 0;

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">My Sections</ThemedText>
          <View style={styles.group}>
            {addButtons(noSectionsYet).map(({ label, href }, index) => (
              <Button
                key={href}
                label={label}
                variant={index === 0 ? 'primary' : 'secondary'}
                onPress={() => router.push(href)}
              />
            ))}
          </View>

          {state.status === 'loading' && <ActivityIndicator />}
          {state.status === 'error' && (
            <View style={styles.group}>
              <ThemedText themeColor="danger" accessibilityRole="alert">
                {state.message}
              </ThemedText>
              <Button label="Try again" variant="secondary" onPress={reload} />
            </View>
          )}
          {state.status === 'loaded' && state.data.length === 0 && (
            <ThemedText themeColor="textSecondary">
              Add the Sections you are enrolled in for this Term or next, to meet your Classmates. Import them all
              at once from a photo of your CUNYfirst schedule, or add them one by one.
            </ThemedText>
          )}
          {state.status === 'loaded' &&
            groupByTerm(state.data).map(({ term, sections }) => (
              <View key={term.id} style={styles.group}>
                <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
                  {term.name.toUpperCase()}
                </ThemedText>
                {sections.map((section) => (
                  <MySectionCard key={section.id} section={section} onRemoved={reload} />
                ))}
              </View>
            ))}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/**
 * The two ways to add Sections, the main one first. With no Sections yet, importing a whole Schedule
 * from one photo is the quickest start.
 */
function addButtons(noSectionsYet: boolean) {
  const buttons = [
    { label: 'Add a Section', href: '/add-section' },
    { label: 'Import from a photo', href: '/import-schedule' },
  ] as const;
  return noSectionsYet ? [...buttons].reverse() : buttons;
}

function MySectionCard({ section, onRemoved }: { section: MySection; onRemoved: () => void }) {
  const theme = useTheme();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onRemove() {
    setError(null);
    setRemoving(true);
    try {
      await removeSection(section.id);
      onRemoved();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not remove that Section.'));
      setRemoving(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <CourseHeading course={section.course} />
      <SectionDetails section={section} />

      <View style={styles.classmates}>
        <ThemedText type="smallBold">
          {section.classmates.length === 0
            ? 'No Classmates here yet'
            : `${section.classmates.length} ${section.classmates.length === 1 ? 'Classmate' : 'Classmates'}`}
        </ThemedText>
        {section.classmates.map((classmate) => (
          <Pressable
            key={classmate.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${classmate.name ?? 'this Student'}'s profile`}
            onPress={() => router.push({ pathname: '/students/[id]', params: { id: classmate.id } })}
            style={({ pressed }) => [styles.classmate, { opacity: pressed ? 0.6 : 1 }]}>
            <ProfilePhoto uri={classmate.photoPath ? profilePhotoUrl(classmate.photoPath) : null} size={32} />
            <ThemedText>{classmate.name ?? 'New Student'}</ThemedText>
          </Pressable>
        ))}
      </View>

      {error && (
        <ThemedText themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <Button label="Remove Section" variant="secondary" onPress={onRemove} busy={removing} />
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
    paddingTop: Spacing.five,
  },
  group: {
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 16,
  },
  classmates: {
    gap: Spacing.two,
  },
  classmate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
