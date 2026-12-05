'use client';

import {
  CATCH_UP_MIN_UNREAD,
  catchUpFailed,
  requestCatchUp,
  type CatchUp,
  type UnreadBoundary,
} from '@cuny-connect/shared/catch-up';
import { SparklesIcon, XIcon } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { supabase } from '@/lib/supabase/browser';

type State =
  | { status: 'offered' }
  | { status: 'loading' }
  | { status: 'done'; catchUp: CatchUp }
  | { status: 'error'; message: string }
  | { status: 'dismissed' };

/**
 * Under the chat header (#63): offers a Catch-up when the Student opened the chat with many unread messages,
 * then shows it. Only this Student sees it, and it is gone when they leave the chat.
 */
export function CatchUpBar({ cid, boundary }: { cid: string; boundary: UnreadBoundary | null }) {
  const [state, setState] = useState<State>({ status: 'offered' });
  if (!boundary || boundary.unread < CATCH_UP_MIN_UNREAD || state.status === 'dismissed') return null;

  const load = () => {
    setState({ status: 'loading' });
    requestCatchUp(supabase, cid, boundary).then(
      (catchUp) => setState({ status: 'done', catchUp }),
      (error: unknown) =>
        setState({ status: 'error', message: error instanceof Error ? error.message : catchUpFailed }),
    );
  };
  const close = (
    <Button variant="ghost" size="icon-sm" aria-label="Close Catch-up" onClick={() => setState({ status: 'dismissed' })}>
      <XIcon />
    </Button>
  );
  const unread = boundary.unread > 99 ? '99+' : String(boundary.unread);

  return (
    <div aria-live="polite" className="mx-4 mt-2 flex flex-col gap-2 rounded-2xl border bg-muted px-4 py-2.5 text-sm">
      {state.status === 'offered' && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="flex flex-1 items-center gap-2 text-left hover:opacity-80"
            aria-label={`${unread} unread messages. Catch me up.`}>
            <SparklesIcon aria-hidden className="size-4 text-primary" />
            <span className="flex-1">{unread} unread messages</span>
            <span className="font-semibold text-primary">Catch me up</span>
          </button>
          {close}
        </div>
      )}
      {state.status === 'loading' && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Spinner className="text-primary" />
          Catching you up…
        </div>
      )}
      {state.status === 'error' && (
        <div className="flex items-center gap-2">
          <p className="flex-1 text-destructive">{state.message}</p>
          <Button variant="link" size="sm" onClick={load}>
            Try again
          </Button>
          {close}
        </div>
      )}
      {state.status === 'done' && (
        <>
          <div className="flex items-center gap-2">
            <SparklesIcon aria-hidden className="size-4 text-primary" />
            <div className="flex-1">
              <p className="font-semibold">Catch-up</p>
              <p className="text-muted-foreground">
                Only you can see this.
                {state.catchUp.truncated && ` It covers the newest ${state.catchUp.messageCount} unread messages.`}
              </p>
            </div>
            {close}
          </div>
          {/* Long Catch-ups scroll inside the card, so the chat stays on screen. */}
          <ul className="flex max-h-55 list-disc flex-col gap-1.5 overflow-y-auto pl-5">
            {state.catchUp.bullets.map((bullet, index) => (
              <li key={index}>{bullet}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
