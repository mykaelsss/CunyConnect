'use client';

import { ProfileForm } from '@/components/profile-form';
import { useSession, useSignedInStudent } from '@/lib/session';

/** Right after their first sign-in, a new Student sets up their profile before entering the app. */
export default function ProfileSetup() {
  const student = useSignedInStudent();
  const { reloadStudent } = useSession();
  if (!student) {
    return null;
  }

  return (
    <main className="mx-auto w-full max-w-200 px-4 pt-6 sm:pt-12">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-[32px] leading-11 font-semibold">Set up your profile</h1>
        <p className="text-muted-foreground">Classmates see this when they find you in a Section or a chat.</p>
      </div>
      {/* Once saved, the Student has a profile and the page gate takes them into the app. */}
      <ProfileForm student={student} submitLabel="Finish" onSaved={reloadStudent} />
    </main>
  );
}
