import { getInCommon, type InCommonItem } from '@cuny-connect/shared/students';
import { router } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Group = {
  kind: InCommonItem['kind'];
  icon: SymbolViewProps['name'];
  /** The headline: names the one thing when there is one, counts them when there are more. */
  sentence: (items: InCommonItem[]) => string;
};

const groups: Group[] = [
  {
    kind: 'section',
    icon: { ios: 'book.closed.fill', android: 'menu_book', web: 'menu_book' },
    sentence: (items) =>
      items.length === 1 ? 'You took a class together' : `You've taken ${items.length} classes together`,
  },
  {
    kind: 'club',
    icon: { ios: 'person.3.fill', android: 'groups', web: 'groups' },
    sentence: (items) =>
      items.length === 1 ? `You're both in ${items[0].label}` : `You're both in ${items.length} clubs`,
  },
  {
    kind: 'event',
    icon: { ios: 'calendar', android: 'event', web: 'event' },
    sentence: (items) =>
      items.length === 1 ? 'You both went to an event' : `You've been to ${items.length} events together`,
  },
];

/**
 * "In common" on another Student's profile: a soft card of friendly sentences, such as
 * "You've taken 2 classes together", each with the classes, Clubs or Events underneath.
 * Hidden on your own profile, while loading, on error and when there is nothing in common.
 */
export function InCommon({ studentId }: { studentId: string }) {
  const me = useSignedInStudent();
  const theme = useTheme();
  const isMe = !me || me.id === studentId;
  const { state } = useAsyncData(
    () => (isMe ? Promise.resolve([]) : getInCommon(supabase, studentId)),
    [studentId, isMe],
    'Could not load what you have in common.',
  );

  if (isMe || state.status !== 'loaded' || state.data.length === 0) {
    return null;
  }

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heading}>
        IN COMMON
      </ThemedText>
      {groups.map(({ kind, icon, sentence }) => {
        const items = state.data.filter((item) => item.kind === kind);
        if (items.length === 0) return null;
        // A single Club is already named in the sentence, so it needs no list underneath.
        const listed = kind === 'club' && items.length === 1 ? [] : items;
        return (
          <View key={kind} style={styles.row}>
            <View style={[styles.icon, { backgroundColor: theme.accent + '1F' }]}>
              <SymbolView name={icon} size={16} tintColor={theme.accent} />
            </View>
            <View style={styles.text}>
              <ThemedText type="smallBold">{sentence(items)}</ThemedText>
              {listed.map((item) => (
                <Pressable
                  key={item.id}
                  disabled={kind !== 'event'}
                  accessibilityRole={kind === 'event' ? 'link' : undefined}
                  onPress={() => router.push({ pathname: '/event/[id]', params: { id: item.id } })}
                  style={({ pressed }) => pressed && styles.pressed}>
                  <ThemedText type="small" themeColor={kind === 'event' ? 'accent' : 'textSecondary'}>
                    {item.detail ? `${item.label} · ${item.detail}` : item.label}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 16,
  },
  heading: {
    letterSpacing: 0.8,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  pressed: {
    opacity: 0.6,
  },
});
