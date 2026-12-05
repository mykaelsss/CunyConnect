import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { convertTimestampToDate, type Channel as StreamChannel, type MessageResponse } from 'stream-chat';
import { useChannelPreviewDisplayName, useChatContext } from 'stream-chat-expo';

import { ChoiceChip } from '@/components/choice-chip';
import { PhotoViewer } from '@/components/photo-viewer';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { WithChat } from '@/lib/chat';
import {
  collectShared,
  loadHistory,
  requestJump,
  searchChat,
  type SharedPhoto,
  type SharedResource,
} from '@/lib/chat-library';

type Tab = 'resources' | 'photos';
type ResourceFilter = 'all' | 'file' | 'link';

/**
 * A Section Chat's details: search its messages, mute it, and browse what was shared in it.
 * Resources lists only files and links (study guides, PDFs, docs), so they are easy to find again.
 * Route: /chat-details/messaging:section-..., like GET /chats/:cid/details in Rails.
 */
export default function ChatDetailsScreen() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  return (
    <ThemedView style={styles.screen}>
      <WithChat>
        <ChatDetails cid={cid} />
      </WithChat>
    </ThemedView>
  );
}

function ChatDetails({ cid }: { cid: string }) {
  const theme = useTheme();
  const { client } = useChatContext();
  const channel = useMemo(() => {
    const [type, id] = cid.split(':');
    return client.channel(type, id);
  }, [client, cid]);

  const [history, setHistory] = useState<MessageResponse[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<Tab>('resources');
  const [filter, setFilter] = useState<ResourceFilter>('all');
  const [query, setQuery] = useState('');
  const [viewing, setViewing] = useState<SharedPhoto | null>(null);

  useEffect(() => {
    let live = true;
    loadHistory(client, cid)
      .then((messages) => live && setHistory(messages))
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, [client, cid]);

  const shared = useMemo(() => collectShared(history ?? []), [history]);
  const resources = shared.resources.filter((resource) => filter === 'all' || resource.kind === filter);

  const showInChat = (messageId: string) => {
    requestJump(cid, messageId);
    router.back();
  };

  const header = (
    <View style={styles.headerBlock}>
      <ChatSummary channel={channel} />
      <MuteRow channel={channel} />
      <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
        <SymbolView
          name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
          size={16}
          tintColor={theme.textSecondary}
        />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search messages in this chat"
          placeholderTextColor={theme.textSecondary}
          style={[styles.searchInput, { color: theme.text }]}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel="Search messages in this chat"
        />
      </View>
      {!query.trim() && (
        <>
          <View style={[styles.tabs, { backgroundColor: theme.backgroundElement }]}>
            <TabButton label={`Resources (${shared.resources.length})`} selected={tab === 'resources'} onPress={() => setTab('resources')} />
            <TabButton label={`Photos (${shared.photos.length})`} selected={tab === 'photos'} onPress={() => setTab('photos')} />
          </View>
          {tab === 'resources' && (
            <View style={styles.chips}>
              <ChoiceChip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
              <ChoiceChip label="Files" selected={filter === 'file'} onPress={() => setFilter('file')} />
              <ChoiceChip label="Links" selected={filter === 'link'} onPress={() => setFilter('link')} />
            </View>
          )}
        </>
      )}
    </View>
  );

  if (query.trim()) {
    return <SearchResults header={header} client={client} cid={cid} query={query} history={history} onPick={showInChat} />;
  }

  const empty = loadError ? (
    <Empty text="Couldn't load this chat's history. Check your connection and try again." />
  ) : history === null ? (
    <ActivityIndicator style={styles.loading} />
  ) : tab === 'resources' ? (
    <Empty text="No resources yet. Links and files shared in this chat (study guides, PDFs, docs) will show up here." />
  ) : (
    <Empty text="No photos yet." />
  );

  return (
    <>
      {tab === 'resources' ? (
        <FlatList
          key="resources"
          data={resources}
          keyExtractor={(item) => item.key}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item }) => <ResourceRow resource={item} onShowInChat={() => showInChat(item.messageId)} />}
          keyboardShouldPersistTaps="handled"
          // Start below the native header instead of under it (like the app's other scrolling screens).
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.list}
        />
      ) : (
        <PhotoGrid header={header} empty={empty} photos={shared.photos} onOpen={setViewing} />
      )}
      {viewing && (
        <PhotoViewer
          uri={viewing.uri}
          ratio={viewing.ratio}
          label={`Photo from ${viewing.senderName}`}
          visible
          onClose={() => setViewing(null)}
        />
      )}
    </>
  );
}

/** The chat's name and member count at the top. */
function ChatSummary({ channel }: { channel: StreamChannel }) {
  const theme = useTheme();
  const title = useChannelPreviewDisplayName(channel).trim() || 'Chat';
  const memberCount = channel.data?.member_count ?? 0;
  return (
    <View style={styles.summary}>
      <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
        <SymbolView name={{ ios: 'book.fill', android: 'menu_book', web: 'menu_book' }} size={28} tintColor={theme.accent} />
      </View>
      <ThemedText type="subtitle" style={styles.centered} numberOfLines={2}>
        {title}
      </ThemedText>
      {memberCount > 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          {memberCount === 1 ? '1 member' : `${memberCount} members`}
        </ThemedText>
      )}
    </View>
  );
}

/** Mute stops banners and notifications for this chat; it still gets new messages. Stream remembers it per Student. */
function MuteRow({ channel }: { channel: StreamChannel }) {
  const theme = useTheme();
  const [muted, setMuted] = useState(() => channel.muteStatus().muted);
  const [saving, setSaving] = useState(false);

  const toggle = async (next: boolean) => {
    setMuted(next);
    setSaving(true);
    try {
      if (next) await channel.mute();
      else await channel.unmute();
    } catch {
      setMuted(!next);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.muteRow, { backgroundColor: theme.backgroundElement }]}>
      <SymbolView
        name={muted ? { ios: 'bell.slash.fill', android: 'notifications_off', web: 'notifications_off' } : { ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
        size={18}
        tintColor={theme.accent}
      />
      <View style={styles.flex}>
        <ThemedText type="smallBold">Mute chat</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {muted ? 'No banners for new messages' : 'Get a banner for new messages'}
        </ThemedText>
      </View>
      <Switch value={muted} onValueChange={toggle} disabled={saving} accessibilityLabel="Mute chat" />
    </View>
  );
}

function TabButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.tab, selected && { backgroundColor: theme.background }]}>
      <ThemedText type="smallBold" themeColor={selected ? 'text' : 'textSecondary'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** One file or link. Tap to open it (PDFs and docs open in the phone's viewer); "Show in chat" jumps to where it was shared. */
function ResourceRow({ resource, onShowInChat }: { resource: SharedResource; onShowInChat: () => void }) {
  const theme = useTheme();
  const icon =
    resource.kind === 'file'
      ? ({ ios: 'doc.fill', android: 'description', web: 'description' } as const)
      : ({ ios: 'link', android: 'link', web: 'link' } as const);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open ${resource.title}`}
      onPress={() => Linking.openURL(resource.url).catch(() => {})}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={[styles.rowIcon, { backgroundColor: theme.backgroundElement }]}>
        <SymbolView name={icon} size={20} tintColor={theme.accent} />
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={2}>
          {resource.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {resource.detail}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {resource.senderName} · {shortDate(resource.sentAt)}
        </ThemedText>
      </View>
      <Pressable accessibilityRole="button" onPress={onShowInChat} hitSlop={8}>
        <ThemedText type="small" style={{ color: theme.accent }}>
          Show in chat
        </ThemedText>
      </Pressable>
    </Pressable>
  );
}

function PhotoGrid({
  header,
  empty,
  photos,
  onOpen,
}: {
  header: React.ReactElement;
  empty: React.ReactElement;
  photos: SharedPhoto[];
  onOpen: (photo: SharedPhoto) => void;
}) {
  const { width } = useWindowDimensions();
  const size = (width - 2 * Spacing.three - 2 * 2) / 3;
  return (
    <FlatList
      key="photos"
      data={photos}
      numColumns={3}
      keyExtractor={(item) => item.key}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      // Start below the native header instead of under it (like the app's other scrolling screens).
      contentInsetAdjustmentBehavior="automatic"
      renderItem={({ item }) => (
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Photo from ${item.senderName}`} onPress={() => onOpen(item)}>
          <Image source={{ uri: item.uri }} style={{ width: size, height: size }} contentFit="cover" />
        </Pressable>
      )}
    />
  );
}

/**
 * Messages matching the search box, from Stream's message search (like a full-text WHERE on the server).
 * If Stream's search is unavailable, it falls back to the history already loaded on this screen.
 */
function SearchResults({
  header,
  client,
  cid,
  query,
  history,
  onPick,
}: {
  header: React.ReactElement;
  client: ReturnType<typeof useChatContext>['client'];
  cid: string;
  query: string;
  history: MessageResponse[] | null;
  onPick: (messageId: string) => void;
}) {
  const [results, setResults] = useState<{ query: string; messages: MessageResponse[] } | null>(null);
  const trimmed = query.trim();

  useEffect(() => {
    let live = true;
    // Wait for a pause in typing, like a debounced search box.
    const timer = setTimeout(() => {
      searchChat(client, cid, trimmed)
        .catch(() => {
          const needle = trimmed.toLowerCase();
          return [...(history ?? [])].reverse().filter((message) => message.text?.toLowerCase().includes(needle));
        })
        .then((messages) => live && setResults({ query: trimmed, messages }));
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [client, cid, trimmed, history]);

  const current = results?.query === trimmed ? results.messages : null;
  return (
    <FlatList
      data={current ?? []}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      ListEmptyComponent={current === null ? <ActivityIndicator style={styles.loading} /> : <Empty text={`No messages match "${trimmed}".`} />}
      keyboardShouldPersistTaps="handled"
      // Start below the native header instead of under it (like the app's other scrolling screens).
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.list}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Shows this message in the chat"
          onPress={() => onPick(item.id)}
          style={({ pressed }) => [styles.result, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            {item.user?.name || 'Someone'} · {shortDate(convertTimestampToDate(item.created_at))}
          </ThemedText>
          <ThemedText numberOfLines={3}>{item.text}</ThemedText>
        </Pressable>
      )}
    />
  );
}

function Empty({ text }: { text: string }) {
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
      {text}
    </ThemedText>
  );
}

function shortDate(date: Date | undefined) {
  return !date ? '' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1, gap: 2 },
  list: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.five },
  headerBlock: { gap: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two },
  summary: { alignItems: 'center', gap: Spacing.one },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.one },
  centered: { textAlign: 'center' },
  muteRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: 14 },
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: 12 },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 16 },
  tabs: { flexDirection: 'row', padding: 3, borderRadius: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two, borderRadius: 8 },
  chips: { flexDirection: 'row', gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  rowIcon: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  gridRow: { gap: 2, marginBottom: 2 },
  result: { gap: 2, paddingVertical: Spacing.two },
  empty: { textAlign: 'center', paddingVertical: Spacing.five, paddingHorizontal: Spacing.three },
  loading: { paddingVertical: Spacing.five },
  pressed: { opacity: 0.7 },
});
