import { isPastClubEvent, loadClubEvents, type ClubEvent } from '@cuny-connect/shared/club-tools';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, SectionList, StyleSheet } from 'react-native';

import { ClubEventRow } from '@/components/club-rows';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

/**
 * Every event of a Club: Upcoming, then Past. Tap one for the Events tab's event screen; Back returns to this list.
 * Route: /club-events/<clubId>.
 */
export default function ClubEventsScreen() {
  const { clubId } = useLocalSearchParams<{ clubId: string }>();
  const [events, setEvents] = useState<ClubEvent[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      loadClubEvents(supabase, clubId)
        .then(setEvents)
        .catch(() => setEvents([]));
    }, [clubId]),
  );

  const upcoming = (events ?? []).filter((event) => !isPastClubEvent(event));
  const past = (events ?? []).filter(isPastClubEvent);
  const sections = [
    { title: `Upcoming (${upcoming.length})`, data: upcoming, past: false },
    ...(past.length ? [{ title: `Past (${past.length})`, data: past, past: true }] : []),
  ];

  return (
    <ThemedView style={styles.screen}>
      {events === null ? (
        <ActivityIndicator style={styles.loading} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(event) => event.id}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <ThemedText type="smallBold" style={styles.header}>
              {section.title}
            </ThemedText>
          )}
          renderItem={({ item, section }) => <ClubEventRow event={item} past={section.past} />}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.five },
  header: { paddingTop: Spacing.three, paddingBottom: Spacing.one },
  loading: { paddingVertical: Spacing.five },
});
