import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAsyncData } from '@/hooks/use-async-data';
import { useSignedInStudent } from '@/lib/session';
import { getInCommon, type InCommonItem } from '@/lib/students';

const groups: { kind: InCommonItem['kind']; title: string }[] = [
  { kind: 'section', title: 'Sections' },
  { kind: 'club', title: 'Clubs' },
  { kind: 'event', title: 'Events you are both going to' },
];

/**
 * "In common" on another Student's profile: Sections taken together, shared Clubs and Events both are Going to.
 * Hidden on your own profile, while loading, on error and when there is nothing in common.
 */
export function InCommon({ studentId }: { studentId: string }) {
  const me = useSignedInStudent();
  const isMe = !me || me.id === studentId;
  const { state } = useAsyncData(
    () => (isMe ? Promise.resolve([]) : getInCommon(studentId)),
    [studentId, isMe],
    'Could not load what you have in common.',
  );

  if (isMe || state.status !== 'loaded' || state.data.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <ThemedText type="subtitle">In common</ThemedText>
      {groups.map(({ kind, title }) => {
        const items = state.data.filter((item) => item.kind === kind);
        if (items.length === 0) return null;
        return (
          <View key={kind} style={styles.group}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {title}
            </ThemedText>
            {items.map((item) => (
              <Pressable
                key={item.id}
                disabled={kind !== 'event'}
                accessibilityRole={kind === 'event' ? 'button' : undefined}
                onPress={() => router.push({ pathname: '/event/[id]', params: { id: item.id } })}
                style={({ pressed }) => pressed && styles.pressed}>
                <ThemedText>{item.label}</ThemedText>
                {item.detail && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {item.detail}
                  </ThemedText>
                )}
              </Pressable>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  group: {
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.6,
  },
});
