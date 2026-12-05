import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { WithChat } from '@/lib/chat';
import { useConnectedChatClient } from '@/lib/chat-platform';

type Member = { id: string; name: string; image: string | null };

/**
 * Everyone in a Section Chat, opened by tapping "N members" in its details. Tap a Classmate for their profile.
 * Route: /chat-members/messaging:section-..., like GET /chats/:cid/members in Rails.
 */
export default function ChatMembersScreen() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  return (
    <ThemedView style={styles.screen}>
      <WithChat>
        <MemberList cid={cid} />
      </WithChat>
    </ThemedView>
  );
}

function MemberList({ cid }: { cid: string }) {
  const theme = useTheme();
  const client = useConnectedChatClient();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const [type, id] = cid.split(':');
    // Asks Stream for the member list (like SELECT users JOIN memberships), up to 300 Students.
    client
      .channel(type, id)
      .queryMembers({ payload: { filter_conditions: {}, limit: 300 } })
      .then(({ members: found }) => {
        if (!live) return;
        const list = found.map((member) => ({
          id: member.user_id,
          name: member.user?.name?.trim() || 'Student',
          image: member.user?.image ?? null,
        }));
        // You first, then everyone else by name.
        list.sort((a, b) =>
          a.id === client.userID ? -1 : b.id === client.userID ? 1 : a.name.localeCompare(b.name),
        );
        setMembers(list);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [client, cid]);

  return (
    <FlatList
      data={members ?? []}
      keyExtractor={(member) => member.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        failed ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            Couldn&apos;t load the members. Check your connection and try again.
          </ThemedText>
        ) : (
          <ActivityIndicator style={styles.empty} />
        )
      }
      renderItem={({ item }) => {
        const isYou = item.id === client.userID;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isYou ? `${item.name}, you` : `${item.name}, view profile`}
            disabled={isYou}
            onPress={() => router.push({ pathname: '/students/[id]', params: { id: item.id } })}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <ProfilePhoto uri={item.image} size={44} />
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {item.name}
              </ThemedText>
              {isYou && (
                <ThemedText type="small" themeColor="textSecondary">
                  You
                </ThemedText>
              )}
            </View>
            {!isYou && (
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                size={14}
                tintColor={theme.textSecondary}
              />
            )}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.five },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  flex: { flex: 1, gap: 2 },
  empty: { textAlign: 'center', paddingVertical: Spacing.five },
  pressed: { opacity: 0.7 },
});
