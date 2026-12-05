import {
  courseCode,
  formatMeeting,
  instructionModeLabels,
  type Course,
  type Section,
} from '@cuny-connect/shared/sections';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/** A Course's code and title, such as "PSYCH 10000" over "Introduction to Psychology". */
export function CourseHeading({ course }: { course: Course }) {
  return (
    <View>
      <ThemedText type="smallBold">{courseCode(course)}</ThemedText>
      <ThemedText>{course.title}</ThemedText>
    </View>
  );
}

/**
 * What a Student needs to recognize the Section they are enrolled in:
 * its section and class number, meeting days and times, instructor, and whether it is in person or online.
 */
export function SectionDetails({ section }: { section: Section }) {
  return (
    <View style={styles.details}>
      <ThemedText type="smallBold">
        {section.sectionCode} · Class {section.classNumber} · {instructionModeLabels[section.instructionMode]}
      </ThemedText>
      {section.meetings.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Meeting times TBA
        </ThemedText>
      ) : (
        section.meetings.map((meeting, index) => (
          <ThemedText key={index} type="small" themeColor="textSecondary">
            {formatMeeting(meeting)}
            {meeting.room ? ` · ${meeting.room}` : ''}
          </ThemedText>
        ))
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {section.instructor ?? 'Instructor TBA'}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  details: {
    gap: Spacing.half,
  },
});
