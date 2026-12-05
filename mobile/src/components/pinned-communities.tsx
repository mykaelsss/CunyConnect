import { createContext, useCallback, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import { Alert, Pressable, StyleSheet, View, type AlertButton } from 'react-native';
import type { Channel } from 'stream-chat';
import {
  ChannelAvatar,
  useChannelPreviewData,
  useChannelPreviewDisplayName,
  useChannelsContext,
  useChatContext,
  useComponentsContext,
  type ChannelPreviewViewProps,
} from 'stream-chat-expo';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** iPhone Messages allows 9 pinned conversations; so do we. */
export const MAX_PINNED = 9;

type PinsValue = {
  /** Pinned chats, top to bottom. */
  pinned: Channel[];
  pinnedCids: Set<string>;
  refresh: () => Promise<void>;
  /** The long-press menu: Pin, or for a pinned chat Move left, Move right and Unpin. */
  openMenu: (channel: Channel, title: string) => void;
};

const PinsContext = createContext<PinsValue | null>(null);

export function usePins() {
  const value = useContext(PinsContext);
  if (!value) throw new Error('usePins needs a PinsProvider');
  return value;
}

/**
 * Holds the signed-in Student's pinned chats. Stream stores a pin on each channel membership
 * (channel.pin() / channel.unpin()) with the time it was pinned, like a pinned_at column on a Rails join model
 * that the chat service keeps for us. Pins follow the Student to every device with no table of our own.
 * The order is oldest pin first, so moving a chat re-pins the chats from that point down in the new order.
 */
export function PinsProvider({ children }: PropsWithChildren) {
  const { client } = useChatContext();
  const [pinned, setPinned] = useState<Channel[]>([]);

  const refresh = useCallback(async () => {
    try {
      const channels = await client.queryChannelsAndHydrate(
        {
          filter_conditions: { members: { $in: [client.userID!] }, pinned: true },
          sort: [{ field: 'pinned_at', direction: 1 }],
          limit: MAX_PINNED,
        },
        {},
      );
      setPinned(channels);
    } catch (error) {
      // A failed pin lookup must never break the list: show no pins and log why.
      console.warn('Could not load pinned communities', error);
    }
  }, [client]);

  const run = useCallback(
    async (failure: string, work: () => Promise<unknown>) => {
      try {
        await work();
      } catch {
        Alert.alert(failure);
      }
      await refresh();
    },
    [refresh],
  );

  const move = useCallback(
    (from: number, to: number) => {
      const order = [...pinned];
      const [moved] = order.splice(from, 1);
      order.splice(to, 0, moved);
      setPinned(order); // Show the new order straight away; Stream catches up below.
      void run('Could not move this community. Try again.', async () => {
        // Re-pin, one at a time, every chat from the first changed spot down, so their pin times follow the new order.
        for (const channel of order.slice(Math.min(from, to))) {
          await channel.unpin();
          await channel.pin();
        }
      });
    },
    [pinned, run],
  );

  const openMenu = useCallback(
    (channel: Channel, title: string) => {
      const index = pinned.findIndex((c) => c.cid === channel.cid);
      if (index === -1) {
        if (pinned.length >= MAX_PINNED) {
          Alert.alert('Pins are full', `You can pin up to ${MAX_PINNED} communities. Unpin one first.`);
          return;
        }
        Alert.alert(title, undefined, [
          { text: 'Pin', onPress: () => void run('Could not pin this community. Try again.', () => channel.pin()) },
          { text: 'Cancel', style: 'cancel' },
        ]);
        return;
      }
      const buttons: AlertButton[] = [];
      if (index > 0) buttons.push({ text: 'Move left', onPress: () => move(index, index - 1) });
      if (index < pinned.length - 1) buttons.push({ text: 'Move right', onPress: () => move(index, index + 1) });
      buttons.push(
        { text: 'Unpin', onPress: () => void run('Could not unpin this community. Try again.', () => channel.unpin()) },
        { text: 'Cancel', style: 'cancel' },
      );
      Alert.alert(title, undefined, buttons);
    },
    [pinned, run, move],
  );

  const value = useMemo(
    () => ({ pinned, pinnedCids: new Set(pinned.map((c) => c.cid)), refresh, openMenu }),
    [pinned, refresh, openMenu],
  );
  return <PinsContext.Provider value={value}>{children}</PinsContext.Provider>;
}

/** Pins per row, like iPhone Messages. */
const PINS_PER_ROW = 3;

/** The pinned chats above the pills as big round avatars, 3 to a row, in pin order. A short last row is centered. */
export function PinnedList({ onOpen }: { onOpen: (channel: Channel) => void }) {
  const { pinned } = usePins();
  if (pinned.length === 0) return null;
  const rows: Channel[][] = [];
  for (let i = 0; i < pinned.length; i += PINS_PER_ROW) rows.push(pinned.slice(i, i + PINS_PER_ROW));
  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0].cid} style={styles.gridRow}>
          {row.map((channel) => (
            <PinnedAvatar key={channel.cid} channel={channel} onOpen={onOpen} />
          ))}
        </View>
      ))}
    </View>
  );
}

function PinnedAvatar({ channel, onOpen }: { channel: Channel; onOpen: (channel: Channel) => void }) {
  const { client } = useChatContext();
  const { openMenu } = usePins();
  const theme = useTheme();
  // The same live unread count Stream's own list uses, shown as a dot like Messages.
  const { unread } = useChannelPreviewData(channel, client);
  const title = useChannelPreviewDisplayName(channel).trim() || 'Community';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${title}`}
      accessibilityHint="Long press to move or unpin"
      onPress={() => onOpen(channel)}
      onLongPress={() => openMenu(channel, title)}
      style={({ pressed }) => [styles.pin, { opacity: pressed ? 0.6 : 1 }]}>
      <View>
        <ChannelAvatar channel={channel} size="2xl" showBorder={false} />
        {unread ? <View style={[styles.unreadDot, { backgroundColor: theme.accent }]} /> : null}
      </View>
      <ThemedText type="small" numberOfLines={1} style={styles.pinLabel}>
        {title}
      </ThemedText>
    </Pressable>
  );
}

/**
 * A chat in Stream's list, with long-press for the pin menu. Pinned chats return nothing here because they
 * already show above the pills.
 */
export function PinnableRow(props: ChannelPreviewViewProps) {
  // Stream hands the row only the channel and its counts; the tap handler lives on the list's context.
  const { onSelect, maxUnreadCount } = useChannelsContext();
  const { pinnedCids } = usePins();
  if (pinnedCids.has(props.channel.cid)) return null;
  return (
    <ChatRow
      channel={props.channel}
      unread={props.unread}
      lastMessage={props.lastMessage}
      maxUnreadCount={maxUnreadCount}
      onPress={() => onSelect?.(props.channel)}
    />
  );
}

/** Stream's chat row rebuilt from its own pieces, because Stream's row has no long press. */
function ChatRow({
  channel,
  unread,
  lastMessage,
  maxUnreadCount,
  onPress,
}: Pick<ChannelPreviewViewProps, 'channel' | 'unread' | 'lastMessage' | 'maxUnreadCount'> & { onPress: () => void }) {
  const { openMenu } = usePins();
  const theme = useTheme();
  const { ChannelPreviewAvatar, ChannelPreviewMessage, ChannelPreviewStatus, ChannelPreviewTitle, ChannelPreviewUnreadCount } =
    useComponentsContext();
  const title = useChannelPreviewDisplayName(channel).trim() || 'Community';

  return (
    <Pressable
      onPress={onPress}
      onLongPress={() => openMenu(channel, title)}
      accessibilityHint="Long press to pin, unpin or move"
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.backgroundElement : 'transparent' }]}>
      <ChannelPreviewAvatar channel={channel} size="xl" />
      <View style={styles.content}>
        <View style={styles.upper}>
          <View style={styles.title}>
            <ChannelPreviewTitle channel={channel} />
          </View>
          <ChannelPreviewStatus channel={channel} lastMessage={lastMessage} />
          <ChannelPreviewUnreadCount channel={channel} maxUnreadCount={maxUnreadCount ?? 99} unread={unread} />
        </View>
        <ChannelPreviewMessage channel={channel} lastMessage={lastMessage} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { gap: Spacing.three, paddingVertical: Spacing.two },
  gridRow: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four },
  pin: { width: 96, alignItems: 'center', gap: Spacing.one },
  pinLabel: { textAlign: 'center' },
  unreadDot: { position: 'absolute', top: 2, left: 2, width: 16, height: 16, borderRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, marginHorizontal: 8, borderRadius: 16 },
  content: { flex: 1, gap: 2 },
  upper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1 },
});
