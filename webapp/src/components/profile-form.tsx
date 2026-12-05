'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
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
} from '@cuny-connect/shared/students';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { useEffect, useState } from 'react';

import { PrimaryButton } from '@/components/buttons';
import { ChoiceChip } from '@/components/choice-chip';
import { ProfilePhoto } from '@/components/profile-photo';
import { TextAreaField, TextField } from '@/components/text-field';
import { pickImageFile, preparePhoto } from '@/lib/pick-photo';
import { supabase } from '@/lib/supabase/browser';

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

  // Let go of the picked photo's memory once another is picked or the form closes.
  useEffect(() => {
    if (!pickedPhoto) return;
    return () => URL.revokeObjectURL(pickedPhoto.uri);
  }, [pickedPhoto]);

  const photoUri = pickedPhoto?.uri ?? (initial?.photoPath ? profilePhotoUrl(supabase, initial.photoPath) : null);

  async function pickPhoto() {
    const file = await pickImageFile();
    if (!file) {
      return;
    }
    try {
      setPickedPhoto(await preparePhoto(file, { square: true, maxSize: 1024 }));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not use that photo.'));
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
      const photoPath = pickedPhoto ? await uploadProfilePhoto(supabase, student.id, pickedPhoto) : oldPhotoPath;
      const profile: Profile = {
        name,
        major,
        classYear: Number(classYear),
        bio,
        photoPath,
        studentType,
        transferredFromCampusId,
      };
      await saveProfile(supabase, student.id, profile);
      if (oldPhotoPath && photoPath !== oldPhotoPath) {
        void removeProfilePhoto(supabase, oldPhotoPath);
      }
      await onSaved();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not save your profile.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-6 py-4 pb-16"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}>
      <button
        type="button"
        onClick={pickPhoto}
        aria-label={photoUri ? 'Change profile photo' : 'Add a profile photo'}
        className="flex flex-col items-center gap-2 self-center rounded-xl p-1">
        <ProfilePhoto uri={photoUri} size={112} />
        <span className="text-sm font-bold text-primary">{photoUri ? 'Change photo' : 'Add a photo'}</span>
      </button>

      <TextField
        label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        autoComplete="name"
        maxLength={SHORT_TEXT_MAX_LENGTH}
        placeholder="What Classmates should call you"
      />
      <TextField
        label="Major"
        value={major}
        onChange={(event) => setMajor(event.target.value)}
        maxLength={SHORT_TEXT_MAX_LENGTH}
        placeholder="Psychology, Nursing, Undeclared..."
      />
      <TextField
        label="Class year"
        value={classYear}
        onChange={(event) => setClassYear(event.target.value.replace(/\D/g, ''))}
        inputMode="numeric"
        maxLength={4}
        placeholder="The year you expect to graduate, like 2028"
      />
      <TextAreaField
        label="Bio"
        value={bio}
        onChange={(event) => setBio(event.target.value)}
        maxLength={BIO_MAX_LENGTH}
        placeholder="A line or two about you (optional)"
        hint={`${bio.length}/${BIO_MAX_LENGTH}`}
      />

      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold">Student Type (optional)</p>
        <p className="text-sm text-muted-foreground">Helps you find Students in the same situation.</p>
        <div role="radiogroup" aria-label="Student Type" className="flex flex-wrap gap-2">
          {studentTypes.map((type) => (
            <ChoiceChip
              key={type.value}
              label={type.label}
              selected={studentType === type.value}
              onSelect={() => setStudentType(studentType === type.value ? null : type.value)}
            />
          ))}
        </div>
      </div>

      {studentType === 'transfer' && (
        <TransferredFromPicker
          homeCampusId={student.homeCampusId}
          selected={transferredFromCampusId}
          onSelect={setTransferredFromCampusId}
        />
      )}

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}

      <PrimaryButton type="submit" busy={saving}>
        {submitLabel}
      </PrimaryButton>
    </form>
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
  const { state } = useCampuses(supabase);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold">Transferred from (optional)</p>
      {state.status === 'error' && <p className="text-sm text-destructive">Could not load Campuses.</p>}
      {state.status === 'loaded' && (
        <div role="radiogroup" aria-label="Transferred from" className="flex flex-wrap gap-2">
          {state.campuses
            .filter((campus) => campus.id !== homeCampusId)
            .map((campus) => (
              <ChoiceChip
                key={campus.id}
                label={campus.name}
                selected={selected === campus.id}
                onSelect={() => onSelect(selected === campus.id ? null : campus.id)}
              />
            ))}
        </div>
      )}
    </div>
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
