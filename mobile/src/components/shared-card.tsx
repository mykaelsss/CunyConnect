import { sharedItemOf } from '@cuny-connect/shared/share';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useMessageContext } from 'stream-chat-expo';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * Sits at the top of a chat bubble (Stream's MessageContentTopView slot, like a partial rendered inside each
 * message). On a message that shares a Post or an Event, draws a preview card that opens it; otherwise nothing.
 */
export function SharedCard() {
  const { message } = useMessageContext();
  const theme = useTheme();
  const item = sharedItemOf(message);
  if (!item) return null;

  const open = () =>
    item.kind === 'post'
      ? router.push({ pathname: '/post/[id]', params: { id: item.id } })
      : router.push({ pathname: '/event/[id]', params: { id: item.id } });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.kind === 'post' ? `Post by ${item.title}` : `event ${item.title}`}`}
      onPress={open}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.background, borderColor: theme.backgroundSelected },
        pressed && styles.pressed,
      ]}>
      {item.kind === 'event' && item.imageUrl && (
        <Image source={item.imageUrl} style={styles.poster} contentFit="cover" />
      )}
      <View style={styles.body}>
        <View style={styles.heading}>
          {item.kind === 'post' && <ProfilePhoto uri={item.imageUrl ?? null} size={22} />}
          <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
            {item.title}
          </ThemedText>
        </View>
        {item.snippet.length > 0 && (
          <ThemedText type="small" numberOfLines={3}>
            {item.snippet}
          </ThemedText>
        )}
        <ThemedText type="small" themeColor="accent">
          {item.kind === 'post' ? 'View Post' : 'View event'}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 240,
    margin: 6,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.7 },
  poster: { width: '100%', height: 120 },
  body: { gap: 4, padding: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flexShrink: 1 },
});
