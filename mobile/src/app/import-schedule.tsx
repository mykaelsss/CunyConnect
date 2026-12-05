import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { CourseHeading, SectionDetails } from '@/components/section-details';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/error-message';
import {
  PhotoAccessError,
  pickSchedulePhoto,
  proposeForTerm,
  proposeFromPhoto,
  type MatchedSection,
  type PhotoSource,
  type ProposedItem,
  type ReadClass,
  type ScheduleProposal,
  type ScheduleReading,
} from '@/lib/schedule-import';
import { addSection, listSections } from '@/lib/sections';

/** Where the import is: waiting for a photo, reading it, or showing what it found. */
type Step =
  | { kind: 'choose' }
  | { kind: 'reading' }
  | { kind: 'error'; message: string; openSettings: boolean }
  | { kind: 'answer'; proposal: ScheduleProposal };

/**
 * Schedule Import (#14), opened from My Sections: the Student takes a photo of their Schedule or chooses
 * a screenshot, reviews the Sections it proposes, and confirms. Nothing is added before they confirm.
 */
export default function ImportSchedule() {
  const [step, setStep] = useState<Step>({ kind: 'choose' });

  async function readPhoto(source: PhotoSource) {
    try {
      const photo = await pickSchedulePhoto(source);
      if (!photo) {
        return; // they cancelled; stay where they were
      }
      setStep({ kind: 'reading' });
      setStep({ kind: 'answer', proposal: await proposeFromPhoto(photo) });
    } catch (cause) {
      setStep({
        kind: 'error',
        message: errorMessage(cause, 'Could not read that photo. Please try again.'),
        openSettings: cause instanceof PhotoAccessError,
      });
    }
  }

  async function chooseTerm(reading: ScheduleReading, term: string) {
    setStep({ kind: 'reading' });
    try {
      setStep({ kind: 'answer', proposal: await proposeForTerm(reading, term) });
    } catch (cause) {
      setStep({ kind: 'error', message: errorMessage(cause, 'Could not match your Sections.'), openSettings: false });
    }
  }

  return (
    <ThemedView style={styles.screen}>
      {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        {step.kind === 'choose' && (
          <>
            <ThemedText>
              Take a photo of your CUNYfirst schedule, or choose a screenshot of it. You’ll check the Sections we
              find before any are added.
            </ThemedText>
            <PhotoButtons onPick={readPhoto} />
          </>
        )}

        {step.kind === 'reading' && (
          <View style={styles.reading} accessibilityLiveRegion="polite">
            <ActivityIndicator />
            <ThemedText themeColor="textSecondary">Reading your Schedule…</ThemedText>
          </View>
        )}

        {step.kind === 'error' && (
          <>
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {step.message}
            </ThemedText>
            {step.openSettings && (
              <Button label="Open Settings" variant="secondary" onPress={() => void Linking.openSettings()} />
            )}
            <PhotoButtons onPick={readPhoto} />
          </>
        )}

        {step.kind === 'answer' && step.proposal.status === 'no_schedule' && (
          <>
            <ThemedText accessibilityRole="alert">
              Couldn’t find a class Schedule in this photo. Try a screenshot of your CUNYfirst schedule.
            </ThemedText>
            <PhotoButtons onPick={readPhoto} />
          </>
        )}

        {step.kind === 'answer' && step.proposal.status === 'term_needed' && (
          <TermChoice terms={step.proposal.terms} reading={step.proposal.reading} onChoose={chooseTerm} />
        )}

        {step.kind === 'answer' && step.proposal.status === 'term_not_offered' && (
          <>
            <ThemedText accessibilityRole="alert">
              CUNY Connect doesn’t have {step.proposal.term} yet, so nothing was added. It has{' '}
              {step.proposal.terms.join(' and ')}.
            </ThemedText>
            <PhotoButtons onPick={readPhoto} />
          </>
        )}

        {step.kind === 'answer' && step.proposal.status === 'proposed' && (
          <Review
            key={JSON.stringify(step.proposal.items.map((item) => item.read))}
            term={step.proposal.term}
            items={step.proposal.items}
            onRetake={readPhoto}
          />
        )}
      </ScrollView>
    </ThemedView>
  );
}

function PhotoButtons({ onPick }: { onPick: (source: PhotoSource) => void }) {
  return (
    <View style={styles.group}>
      <Button label="Take a photo" onPress={() => onPick('camera')} />
      <Button label="Choose a screenshot" variant="secondary" onPress={() => onPick('library')} />
    </View>
  );
}

function TermChoice({
  terms,
  reading,
  onChoose,
}: {
  terms: string[];
  reading: ScheduleReading;
  onChoose: (reading: ScheduleReading, term: string) => void;
}) {
  return (
    <View style={styles.group}>
      <ThemedText>We couldn’t see the Term on this Schedule. Which Term is it for?</ThemedText>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {terms.map((term) => (
          <ChoiceChip key={term} label={term} selected={false} onPress={() => onChoose(reading, term)} />
        ))}
      </View>
    </View>
  );
}

/** How adding one proposed Section went, once the Student confirms. */
type AddState = { kind: 'idle' } | { kind: 'adding' } | { kind: 'added' } | { kind: 'failed'; message: string };

/** A Section the import proposes adding, as the Student has left it on the review screen. */
type Choice = { section: MatchedSection; keep: boolean; state: AddState };

function Review({
  term,
  items,
  onRetake,
}: {
  term: { id: string; name: string };
  items: ProposedItem[];
  onRetake: (source: PhotoSource) => void;
}) {
  // Keyed by each item's position in `items`.
  const [choices, setChoices] = useState<Record<number, Choice>>(() =>
    Object.fromEntries(
      items.flatMap((item, index) =>
        item.outcome === 'add' ? [[index, { section: item.section, keep: true, state: { kind: 'idle' } }]] : [],
      ),
    ),
  );
  const [confirmed, setConfirmed] = useState(false);

  const update = (index: number, change: Partial<Choice>) =>
    setChoices((previous) => ({ ...previous, [index]: { ...previous[index], ...change } }));

  const toAdd = Object.entries(choices).filter(([, choice]) => choice.keep);
  const adding = toAdd.some(([, choice]) => choice.state.kind === 'adding');
  const allAdded = confirmed && toAdd.every(([, choice]) => choice.state.kind === 'added');

  async function add(index: number, section: MatchedSection) {
    update(index, { state: { kind: 'adding' } });
    try {
      await addSection(section.id);
      update(index, { state: { kind: 'added' } });
    } catch (cause) {
      update(index, { state: { kind: 'failed', message: errorMessage(cause, 'Could not add that Section.') } });
    }
  }

  async function confirm() {
    setConfirmed(true);
    // One at a time, each on its own: one that fails doesn't stop the rest.
    for (const [index, choice] of toAdd) {
      if (choice.state.kind !== 'added') {
        await add(Number(index), choice.section);
      }
    }
  }

  return (
    <View style={styles.group}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {term.name.toUpperCase()}
      </ThemedText>
      {items.length === 0 && <ThemedText>We didn’t find any classes in this photo.</ThemedText>}

      {items.map((item, index) => {
        const choice = choices[index];
        if (choice) {
          return (
            <ProposedSectionCard
              key={index}
              choice={choice}
              termId={term.id}
              confirmed={confirmed}
              onToggle={() => update(index, { keep: !choice.keep })}
              onSwap={(section) => update(index, { section })}
              onRetry={() => add(index, choice.section)}
            />
          );
        }
        return <OtherItemCard key={index} item={item} />;
      })}

      {allAdded ? (
        <>
          <ThemedText accessibilityRole="alert">
            {toAdd.length === 1 ? 'Section added.' : `${toAdd.length} Sections added.`} You’re in their Section Chats.
          </ThemedText>
          <Button label="Done" onPress={() => router.back()} />
        </>
      ) : (
        !confirmed && (
          <Button
            label={
              toAdd.length === 0
                ? 'No Sections to add'
                : `Add ${toAdd.length === 1 ? 'this Section' : `these Sections (${toAdd.length})`}`
            }
            disabled={toAdd.length === 0}
            busy={adding}
            onPress={confirm}
          />
        )
      )}
      {!confirmed && (
        <View style={styles.group}>
          <ThemedText type="small" themeColor="textSecondary">
            Something missing or wrong? Try a clearer photo.
          </ThemedText>
          <Button label="Retake photo" variant="secondary" onPress={() => onRetake('camera')} />
          <Button label="Choose another screenshot" variant="secondary" onPress={() => onRetake('library')} />
        </View>
      )}
    </View>
  );
}

function ProposedSectionCard({
  choice,
  termId,
  confirmed,
  onToggle,
  onSwap,
  onRetry,
}: {
  choice: Choice;
  termId: string;
  confirmed: boolean;
  onToggle: () => void;
  onSwap: (section: MatchedSection) => void;
  onRetry: () => void;
}) {
  const theme = useTheme();
  const [swapping, setSwapping] = useState(false);
  const { section, keep, state } = choice;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, opacity: keep ? 1 : 0.55 }]}>
      <CourseHeading course={section.course} />
      <ThemedText type="smallBold">
        {section.sectionCode} · Class {section.classNumber}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {section.instructor ?? 'Instructor TBA'}
      </ThemedText>

      {state.kind === 'added' && <ThemedText type="smallBold">Added</ThemedText>}
      {state.kind === 'failed' && (
        <>
          <ThemedText themeColor="danger" accessibilityRole="alert">
            Couldn’t add: {state.message}
          </ThemedText>
          <Button label="Try again" variant="secondary" onPress={onRetry} />
        </>
      )}

      {!confirmed && (
        <>
          <Button
            label={keep ? 'Don’t add this Section' : 'Add this Section after all'}
            variant="secondary"
            onPress={onToggle}
          />
          {keep && !swapping && (
            <Button label="It’s a different Section" variant="secondary" onPress={() => setSwapping(true)} />
          )}
          {keep && swapping && (
            <SwapPicker
              courseId={section.course.id}
              termId={termId}
              currentId={section.id}
              onChoose={(chosen) => {
                onSwap({ ...chosen, course: section.course });
                setSwapping(false);
              }}
              onCancel={() => setSwapping(false)}
            />
          )}
        </>
      )}
    </View>
  );
}

/** The other Sections of the same Course in the Term, to swap a mismatched one for. */
function SwapPicker({
  courseId,
  termId,
  currentId,
  onChoose,
  onCancel,
}: {
  courseId: string;
  termId: string;
  currentId: string;
  onChoose: (section: Omit<MatchedSection, 'course'>) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const { state } = useAsyncData(() => listSections(courseId, termId), [courseId, termId], 'Could not load the Sections.');
  const others = state.status === 'loaded' ? state.data.filter((section) => section.id !== currentId) : [];

  return (
    <View style={styles.group}>
      <ThemedText type="smallBold">Which Section are you in?</ThemedText>
      {state.status === 'loading' && <ActivityIndicator />}
      {state.status === 'error' && <ThemedText themeColor="danger">{state.message}</ThemedText>}
      {state.status === 'loaded' && others.length === 0 && (
        <ThemedText themeColor="textSecondary">This Course has no other Sections this Term.</ThemedText>
      )}
      {others.map((section) => (
        <View key={section.id} style={[styles.card, { backgroundColor: theme.background }]}>
          <SectionDetails section={section} />
          <Button
            label="Use this Section"
            variant="secondary"
            onPress={() =>
              onChoose({
                id: section.id,
                classNumber: section.classNumber,
                sectionCode: section.sectionCode,
                instructor: section.instructor,
              })
            }
          />
        </View>
      ))}
      <Button label="Keep the Section we found" variant="secondary" onPress={onCancel} />
    </View>
  );
}

/** "PSYCH 10000 · 01-LEC", from whatever the photo showed. */
function describeRead(read: ReadClass): string {
  const course = [read.subject, read.number].filter(Boolean).join(' ');
  return [course || read.title || 'A class', read.sectionCode].filter(Boolean).join(' · ');
}

const outcomeLabels: Record<ProposedItem['outcome'], string> = {
  add: 'Will be added',
  already_added: 'Already in your Schedule',
  not_found: 'Not found: add it by searching',
  other_campus: 'Not on your Home Campus',
};

/** A class the import won't add, and why. */
function OtherItemCard({ item }: { item: ProposedItem }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      {'section' in item ? (
        <CourseHeading course={item.section.course} />
      ) : (
        <ThemedText type="smallBold">{describeRead(item.read)}</ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {outcomeLabels[item.outcome]}
      </ThemedText>
      {item.outcome === 'not_found' && (
        <Button label="Search for it" variant="secondary" onPress={() => router.push('/add-section')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.four,
    padding: Spacing.three,
  },
  group: {
    gap: Spacing.two,
  },
  reading: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.five,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
  },
});
