'use client';

import { signOut } from '@cuny-connect/shared/auth';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { PageSpinner } from '@/components/page-spinner';
import { Button } from '@/components/ui/button';
import { stageHome, stageOf, useSession, type Stage } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

/**
 * Shows its pages only to a Student at one of `stages`, and moves anyone else to where their stage starts.
 * When a Student's stage changes (they verify a code, sign in, save a password, finish their profile or sign out)
 * this takes them on, the way the mobile app's protected stack does.
 */
export function StageGate({ stages, children }: { stages: Stage[]; children: ReactNode }) {
  const { state } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const stage = stageOf(state);
  const allowed = stage !== null && stages.includes(stage);

  useEffect(() => {
    if (stage === null || allowed) {
      return;
    }
    if (stage === 'signedOut') {
      // Come back here after signing in.
      const next = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + window.location.search)}`;
      router.replace(stageHome.signedOut + next);
    } else if (stage === 'inApp') {
      router.replace(safeNext(searchParams.get('next')) ?? stageHome.inApp);
    } else {
      // Keep the page to return to while the Student chooses a password or sets up their profile.
      const next = searchParams.get('next');
      router.replace(stageHome[stage] + (next ? `?next=${encodeURIComponent(next)}` : ''));
    }
  }, [stage, allowed, pathname, router, searchParams]);

  if (state.status === 'error') {
    return <SessionError message={state.message} />;
  }
  if (!allowed) {
    return <PageSpinner />;
  }
  return children;
}

/** Only follow `next` to a page on this site, never to another one. */
function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

/** Shown when a Student is signed in but their Student record could not be loaded. */
function SessionError({ message }: { message: string }) {
  const { reloadStudent } = useSession();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="font-heading text-3xl font-semibold">Could not load your profile</h1>
      <p className="text-muted-foreground">{message}</p>
      <Button size="xl" onClick={() => void reloadStudent()}>
        Try again
      </Button>
      <Button size="xl" variant="ghost" onClick={() => void signOut(supabase)}>
        Sign out
      </Button>
    </main>
  );
}
