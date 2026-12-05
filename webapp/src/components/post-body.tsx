import { isWebLink, postMarkdown } from '@cuny-connect/shared/post-markdown';
import Markdown, { type Components } from 'react-markdown';
import remarkBreaks from 'remark-breaks';

import { cn } from '@/lib/utils';

/** What a Post may use (see postMarkdown): bold, italic, lists and links. Anything else shows as its text. */
const ALLOWED = ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a'];

const COMPONENTS: Components = {
  // Only web links open, in a new tab; any other link shows as its text.
  a: ({ href, children }) =>
    href && isWebLink(href) ? (
      <a href={href.trim()} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
};

/**
 * A Post's text with its formatting (#84): bold, italic, lists and links, with line breaks shown as typed.
 * The default size matches a Post in the feed; translations use the smaller one.
 */
export function PostBody({ markdown, size = 'post' }: { markdown: string; size?: 'post' | 'translation' }) {
  return (
    <div
      className={cn(
        'break-words [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-2 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-6',
        '[&_li]:mb-0.5 [&_li]:marker:text-muted-foreground',
        size === 'post' ? 'mt-1.5 text-[17px] leading-[25px]' : 'text-base leading-[22px]',
      )}>
      <Markdown
        remarkPlugins={[remarkBreaks]}
        allowedElements={ALLOWED}
        unwrapDisallowed
        components={COMPONENTS}>
        {keepBlankLines(postMarkdown(markdown))}
      </Markdown>
    </div>
  );
}

/** Markdown folds several blank lines into one paragraph break; Posts keep the extra ones, as on mobile. */
function keepBlankLines(markdown: string) {
  return markdown.replace(/\n{3,}/g, (run) => `\n\n${'&nbsp;\n\n'.repeat(run.length - 2)}`);
}
