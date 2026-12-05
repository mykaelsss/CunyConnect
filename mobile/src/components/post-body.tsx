import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { EnrichedMarkdownText, type MarkdownStyle } from 'react-native-enriched-markdown';

import { useTheme } from '@/hooks/use-theme';
import { isWebLink, postMarkdown } from '@/lib/post-markdown';

/**
 * A Post's text with its formatting (#84): bold, italic, lists and links. Links open in an in-app browser sheet,
 * and only web links open at all. The default size matches a Post in the feed; translations use the smaller one.
 */
export function PostBody({ markdown, size = 'post' }: { markdown: string; size?: 'post' | 'translation' }) {
  const theme = useTheme();
  const markdownStyle = useMemo((): MarkdownStyle => {
    const text = size === 'post' ? { fontSize: 17, lineHeight: 25 } : { fontSize: 16, lineHeight: 22 };
    return {
      paragraph: { ...text, color: theme.text, marginTop: 0, marginBottom: 8 },
      list: { ...text, color: theme.text, marginTop: 0, marginBottom: 8, markerColor: theme.textSecondary, bulletColor: theme.textSecondary, itemSpacing: 2 },
      strong: { color: theme.text },
      em: { color: theme.text },
      link: { color: theme.accent, underline: true },
    };
  }, [size, theme]);

  return (
    <EnrichedMarkdownText
      markdown={postMarkdown(markdown)}
      markdownStyle={markdownStyle}
      flavor="commonmark"
      containerStyle={size === 'post' ? { marginTop: 7 } : undefined}
      onLinkPress={({ url }) => {
        if (isWebLink(url)) void WebBrowser.openBrowserAsync(url.trim());
      }}
    />
  );
}
