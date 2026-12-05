import { isWebLink, postMarkdown } from '@cuny-connect/shared/post-markdown';
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { EnrichedMarkdownText, type MarkdownStyle, type Md4cFlags } from 'react-native-enriched-markdown';

import { useTheme } from '@/hooks/use-theme';

/** Sizes shared with plain text: a Post in the feed, and a translation under it. */
const SIZES = { post: { fontSize: 17, lineHeight: 25 }, translation: { fontSize: 16, lineHeight: 22 } };

/**
 * Line breaks and blank lines show as typed, the way Posts always have; "$5 and $10" stays text, not math.
 */
const FLAGS: Md4cFlags = { hardSoftBreaks: true, preserveBlankLines: true, latexMath: false };

/**
 * A Post's text with its formatting (#84): bold, italic, lists and links. Links open in an in-app browser sheet,
 * and only web links open at all. The default size matches a Post in the feed; translations use the smaller one.
 */
export function PostBody({ markdown, size = 'post' }: { markdown: string; size?: 'post' | 'translation' }) {
  const theme = useTheme();
  const markdownStyle = useMemo((): MarkdownStyle => {
    const text = SIZES[size];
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
      md4cFlags={FLAGS}
      containerStyle={size === 'post' ? styles.post : undefined}
      onLinkPress={({ url }) => {
        if (isWebLink(url)) void WebBrowser.openBrowserAsync(url.trim());
      }}
    />
  );
}

const styles = StyleSheet.create({
  // Same spacing as a plain Post's text in the feed.
  post: { marginTop: 7 },
});
