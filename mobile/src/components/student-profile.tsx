import { StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useCampuses } from '@/lib/campuses';
import { profilePhotoUrl, studentTypeLabel, type Profile } from '@/lib/students';

/**
 * A Student's profile as anyone sees it: photo, name, major and class year, Home Campus, bio and Student Type.
 * Shown on the Profile tab for the signed-in Student, and when they tap another Student, such as a Classmate.
 */
export function StudentProfile({ profile, homeCampusId }: { profile: Profile; homeCampusId: string }) {
  const { state: campuses } = useCampuses();

  const campusName = (id: string | null) =>
    campuses.status === 'loaded' ? campuses.campuses.find((campus) => campus.id === id)?.name : undefined;
  const homeCampus = campusName(homeCampusId);
  const transferredFrom = campusName(profile.transferredFromCampusId);
  const studentType = profile.studentType && studentTypeLabel(profile.studentType);

  return (
    <>
      <View style={styles.identity}>
        <View style={styles.photo}>
          <ProfilePhoto
            uri={profile.photoPath ? profilePhotoUrl(profile.photoPath) : null}
            size={112}
            accessibilityLabel={`Profile photo of ${profile.name}`}
          />
        </View>
        <ThemedText type="subtitle" style={styles.centered}>
          {profile.name}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centered}>
          {profile.major} · Class of {profile.classYear}
        </ThemedText>
        {homeCampus && (
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.centered}>
            {homeCampus}
          </ThemedText>
        )}
      </View>

      {profile.bio !== '' && <ThemedText>{profile.bio}</ThemedText>}

      {studentType && (
        <ThemedText themeColor="textSecondary">
          {transferredFrom
            ? `${studentType} Student from ${transferredFrom}`
            : `${studentType} Student`}
        </ThemedText>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  identity: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: Spacing.four,
  },
  photo: {
    marginBottom: Spacing.two,
  },
  centered: {
    textAlign: 'center',
  },
});
