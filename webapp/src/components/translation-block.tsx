import type { Translation } from '@cuny-connect/shared/translate';

import { PostBody } from '@/components/post-body';
import { cn } from '@/lib/utils';

/** A translation shown under the original text (#17): a thin line, a "Translated" label, then the translation. */
export function TranslationBlock({
  translation,
  markdown = false,
  outgoing = false,
}: {
  translation: Translation;
  /** True for a Post's translation, which keeps the Post's Markdown formatting (#84). */
  markdown?: boolean;
  /** True under the Student's own chat message, which sits on accent blue. */
  outgoing?: boolean;
}) {
  const label = cn('text-sm', outgoing ? 'text-primary-foreground' : 'text-muted-foreground');
  return (
    <div
      aria-live="polite"
      className={cn('mt-1.5 flex flex-col gap-0.5 border-t pt-1.5', outgoing && 'border-primary-foreground/60')}>
      {translation.status === 'loading' && <p className={label}>Translating…</p>}
      {translation.status === 'same' && <p className={label}>Already in your language.</p>}
      {translation.status === 'error' && (
        <p className={cn('text-sm', outgoing ? 'text-primary-foreground' : 'text-destructive')}>
          {translation.message}
        </p>
      )}
      {translation.status === 'done' && (
        <>
          <p className={label}>Translated</p>
          {markdown ? (
            <PostBody markdown={translation.text} size="translation" />
          ) : (
            <p className="text-base leading-[22px] whitespace-pre-wrap">{translation.text}</p>
          )}
        </>
      )}
    </div>
  );
}
