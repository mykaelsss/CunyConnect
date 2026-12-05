'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import { hostEvent } from '@cuny-connect/shared/events';
import type { PickedPhoto } from '@cuny-connect/shared/students';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { PhotoField } from '@/components/photo-field';
import { TextAreaField, TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

export default function HostEventPage() {
  const router = useRouter();
  const params = useSearchParams();
  const student = useSignedInStudent();
  const [poster, setPoster] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!student || busy) return;
    const form = new FormData(e.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const startsAt = new Date(field('startsAt'));
    if (!(startsAt > new Date())) {
      setError('Choose a future date and time.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const id = await hostEvent(supabase, student, {
        title: field('title'),
        location: field('location'),
        description: field('description'),
        address: field('address'),
        hostLabel: field('host'),
        scope: field('scope') === 'cuny' ? 'cuny' : 'campus',
        startsAt,
        poster,
        clubId: params.get('clubId'),
      });
      router.replace('/event/' + id);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not create event.'));
      setBusy(false);
    }
  }
  return (
    <PageColumn>
      <PageHeader title="Host an event" fallbackHref="/events" />
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="space-y-4">
          <PhotoField label="Poster" square photo={poster} onChange={setPoster} onBusy={setBusy} />
          <TextField label="Title" name="title" required maxLength={120} />
          <TextField label="Where" name="location" required maxLength={160} />
          <TextField label="Address for directions (optional)" name="address" maxLength={200} />
          <TextField
            label="Hosted by (optional)"
            name="host"
            defaultValue={params.get('clubName') ?? ''}
            maxLength={80}
          />
          <TextField label="Starts at" name="startsAt" type="datetime-local" required />
          <label>
            Audience{' '}
            <select name="scope">
              <option value="campus">My Campus</option>
              <option value="cuny">All CUNY Students</option>
            </select>
          </label>
          <TextAreaField label="Details (optional)" name="description" maxLength={2000} />
          {error && <p role="alert">{error}</p>}
          <Button type="submit">Create event</Button>
        </fieldset>
      </form>
    </PageColumn>
  );
}
