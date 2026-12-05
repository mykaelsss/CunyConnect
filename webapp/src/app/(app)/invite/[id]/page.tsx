'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import { inviteClassmate, loadInviteCandidates, type InviteCandidate } from '@cuny-connect/shared/events';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { ProfilePhoto } from '@/components/profile-photo';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase/browser';

export default function InvitePage() {
  const { id } = useParams<{ id: string }>();
  const { state, reload } = useAsyncData(
    () => loadInviteCandidates(supabase, id),
    [id],
    'Could not load your mutuals.',
  );
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function invite(person: InviteCandidate) {
    setSending(person.id);
    setError(null);
    try {
      await inviteClassmate(supabase, id, person.id);
      setSent((previous) => new Set(previous).add(person.id));
    } catch (cause) {
      setError(errorMessage(cause, `Could not invite ${person.name}.`));
    } finally {
      setSending(null);
    }
  }

  return (
    <PageColumn>
      <PageHeader title="Invite mutuals" fallbackHref={'/event/' + id} />
      <p>Your mutuals are Students in your Sections. Each person can be invited once per event.</p>
      {state.status === 'loading' && <p>Loading Classmates…</p>}
      {state.status === 'error' && (
        <p role="alert">
          {state.message} <Button onClick={reload}>Try again</Button>
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {state.status === 'loaded' && !state.data.length && <p>No mutuals yet. Add your Sections to find Classmates.</p>}
      {state.status === 'loaded' &&
        state.data.map((person) => {
          const label = person.going ? 'Going' : person.invited || sent.has(person.id) ? 'Invited' : 'Invite';
          return (
            <div className="flex items-center gap-3" key={person.id}>
              <ProfilePhoto uri={person.photo_path ? profilePhotoUrl(supabase, person.photo_path) : null} size={44} />
              <span className="flex-1">{person.name}</span>
              <Button
                disabled={sending !== null || label !== 'Invite'}
                onClick={() => invite(person)}
                aria-label={label + ' ' + person.name}
              >
                {sending === person.id ? 'Sending…' : label}
              </Button>
            </div>
          );
        })}
    </PageColumn>
  );
}
