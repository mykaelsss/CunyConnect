import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  addSection,
  courseCode,
  listSections,
  listTerms,
  searchCourses,
  type Course,
  type Section,
} from '@cuny-connect/shared/sections';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { CourseHeading, SectionDetails } from '@/components/section-details';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** How long to wait after the Student stops typing before searching. */
const SEARCH_DELAY_MS = 250;

/**
 * Opened from My Sections: the Student picks a Term, finds a Course on their Home Campus by subject and number,
 * and adds the Section they are enrolled in.
 */
export default function AddSection() {
  const student = useSignedInStudent();
  // Opened from a Course in Search (#89), it starts on that Course's Sections.
  const params = useLocalSearchParams<{ courseId?: string; subject?: string; number?: string; title?: string }>();
  const [termId, setTermId] = useState<string | null>(null);
  const [course, setCourse] = useState<Course | null>(() =>
    params.courseId && params.subject && params.number && params.title
      ? { id: params.courseId, subject: params.subject, number: params.number, title: params.title }
      : null,
  );

  const { state: terms } = useAsyncData(() => listTerms(supabase), [], 'Could not load the Terms.');
  // Start on the current Term, the first in calendar order.
  const chosenTermId = termId ?? (terms.status === 'loaded' ? terms.data[0]?.id : undefined);

  if (!student) {
    return null;
  }

  return (
    <ThemedView style={styles.screen}>
      {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled">
        <View style={styles.group}>
          <ThemedText type="smallBold">Term</ThemedText>
          {terms.status === 'loading' && <ActivityIndicator />}
          {terms.status === 'error' && <ThemedText themeColor="danger">{terms.message}</ThemedText>}
          {terms.status === 'loaded' && (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {terms.data.map((term) => (
                <ChoiceChip
                  key={term.id}
                  label={term.name}
                  selected={term.id === chosenTermId}
                  onPress={() => setTermId(term.id)}
                />
              ))}
            </View>
          )}
        </View>

        {course && chosenTermId ? (
          <SectionPicker course={course} termId={chosenTermId} onChooseAnotherCourse={() => setCourse(null)} />
        ) : (
          <CourseSearch campusId={student.homeCampusId} onChoose={setCourse} />
        )}
      </ScrollView>
    </ThemedView>
  );
}

function CourseSearch({ campusId, onChoose }: { campusId: string; onChoose: (course: Course) => void }) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearchedQuery(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const { state: results } = useAsyncData(
    () => searchCourses(supabase, campusId, searchedQuery),
    [campusId, searchedQuery],
    'Could not search Courses.',
  );

  return (
    <View style={styles.group}>
      <TextField
        label="Course"
        hint="Type its subject and number, such as PSYCH 100."
        placeholder="PSYCH 100"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
      />
      {searchedQuery !== '' && results.status === 'loading' && <ActivityIndicator />}
      {results.status === 'error' && <ThemedText themeColor="danger">{results.message}</ThemedText>}
      {searchedQuery !== '' && results.status === 'loaded' && results.data.length === 0 && (
        <ThemedText themeColor="textSecondary">No Courses on your Home Campus match “{searchedQuery}”.</ThemedText>
      )}
      {results.status === 'loaded' &&
        results.data.map((course) => (
          <Pressable
            key={course.id}
            accessibilityRole="button"
            accessibilityLabel={`${courseCode(course)}, ${course.title}`}
            onPress={() => onChoose(course)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 },
            ]}>
            <CourseHeading course={course} />
          </Pressable>
        ))}
    </View>
  );
}

function SectionPicker({
  course,
  termId,
  onChooseAnotherCourse,
}: {
  course: Course;
  termId: string;
  onChooseAnotherCourse: () => void;
}) {
  const { state: sections } = useAsyncData(
    () => listSections(supabase, course.id, termId),
    [course.id, termId],
    'Could not load the Sections.',
  );

  return (
    <View style={styles.group}>
      <CourseHeading course={course} />
      <Button label="Choose another Course" variant="secondary" onPress={onChooseAnotherCourse} />
      <ThemedText type="smallBold">Which Section are you in?</ThemedText>
      {sections.status === 'loading' && <ActivityIndicator />}
      {sections.status === 'error' && <ThemedText themeColor="danger">{sections.message}</ThemedText>}
      {sections.status === 'loaded' && sections.data.length === 0 && (
        <ThemedText themeColor="textSecondary">This Course has no Sections in this Term.</ThemedText>
      )}
      {sections.status === 'loaded' &&
        sections.data.map((section) => <SectionChoice key={section.id} section={section} />)}
    </View>
  );
}

function SectionChoice({ section }: { section: Section }) {
  const theme = useTheme();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onAdd() {
    setError(null);
    setAdding(true);
    try {
      await addSection(supabase, section.id);
      router.back();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not add that Section.'));
      setAdding(false);
    }
  }

  return (
    <View style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
      <SectionDetails section={section} />
      {error && (
        <ThemedText themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
      <Button label="Add this Section" onPress={onAdd} busy={adding} />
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
  group: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  row: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
  },
});
