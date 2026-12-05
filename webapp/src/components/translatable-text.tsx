'use client';

import { shouldAutoTranslate } from '@cuny-connect/shared/language-guess';
import type { TranslationTarget } from '@cuny-connect/shared/translate';
import Link from 'next/link';

import { PostBody } from '@/components/post-body';
import { TranslationBlock } from '@/components/translation-block';
import { hideTranslation, showTranslation, useReaderLanguage, useTranslation } from '@/lib/translate';
import { cn } from '@/lib/utils';

/**
 * The text of a Post or comment (#17). If it doesn't look like it's in the reader's language, its translation
 * appears underneath on its own, with a small "Hide translation" link. Text that already looks like the
 * reader's language shows no link at all, so same-language posts aren't cluttered with a "Translate" prompt.
 */
export function TranslatableText({
  text,
  target,
  canTranslate = true,
  markdown = false,
  className,
  href,
}: {
  text: string;
  target: TranslationTarget;
  /** False on the Student's own Post or comment: they wrote it, so they can read it. */
  canTranslate?: boolean;
  /** True for a Post's body, which is Markdown (#84) and shows with its formatting; comments stay plain. */
  markdown?: boolean;
  className?: string;
  /** Where clicking the text goes, such as the Post's own page from the feed. */
  href?: string;
}) {
  const reader = useReaderLanguage();
  const auto = canTranslate && shouldAutoTranslate(text, reader);
  const { translation, shown } = useTranslation(canTranslate ? target : null, text, auto);

  const body = markdown ? (
    <PostBody markdown={text} />
  ) : (
    <p className={cn('whitespace-pre-wrap break-words', className)}>{text}</p>
  );

  return (
    <div>
      {href ? (
        // A link around the text, but the Post's own links still open on their own.
        <div className="relative">
          <Link href={href} aria-label="Open the Post and its discussion" className="absolute inset-0" />
          <div className="pointer-events-none relative [&_a]:pointer-events-auto">{body}</div>
        </div>
      ) : (
        body
      )}
      {translation && <TranslationBlock translation={translation} markdown={markdown} />}
      {canTranslate && (auto || shown) && (
        <button
          type="button"
          onClick={() => (shown ? hideTranslation(target, text) : showTranslation(target, text))}
          className="mt-0.5 mb-1 text-sm text-primary hover:underline">
          {shown ? 'Hide translation' : 'Translate'}
        </button>
      )}
    </div>
  );
}
