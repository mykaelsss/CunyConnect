'use client';

import { sendEmailBlast, type BlastResult } from '@cuny-connect/shared/club-tools';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { MailCheckIcon, SendIcon } from 'lucide-react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { PrimaryButton } from '@/components/buttons';
import { PageColumn, PageHeader } from '@/components/page-header';
import { TextAreaField, TextField } from '@/components/text-field';
import { supabase } from '@/lib/supabase/browser';

/** An Officer's Email blast: a subject and a message, sent to every Member of the Club. ?clubName=… names it. */
export default function EmailBlastPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const clubName = useSearchParams().get('clubName');
  const router = useRouter();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BlastResult | null>(null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await sendEmailBlast(supabase, clubId, subject, body));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send the email blast.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageColumn>
      <PageHeader title="Email blast" />
      {result ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-muted">
            <MailCheckIcon aria-hidden className="size-10 text-primary" />
          </span>
          <h2 className="text-xl font-semibold">
            Sent to {result.recipients === 1 ? '1 member' : `${result.recipients} members`}
          </h2>
          {result.unsent > 0 && <p className="text-muted-foreground">{result.unsent} couldn’t be emailed right now.</p>}
          <PrimaryButton className="max-w-80" onClick={() => router.back()}>
            Done
          </PrimaryButton>
        </div>
      ) : (
        <form onSubmit={send} className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-1 text-center">
            <span className="mb-1 flex size-16 items-center justify-center rounded-full bg-muted">
              <SendIcon aria-hidden className="size-7 text-primary" />
            </span>
            <p className="font-semibold">To every member of {clubName ?? 'this club'}</p>
            <p className="text-sm text-muted-foreground">
              Members get it at their CUNY email, so they hear about it even if they’re not on the app.
            </p>
          </div>
          <TextField
            label="Subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="General meeting this Thursday"
            maxLength={200}
          />
          <TextAreaField
            label="Message"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={10000}
            rows={8}
            placeholder="Hi everyone…"
          />
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <PrimaryButton type="submit" busy={busy} disabled={!subject.trim() || !body.trim()}>
            Send to all members
          </PrimaryButton>
        </form>
      )}
    </PageColumn>
  );
}
