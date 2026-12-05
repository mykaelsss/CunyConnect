import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { mutualsBanner, whenLabel, type EventSummary } from '@/lib/events';
import { profilePhotoUrl } from '@/lib/students';

/** Colors for events without a poster, picked from the event's id so each keeps its own. */
const POSTER_COLORS = ['#3B2A8C', '#8C2A5E', '#1F6E5C', '#A3541B', '#23508F', '#6B2A8C'];

function fallbackColor(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return POSTER_COLORS[Math.abs(hash) % POSTER_COLORS.length];
}

/** An event's poster, or a colored square with its title when it has none. */
export function EventPoster({ event, size, radius = 16 }: { event: EventSummary; size: number; radius?: number }) {
  const box = { width: size, height: size, borderRadius: radius };
  if (event.posterUrl) {
    return <Image source={event.posterUrl} style={box} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />;
  }
  return (
    <View style={[box, styles.fallback, { backgroundColor: fallbackColor(event.id) }]}>
      <ThemedText style={[styles.fallbackTitle, { fontSize: size > 200 ? 26 : 16, lineHeight: size > 200 ? 30 : 19 }]} numberOfLines={4}>
        {event.title}
      </ThemedText>
    </View>
  );
}

/**
 * One event as a square poster card: who among your mutuals is going in a banner at the top, "You're invited!" at
 * the bottom left, and a star at the bottom right to mark it Interested. Tapping the card opens the event.
 */
export function EventCard({
  event,
  size,
  onToggleInterested,
  compact = false,
}: {
  event: EventSummary;
  size: number;
  /** Leave out to hide the star, as in Recently viewed. */
  onToggleInterested?: (event: EventSummary) => void;
  /** Smaller text and no banner, for Recently viewed. */
  compact?: boolean;
}) {
  const theme = useTheme();
  const banner = compact ? null : mutualsBanner(event);
  const when = whenLabel(event.startsAt);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${when}${banner ? `, ${banner}` : ''}`}
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}
      style={({ pressed }) => [{ width: size }, pressed && styles.pressed]}>
      <View>
        <EventPoster event={event} size={size} radius={compact ? 12 : 16} />
        {banner ? (
          <View style={styles.banner}>
            <View style={styles.faces}>
              {event.mutualsGoing.slice(0, 3).map((mutual, index) => (
                <View key={mutual.id} style={[styles.face, index > 0 && styles.overlap]}>
                  <ProfilePhoto uri={mutual.photo_path ? profilePhotoUrl(mutual.photo_path) : null} size={20} />
                </View>
              ))}
            </View>
            <ThemedText type="smallBold" style={styles.bannerText} numberOfLines={1}>
              {banner}
            </ThemedText>
          </View>
        ) : (
          !compact && (
            <View style={styles.banner}>
              <ThemedText type="smallBold" style={styles.bannerText} numberOfLines={1}>
                {when}
              </ThemedText>
            </View>
          )
        )}
        {!compact && event.invitedBy && !event.going && (
          <View style={styles.invited}>
            <SymbolView name={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }} size={13} tintColor="#E5484D" />
            <ThemedText type="smallBold" style={styles.invitedText}>
              You&apos;re invited!
            </ThemedText>
          </View>
        )}
        {!compact && event.going && (
          <View style={styles.invited}>
            <SymbolView name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }} size={13} tintColor="#30A46C" />
            <ThemedText type="smallBold" style={styles.invitedText}>
              Going
            </ThemedText>
          </View>
        )}
        {onToggleInterested && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={event.interested ? 'Remove from Interested' : 'Mark as Interested'}
            accessibilityState={{ selected: event.interested }}
            hitSlop={8}
            onPress={() => onToggleInterested(event)}
            style={({ pressed }) => [styles.star, pressed && styles.pressed]}>
            <SymbolView
              name={event.interested ? { ios: 'star.fill', android: 'star', web: 'star' } : { ios: 'star', android: 'star_outline', web: 'star_outline' }}
              size={20}
              tintColor={event.interested ? '#FFD23F' : '#FFFFFF'}
            />
          </Pressable>
        )}
      </View>
      <ThemedText type={compact ? 'small' : 'default'} style={styles.title} numberOfLines={2}>
        {event.title}
      </ThemedText>
      <ThemedText type="small" style={{ color: theme.textSecondary }} numberOfLines={1}>
        {compact ? when : `${when} · ${event.campusShortCode}`}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  fallback: { justifyContent: 'flex-end', padding: 14 },
  fallbackTitle: { color: '#FFFFFF', fontWeight: '800' },
  banner: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bannerText: {
    color: '#111111',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 1,
  },
  faces: { flexDirection: 'row' },
  face: { borderRadius: 12, borderWidth: 2, borderColor: '#FFFFFF' },
  overlap: { marginLeft: -8 },
  invited: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(17,17,17,0.82)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  invitedText: { color: '#FFFFFF' },
  star: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(17,17,17,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { marginTop: 8, fontWeight: '700' },
});
