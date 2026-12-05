import { Link } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getClubRecommendations, type ClubRecommendation } from '@/lib/clubs';
import { errorMessage } from '@/lib/error-message';
import { formatMeeting, instructionModeLabels } from '@/lib/sections';

const questions = [
  'What topics or hobbies excite you?',
  'What would you like to learn or try?',
  'What activities do you enjoy doing with others?',
  'What matters most to you in a Club?',
  'What would you like to get out of joining?',
];

export default function ClubsScreen() {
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
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
        >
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
                    setAnswers((current) => current.map((value, position) => (position === index ? answer : value)))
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

function ClubCard({ club, expanded, onToggle }: { club: ClubRecommendation; expanded: boolean; onToggle: () => void }) {
  const theme = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onToggle} style={styles.summary}>
        <ThemedText type="smallBold">{club.name}</ThemedText>
        <ThemedText>{club.reason}</ThemedText>
        {club.meetings.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            Meeting time unverified
          </ThemedText>
        ) : null}
        <ThemedText type="smallBold" themeColor="accent">
          {expanded ? 'Hide details' : 'View details'}
        </ThemedText>
      </Pressable>
      {expanded ? (
        <View style={styles.details}>
          <ThemedText>{club.description || 'The directory doesn’t publish a description for this Club.'}</ThemedText>
          <ThemedText type="smallBold">Meeting details</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {club.meetingMode ? instructionModeLabels[club.meetingMode] : 'Meeting format unpublished'}
          </ThemedText>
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
  card: { borderRadius: 12 },
  summary: { padding: Spacing.three, gap: Spacing.one },
  details: { padding: Spacing.three, paddingTop: 0, gap: Spacing.two },
});
