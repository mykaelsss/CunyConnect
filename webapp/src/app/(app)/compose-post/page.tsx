'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import { publishPost } from '@cuny-connect/shared/feed';
import { isWebLink, postPlainText } from '@cuny-connect/shared/post-markdown';
import type { PickedPhoto } from '@cuny-connect/shared/students';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { PageColumn } from '@/components/page-header';
import { PhotoField } from '@/components/photo-field';
import { PostBody } from '@/components/post-body';
import { Button } from '@/components/ui/button';
import { confirmDestructive } from '@/lib/confirm';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

export default function Composer() {
  const student = useSignedInStudent();
  const router = useRouter();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function insert(format: (selection: string) => string) {
    const el = editor.current;
    if (!el) return;
    const value = format(body.slice(el.selectionStart, el.selectionEnd));
    const end = el.selectionStart + value.length;
    setBody(body.slice(0, el.selectionStart) + value + body.slice(el.selectionEnd));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(end, end);
    });
  }
  function leave() {
    if (window.history.length > 1) router.back();
    else router.replace('/');
  }
  async function post() {
    if (!student || busy || !postPlainText(body)) return;
    setBusy(true);
    try {
      await publishPost(supabase, student, body, photo);
      leave();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not publish Post.'));
      setBusy(false);
    }
  }
  return (
    <PageColumn>
      <title>New post · CUNY Connect</title>
      <h1 className="font-heading text-2xl">New post</h1>
      <strong>{student?.profile?.name}</strong>
      <p>Everyone on your Home Campus</p>
      <fieldset disabled={busy} className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {['Bold', 'Italic', 'Bulleted list', 'Numbered list'].map((label, i) => (
            <Button
              variant="outline"
              key={label}
              onClick={() =>
                insert((text) =>
                  i < 2
                    ? (i ? '*' : '**') + (text || 'text') + (i ? '*' : '**')
                    : text
                        .split('\n')
                        .map((line, n) => (i === 2 ? '- ' : n + 1 + '. ') + line)
                        .join('\n'),
                )
              }
            >
              {label}
            </Button>
          ))}
          <Button variant="outline" onClick={() => setUrl('')}>
            Link
          </Button>
        </div>
        {url !== null && (
          <label>
            Web address <input value={url} onChange={(e) => setUrl(e.target.value)} />
            <Button
              onClick={() => {
                const address = /^\w+:/.test(url) ? url : 'https://' + url.trim();
                if (!isWebLink(address)) {
                  setError('Enter a valid web address.');
                  return;
                }
                insert((text) => '[' + (text || url) + '](' + address + ')');
                setUrl(null);
                setError('');
              }}
            >
              Insert link
            </Button>
          </label>
        )}
        <textarea
          ref={editor}
          className="min-h-36 w-full rounded-xl border p-4"
          aria-label="Post text"
          placeholder="Share something with your campus"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        {body && (
          <details>
            <summary>Preview</summary>
            <PostBody markdown={body} />
          </details>
        )}
        <PhotoField label="Photo" photo={photo} onChange={setPhoto} onBusy={setBusy} />
        {error && <p role="alert">{error}</p>}
        <div className="flex gap-2">
          <Button disabled={!postPlainText(body)} onClick={post}>
            Post
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              if (
                (!body && !photo) ||
                (await confirmDestructive('Discard this Post?', 'Your text and photo will be lost.', 'Discard'))
              )
                leave();
            }}
          >
            Cancel
          </Button>
        </div>
      </fieldset>
    </PageColumn>
  );
}
