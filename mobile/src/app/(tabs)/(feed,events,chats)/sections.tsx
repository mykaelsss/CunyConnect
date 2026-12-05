import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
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
import { groupByTimeline, listMySections, type MySection, type TermGroup } from '@/lib/sections';
import { useSignedInStudent } from '@/lib/session';
import { profilePhotoUrl } from '@/lib/students';

/** The Student's Sections in Past, Current and Next Terms, with the Classmates in each. */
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

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">My Sections</ThemedText>
          <Button label="Add a Section" onPress={() => router.push('/add-section')} />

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
              Add the Sections you are enrolled in for this Term or next, to meet your Classmates.
            </ThemedText>
          )}
          {state.status === 'loaded' && <Timeline sections={state.data} />}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** Next Term (once registered), then the current Term, then every past Term, newest first. */
function Timeline({ sections }: { sections: MySection[] }) {
  const { past, current, next } = groupByTimeline(sections);
  return (
    <>
      {next.map((group) => (
        <TermSection key={group.term.id} label="Next Term" group={group} />
      ))}
      {current && <TermSection label="Current Term" group={current} />}
      {past.length > 0 && (
        <View style={styles.group}>
          <ThemedText type="subtitle" accessibilityRole="header">
            Past Terms
          </ThemedText>
          {past.map((group) => (
            <TermSection key={group.term.id} group={group} />
          ))}
        </View>
      )}
    </>
  );
}

function TermSection({ label, group }: { label?: string; group: TermGroup }) {
  return (
    <View style={styles.group}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {(label ? `${label} · ${group.term.name}` : group.term.name).toUpperCase()}
      </ThemedText>
      {group.sections.map((section) => (
        <MySectionCard key={section.id} section={section} />
      ))}
    </View>
  );
}

/** A Section with everyone in it. Sections can never be removed, so there is no Remove button. */
function MySectionCard({ section }: { section: MySection }) {
  const theme = useTheme();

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
