import { errorMessage } from '@cuny-connect/shared/error-message';
import { getStudent, type Student } from '@cuny-connect/shared/students';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';

import { InCommon } from '@/components/in-common';
import { MessageStudentButton } from '@/components/message-student-button';
import { StudentProfile } from '@/components/student-profile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

export default function StudentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProfileById key={id} id={id} />;
}

function ProfileById({ id }: { id: string }) {
  const [student, setStudent] = useState<Student | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getStudent(supabase, id).then(
      (result) => {
        if (active) setStudent(result);
      },
      (cause) => {
        if (active) setError(errorMessage(cause, 'Could not load this profile.'));
      },
    );
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <ThemedView style={{ flex: 1 }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three }}>
        {student?.profile ? (
          <>
            <StudentProfile
              profile={student.profile}
              homeCampusId={student.homeCampusId}
              action={<MessageStudentButton student={student} />}
            />
            <InCommon studentId={student.id} />
          </>
        ) : (
          <ThemedText>{error ?? 'Loading profile…'}</ThemedText>
        )}
      </ScrollView>
    </ThemedView>
  );
}
