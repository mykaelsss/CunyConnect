'use client';

import { clearForward, forwardResources, peekForward } from '@cuny-connect/shared/chat-library';
import { startDirectMessage } from '@cuny-connect/shared/direct-messages';
import { errorMessage } from '@cuny-connect/shared/error-message';
import type { StudentSearchResult } from '@cuny-connect/shared/students';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useChatContext } from 'stream-chat-react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { StudentPicker } from '@/components/student-picker';
import { WithChat } from '@/lib/chat';
import { confirmAction } from '@/lib/confirm';
import { chatHref } from '@/lib/routes';
import { supabase } from '@/lib/supabase/browser';

export default function ForwardPage() {
  return (
    <PageColumn>
      <PageHeader title="Forward resources" fallbackHref="/chats" />
      <WithChat>
        <Forward />
      </WithChat>
    </PageColumn>
  );
}

function Forward() {
  const [pending] = useState(peekForward);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { client } = useChatContext();
  const router = useRouter();
  useEffect(() => clearForward, []);
  if (!pending?.resources.length) return <p>Pick Resources in a chat’s details first.</p>;
  const { resources, fromName } = pending;
  async function send(person: StudentSearchResult) {
    if (
      !(await confirmAction(
        'Send to ' + person.name + '?',
        resources.length + ' resource(s) in a Direct Message.',
        'Send',
      ))
    )
      return;
    setBusy(true);
    setError('');
    try {
      const cid = await startDirectMessage(supabase, person.id);
      const [type, id] = cid.split(':');
      await forwardResources(client.channel(type, id), fromName, resources);
      router.replace(chatHref(cid));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not forward resources.'));
      setBusy(false);
    }
  }
  return (
    <>
      <ul className="rounded-lg bg-muted p-3">
        {resources.map((r) => (
          <li key={r.key}>{r.title}</li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
      {busy && <p>Sending…</p>}
      <StudentPicker exclude={client.userID} disabled={busy} onPick={send} />
    </>
  );
}
