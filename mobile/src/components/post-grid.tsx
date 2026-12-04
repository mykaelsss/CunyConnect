import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { FeedPost } from '@/lib/feed';

const COLUMNS = 3;
const GAP = 3;

/**
 * A Student's Posts as a grid of square tiles, newest first. A Post with a photo shows the photo;
 * one without shows the start of its text. Tapping a tile opens the Post.
 */
export function PostGrid({ posts }: { posts: FeedPost[] }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const size = width > 0 ? (width - GAP * (COLUMNS - 1)) / COLUMNS : 0;

  return (
    <View style={styles.grid} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {size > 0 &&
        posts.map((post) => (
          <Pressable
            key={post.id}
            accessibilityRole="button"
            accessibilityLabel={`Open Post from ${new Date(post.created_at).toLocaleDateString()}: ${post.body}`}
            onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })}
            style={({ pressed }) => [
              styles.tile,
              { width: size, height: size, backgroundColor: theme.backgroundElement },
              pressed && styles.pressed,
            ]}>
            {post.photoUrl ? (
              <Image source={post.photoUrl} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <ThemedText numberOfLines={size > 110 ? 5 : 4} style={styles.excerpt}>
                {post.body}
              </ThemedText>
            )}
          </Pressable>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
  },
  tile: {
    borderRadius: 6,
    overflow: 'hidden',
    padding: 10,
  },
  // Text-only Posts read as short notes, in the same serif as the "Your Posts" heading.
  excerpt: {
    fontFamily: Fonts.serif,
    fontSize: 14,
    lineHeight: 19,
  },
  pressed: {
    opacity: 0.75,
  },
});
