import { Link } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  getClubChoices,
  getClubDirectory,
  getClubRecommendations,
  setClubChoice,
  type ClubChoices,
  type ClubRecommendation,
} from '@/lib/clubs';
import { errorMessage } from '@/lib/error-message';
import { formatMeeting, instructionModeLabels } from '@/lib/sections';

import { useAsyncData } from '@/hooks/use-async-data';
import { useSignedInStudent } from '@/lib/session';

const questions = [
  'What topics or hobbies excite you?',
  'What would you like to learn or try?',
  'What activities do you enjoy doing with others?',
  'What matters most to you in a Club?',
  'What would you like to get out of joining?',
];

type ClubTab = 'mine' | 'discover' | 'interested';
const clubTabs: { key: ClubTab; label: string }[] = [
  { key: 'mine', label: 'My Clubs' },
  { key: 'discover', label: 'Discover' },
  { key: 'interested', label: 'Interested' },
];

/** What a Club card needs to show and change its Join and star buttons. */
type ClubActions = {
  choices: ClubChoices;
  toggle: (table: 'club_members' | 'club_interests', clubId: string) => void;
};

export default function ClubsScreen() {
  const student = useSignedInStudent();
  const [quiz, setQuiz] = useState(false);
  const actions = useClubChoices(student?.id ?? null);
  if (!student) return null;
  return quiz ? (
    <ClubQuiz actions={actions} onBack={() => setQuiz(false)} />
  ) : (
    <ClubDirectory
      key={student.homeCampusId}
      campusId={student.homeCampusId}
      actions={actions}
      onQuiz={() => setQuiz(true)}
    />
  );
}

/**
 * The signed-in Student's joined and starred Clubs, kept in React state so Join and the star respond at once
 * (an optimistic update: like updating local state before the Express call returns, then rolling back on error).
 */
function useClubChoices(studentId: string | null): ClubActions & { loaded: boolean } {
  const [choices, setChoices] = useState<ClubChoices>({ joined: new Set(), starred: new Set() });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    getClubChoices(studentId).then(
      (next) => !cancelled && (setChoices(next), setLoaded(true)),
      () => !cancelled && setLoaded(true),
    );
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  function toggle(table: 'club_members' | 'club_interests', clubId: string) {
    if (!studentId) return;
    const key = table === 'club_members' ? 'joined' : 'starred';
    const on = !choices[key].has(clubId);
    const flip = (current: ClubChoices) => {
      const next = new Set(current[key]);
      if (next.has(clubId)) next.delete(clubId);
      else next.add(clubId);
      return { ...current, [key]: next };
    };
    setChoices(flip);
    setClubChoice(table, clubId, studentId, on).catch(() => setChoices(flip));
  }

  return { choices, toggle, loaded };
}

function ClubDirectory({
  campusId,
  actions,
  onQuiz,
}: {
  campusId: string;
  actions: ClubActions & { loaded: boolean };
  onQuiz: () => void;
}) {
  const { state, reload } = useAsyncData(
    () => getClubDirectory(campusId),
    [campusId],
    'Could not load clubs.',
  );
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [tab, setTab] = useState<ClubTab | null>(null);
  // Open on My Clubs, or on Discover while the Student hasn't joined any Club yet.
  useEffect(() => {
    if (actions.loaded && tab === null) setTab(actions.choices.joined.size ? 'mine' : 'discover');
  }, [actions.loaded, actions.choices.joined.size, tab]);
  const shown = tab ?? 'discover';
  const theme = useTheme();
  const term = shown === 'discover' ? query.trim().toLowerCase() : '';
  const clubs =
    state.status === 'loaded'
      ? state.data.filter((club) =>
          shown === 'mine'
            ? actions.choices.joined.has(club.id)
            : shown === 'interested'
              ? actions.choices.starred.has(club.id)
              : [club.name, ...club.categories, club.description ?? ''].some((text) =>
                  text.toLowerCase().includes(term),
                ),
        )
      : [];
  const emptyText =
    shown === 'mine'
      ? 'You haven’t joined any Clubs yet. Find one in Discover and tap Join.'
      : shown === 'interested'
        ? 'Star a Club in Discover to save it here.'
        : term
          ? 'No clubs match your search.'
          : 'Your campus has no listed clubs yet.';

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <FlatList
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          data={clubs}
          keyExtractor={(club) => club.id}
          ListHeaderComponent={
            <View style={styles.header}>
              <ThemedText accessibilityRole="header" style={styles.title}>
                Campus clubs
              </ThemedText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {clubTabs.map(({ key, label }) => {
                  const selected = key === shown;
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      onPress={() => setTab(key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement,
                          borderColor: selected ? theme.accent : 'transparent',
                        },
                      ]}>
                      <ThemedText type={selected ? 'smallBold' : 'small'}>{label}</ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {shown === 'discover' && (
                <>
                  <TextField
                    label="Search your campus"
                    placeholder="Club name or interest"
                    value={query}
                    onChangeText={setQuery}
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                  />
                  <Pressable accessibilityRole="button" onPress={onQuiz} style={styles.quizLink}>
                    <ThemedText type="smallBold" themeColor="accent">
                      Find matches with the club quiz
                    </ThemedText>
                  </Pressable>
                </>
              )}
              {state.status === 'loaded' && !!clubs.length && (
                <ThemedText type="small" themeColor="textSecondary">
                  {clubs.length} {clubs.length === 1 ? 'club' : 'clubs'}
                  {shown === 'mine' ? ' joined' : shown === 'interested' ? ' starred' : term ? ' found' : ' on your campus'}
                </ThemedText>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <ClubCard
              club={item}
              actions={actions}
              expanded={item.id === expandedId}
              onToggle={() => setExpandedId(item.id === expandedId ? null : item.id)}
            />
          )}
          ListEmptyComponent={
            state.status === 'error' ? (
              <View>
                <ThemedText accessibilityRole="alert">{state.message}</ThemedText>
                <Button label="Try again" variant="secondary" onPress={reload} />
              </View>
            ) : (
              <View>
                <ThemedText>
                  {state.status === 'loading' ? 'Loading clubs…' : emptyText}
                </ThemedText>
                {state.status === 'loaded' && !!term && (
                  <Button label="Clear search" variant="secondary" onPress={() => setQuery('')} />
                )}
              </View>
            )
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function ClubQuiz({ actions, onBack }: { actions: ClubActions; onBack: () => void }) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [answers, setAnswers] = useState(() => questions.map(() => ''));
  const [recommendations, setRecommendations] = useState<ClubRecommendation[] | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      setRecommendations(await getClubRecommendations(answers));
      setExpandedId(null);
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not load Club recommendations.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          ref={scroll}
          contentContainerStyle={styles.content}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
        >
          <Button variant="secondary" label="Back to club directory" onPress={onBack} />
          <ThemedText accessibilityRole="header" style={styles.title}>
            {recommendations ? 'Recommended Clubs' : 'Find your Clubs'}
          </ThemedText>
          {recommendations ? (
            <>
              {recommendations.length ? (
                recommendations.map((club) => (
                  <ClubCard
                    key={club.id}
                    club={club}
                    actions={actions}
                    expanded={expandedId === club.id}
                    onToggle={() => setExpandedId(expandedId === club.id ? null : club.id)}
                  />
                ))
              ) : (
                <ThemedText themeColor="textSecondary">
                  No Clubs are available for your Home Campus and Section schedule right now.
                </ThemedText>
              )}
              <Button label="Edit answers" variant="secondary" onPress={() => setRecommendations(null)} />
            </>
          ) : (
            <>
              <ThemedText themeColor="textSecondary">
                Answer in any language to find Clubs at your Home Campus.
              </ThemedText>
              {questions.map((question, index) => (
                <TextField
                  key={question}
                  label={question}
                  value={answers[index]}
                  editable={!busy}
                  maxLength={240}
                  onChangeText={(answer) =>
                    setAnswers((current) =>
                      current.map((value, position) => (position === index ? answer : value)),
                    )
                  }
                />
              ))}
              {error ? (
                <ThemedText accessibilityRole="alert" themeColor="danger">
                  {error}
                </ThemedText>
              ) : null}
              <Button
                label="Find Clubs"
                busy={busy}
                disabled={answers.some((answer) => !answer.trim())}
                onPress={submit}
              />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function ClubCard({
  club,
  actions,
  expanded,
  onToggle,
}: {
  club: Omit<ClubRecommendation, 'reason'> & { reason?: string; categories?: string[] };
  actions: ClubActions;
  expanded: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const joined = actions.choices.joined.has(club.id);
  const starred = actions.choices.starred.has(club.id);

  return (
    <View style={[styles.card, { borderColor: theme.backgroundSelected }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={styles.summary}
      >
        <View style={styles.row}>
          <ThemedText style={styles.name}>{club.name}</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={starred ? `Unstar ${club.name}` : `Star ${club.name}`}
            accessibilityState={{ selected: starred }}
            hitSlop={10}
            onPress={() => actions.toggle('club_interests', club.id)}>
            <ThemedText style={[styles.star, starred && { color: '#F5B301' }]}>{starred ? '★' : '☆'}</ThemedText>
          </Pressable>
          <ThemedText accessible={false} themeColor="accent">
            {expanded ? '−' : '+'}
          </ThemedText>
        </View>
        {club.categories?.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            {club.categories.join(', ')}
          </ThemedText>
        ) : null}
        {joined && (
          <ThemedText type="smallBold" themeColor="accent">
            Member
          </ThemedText>
        )}
        {club.reason && <ThemedText>{club.reason}</ThemedText>}
      </Pressable>
      {expanded ? (
        <View style={styles.details}>
          <ThemedText>
            {club.description || 'The directory doesn’t publish a description for this Club.'}
          </ThemedText>
          <ThemedText type="smallBold">Meeting details</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {club.meetingMode ? instructionModeLabels[club.meetingMode] : 'Meeting format unpublished'}
          </ThemedText>
          {!club.meetings.length && <ThemedText type="small">Meeting time unverified</ThemedText>}
          {club.meetings.map(({ days, start_time, end_time }) => (
            <ThemedText key={`${days.join(',')}:${start_time}:${end_time}`} type="small">
              {formatMeeting({ days, startTime: start_time, endTime: end_time, room: null })} ET
            </ThemedText>
          ))}
          <Button
            label={joined ? 'Leave Club' : 'Join Club'}
            variant={joined ? 'secondary' : undefined}
            onPress={() => actions.toggle('club_members', club.id)}
          />
          <Link href={club.directoryUrl as `https://${string}`} asChild>
            <ThemedText type="smallBold" themeColor="accent">
              Open campus directory
            </ThemedText>
          </Link>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 36,
    lineHeight: 43,
    fontWeight: '600',
  },
  header: { gap: Spacing.two },
  chips: { gap: Spacing.two },
  chip: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5 },
  star: { fontSize: 24, lineHeight: 28 },
  quizLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  name: { flex: 1, fontSize: 19, lineHeight: 25, fontWeight: '600' },
  card: { borderTopWidth: StyleSheet.hairlineWidth },
  summary: { paddingVertical: Spacing.two, minHeight: 44, gap: Spacing.one },
  details: { paddingBottom: Spacing.three, gap: Spacing.two },
});
