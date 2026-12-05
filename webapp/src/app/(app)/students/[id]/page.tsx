'use client';

import { getStudent } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useParams } from 'next/navigation';

import { InCommon } from '@/components/in-common';
import { MessageStudentButton } from '@/components/message-student-button';
import { PageColumn, PageHeader } from '@/components/page-header';
import { PageSpinner } from '@/components/page-spinner';
import { StudentProfile } from '@/components/student-profile';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase/browser';

/** Another Student's profile, opened by clicking them, such as in a Section's list of Classmates. */
export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { state, reload } = useAsyncData(() => getStudent(supabase, id), [id], 'Could not load this profile.');
  const name = state.status === 'loaded' ? state.data.profile?.name : undefined;

  return (
    <PageColumn>
      <PageHeader title={name ?? 'Profile'} />
      {state.status === 'loading' && <PageSpinner />}
      {state.status === 'error' && (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-destructive">
            {state.message}
          </p>
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      )}
      {state.status === 'loaded' &&
        (state.data.profile ? (
          <>
            <StudentProfile
              profile={state.data.profile}
              homeCampusId={state.data.homeCampusId}
              action={<MessageStudentButton student={state.data} />}
            />
            <InCommon studentId={state.data.id} />
          </>
        ) : (
          <p className="text-muted-foreground">This Student has not set up their profile yet.</p>
        ))}
    </PageColumn>
  );
}
