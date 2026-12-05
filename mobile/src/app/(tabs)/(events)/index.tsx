import {
  matchesFilter,
  myEventsFilters,
  openInviteCount,
  recentlyViewed,
  trending,
  type EventSummary,
  type MyEventsFilter,
} from '@cuny-connect/shared/events';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventCard } from '@/components/event-card';
import { ProfileMenu } from '@/components/profile-menu';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { useEvents } from '@/hooks/use-events';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

const BIG_CARD = 220;
const SMALL_CARD = 132;

/**
 * The hub for what's happening: the Student's own events (going, invited, hosting, starred), what's trending on their
 * Home Campus and across CUNY, and the events they looked at recently.
 */
export default function Events() {
  const theme = useTheme();
  const { state: campuses } = useCampuses(supabase);
  const { student, events, busy, refreshing, error, reload, toggleInterested } = useEvents();
  const [filter, setFilter] = useState<MyEventsFilter>('all');

  const campus =
    campuses.status === 'loaded' ? campuses.campuses.find((item) => item.id === student?.homeCampusId) : undefined;
  const sections = useMemo(() => {
    if (!student) return null;
    return {
      mine: events.filter((event) => matchesFilter(event, filter, student.id)),
      invites: openInviteCount(events),
      home: trending(events, student.homeCampusId).slice(0, 12),
      // CUNY-wide events show in both rows: on every Campus, and across CUNY.
      cuny: trending(events).slice(0, 12),
      recent: recentlyViewed(events),
    };
  }, [events, filter, student]);

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.menuBar}>
          <ProfileMenu />
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload({ pulled: true })} />}>
          <View style={styles.header}>
            <ThemedText accessibilityRole="header" style={styles.title}>
              Events
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Host an event"
              onPress={() => router.push('/host-event')}
              style={({ pressed }) => [styles.host, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
              <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} tintColor={theme.text} />
              <ThemedText type="smallBold">Host</ThemedText>
            </Pressable>
          </View>
          {error && (
            <ThemedText themeColor="danger" accessibilityRole="alert" style={styles.inset}>
              {error}
            </ThemedText>
          )}

          <ThemedText type="subtitle" style={[styles.sectionTitle, styles.inset]}>
            My Events
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {myEventsFilters.map((option) => {
              const selected = option.value === filter;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => setFilter(option.value)}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement,
                      borderColor: selected ? theme.text : 'transparent',
                    },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText type="smallBold">{option.label}</ThemedText>
                  {option.value === 'invites' && (sections?.invites ?? 0) > 0 && (
                    <View style={styles.count}>
                      <ThemedText type="smallBold" style={styles.countText}>
                        {sections?.invites}
                      </ThemedText>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
          <EventRow
            events={sections?.mine ?? []}
            size={BIG_CARD}
            onToggleInterested={toggleInterested}
            empty={busy && events.length === 0 ? 'Loading…' : emptyMessage(filter)}
          />

          <View style={[styles.divider, { backgroundColor: theme.backgroundElement }]} />
          <ThemedText type="subtitle" style={[styles.sectionTitle, styles.inset]}>
            Trending at {campus?.shortCode ?? 'your campus'}
          </ThemedText>
          <EventRow
            events={sections?.home ?? []}
            size={BIG_CARD}
            onToggleInterested={toggleInterested}
            empty={busy && events.length === 0 ? 'Loading…' : 'Nothing on your campus yet. Host the first one!'}
          />

          <ThemedText type="subtitle" style={[styles.sectionTitle, styles.inset]}>
            Trending CUNY-wide
          </ThemedText>
          <EventRow
            events={sections?.cuny ?? []}
            size={BIG_CARD}
            onToggleInterested={toggleInterested}
            empty={busy && events.length === 0 ? 'Loading…' : 'No CUNY-wide events yet.'}
          />

          {(sections?.recent.length ?? 0) > 0 && (
            <>
              <ThemedText type="subtitle" style={[styles.sectionTitle, styles.inset]}>
                Recently viewed
              </ThemedText>
              <EventRow events={sections?.recent ?? []} size={SMALL_CARD} compact empty="" />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function emptyMessage(filter: MyEventsFilter): string {
  switch (filter) {
    case 'going':
      return 'Tap an event and say you’re going.';
    case 'invites':
      return 'No invites yet. When a mutual invites you, it shows up here.';
    case 'hosting':
      return 'Events you host show up here. Tap Host to start one.';
    case 'interested':
      return 'Tap the star on any event to save it here.';
    case 'all':
      return 'Events you’re going to, invited to, hosting or starred show up here.';
  }
}

function EventRow({
  events,
  size,
  empty,
  compact,
  onToggleInterested,
}: {
  events: EventSummary[];
  size: number;
  empty: string;
  compact?: boolean;
  onToggleInterested?: (event: EventSummary) => void;
}) {
  if (events.length === 0) {
    return (
      <ThemedText themeColor="textSecondary" style={[styles.inset, styles.empty]}>
        {empty}
      </ThemedText>
    );
  }
  return (
    <FlatList
      horizontal
      data={events}
      keyExtractor={(event) => event.id}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      renderItem={({ item }) => (
        <EventCard event={item} size={size} compact={compact} onToggleInterested={onToggleInterested} />
      )}
    />
  );
}

const styles = StyleSheet.create({
  menuBar: { alignItems: 'flex-start', paddingHorizontal: Spacing.two },
  screen: { flex: 1 },
  content: { paddingBottom: Spacing.six },
  inset: { paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Spacing.two,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 34,
    lineHeight: 44,
    fontWeight: '600',
    letterSpacing: -1.2,
  },
  host: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  pressed: { opacity: 0.8 },
  sectionTitle: { fontSize: 24, lineHeight: 32, marginTop: Spacing.four, marginBottom: Spacing.three },
  chips: { paddingHorizontal: 20, gap: 8, marginBottom: Spacing.three },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  count: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E5484D',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  countText: { color: '#FFFFFF', fontSize: 12, lineHeight: 16 },
  row: { paddingHorizontal: 20, gap: 14 },
  empty: { paddingVertical: Spacing.three },
  divider: { height: 1, marginTop: Spacing.four },
});
