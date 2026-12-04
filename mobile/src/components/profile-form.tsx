import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCampuses } from '@/lib/campuses';
import { errorMessage } from '@/lib/error-message';
import {
  profilePhotoUrl,
  removeProfilePhoto,
  saveProfile,
  studentTypes,
  uploadProfilePhoto,
  type PickedPhoto,
  type Profile,
  type Student,
  type StudentType,
} from '@/lib/students';

const BIO_MAX_LENGTH = 500;
/** The longest name or major the database accepts. */
const SHORT_TEXT_MAX_LENGTH = 80;

/**
 * The profile fields, used both to set up a profile after the first sign-in and to edit it later.
 * Name, major and class year are required; the photo, bio, Student Type and transferred-from Campus are optional.
 */
export function ProfileForm({
  student,
  submitLabel,
  onSaved,
}: {
  student: Student;
  submitLabel: string;
  onSaved: () => void | Promise<void>;
}) {
  const theme = useTheme();
  const initial = student.profile;
  const [name, setName] = useState(initial?.name ?? '');
  const [major, setMajor] = useState(initial?.major ?? '');
  const [classYear, setClassYear] = useState(initial ? String(initial.classYear) : '');
  const [bio, setBio] = useState(initial?.bio ?? '');
  const [studentType, setStudentType] = useState<StudentType | null>(initial?.studentType ?? null);
  const [transferredFromCampusId, setTransferredFromCampusId] = useState<string | null>(
    initial?.transferredFromCampusId ?? null,
  );
  const [pickedPhoto, setPickedPhoto] = useState<PickedPhoto | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const photoUri = pickedPhoto?.uri ?? (initial?.photoPath ? profilePhotoUrl(initial.photoPath) : null);

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    const asset = result.assets?.[0];
    if (!result.canceled && asset) {
      setPickedPhoto({ uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' });
    }
  }

  async function save() {
    const problem = validate({ name, major, classYear, bio });
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const oldPhotoPath = initial?.photoPath ?? null;
      const photoPath = pickedPhoto
        ? await uploadProfilePhoto(student.id, pickedPhoto)
        : oldPhotoPath;
      const profile: Profile = {
        name,
        major,
        classYear: Number(classYear),
        bio,
        photoPath,
        studentType,
        transferredFromCampusId,
      };
      await saveProfile(student.id, profile);
      if (oldPhotoPath && photoPath !== oldPhotoPath) {
        void removeProfilePhoto(oldPhotoPath);
      }
      await onSaved();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not save your profile.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photoUri ? 'Change profile photo' : 'Add a profile photo'}
          onPress={pickPhoto}
          style={styles.photoButton}>
          {photoUri ? (
            <Image source={photoUri} style={styles.photo} contentFit="cover" />
          ) : (
            <View style={[styles.photo, { backgroundColor: theme.backgroundElement }]} />
          )}
          <ThemedText themeColor="accent" type="smallBold">
            {photoUri ? 'Change photo' : 'Add a photo'}
          </ThemedText>
        </Pressable>

        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          autoComplete="name"
          textContentType="name"
          maxLength={SHORT_TEXT_MAX_LENGTH}
          placeholder="What Classmates should call you"
        />
        <TextField
          label="Major"
          value={major}
          onChangeText={setMajor}
          maxLength={SHORT_TEXT_MAX_LENGTH}
          placeholder="Psychology, Nursing, Undeclared..."
        />
        <TextField
          label="Class year"
          value={classYear}
          onChangeText={(text) => setClassYear(text.replace(/\D/g, ''))}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="The year you expect to graduate, like 2028"
        />
        <TextField
          label="Bio"
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={BIO_MAX_LENGTH}
          placeholder="A line or two about you (optional)"
          hint={`${bio.length}/${BIO_MAX_LENGTH}`}
        />

        <View style={styles.group}>
          <ThemedText type="smallBold">Student Type (optional)</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Helps you find Students in the same situation.
          </ThemedText>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {studentTypes.map((type) => (
              <ChoiceChip
                key={type.value}
                label={type.label}
                selected={studentType === type.value}
                onPress={() => setStudentType(studentType === type.value ? null : type.value)}
              />
            ))}
          </View>
        </View>

        {studentType === 'transfer' && (
          <TransferredFromPicker
            homeCampusId={student.homeCampusId}
            selected={transferredFromCampusId}
            onSelect={setTransferredFromCampusId}
          />
        )}

        {error && (
          <ThemedText themeColor="danger" accessibilityRole="alert">
            {error}
          </ThemedText>
        )}

        <Button label={submitLabel} onPress={save} busy={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TransferredFromPicker({
  homeCampusId,
  selected,
  onSelect,
}: {
  homeCampusId: string;
  selected: string | null;
  onSelect: (campusId: string | null) => void;
}) {
  const { state } = useCampuses();
  return (
    <View style={styles.group}>
      <ThemedText type="smallBold">Transferred from (optional)</ThemedText>
      {state.status === 'error' && (
        <ThemedText type="small" themeColor="danger">
          Could not load Campuses.
        </ThemedText>
      )}
      {state.status === 'loaded' && (
        <View accessibilityRole="radiogroup" style={styles.chips}>
          {state.campuses
            .filter((campus) => campus.id !== homeCampusId)
            .map((campus) => (
              <ChoiceChip
                key={campus.id}
                label={campus.name}
                selected={selected === campus.id}
                onPress={() => onSelect(selected === campus.id ? null : campus.id)}
              />
            ))}
        </View>
      )}
    </View>
  );
}

/** Mirrors the checks on the students table, so a Student sees what to fix before saving. */
function validate(fields: { name: string; major: string; classYear: string; bio: string }) {
  if (!fields.name.trim()) {
    return 'Add your name.';
  }
  if (!fields.major.trim()) {
    return 'Add your major, or "Undeclared".';
  }
  const year = Number(fields.classYear);
  if (!/^\d{4}$/.test(fields.classYear) || year < 2000 || year > 2100) {
    return 'Add your class year as four digits, like 2028.';
  }
  if (fields.bio.length > BIO_MAX_LENGTH) {
    return `Keep your bio to ${BIO_MAX_LENGTH} characters.`;
  }
  return null;
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.four,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  photoButton: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  photo: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  group: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
