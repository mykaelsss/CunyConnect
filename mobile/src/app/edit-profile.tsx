import { router } from 'expo-router';

import { ProfileForm } from '@/components/profile-form';
import { ThemedView } from '@/components/themed-view';
import { useSession, useSignedInStudent } from '@/lib/session';

/** Opened from the Profile tab, so a Student can keep their profile up to date. */
export default function EditProfile() {
  const student = useSignedInStudent();
  const { reloadStudent } = useSession();
  if (!student) {
    return null;
  }

  return (
    <ThemedView style={{ flex: 1 }}>
      <ProfileForm
        student={student}
        submitLabel="Save"
        onSaved={async () => {
          await reloadStudent();
          router.back();
        }}
      />
    </ThemedView>
  );
}
