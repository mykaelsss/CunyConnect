import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  loadAttendees,
  loadEvent,
  mutualsBanner,
  recordView,
  setGoing,
  setInterested,
  whenLabel,
  type EventSummary,
} from '@cuny-connect/shared/events';
import { stageShare } from '@cuny-connect/shared/share';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { EventPoster } from '@/components/event-card';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { confirmDestructive } from '@/lib/confirm';
import { openDirections } from '@/lib/directions';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** Text on the white Going button: the light theme's accent, readable on white in either theme. */
const GOING_TEXT = '#1F4FD8';

/** One event: its poster and details, who's going, and buttons to go, star it, and share it. */
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const student = useSignedInStudent();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { state, reload } = useAsyncData(
    async () => ({ event: await loadEvent(supabase, id), attendees: await loadAttendees(supabase, id) }),
    [id],
    'Could not load this event.',
  );
  // A change made on this screen, shown until the next load of the event replaces it.
  const [override, setOverride] = useState<{ base: typeof state; event: EventSummary } | null>(null);
  const loaded = state.status === 'loaded' ? state.data.event : null;
  const event = override && override.base === state ? override.event : loaded;
  const setEvent = (next: EventSummary) => setOverride({ base: state, event: next });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Only for Recently viewed: failing to record it should not get in the way of the event.
    recordView(supabase, id).catch(() => {});
  }, [id]);

  async function toggleGoing() {
    if (!event || !student) return;
    setBusy(true);
    setError(null);
    try {
      await setGoing(supabase, event.id, student.id, !event.going);
      setEvent({ ...event, going: !event.going, goingCount: event.goingCount + (event.going ? -1 : 1) });
      reload();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not save your RSVP.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmNotGoing() {
    const confirmed = await confirmDestructive(
      'Changed your mind?',
      'You’ll be taken off the going list for this event.',
      'I’m not going',
    );
    if (confirmed) await toggleGoing();
  }

  async function toggleStar() {
    if (!event || !student) return;
    const interested = !event.interested;
    setEvent({ ...event, interested, interestedCount: event.interestedCount + (interested ? 1 : -1) });
    try {
      await setInterested(supabase, event.id, student.id, interested);
    } catch (cause) {
      setEvent(event);
      setError(errorMessage(cause, 'Could not save your star.'));
    }
  }

  function shareEvent() {
    if (!event) return;
    stageShare({
      kind: 'event',
      id: event.id,
      title: event.title,
      snippet: `${whenLabel(event.startsAt)} · ${event.location}`,
      imageUrl: event.posterUrl ?? undefined,
    });
    router.push('/share-to');
  }

  const posterSize = Math.min(width - 40, 520);
  const attendees = state.status === 'loaded' ? state.data.attendees : [];

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: event?.title ?? 'Event' }} />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        {state.status === 'loading' && !event && <ActivityIndicator />}
        {state.status === 'error' && (
          <View style={styles.gap}>
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {state.message}
            </ThemedText>
            <Button label="Try again" variant="secondary" onPress={reload} />
          </View>
        )}
        {state.status === 'loaded' && !event && (
          <ThemedText themeColor="textSecondary">This event no longer exists.</ThemedText>
        )}
        {event && (
          <>
            <View>
              <EventPoster event={event} size={posterSize} radius={20} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={event.interested ? 'Remove from Interested' : 'Mark as Interested'}
                accessibilityState={{ selected: event.interested }}
                onPress={toggleStar}
                hitSlop={8}
                style={({ pressed }) => [styles.posterStar, pressed && { opacity: 0.8, transform: [{ scale: 0.94 }] }]}>
                <SymbolView
                  name={
                    event.interested
                      ? { ios: 'star.fill', android: 'star', web: 'star' }
                      : { ios: 'star', android: 'star_outline', web: 'star_outline' }
                  }
                  size={34}
                  tintColor={event.interested ? '#F5B700' : '#FFFFFF'}
                />
              </Pressable>
            </View>

            {event.invitedBy && (
              <View style={[styles.invite, { backgroundColor: theme.backgroundElement }]}>
                <SymbolView name={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }} size={16} tintColor="#E5484D" />
                <ThemedText type="smallBold">{event.invitedBy} invited you</ThemedText>
              </View>
            )}

            <ThemedText type="subtitle" style={styles.title}>
              {event.title}
            </ThemedText>
            <Detail icon={{ ios: 'calendar', android: 'calendar_today', web: 'calendar_today' }} text={whenLabel(event.startsAt)} />
            <Detail
              icon={{ ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' }}
              text={`${event.location} · ${event.campusShortCode}`}
              link={event.address ? { text: event.address, onPress: () => openDirections(event.address!) } : undefined}
            />
            <Detail
              icon={{ ios: 'globe', android: 'public', web: 'public' }}
              text={event.scope === 'cuny' ? 'Open to all CUNY students' : `For ${event.campusShortCode} students`}
            />
            <Detail
              icon={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }}
              text={`Hosted by ${event.hostLabel ?? event.hostName ?? 'a Student'}`}
            />
            <Detail
              icon={{ ios: 'person.2.fill', android: 'group', web: 'group' }}
              text={`${event.goingCount} going · ${event.interestedCount} interested${mutualsBanner(event) ? ` · ${mutualsBanner(event)}` : ''}`}
            />

            <View style={styles.actions}>
              <View style={styles.flex}>
                {event.going ? (
                  // Going: a white button. Tapping it again asks before taking the RSVP back.
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Going. Tap to change your RSVP"
                    accessibilityState={{ selected: true, busy }}
                    disabled={busy}
                    onPress={confirmNotGoing}
                    style={({ pressed }) => [styles.goingButton, { borderColor: theme.backgroundSelected }, pressed && { opacity: 0.8 }]}>
                    {busy ? (
                      <ActivityIndicator color={GOING_TEXT} />
                    ) : (
                      <ThemedText type="smallBold" style={{ color: GOING_TEXT }}>
                        Going ✓
                      </ThemedText>
                    )}
                  </Pressable>
                ) : (
                  <Button label="I’m going" busy={busy} onPress={toggleGoing} />
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share this event to a chat"
                onPress={shareEvent}
                style={({ pressed }) => [styles.iconButton, { backgroundColor: theme.backgroundElement }, pressed && { opacity: 0.8 }]}>
                <SymbolView
                  name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
                  size={22}
                  tintColor={theme.text}
                />
              </Pressable>
            </View>
            {error && (
              <ThemedText themeColor="danger" accessibilityRole="alert">
                {error}
              </ThemedText>
            )}

            {event.description.length > 0 && <ThemedText style={styles.description}>{event.description}</ThemedText>}

            {attendees.length > 0 && (
              <View style={styles.gap}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  GOING
                </ThemedText>
                {attendees.map(
                  (person) =>
                    person && (
                      <Pressable
                        key={person.id}
                        accessibilityRole="button"
                        onPress={() =>
                          person.id !== student?.id &&
                          router.push({ pathname: '/students/[id]', params: { id: person.id } })
                        }
                        style={styles.person}>
                        <ProfilePhoto uri={person.photo_path ? profilePhotoUrl(supabase, person.photo_path) : null} size={36} />
                        <ThemedText>
                          {person.id === student?.id ? 'You' : (person.name ?? 'A Student')}
                          {event.mutualsGoing.some((mutual) => mutual.id === person.id) ? '  · mutual' : ''}
                        </ThemedText>
                      </Pressable>
                    ),
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

/** One line of the event's details. With a link, a tappable line under it, such as the address that opens Maps. */
function Detail({
  icon,
  text,
  link,
}: {
  icon: { ios: string; android: string; web: string };
  text: string;
  link?: { text: string; onPress: () => void };
}) {
  const theme = useTheme();
  return (
    <View style={styles.detail}>
      <SymbolView name={icon as React.ComponentProps<typeof SymbolView>['name']} size={18} tintColor={theme.textSecondary} />
      <View style={styles.flex}>
        <ThemedText>{text}</ThemedText>
        {link && (
          <ThemedText
            accessibilityRole="link"
            accessibilityHint="Opens directions in Maps"
            themeColor="accent"
            style={styles.link}
            onPress={link.onPress}>
            {link.text}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, gap: Spacing.three, alignItems: 'stretch', paddingBottom: Spacing.six },
  gap: { gap: Spacing.two },
  flex: { flex: 1 },
  title: { fontSize: 28, lineHeight: 34 },
  link: { textDecorationLine: 'underline' },
  goingButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
  },
  iconButton: { width: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  // Floats on the poster's top-right corner, on a dark disc so the star reads on any poster.
  posterStar: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: Spacing.two },
  description: { marginTop: Spacing.two },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
