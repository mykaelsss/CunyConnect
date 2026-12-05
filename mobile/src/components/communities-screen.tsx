import { router, useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChannelPaginator, type Channel } from 'stream-chat';
import { ChannelList, useChatContext, WithComponents, type ChannelPreviewViewProps } from 'stream-chat-expo';

import { ChoiceChip } from '@/components/choice-chip';
import { CommunitySearch } from '@/components/community-search';
import { PinnableRow, PinnedList, PinsProvider, usePins } from '@/components/pinned-communities';
import { ProfileMenu } from '@/components/profile-menu';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { WithChat } from '@/lib/chat';

export default function CommunitiesTab() {
  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <ProfileMenu />
          <ThemedText type="subtitle" style={styles.title}>Communities</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New message"
            onPress={() => router.push('/find-students')}
            hitSlop={12}>
            <ThemedText themeColor="accent" type="smallBold">
              New message
            </ThemedText>
          </Pressable>
        </View>
        <WithChat>
          <CommunitySearch>
            <PinsProvider>
              <MyChannels />
            </PinsProvider>
          </CommunitySearch>
        </WithChat>
      </SafeAreaView>
    </ThemedView>
  );
}

type Category = 'sections' | 'clubs' | 'dms';

const PILLS: { key: Category; label: string }[] = [
  { key: 'sections', label: 'Sections' },
  { key: 'clubs', label: 'Clubs' },
  { key: 'dms', label: 'DMs' },
];

/** Which pill a chat belongs under, from its Stream channel id: section-…, club-… or dm-…. */
function categoryOf(channel: Channel): Category | null {
  const id = channel.id ?? '';
  if (id.startsWith('section-')) return 'sections';
  if (id.startsWith('club-')) return 'clubs';
  if (id.startsWith('dm-')) return 'dms';
  return null;
}

/** The chosen pill, or null for every chat. Each row reads it, so picking a pill re-renders the rows. */
const PillContext = createContext<Category | null>(null);

/**
 * Stream's own chat row, shown only when the chat is in the chosen pill (or when no pill is picked).
 * Swapping the row component is how Stream lets an app customise its list, like overriding a partial in Rails.
 * Stream reads the swap only once, so the row itself must stay the same and look the pill up from context.
 */
function CommunityRow(props: ChannelPreviewViewProps) {
  const category = useContext(PillContext);
  if (category && categoryOf(props.channel) !== category) return null;
  return <PinnableRow {...props} />;
}

const ROW_OVERRIDES = { ChannelPreview: CommunityRow };

const openChat = (channel: Channel) => router.push({ pathname: '/chat/[cid]', params: { cid: channel.cid } });

/**
 * Every channel the signed-in Student is a member of, newest message first, with unread counts.
 * The pills narrow it to Sections, Clubs or DMs; with none picked, every chat shows.
 * Pinned chats sit above the pills as big avatars instead of in the list.
 */
function MyChannels() {
  const { client } = useChatContext();
  const [category, setCategory] = useState<Category | null>(null);
  const { refresh: refreshPins } = usePins();

  // Load the Student's pins once the list opens.
  useEffect(() => {
    void refreshPins();
  }, [refreshPins]);

  // Like a Mongo query: channels where my id is in members, sorted by last_message_at desc.
  const paginator = useMemo(
    () =>
      new ChannelPaginator({
        client,
        id: 'my-chats',
        filters: { members: { $in: [client.userID!] } },
        sort: [{ field: 'last_message_at', direction: -1 }],
      }),
    [client],
  );

  // Registering the list is what makes it update live when messages arrive.
  useEffect(() => {
    client.channelManager.insertPaginator({ paginator });
    return () => {
      client.channelManager.removePaginator(paginator);
      paginator.dispose();
    };
  }, [client, paginator]);

  // Coming back to this tab refreshes the list, so a Section Chat joined from My Sections shows up without a pull to refresh.
  // Stream's added-to-channel event alone does not reliably add it.
  // A background refresh (keepPreviousItems + silent), not reload(): reload() empties the list first, which flashed
  // blank on every switch to this tab. This re-queries the first page while the current channels stay on screen.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      void refreshPins();
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void paginator.executeQuery({ reset: 'yes', keepPreviousItems: true, silent: true });
    }, [paginator, refreshPins]),
  );

  return (
    <View style={styles.screen}>
      <PinnedList onOpen={openChat} />
      <View style={styles.pills} accessibilityRole="radiogroup">
        {PILLS.map((pill) => (
          <ChoiceChip
            key={pill.key}
            label={pill.label}
            selected={category === pill.key}
            onPress={() => setCategory(category === pill.key ? null : pill.key)}
          />
        ))}
      </View>
      <PillContext.Provider value={category}>
        <WithComponents overrides={ROW_OVERRIDES}>
          <ChannelList
            paginator={paginator}
            onSelect={openChat}
          />
        </WithComponents>
      </PillContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { flex: 1 },
  pills: { flexDirection: 'row', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  header: {
    gap: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
