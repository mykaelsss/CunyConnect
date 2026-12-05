import { channelImage } from '@cuny-connect/shared/club-tools';
import { startDirectMessage } from '@cuny-connect/shared/direct-messages';
import { inviteClassmate } from '@cuny-connect/shared/events';
import { clearShare, peekShare, sendShare } from '@cuny-connect/shared/share';
import { profilePhotoUrl, searchStudents, type StudentSearchResult } from '@cuny-connect/shared/students';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Channel } from 'stream-chat';
import { useChatContext } from 'stream-chat-expo';

import { ProfilePhoto } from '@/components/profile-photo';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { WithChat } from '@/lib/chat';
import { supabase } from '@/lib/supabase';

/** How long to wait after the Student stops typing before searching. */
const SEARCH_DELAY_MS = 250;
const CHAT_LIMIT = 30;

/**
 * Opened from a Post's or an event's Share button: pick one of your chats (a Section, Club or DM) or find a
 * Student on your Home Campus, and the item goes there as a preview card. Like POST /chats/:id/shares in Rails.
 */
export default function ShareToScreen() {
  return (
    <ThemedView style={styles.screen}>
      <WithChat>
        <ShareTo />
      </WithChat>
    </ThemedView>
  );
}

type Target = {
  key: string;
  name: string;
  image: string | null;
  subtitle?: string;
  /** The one other Student, when this is a DM: sharing an event with them also invites them to it. */
  inviteeId?: string;
  channel: () => Promise<Channel>;
};

/** The other Student in a DM (channel id dm-…), or undefined for a Section or Club chat. */
function dmPartner(channel: Channel, myId: string | undefined): string | undefined {
  if (!channel.id?.startsWith('dm-')) return undefined;
  const others = Object.values(channel.state.members).filter((member) => member.user?.id !== myId);
  return others.length === 1 ? others[0].user?.id : undefined;
}

/** A chat's name as the Chats list shows it: its own name, or for a DM, the other people in it. */
function chatName(channel: Channel, myId: string | undefined): string {
  const data = channel.data as { name?: unknown; custom?: { name?: unknown } } | undefined;
  const name = data?.name ?? data?.custom?.name;
  if (typeof name === 'string' && name.trim()) return name.trim();
  const others = Object.values(channel.state.members)
    .filter((member) => member.user?.id !== myId)
    .map((member) => member.user?.name ?? 'Student');
  return others.join(', ') || 'Chat';
}

function chatPhoto(channel: Channel, myId: string | undefined): string | null {
  const image = channelImage(channel);
  if (image) return image;
  const other = Object.values(channel.state.members).find((member) => member.user?.id !== myId);
  return typeof other?.user?.image === 'string' ? other.user.image : null;
}

function ShareTo() {
  const { client } = useChatContext();
  const [item] = useState(peekShare);
  const [query, setQuery] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');
  const [sendingTo, setSendingTo] = useState<string | null>(null);

  useEffect(() => clearShare, []);
  useEffect(() => {
    const timer = setTimeout(() => setSearchedQuery(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  // Like a Mongo query: channels where my id is in members, most recent message first.
  const { state: chats } = useAsyncData(
    () =>
      client.queryChannelsAndHydrate({
        filter_conditions: { members: { $in: [client.userID!] } },
        sort: [{ field: 'last_message_at', direction: -1 }],
        limit: CHAT_LIMIT,
        state: true,
      }),
    [client],
    'Could not load your chats.',
  );
  const { state: students } = useAsyncData(
    () => searchStudents(supabase, searchedQuery),
    [searchedQuery],
    'Could not search Students.',
  );

  if (!item) {
    return (
      <View style={styles.content}>
        <ThemedText themeColor="textSecondary">Nothing to share. Tap Share on a Post or an event first.</ThemedText>
      </View>
    );
  }

  const needle = searchedQuery.toLowerCase();
  const chatTargets: Target[] =
    chats.status === 'loaded'
      ? chats.data
          .map((channel) => ({
            key: channel.cid,
            name: chatName(channel, client.userID),
            image: chatPhoto(channel, client.userID),
            inviteeId: dmPartner(channel, client.userID),
            channel: async () => channel,
          }))
          .filter((target) => !needle || target.name.toLowerCase().includes(needle))
      : [];
  const studentTargets: Target[] =
    searchedQuery !== '' && students.status === 'loaded'
      ? students.data
          .filter((student) => student.id !== client.userID)
          .map((student: StudentSearchResult) => ({
            key: `student-${student.id}`,
            name: student.name,
            image: student.photoPath ? profilePhotoUrl(supabase, student.photoPath) : null,
            subtitle: student.major ?? undefined,
            inviteeId: student.id,
            channel: async () => {
              const [type, id] = (await startDirectMessage(supabase, student.id)).split(':');
              return client.channel(type, id);
            },
          }))
      : [];

  const send = async (target: Target) => {
    setSendingTo(target.key);
    try {
      const channel = await target.channel();
      await sendShare(channel, item);
      if (item.kind === 'event' && target.inviteeId) {
        // Sharing an event with one Student also invites them, as Invite mutuals does. Best effort: the database
        // only lets you invite Classmates, so for anyone else the shared card is enough and this quietly does nothing.
        await inviteClassmate(supabase, item.id, target.inviteeId).catch(() => {});
      }
      router.dismiss();
      router.push({ pathname: '/chat/[cid]', params: { cid: channel.cid } });
    } catch (error) {
      Alert.alert(
        "Couldn't share",
        error instanceof Error ? error.message : 'Check your connection and try again.',
      );
      setSendingTo(null);
    }
  };

  const confirm = (target: Target) =>
    Alert.alert(
      `Send to ${target.name}?`,
      item.kind === 'post'
        ? `The Post by ${item.title}.`
        : target.inviteeId
          ? `${item.title}. If you're Classmates, they'll get an invite to it too.`
          : item.title,
      [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send', onPress: () => send(target) },
    ]);

  const row = (target: Target) => (
    <Pressable
      key={target.key}
      accessibilityRole="button"
      accessibilityLabel={`Share to ${target.name}`}
      disabled={sendingTo !== null}
      onPress={() => confirm(target)}
      style={({ pressed }) => [styles.result, { opacity: pressed ? 0.6 : 1 }]}>
      <ProfilePhoto uri={target.image} size={40} />
      <View style={styles.resultText}>
        <ThemedText numberOfLines={1}>{target.name}</ThemedText>
        {target.subtitle && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {target.subtitle}
          </ThemedText>
        )}
      </View>
      {sendingTo === target.key && <ActivityIndicator />}
    </Pressable>
  );

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled">
      <ThemedText type="small" numberOfLines={2}>
        {item.kind === 'post' ? `📝 Post by ${item.title}` : `📅 ${item.title}`}
      </ThemedText>
      <TextField
        label="Send to"
        hint="Your chats, or any Student on your Home Campus."
        placeholder="Search chats or Students"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="words"
        autoCorrect={false}
      />
      <ThemedText type="smallBold" themeColor="textSecondary">
        CHATS
      </ThemedText>
      {chats.status === 'loading' && <ActivityIndicator />}
      {chats.status === 'error' && <ThemedText themeColor="danger">{chats.message}</ThemedText>}
      {chats.status === 'loaded' && chatTargets.length === 0 && (
        <ThemedText themeColor="textSecondary">
          {needle ? `No chats match “${searchedQuery}”.` : 'No chats yet.'}
        </ThemedText>
      )}
      <View style={styles.results}>{chatTargets.map(row)}</View>
      {searchedQuery !== '' && (
        <>
          <ThemedText type="smallBold" themeColor="textSecondary">
            STUDENTS
          </ThemedText>
          {students.status === 'loading' && <ActivityIndicator />}
          {students.status === 'error' && <ThemedText themeColor="danger">{students.message}</ThemedText>}
          {students.status === 'loaded' && studentTargets.length === 0 && (
            <ThemedText themeColor="textSecondary">
              No Students on your Home Campus match “{searchedQuery}”.
            </ThemedText>
          )}
          <View style={styles.results}>{studentTargets.map(row)}</View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  results: { gap: Spacing.two },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  resultText: { flex: 1 },
});
