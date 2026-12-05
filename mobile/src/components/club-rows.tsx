import type { Announcement, ClubEvent, Officer } from '@cuny-connect/shared/club-tools';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

// Rows shared by a Club Chat's details and its "See all" screens.

export function AnnouncementCard({
  item,
  onPress,
  lines = 3,
}: {
  item: Announcement;
  onPress: () => void;
  lines?: number;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Shows this announcement in the chat"
      onPress={onPress}
      style={({ pressed }) => [
        styles.announcement,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <View style={styles.head}>
        <SymbolView
          name={{ ios: 'megaphone.fill', android: 'campaign', web: 'campaign' }}
          size={14}
          tintColor={theme.accent}
        />
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.flex}>
          {item.senderName ?? 'Officer'} ·{' '}
          {item.sentAt.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          })}
        </ThemedText>
      </View>
      <ThemedText numberOfLines={lines}>{item.text}</ThemedText>
    </Pressable>
  );
}

export function whenShort(date: Date) {
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** One Club event. Tap it for the Events tab's event screen; Back comes back here. */
export function ClubEventRow({ event, past }: { event: ClubEvent; past?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${whenShort(event.startsAt)}`}
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}
      style={({ pressed }) => [styles.row, (pressed || past) && styles.pressed]}>
      <View style={[styles.dateBadge, { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="small" style={{ color: theme.accent }}>
          {event.startsAt.toLocaleDateString(undefined, { month: 'short' })}
        </ThemedText>
        <ThemedText type="smallBold">{event.startsAt.getDate()}</ThemedText>
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={2}>
          {event.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {whenShort(event.startsAt)} · {event.location}
        </ThemedText>
      </View>
      <SymbolView
        name={{
          ios: 'chevron.right',
          android: 'chevron_right',
          web: 'chevron_right',
        }}
        size={13}
        tintColor={theme.textSecondary}
      />
    </Pressable>
  );
}

/** One Officer: photo, name and title. Tap for their profile. */
export function OfficerRow({ officer }: { officer: Officer }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${officer.title}, ${officer.name ?? 'Student'}`}
      onPress={() =>
        router.push({
          pathname: '/students/[id]',
          params: { id: officer.studentId },
        })
      }
      style={({ pressed }) => [styles.officer, pressed && styles.pressed]}>
      <ProfilePhoto uri={officer.photoPath ? profilePhotoUrl(supabase, officer.photoPath) : null} size={52} />
      <ThemedText type="smallBold" numberOfLines={1} style={styles.centered}>
        {officer.name ?? 'Student'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.centered}>
        {officer.title}
      </ThemedText>
    </Pressable>
  );
}

/** A section heading with an optional "See all (N)" link. */
export function SectionHeading({ title, count, onSeeAll }: { title: string; count?: number; onSeeAll?: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.heading}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {onSeeAll && (
        <Pressable accessibilityRole="button" onPress={onSeeAll} hitSlop={8}>
          <ThemedText type="small" style={{ color: theme.accent }}>
            See all{count !== undefined ? ` (${count})` : ''}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  announcement: { gap: 4, padding: Spacing.three, borderRadius: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  dateBadge: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  officer: { width: 92, alignItems: 'center', gap: 2 },
  centered: { textAlign: 'center' },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.one,
  },
  pressed: { opacity: 0.6 },
});
