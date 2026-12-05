'use client';

import { useRouter } from 'next/navigation';

import { PageColumn, PageHeader } from '@/components/page-header';
import { PageSpinner } from '@/components/page-spinner';
import { ProfileForm } from '@/components/profile-form';
import { useSession, useSignedInStudent } from '@/lib/session';

/** Opened from My profile, so a Student can keep their profile up to date. */
export default function EditProfilePage() {
  const student = useSignedInStudent();
  const { reloadStudent } = useSession();
  const router = useRouter();
  return (
    <PageColumn>
      <PageHeader title="Edit profile" fallbackHref="/profile" />
      {student ? (
        <ProfileForm
          student={student}
          submitLabel="Save"
          onSaved={async () => {
            await reloadStudent();
            router.push('/profile');
          }}
        />
      ) : (
        <PageSpinner />
      )}
    </PageColumn>
  );
}
