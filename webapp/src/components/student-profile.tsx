'use client';

import { profilePhotoUrl, studentTypeLabel, type Profile } from '@cuny-connect/shared/students';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { PencilIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ProfilePhoto } from '@/components/profile-photo';
import { supabase } from '@/lib/supabase/browser';

/**
 * A Student's profile as anyone sees it: photo, name, major and class year, Home Campus, bio and Student Type.
 * With `editHref`, as on the signed-in Student's own profile, a pencil on the photo opens Edit profile.
 * `action`, such as a Message button, sits right under the name and Home Campus.
 */
export function StudentProfile({
  profile,
  homeCampusId,
  editHref,
  action,
}: {
  profile: Profile;
  homeCampusId: string;
  editHref?: string;
  action?: ReactNode;
}) {
  const { state: campuses } = useCampuses(supabase);
  const campusName = (id: string | null) =>
    campuses.status === 'loaded' ? campuses.campuses.find((campus) => campus.id === id)?.name : undefined;
  const homeCampus = campusName(homeCampusId);
  const transferredFrom = campusName(profile.transferredFromCampusId);
  const studentType = profile.studentType && studentTypeLabel(profile.studentType);

  return (
    <>
      <div className="flex flex-col items-center gap-1 text-center">
        <div className="relative mb-2">
          <ProfilePhoto
            uri={profile.photoPath ? profilePhotoUrl(supabase, profile.photoPath) : null}
            size={112}
            alt={`Profile photo of ${profile.name}`}
          />
          {editHref && (
            <Link
              href={editHref}
              aria-label="Edit profile"
              className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground hover:opacity-90">
              <PencilIcon className="size-3.5" />
            </Link>
          )}
        </div>
        <h2 className="text-2xl font-bold">{profile.name}</h2>
        <p className="text-muted-foreground">
          {profile.major} · Class of {profile.classYear}
        </p>
        {homeCampus && <p className="text-sm font-semibold text-muted-foreground">{homeCampus}</p>}
        {action}
      </div>
      {profile.bio !== '' && <p className="whitespace-pre-wrap">{profile.bio}</p>}
      {studentType && (
        <p className="text-muted-foreground">
          {transferredFrom ? `${studentType} Student from ${transferredFrom}` : `${studentType} Student`}
        </p>
      )}
    </>
  );
}
