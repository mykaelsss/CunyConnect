import { profilePhotoUrl, studentTypeLabel, type Profile } from '@cuny-connect/shared/students';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

/**
 * A Student's profile as anyone sees it: photo, name, major and class year, Home Campus, bio and Student Type.
 * Shown on the Profile tab for the signed-in Student, and when they tap another Student, such as a Classmate.
 * With `onEdit`, as on the signed-in Student's own profile, a pencil on the photo opens Edit profile.
 * `action`, such as a Message button, sits right under the name and Home Campus.
 */
export function StudentProfile({
  profile,
  homeCampusId,
  onEdit,
  action,
}: {
  profile: Profile;
  homeCampusId: string;
  onEdit?: () => void;
  action?: ReactNode;
}) {
  const theme = useTheme();
  const { state: campuses } = useCampuses(supabase);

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
            uri={profile.photoPath ? profilePhotoUrl(supabase, profile.photoPath) : null}
            size={112}
            accessibilityLabel={`Profile photo of ${profile.name}`}
          />
          {onEdit && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              hitSlop={8}
              onPress={onEdit}
              style={({ pressed }) => [
                styles.edit,
                { backgroundColor: theme.accent, borderColor: theme.background },
                pressed && styles.pressed,
              ]}>
              <SymbolView
                name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                size={15}
                weight="semibold"
                tintColor={theme.onAccent}
              />
            </Pressable>
          )}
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
        {action}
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
  // Sits on the photo's lower right edge, ringed in the background color so it reads as cut out of the circle.
  edit: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
  centered: {
    textAlign: 'center',
  },
});
