import { listMySections, termTabs, type MySection, type TermTab } from '@cuny-connect/shared/sections';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ProfilePhoto } from '@/components/profile-photo';
import { CourseHeading, SectionDetails } from '@/components/section-details';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** The Student's Sections, one tab per Term (opening on the current one), with the Classmates in each. */
export default function MySectionsTab() {
  const student = useSignedInStudent();
  const studentId = student?.id;
  const { state, reload } = useAsyncData(
    () => (studentId ? listMySections(supabase, studentId) : Promise.resolve([])),
    [studentId],
    'Could not load your Sections.',
  );

  // Coming back from Add Section, or from another tab, shows the Sections as they are now.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reload();
    }, [reload]),
  );

  if (!student) {
    return null;
  }
  const noSectionsYet = state.status === 'loaded' && state.data.length === 0;

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">My Sections</ThemedText>
          <View style={styles.group}>
            {addButtons(noSectionsYet).map(({ label, href }, index) => (
              <Button
                key={href}
                label={label}
                variant={index === 0 ? 'primary' : 'secondary'}
                onPress={() => router.push(href)}
              />
            ))}
          </View>

          {state.status === 'loading' && <ActivityIndicator />}
          {state.status === 'error' && (
            <View style={styles.group}>
              <ThemedText themeColor="danger" accessibilityRole="alert">
                {state.message}
              </ThemedText>
              <Button label="Try again" variant="secondary" onPress={reload} />
            </View>
          )}
          {state.status === 'loaded' && state.data.length === 0 && (
            <ThemedText themeColor="textSecondary">
              Add the Sections you are enrolled in for this Term or next, to meet your Classmates. Import them all
              at once from a photo of your CUNYfirst schedule, or add them one by one.
            </ThemedText>
          )}
          {state.status === 'loaded' && <TermTabs sections={state.data} />}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const tabLabels: Record<TermTab['when'], string> = { past: '', current: ' · Now', next: ' · Next' };

/**
 * One chip per Term, like the Events page's categories: past Terms to the left, next Term to the right.
 * It opens on the current Term, scrolled into view.
 */
/**
 * The two ways to add Sections, the main one first. With no Sections yet, importing a whole Schedule
 * from one photo is the quickest start.
 */
function addButtons(noSectionsYet: boolean) {
  const buttons = [
    { label: 'Add a Section', href: '/add-section' },
    { label: 'Import from a photo', href: '/import-schedule' },
  ] as const;
  return noSectionsYet ? [...buttons].reverse() : buttons;
}

function TermTabs({ sections }: { sections: MySection[] }) {
  const theme = useTheme();
  const { tabs, openIndex } = termTabs(sections);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = tabs.find((tab) => tab.term.id === selectedId) ?? tabs[openIndex];
  const chipRow = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(false);

  if (!selected) {
    return null;
  }
  return (
    <View style={styles.group}>
      <ScrollView
        ref={chipRow}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}>
        {tabs.map((tab, index) => {
          const isSelected = tab.term.id === selected.term.id;
          return (
            <Pressable
              key={tab.term.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => setSelectedId(tab.term.id)}
              onLayout={(event) => {
                if (index === openIndex && !scrolled.current) {
                  scrolled.current = true;
                  chipRow.current?.scrollTo({ x: Math.max(event.nativeEvent.layout.x - 40, 0), animated: false });
                }
              }}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: isSelected ? theme.backgroundSelected : theme.backgroundElement,
                  borderColor: isSelected ? theme.text : 'transparent',
                  opacity: pressed ? 0.8 : 1,
                },
              ]}>
              <ThemedText type="smallBold">{tab.term.name + tabLabels[tab.when]}</ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>
      {selected.sections.map((section) => (
        <MySectionCard key={section.id} section={section} />
      ))}
    </View>
  );
}

/** A Section with everyone in it. Sections can never be removed, so there is no Remove button. */
/** How many Classmates a card shows before "Show more". */
const COLLAPSED_CLASSMATES = 3;

function MySectionCard({ section }: { section: MySection }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const canExpand = section.classmates.length > COLLAPSED_CLASSMATES;
  const shown = expanded ? section.classmates : section.classmates.slice(0, COLLAPSED_CLASSMATES);

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.cardHeader}>
        <View style={styles.cardHeading}>
          <CourseHeading course={section.course} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Go to the ${section.course.subject} ${section.course.number} community`}
          onPress={() => router.push({ pathname: '/chat/[cid]', params: { cid: section.chatCid } })}
          hitSlop={8}
          style={({ pressed }) => [styles.chatButton, { borderColor: theme.accent, opacity: pressed ? 0.6 : 1 }]}>
          <SymbolView
            name={{ ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }}
            size={16}
            tintColor={theme.accent}
          />
          <ThemedText type="smallBold" themeColor="accent">
            Community
          </ThemedText>
        </Pressable>
      </View>
      <SectionDetails section={section} />

      <View style={styles.classmates}>
        <ThemedText type="smallBold">
          {section.classmates.length === 0
            ? 'No Classmates here yet'
            : `${section.classmates.length} ${section.classmates.length === 1 ? 'Classmate' : 'Classmates'}`}
        </ThemedText>
        {shown.map((classmate) => (
          <Pressable
            key={classmate.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${classmate.name ?? 'this Student'}'s profile`}
            onPress={() => router.push({ pathname: '/students/[id]', params: { id: classmate.id } })}
            style={({ pressed }) => [styles.classmate, { opacity: pressed ? 0.6 : 1 }]}>
            <ProfilePhoto uri={classmate.photoPath ? profilePhotoUrl(supabase, classmate.photoPath) : null} size={32} />
            <ThemedText>{classmate.name ?? 'New Student'}</ThemedText>
          </Pressable>
        ))}
        {canExpand && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded((value) => !value)}
            hitSlop={8}
            style={({ pressed }) => [styles.showMore, { opacity: pressed ? 0.6 : 1 }]}>
            <ThemedText type="smallBold" themeColor="accent">
              {expanded ? 'Show less' : `Show more (${section.classmates.length - COLLAPSED_CLASSMATES})`}
            </ThemedText>
          </Pressable>
        )}
      </View>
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
    paddingTop: Spacing.five,
  },
  group: {
    gap: Spacing.two,
  },
  card: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 16,
  },
  chips: {
    gap: Spacing.two,
  },
  chip: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  classmates: {
    gap: Spacing.two,
  },
  classmate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  cardHeading: {
    flex: 1,
  },
  chatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  showMore: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.one,
  },
});
