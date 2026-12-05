import type { CampusColors } from '@cuny-connect/shared/campus-colors';
import { clubChatCid } from '@cuny-connect/shared/clubs';
import { whenLabel, type EventSummary } from '@cuny-connect/shared/events';
import { courseCode } from '@cuny-connect/shared/sections';
import { profilePhotoUrl, studentTypeLabel, type Profile } from '@cuny-connect/shared/students';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import type { DirectMessage, Homebase } from '@/hooks/use-homebase';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

const openChat = (cid: string) => router.push({ pathname: '/chat/[cid]', params: { cid } });

/**
 * The signed-in Student's own profile, as a CUNY ID card in their Home Campus's colors: the one bold thing on the
 * Profile. A band in the Campus's second color runs down the left edge, like the stripe on a printed card.
 */
export function IdCard({
  profile,
  campusName,
  colors,
  onEdit,
}: {
  profile: Profile;
  campusName: string | undefined;
  colors: CampusColors;
  onEdit: () => void;
}) {
  const studentType = profile.studentType && studentTypeLabel(profile.studentType);
  return (
    <View
      style={[styles.card, { backgroundColor: colors.primary }]}
      accessible={false}
      accessibilityLabel={`${profile.name}, ${profile.major}, Class of ${profile.classYear}${campusName ? `, ${campusName}` : ''}`}>
      <View style={[styles.stripe, { backgroundColor: colors.secondary }]} />
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <ThemedText style={styles.campus} numberOfLines={1}>
            {campusName ?? 'CUNY'}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            hitSlop={8}
            onPress={onEdit}
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
              size={15}
              weight="semibold"
              tintColor={colors.primary}
            />
          </Pressable>
        </View>
        <View style={styles.cardMain}>
          {profile.photoPath ? (
            <Image
              source={profilePhotoUrl(supabase, profile.photoPath)}
              style={styles.idPhoto}
              contentFit="cover"
              accessibilityLabel={`Profile photo of ${profile.name}`}
            />
          ) : (
            <View style={[styles.idPhoto, styles.idPhotoEmpty]}>
              <SymbolView
                name={{ ios: 'person.fill', android: 'person', web: 'person' }}
                size={44}
                tintColor="rgba(255,255,255,0.75)"
              />
            </View>
          )}
          <View style={styles.cardText}>
            <ThemedText style={styles.name} numberOfLines={2}>
              {profile.name}
            </ThemedText>
            <ThemedText style={styles.cardLine}>{profile.major}</ThemedText>
            <ThemedText style={styles.cardLine}>Class of {profile.classYear}</ThemedText>
            {studentType && <ThemedText style={styles.cardFaint}>{studentType} Student</ThemedText>}
          </View>
        </View>
      </View>
    </View>
  );
}

/** A heading for one part of the homebase, in the Profile's serif voice, with an optional link to the full list. */
export function HomeHeading({ title, link }: { title: string; link?: { label: string; href: Href } }) {
  const theme = useTheme();
  return (
    <View style={styles.heading}>
      <ThemedText accessibilityRole="header" style={styles.headingText}>
        {title}
      </ThemedText>
      {link && (
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.navigate(link.href)}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            {link.label}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Upcoming events the Student is going to or hosting, each with a date tile like a calendar page. */
export function Going({ events, accent }: { events: Homebase['events']; accent: string }) {
  const theme = useTheme();
  if (!events) return null;
  return (
    <View style={styles.part}>
      <HomeHeading
        title="Going"
        link={events.total > events.upcoming.length ? { label: `All ${events.total}`, href: '/(tabs)/(events)' } : undefined}
      />
      {events.upcoming.length === 0 ? (
        <View style={styles.empty}>
          <ThemedText themeColor="textSecondary">
            Events you’re going to or hosting show up here, so you always know what’s next.
          </ThemedText>
          <Button label="Find events" variant="secondary" onPress={() => router.navigate('/(tabs)/(events)')} />
        </View>
      ) : (
        events.upcoming.map((event) => <EventRow key={event.id} event={event} accent={accent} theme={theme} />)
      )}
    </View>
  );
}

function EventRow({
  event,
  accent,
  theme,
}: {
  event: EventSummary;
  accent: string;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${whenLabel(event.startsAt)}, ${event.location}`}
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={[styles.dateTile, { borderColor: theme.backgroundSelected }]}>
        <ThemedText style={[styles.dateMonth, { color: accent }]}>{MONTHS[event.startsAt.getMonth()]}</ThemedText>
        <ThemedText style={styles.dateDay}>{event.startsAt.getDate()}</ThemedText>
      </View>
      <View style={styles.rowText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {event.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {whenLabel(event.startsAt)}, {event.location}
        </ThemedText>
      </View>
      {event.going ? null : (
        <ThemedText type="small" themeColor="textSecondary">
          Hosting
        </ThemedText>
      )}
    </Pressable>
  );
}

/**
 * The Student's communities, each opening its chat: this Term's Sections, their Clubs and recent Direct Messages,
 * with unread counts once chat has connected.
 */
export function Communities({ homebase, accent }: { homebase: Homebase; accent: string }) {
  const { sections, clubs, directMessages, unread } = homebase;
  return (
    <View style={styles.part}>
      <HomeHeading title="Your communities" link={{ label: 'All chats', href: '/(tabs)/(chats)' }} />

      {sections && (
        <Group title={`${sections.termName} Sections`} link={{ label: 'My Sections', href: '/sections' }}>
          {sections.sections.map((section) => (
            <CommunityRow
              key={section.id}
              title={courseCode(section.course)}
              detail={`${section.course.title}${section.classmates.length > 0 ? `, ${classmatesLabel(section.classmates.length)}` : ''}`}
              unread={unread.get(section.chatCid) ?? 0}
              accent={accent}
              onPress={() => openChat(section.chatCid)}
            />
          ))}
        </Group>
      )}
      {sections === null && homebase.busy === false && (
        <Group title="Sections">
          <EmptyLine text="Add your Sections to meet your Classmates." action={{ label: 'Add Sections', href: '/sections' }} />
        </Group>
      )}

      {clubs && (
        <Group title="Clubs" link={{ label: 'Club directory', href: '/clubs' }}>
          {clubs.length === 0 ? (
            <EmptyLine text="Clubs you join show up here, with their chats." />
          ) : (
            clubs.map((club) => {
              const cid = clubChatCid(club.id);
              return (
                <CommunityRow
                  key={club.id}
                  title={club.name}
                  detail={club.officerTitle ?? 'Member'}
                  unread={unread.get(cid) ?? 0}
                  accent={accent}
                  onPress={() => openChat(cid)}
                />
              );
            })
          )}
        </Group>
      )}

      {directMessages && directMessages.length > 0 && (
        <Group title="Messages">
          {directMessages.map((dm) => (
            <DirectMessageRow key={dm.cid} dm={dm} accent={accent} />
          ))}
        </Group>
      )}
    </View>
  );
}

const classmatesLabel = (count: number) => (count === 1 ? '1 Classmate' : `${count} Classmates`);

function Group({ title, link, children }: { title: string; link?: { label: string; href: Href }; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.group}>
      <View style={styles.groupHeading}>
        <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
          {title}
        </ThemedText>
        {link && (
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.navigate(link.href)}>
            <ThemedText type="small" style={{ color: theme.accent }}>
              {link.label}
            </ThemedText>
          </Pressable>
        )}
      </View>
      <View style={[styles.groupRows, { borderColor: theme.backgroundSelected }]}>{children}</View>
    </View>
  );
}

function EmptyLine({ text, action }: { text: string; action?: { label: string; href: Href } }) {
  const theme = useTheme();
  return (
    <View style={styles.emptyLine}>
      <ThemedText type="small" themeColor="textSecondary">
        {text}
      </ThemedText>
      {action && (
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.navigate(action.href)}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            {action.label}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

function CommunityRow({
  title,
  detail,
  unread,
  accent,
  onPress,
  leading,
}: {
  title: string;
  detail: string | null;
  unread: number;
  accent: string;
  onPress: () => void;
  leading?: ReactNode;
}) {
  const unreadLabel = unread > 0 ? `, ${unread} unread` : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${detail ? `, ${detail}` : ''}${unreadLabel}`}
      onPress={onPress}
      style={({ pressed }) => [styles.communityRow, pressed && styles.pressed]}>
      {leading}
      <View style={styles.rowText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {title}
        </ThemedText>
        {detail && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {detail}
          </ThemedText>
        )}
      </View>
      {unread > 0 && (
        <View style={[styles.badge, { backgroundColor: accent }]}>
          <ThemedText style={styles.badgeText}>{unread > 99 ? '99+' : unread}</ThemedText>
        </View>
      )}
    </Pressable>
  );
}

function DirectMessageRow({ dm, accent }: { dm: DirectMessage; accent: string }) {
  return (
    <CommunityRow
      title={dm.name}
      detail={dm.lastMessage}
      unread={dm.unread}
      accent={accent}
      onPress={() => openChat(dm.cid)}
      leading={<ProfilePhoto uri={dm.photoUrl} size={36} />}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: 20,
    overflow: 'hidden',
    marginTop: Spacing.three,
  },
  stripe: {
    width: 10,
  },
  cardBody: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  campus: {
    flex: 1,
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  edit: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardMain: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'flex-end',
  },
  // Taller than wide, with square-ish corners: an ID photo, not an avatar.
  idPhoto: {
    width: 88,
    height: 110,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  idPhotoEmpty: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: '#ffffff',
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '600',
    letterSpacing: -0.6,
    marginBottom: Spacing.one,
  },
  cardLine: {
    color: '#ffffff',
    fontSize: 15,
    lineHeight: 20,
  },
  cardFaint: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 14,
    lineHeight: 20,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  headingText: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: -0.6,
  },
  part: {
    gap: Spacing.two,
  },
  empty: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  dateTile: {
    width: 52,
    height: 56,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateMonth: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
  },
  dateDay: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '600',
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  group: {
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  groupHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  groupRows: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  communityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  emptyLine: {
    gap: Spacing.one,
    paddingVertical: Spacing.two,
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.6,
  },
});
