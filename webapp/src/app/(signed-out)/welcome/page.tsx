'use client';

import { DEFAULT_CAMPUS_COLORS } from '@cuny-connect/shared/campus-colors';
import type { Campus } from '@cuny-connect/shared/campuses';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { CheckIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useAuthHref } from '@/lib/auth-links';
import { supabase } from '@/lib/supabase/browser';
import { canSignInAsTestStudent, signInAsTestStudent } from '@/lib/test-sign-in';
import { cn } from '@/lib/utils';

/** The first page of the app: a Student picks their Home Campus before signing up. */
export default function CampusPicker() {
  const router = useRouter();
  const authHref = useAuthHref();
  const { state, reload } = useCampuses(supabase);
  const [selected, setSelected] = useState<Campus | null>(null);
  const [signingInAsTest, setSigningInAsTest] = useState(false);
  const [testSignInError, setTestSignInError] = useState<string | null>(null);

  async function onSignInAsTest() {
    setTestSignInError(null);
    setSigningInAsTest(true);
    try {
      await signInAsTestStudent();
    } catch (cause) {
      setTestSignInError(errorMessage(cause, 'Could not sign in as the test Student.'));
      setSigningInAsTest(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[600px] px-4 pb-4">
      <div className="flex flex-col gap-2 pt-8 pb-6 sm:pt-16">
        <h1 className="font-heading text-[42px] leading-[50px] font-semibold tracking-[-0.02em]">
          Pick your
          <br />
          campus.
        </h1>
        <p className="text-base text-muted-foreground">Your Sections, feed, and classmates all live here.</p>
        <Button asChild size="xl" variant="ghost" className="self-start px-0 text-primary hover:bg-transparent hover:underline">
          <Link href={authHref('/sign-in', { campus: selected?.id })}>Already have an account? Sign in</Link>
        </Button>
      </div>

      {state.status === 'loading' ? (
        <div className="flex justify-center py-8">
          <Spinner className="size-5 text-muted-foreground" />
        </div>
      ) : state.status === 'error' ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <p className="text-destructive">Could not load campuses.</p>
          <p className="text-sm text-muted-foreground">{state.message}</p>
          <Button variant="link" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : (
        <div role="radiogroup" aria-label="Campus" className="flex flex-col gap-2">
          {state.campuses.map((campus) => (
            <CampusRow
              key={campus.id}
              campus={campus}
              selected={campus.id === selected?.id}
              onSelect={() => setSelected(campus)}
            />
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-col gap-1">
        <PrimaryButton
          campusColors={selected?.colors ?? DEFAULT_CAMPUS_COLORS}
          disabled={!selected}
          onClick={() => selected && router.push(authHref('/sign-up', { campus: selected.id }))}>
          {selected ? `Continue with ${selected.name}` : 'Continue'}
        </PrimaryButton>
        {canSignInAsTestStudent && (
          <>
            <SecondaryButton onClick={onSignInAsTest} busy={signingInAsTest}>
              Sign in as the test Student
            </SecondaryButton>
            {testSignInError && (
              <p role="alert" className="text-sm text-destructive">
                {testSignInError}
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function CampusRow({ campus, selected, onSelect }: { campus: Campus; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex items-center gap-4 rounded-xl border-l-[3px] py-4 pr-4 pl-3.5 text-left transition-colors',
        selected
          ? 'border-l-[#223D82] bg-[#EDF2FF] dark:border-l-campus-secondary dark:bg-[#1A2238]'
          : 'border-l-transparent bg-muted hover:bg-accent',
      )}>
      <span className="flex flex-1 flex-col gap-0.5">
        <span
          className={cn(
            'text-[17px] leading-6 font-medium',
            selected && 'font-semibold text-[#223D82] dark:text-campus-secondary',
          )}>
          {campus.name}
        </span>
        <span className="text-sm text-muted-foreground">{campus.shortCode}</span>
      </span>
      {selected && <CheckIcon className="size-4 text-[#223D82] dark:text-campus-secondary" strokeWidth={3} />}
    </button>
  );
}
