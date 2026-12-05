import { Link, router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  clubChatCid,
  getClubChoices,
  getClubDirectory,
  getClubRecommendations,
  requestToJoinClub,
  withdrawJoinRequest,
  setClubStar,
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

type ClubTab = 'mine' | 'discover' | 'interested' | 'pending';
const clubTabs: { key: ClubTab; label: string }[] = [
  { key: 'mine', label: 'My Clubs' },
  { key: 'discover', label: 'Discover' },
  { key: 'interested', label: 'Interested' },
];

/** What a Club card needs to show membership and change its Request to join and star buttons. */
type ClubActions = {
  choices: ClubChoices;
  toggleStar: (clubId: string) => void;
  requestToJoin: (clubId: string) => void;
  withdraw: (clubId: string) => void;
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
 * The signed-in Student's joined, requested and starred Clubs, kept in React state so Request to join and the star
 * respond at once (an optimistic update: like updating local state before the Express call returns, then rolling
 * back on error).
 */
function useClubChoices(studentId: string | null): ClubActions & { loaded: boolean } {
  const [choices, setChoices] = useState<ClubChoices>({ joined: new Map(), pending: new Set(), starred: new Set() });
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

  function toggleStar(clubId: string) {
    if (!studentId) return;
    const on = !choices.starred.has(clubId);
    const change = toggled('starred', clubId);
    setChoices(change);
    setClubStar(clubId, studentId, on).catch(() => setChoices(change));
  }

  function requestToJoin(clubId: string) {
    if (!studentId || choices.joined.has(clubId) || choices.pending.has(clubId)) return;
    const change = toggled('pending', clubId);
    setChoices(change);
    requestToJoinClub(clubId).catch(() => setChoices(change));
  }

  function withdraw(clubId: string) {
    if (!studentId || !choices.pending.has(clubId)) return;
    const change = toggled('pending', clubId);
    setChoices(change);
    withdrawJoinRequest(clubId, studentId).catch(() => setChoices(change));
  }

  return { choices, toggleStar, requestToJoin, withdraw, loaded };
}

/** A state update that adds or removes one Club from a set; applying it twice undoes it (the rollback). */
function toggled(key: 'pending' | 'starred', clubId: string) {
  return (current: ClubChoices): ClubChoices => {
    const next = new Set(current[key]);
    if (next.has(clubId)) next.delete(clubId);
    else next.add(clubId);
    return { ...current, [key]: next };
  };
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
  // Opened from a Club in Search (#89): Discover, narrowed to that Club, with its card open.
  const { clubId, clubName } = useLocalSearchParams<{ clubId?: string; clubName?: string }>();
  const [query, setQuery] = useState(clubName ?? '');
  const [expandedId, setExpandedId] = useState<string | null>(clubId ?? null);
  const [tab, setTab] = useState<ClubTab | null>(clubId ? 'discover' : null);
  // Open on My Clubs, or on Discover while the Student hasn't joined any Club yet.
  useEffect(() => {
    if (actions.loaded && tab === null) setTab(actions.choices.joined.size ? 'mine' : 'discover');
  }, [actions.loaded, actions.choices.joined.size, tab]);
  // The Pending chip exists only while a Join Request is waiting; withdrawing the last one falls back to Discover.
  const pendingCount = actions.choices.pending.size;
  const shown = tab === 'pending' && !pendingCount ? 'discover' : (tab ?? 'discover');
  const tabs = pendingCount ? [...clubTabs, { key: 'pending' as const, label: `Pending · ${pendingCount}` }] : clubTabs;
  const theme = useTheme();
  const term = shown === 'discover' ? query.trim().toLowerCase() : '';
  const filtered =
    state.status === 'loaded'
      ? state.data.filter((club) =>
          shown === 'mine'
            ? actions.choices.joined.has(club.id)
            : shown === 'interested'
              ? actions.choices.starred.has(club.id)
              : shown === 'pending'
                ? actions.choices.pending.has(club.id) && !actions.choices.joined.has(club.id)
              : [club.name, ...club.categories, club.description ?? ''].some((text) =>
                  text.toLowerCase().includes(term),
                ),
        )
      : [];
  // In My Clubs, Clubs where the Student is an Officer come first, each group still by name (sort is stable).
  const isOfficer = (id: string) => !!actions.choices.joined.get(id);
  const clubs =
    shown === 'mine' ? [...filtered].sort((a, b) => Number(isOfficer(b.id)) - Number(isOfficer(a.id))) : filtered;
  const emptyText =
    shown === 'mine'
      ? 'You aren’t in any Clubs yet. Find one in Discover and tap Request to join.'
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
                {tabs.map(({ key, label }) => {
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
                  {shown === 'mine'
                    ? ' joined'
                    : shown === 'interested'
                      ? ' starred'
                      : shown === 'pending'
                        ? ' waiting for approval'
                        : term
                          ? ' found'
                          : ' on your campus'}
                </ThemedText>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <ClubCard
              club={item}
              actions={actions}
              showStar={shown !== 'mine'}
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
  showStar = true,
  expanded,
  onToggle,
}: {
  club: Omit<ClubRecommendation, 'reason'> & { reason?: string; categories?: string[] };
  actions: ClubActions;
  /** False in My Clubs: a Member doesn't need to star their own Club. */
  showStar?: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const joined = actions.choices.joined.has(club.id);
  const officerTitle = actions.choices.joined.get(club.id) ?? null;
  const pending = !joined && actions.choices.pending.has(club.id);
  const starred = actions.choices.starred.has(club.id);
  const openChat = () => router.push({ pathname: '/chat/[cid]', params: { cid: clubChatCid(club.id) } });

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
          {showStar && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={starred ? `Unstar ${club.name}` : `Star ${club.name}`}
              accessibilityState={{ selected: starred }}
              hitSlop={10}
              onPress={() => actions.toggleStar(club.id)}>
              <ThemedText style={[styles.star, starred && { color: '#F5B301' }]}>{starred ? '★' : '☆'}</ThemedText>
            </Pressable>
          )}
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
            {officerTitle ?? 'Member'}
          </ThemedText>
        )}
        {pending && (
          <ClubPill
            label="Pending approval"
            color="pending"
            trailing="×"
            accessibilityLabel={`Pending approval. Withdraw your request to join ${club.name}`}
            onPress={() =>
              Alert.alert('Withdraw request?', `You can ask to join ${club.name} again later.`, [
                { text: 'Keep', style: 'cancel' },
                { text: 'Withdraw', style: 'destructive', onPress: () => actions.withdraw(club.id) },
              ])
            }
          />
        )}
        {club.reason && <ThemedText>{club.reason}</ThemedText>}
      </Pressable>
      {expanded ? (
        <View style={styles.details}>
          {!!club.description && <ThemedText style={styles.description}>{club.description}</ThemedText>}
          {(club.meetings.length > 0 || club.meetingMode) && (
            <View style={[styles.meetingBox, { backgroundColor: theme.backgroundElement }]}>
              {club.meetings.map(({ days, start_time, end_time }) => (
                <DetailRow
                  key={`${days.join(',')}:${start_time}:${end_time}`}
                  icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
                  text={formatClubMeeting(days, start_time, end_time)}
                />
              ))}
              {club.meetingMode && (
                <DetailRow icon={modeIcons[club.meetingMode]} text={instructionModeLabels[club.meetingMode]} />
              )}
            </View>
          )}
          <View style={styles.actions}>
            {joined ? (
            <ClubPill
              label="Open Club Community"
              color="accent"
              icon={{ ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }}
              onPress={openChat}
            />
          ) : pending ? null : (
            <ClubPill
              label="Request to join"
              color="accent"
              icon={{ ios: 'plus', android: 'add', web: 'add' }}
              onPress={() => actions.requestToJoin(club.id)}
            />
          )}
            <Link href={club.directoryUrl as `https://${string}`} asChild>
              <ThemedText type="small" themeColor="textSecondary" style={styles.directoryLink}>
                Campus directory ↗
              </ThemedText>
            </Link>
          </View>
        </View>
      ) : null}
    </View>
  );
}

type SymbolName = ComponentProps<typeof SymbolView>['name'];

const modeIcons: Record<keyof typeof instructionModeLabels, SymbolName> = {
  in_person: { ios: 'person.2', android: 'groups', web: 'groups' },
  hybrid: { ios: 'arrow.triangle.branch', android: 'devices', web: 'devices' },
  online: { ios: 'video', android: 'videocam', web: 'videocam' },
};

const dayNames: Record<string, string> = {
  Mo: 'Mondays', Tu: 'Tuesdays', We: 'Wednesdays', Th: 'Thursdays', Fr: 'Fridays', Sa: 'Saturdays', Su: 'Sundays',
};

/** "Tuesdays · 12:00 – 1:30 PM ET"; several days read "Mo, We · …". */
function formatClubMeeting(days: string[], start: string, end: string): string {
  const when = days.length === 1 ? (dayNames[days[0]] ?? days[0]) : days.join(', ');
  const time = formatMeeting({ days: [], startTime: start, endTime: end, room: null }).trim();
  return `${when} · ${time} ET`;
}

/** One icon-and-text line in a Club's meeting box. */
function DetailRow({ icon, text }: { icon: SymbolName; text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.detailRow}>
      <SymbolView name={icon} size={16} tintColor={theme.textSecondary} />
      <ThemedText type="small">{text}</ThemedText>
    </View>
  );
}

/**
 * A small outlined pill: Club actions (Open Club Chat, Request to join) and the orange Pending approval status
 * share this one look. With onPress it is a button; without, a plain label.
 */
function ClubPill({
  label,
  color,
  icon,
  trailing,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  color: 'accent' | 'pending';
  icon?: SymbolName;
  /** A small mark after the label, such as × on Pending approval to withdraw. */
  trailing?: string;
  accessibilityLabel?: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const content = (
    <>
      {icon && <SymbolView name={icon} size={14} tintColor={theme[color]} />}
      <ThemedText type="smallBold" themeColor={color}>
        {label}
      </ThemedText>
      {trailing && (
        <ThemedText type="smallBold" themeColor={color} style={styles.trailing}>
          {trailing}
        </ThemedText>
      )}
    </>
  );
  if (!onPress) return <View style={[styles.pill, { borderColor: theme[color] }]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.pill, { borderColor: theme[color], opacity: pressed ? 0.6 : 1 }]}>
      {content}
    </Pressable>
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
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    alignSelf: 'flex-start',
  },
  quizLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  name: { flex: 1, fontSize: 19, lineHeight: 25, fontWeight: '600' },
  card: { borderTopWidth: StyleSheet.hairlineWidth },
  summary: { paddingVertical: Spacing.two, minHeight: 44, gap: Spacing.one },
  details: { paddingBottom: Spacing.three, gap: Spacing.three },
  description: { lineHeight: 22 },
  meetingBox: { borderRadius: 12, padding: Spacing.three, gap: Spacing.two },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  directoryLink: { paddingVertical: Spacing.one },
  trailing: { fontSize: 16, lineHeight: 18, marginLeft: 2 },
});
