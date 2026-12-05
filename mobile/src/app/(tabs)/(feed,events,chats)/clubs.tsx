import { Link } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getClubDirectory, getClubRecommendations, type ClubRecommendation } from '@/lib/clubs';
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

export default function ClubsScreen() {
  const student = useSignedInStudent();
  const [quiz, setQuiz] = useState(false);
  if (!student) return null;
  return quiz ? (
    <ClubQuiz onBack={() => setQuiz(false)} />
  ) : (
    <ClubDirectory key={student.homeCampusId} campusId={student.homeCampusId} onQuiz={() => setQuiz(true)} />
  );
}

function ClubDirectory({ campusId, onQuiz }: { campusId: string; onQuiz: () => void }) {
  const { state, reload } = useAsyncData(
    () => getClubDirectory(campusId),
    [campusId],
    'Could not load clubs.',
  );
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const term = query.trim().toLowerCase();
  const clubs =
    state.status === 'loaded'
      ? state.data.filter((club) =>
          [club.name, ...club.categories, club.description ?? ''].some((text) =>
            text.toLowerCase().includes(term),
          ),
        )
      : [];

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
              {state.status === 'loaded' && (
                <ThemedText type="small" themeColor="textSecondary">
                  {clubs.length} {clubs.length === 1 ? 'club' : 'clubs'}
                  {term ? ' found' : ' on your campus'}
                </ThemedText>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <ClubCard
              club={item}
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
                  {state.status === 'loading'
                    ? 'Loading clubs…'
                    : term
                      ? 'No clubs match your search.'
                      : 'Your campus has no listed clubs yet.'}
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

function ClubQuiz({ onBack }: { onBack: () => void }) {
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
  expanded,
  onToggle,
}: {
  club: Omit<ClubRecommendation, 'reason'> & { reason?: string; categories?: string[] };
  expanded: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();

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
          <ThemedText accessible={false} themeColor="accent">
            {expanded ? '−' : '+'}
          </ThemedText>
        </View>
        {club.categories?.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            {club.categories.join(', ')}
          </ThemedText>
        ) : null}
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
  quizLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  name: { flex: 1, fontSize: 19, lineHeight: 25, fontWeight: '600' },
  card: { borderTopWidth: StyleSheet.hairlineWidth },
  summary: { paddingVertical: Spacing.two, minHeight: 44, gap: Spacing.one },
  details: { paddingBottom: Spacing.three, gap: Spacing.two },
});
