'use client';

import { startDirectMessage } from '@cuny-connect/shared/direct-messages';
import { errorMessage } from '@cuny-connect/shared/error-message';
import type { Student } from '@cuny-connect/shared/students';
import { MessageCircleIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Spinner } from '@/components/ui/spinner';
import { chatHref } from '@/lib/routes';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

/**
 * A small accent-tinted pill under another Student's name that starts (or reopens) a Direct Message.
 * Only shown for another Student on your Home Campus; the server function refuses anyone else anyway.
 */
export function MessageStudentButton({ student }: { student: Student }) {
  const me = useSignedInStudent();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!me || me.id === student.id || me.homeCampusId !== student.homeCampusId) {
    return null;
  }
  const firstName = student.profile?.name.split(' ')[0] ?? '';
  const label = firstName ? `Message ${firstName}` : 'Message';

  async function open() {
    setBusy(true);
    setError(null);
    try {
      router.push(chatHref(await startDirectMessage(supabase, student.id)));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not open a Direct Message.'));
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={open}
        disabled={busy}
        aria-busy={busy || undefined}
        className="flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/12 px-4 py-1.5 text-sm font-semibold text-primary hover:bg-primary/20">
        {busy ? <Spinner className="size-4" /> : <MessageCircleIcon aria-hidden className="size-4" />}
        {label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
