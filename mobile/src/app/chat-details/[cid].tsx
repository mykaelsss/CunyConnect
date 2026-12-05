import {
  collectShared,
  loadHistory,
  requestJump,
  searchChat,
  COURSE_DOCS,
  type CourseDocKind,
  shareCourseDoc,
  forwardText,
  stageForward,
  type SharedPhoto,
  type SharedResource,
} from '@cuny-connect/shared/chat-library';
import {
  clubIdFromCid,
  isPastClubEvent,
  loadAnnouncements,
  loadClubEvents,
  loadOfficers,
  type Announcement,
  type ClubEvent,
  channelImage,
  type ClubRole,
  type Officer,
} from '@cuny-connect/shared/club-tools';
import { useClubRole } from '@cuny-connect/shared/use-club-tools';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { convertTimestampToDate, type Channel as StreamChannel, type MessageResponse } from 'stream-chat';
import { useChannelPreviewDisplayName, useChatContext } from 'stream-chat-expo';

import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { AnnouncementCard, ClubEventRow, OfficerRow, SectionHeading } from '@/components/club-rows';
import { PhotoViewer } from '@/components/photo-viewer';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { WithChat } from '@/lib/chat';
import { hasFilePicker, pickDocuments } from '@/lib/file-picker';
import { supabase } from '@/lib/supabase';

type Tab = 'resources' | 'photos';
type ResourceFilter = 'all' | 'file' | 'link';

/**
 * A Section Chat's details: search its messages, mute it, find its Course syllabus, and browse what was shared in it.
 * Resources lists only files and links (study guides, PDFs, docs), so they are easy to find again.
 * A Club Chat has no syllabus; instead it shows the Club's events and Announcements, and Officers also get
 * Email blast, Create event and (in the chat's long-press menu) Tag as announcement.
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
  const { width } = useWindowDimensions();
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
  // Select mode: tick the syllabus, book and Resources to forward several at once (keyed by SharedResource.key).
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Record<string, SharedResource>>({});
  const chatName = useChannelPreviewDisplayName(channel) || 'a CUNYConnect chat';
  const clubId = clubIdFromCid(cid);
  const clubRole = useClubRole(supabase, clubId);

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
  const trimmed = query.trim();
  const searchResults = useChatSearch(client, cid, trimmed, history);

  const picked = Object.values(selected);
  const toggle = (resource: SharedResource) =>
    setSelected((current) => {
      const next = { ...current };
      if (next[resource.key]) delete next[resource.key];
      else next[resource.key] = resource;
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected({});
  };
  const forward = () => {
    const what = picked.length === 1 ? picked[0].title : `${picked.length} resources`;
    Alert.alert(`Forward ${what}`, undefined, [
      {
        text: 'Send to a Student',
        onPress: () => {
          stageForward(chatName, picked);
          stopSelecting();
          router.push('/forward-resources');
        },
      },
      {
        text: 'Share outside the app',
        onPress: () => {
          Share.share({ message: forwardText(chatName, picked) }).catch(() => {});
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const showInChat = (messageId: string) => {
    requestJump(cid, messageId);
    router.back();
  };

  // One list for every mode (Resources, Photos, search results). Swapping in a different list on the first typed
  // letter would rebuild the header with the search box in it, which drops the keyboard.
  const photoSize = (width - 2 * Spacing.three - 2 * 2) / 3;
  const rows: Row[] = trimmed
    ? (searchResults ?? []).map((message) => ({
        kind: 'result',
        key: message.id,
        message,
      }))
    : tab === 'resources'
      ? resources.map((resource) => ({
          kind: 'resource',
          key: resource.key,
          resource,
        }))
      : chunk(shared.photos, 3).map((photos) => ({
          kind: 'photos',
          key: photos[0].key,
          photos,
        }));

  const header = (
    <View style={styles.headerBlock}>
      <ChatSummary channel={channel} club={Boolean(clubId)} />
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
      {!trimmed && (
        <>
          {(shared.syllabus || shared.book || shared.resources.length > 0) && (
            <View style={styles.selectBar}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                {selecting ? 'Tick what you want to forward.' : 'Forward files and links to other Students.'}
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                onPress={selecting ? stopSelecting : () => setSelecting(true)}
                hitSlop={8}>
                <ThemedText type="smallBold" style={{ color: theme.accent }}>
                  {selecting ? 'Cancel' : 'Select'}
                </ThemedText>
              </Pressable>
            </View>
          )}
          {clubId ? (
            <ClubPanel clubId={clubId} role={clubRole} onShowInChat={showInChat} />
          ) : (
            <>
              {(['syllabus', 'book'] as const).map((kind) => (
                <CourseDocCard
                  key={kind}
                  kind={kind}
                  channel={channel}
                  doc={shared[kind]}
                  loading={history === null && !loadError}
                  onShared={(message) => setHistory((current) => [message, ...(current ?? [])])}
                  onShowInChat={showInChat}
                  selecting={selecting}
                  checked={Boolean(shared[kind] && selected[shared[kind].key])}
                  onToggle={toggle}
                />
              ))}
            </>
          )}
          <View style={[styles.tabs, { backgroundColor: theme.backgroundElement }]}>
            <TabButton
              label={`Resources (${shared.resources.length})`}
              selected={tab === 'resources'}
              onPress={() => setTab('resources')}
            />
            <TabButton
              label={`Photos (${shared.photos.length})`}
              selected={tab === 'photos'}
              onPress={() => setTab('photos')}
            />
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

  const empty = trimmed ? (
    searchResults === null ? (
      <ActivityIndicator style={styles.loading} />
    ) : (
      <Empty text={`No messages match "${trimmed}".`} />
    )
  ) : loadError ? (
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
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        // Start below the native header instead of under it (like the app's other scrolling screens).
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        renderItem={({ item: row }) => {
          if (row.kind === 'resource') {
            return (
              <ResourceRow
                resource={row.resource}
                onShowInChat={() => showInChat(row.resource.messageId)}
                selecting={selecting}
                checked={Boolean(selected[row.resource.key])}
                onToggle={() => toggle(row.resource)}
              />
            );
          }
          if (row.kind === 'photos') {
            return (
              <View style={styles.gridRow}>
                {row.photos.map((photo) => (
                  <Pressable
                    key={photo.key}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Photo from ${photo.senderName}`}
                    onPress={() => setViewing(photo)}>
                    <Image
                      source={{ uri: photo.uri }}
                      style={{ width: photoSize, height: photoSize }}
                      contentFit="cover"
                    />
                  </Pressable>
                ))}
              </View>
            );
          }
          return <SearchResultRow message={row.message} onPress={() => showInChat(row.message.id)} />;
        }}
      />
      {selecting && (
        <View style={[styles.forwardBar, { backgroundColor: theme.backgroundElement }]}>
          <Button
            label={picked.length ? `Forward (${picked.length})` : 'Forward'}
            disabled={!picked.length}
            onPress={forward}
          />
        </View>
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

type Row =
  | { kind: 'resource'; key: string; resource: SharedResource }
  | { kind: 'photos'; key: string; photos: SharedPhoto[] }
  | { kind: 'result'; key: string; message: MessageResponse };

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += size) rows.push(items.slice(index, index + size));
  return rows;
}

/** What each Course document card says and shows. */
const COURSE_DOC_CARD: Record<
  CourseDocKind,
  { noun: string; emptyHint: string; icon: SymbolViewProps['name'] }
> = {
  syllabus: {
    noun: 'syllabus',
    emptyHint: 'Not uploaded yet. Upload the syllabus PDF so Classmates can find it here.',
    icon: { ios: 'list.bullet.clipboard', android: 'assignment', web: 'assignment' },
  },
  book: {
    noun: 'book',
    emptyHint: 'Not uploaded yet. Upload the required book (or a photo of its cover) so Classmates can find it here.',
    icon: { ios: 'book.closed', android: 'menu_book', web: 'menu_book' },
  },
};

/**
 * A Section's Course document (its syllabus or the book needed for the course), kept apart from Resources so it is
 * always one tap away. With none shared yet, any member can upload one; it is posted in the chat too, and the newest one wins.
 */
function CourseDocCard({
  kind,
  channel,
  doc: syllabus,
  loading,
  onShared,
  onShowInChat,
  selecting,
  checked,
  onToggle,
}: {
  kind: CourseDocKind;
  channel: StreamChannel;
  doc: SharedResource | null;
  loading: boolean;
  onShared: (message: MessageResponse) => void;
  onShowInChat: (messageId: string) => void;
  selecting: boolean;
  checked: boolean;
  onToggle: (doc: SharedResource) => void;
}) {
  const theme = useTheme();
  const [uploading, setUploading] = useState(false);
  const card = COURSE_DOC_CARD[kind];
  const label = COURSE_DOCS[kind].label;
  // Like the chat's file button: only offered when the Student may upload here and this app build has the picker.
  const capabilities = channel.data?.own_capabilities;
  const canUpload = hasFilePicker && (!capabilities || capabilities.includes('upload-file'));

  const upload = async () => {
    const [file] = await pickDocuments({ multiple: false });
    if (!file) return;
    setUploading(true);
    try {
      onShared(await shareCourseDoc(channel, kind, file));
    } catch {
      Alert.alert(`Couldn't upload the ${card.noun}`, 'Check your connection and try again.');
    } finally {
      setUploading(false);
    }
  };

  const action = selecting ? (
    syllabus ? (
      <Checkmark checked={checked} />
    ) : null
  ) : uploading ? (
    <ActivityIndicator />
  ) : canUpload && !loading ? (
    <Pressable accessibilityRole="button" onPress={upload} hitSlop={8}>
      <ThemedText type="smallBold" style={{ color: theme.accent }}>
        {syllabus ? 'Replace' : 'Upload'}
      </ThemedText>
    </Pressable>
  ) : null;

  return (
    // In select mode the whole card is the checkbox, not just the title in the middle.
    <Pressable
      disabled={!(selecting && syllabus)}
      onPress={() => syllabus && onToggle(syllabus)}
      accessible={false}
      style={[styles.syllabus, { backgroundColor: theme.backgroundElement }]}>
      <View style={[styles.rowIcon, { backgroundColor: theme.background }]}>
        <SymbolView
          name={card.icon}
          size={20}
          tintColor={theme.accent}
        />
      </View>
      {syllabus ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${selecting ? 'Select' : 'Open'} the ${label.toLowerCase()}, ${syllabus.title}`}
          accessibilityState={selecting ? { checked } : undefined}
          onPress={() => (selecting ? onToggle(syllabus) : Linking.openURL(syllabus.url).catch(() => {}))}
          onLongPress={() => onShowInChat(syllabus.messageId)}
          style={({ pressed }) => [styles.flex, pressed && styles.pressed]}>
          <ThemedText type="smallBold">{label}</ThemedText>
          <ThemedText type="small" numberOfLines={1}>
            {syllabus.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {syllabus.senderName} · {shortDate(syllabus.sentAt)}
          </ThemedText>
        </Pressable>
      ) : (
        <View style={styles.flex}>
          <ThemedText type="smallBold">{label}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {loading
              ? 'Checking this chat...'
              : canUpload
                ? card.emptyHint
                : 'Not uploaded yet.'}
          </ThemedText>
        </View>
      )}
      {action}
    </Pressable>
  );
}

/**
 * A Club Chat's Club section: for Officers, Email blast and Create event; for everyone in the Club, its events
 * (tap one for the Events tab's event screen; Back returns here) and its Announcements (tap to see it in the chat).
 */
function ClubPanel({
  clubId,
  role,
  onShowInChat,
}: {
  clubId: string;
  role: ClubRole | null;
  onShowInChat: (messageId: string) => void;
}) {
  const [events, setEvents] = useState<ClubEvent[] | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null);
  const [officers, setOfficers] = useState<Officer[] | null>(null);
  const officer = Boolean(role?.officerTitle);
  const clubName = role?.clubName ?? undefined;

  // Reload whenever this screen comes back into view, so a just-created event or just-tagged message shows up.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      loadClubEvents(supabase, clubId)
        .then((list) => live && setEvents(list))
        .catch(() => live && setEvents([]));
      loadAnnouncements(supabase, clubId)
        .then((list) => live && setAnnouncements(list))
        .catch(() => live && setAnnouncements([]));
      loadOfficers(supabase, clubId)
        .then((list) => live && setOfficers(list))
        .catch(() => live && setOfficers([]));
      return () => {
        live = false;
      };
    }, [clubId]),
  );

  // Only a preview here, so a busy Club doesn't bury the rest of the screen: the newest 2 Announcements and the next
  // 3 events, each with "See all" for the full list on its own screen.
  const upcoming = (events ?? []).filter((event) => !isPastClubEvent(event));
  const shownEvents = (upcoming.length ? upcoming : (events ?? [])).slice(0, 3);

  return (
    <View style={styles.clubPanel}>
      {officer && (
        <View style={styles.officerTools}>
          <ToolButton
            icon={{
              ios: 'envelope.badge.fill',
              android: 'forward_to_inbox',
              web: 'forward_to_inbox',
            }}
            label="Email blast"
            onPress={() =>
              router.push({
                pathname: '/email-blast/[clubId]',
                params: { clubId, clubName: clubName ?? '' },
              })
            }
          />
          <ToolButton
            icon={{
              ios: 'calendar.badge.plus',
              android: 'event',
              web: 'event',
            }}
            label="Create event"
            onPress={() =>
              router.push({
                pathname: '/host-event',
                params: { clubId, clubName: clubName ?? '' },
              })
            }
          />
        </View>
      )}
      {officer && (
        <ThemedText type="small" themeColor="textSecondary">
          You’re {role?.officerTitle}. Long-press a message in the chat to pin it as an announcement.
        </ThemedText>
      )}

      <SectionHeading title="Officers" />
      {officers === null ? (
        <ActivityIndicator />
      ) : officers.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          No officers listed yet.
        </ThemedText>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.officers}>
          {officers.map((item) => (
            <OfficerRow key={item.studentId} officer={item} />
          ))}
        </ScrollView>
      )}

      <SectionHeading
        title="Announcements"
        count={announcements?.length}
        onSeeAll={
          announcements && announcements.length > 2
            ? () =>
                router.push({
                  pathname: '/club-announcements/[clubId]',
                  params: { clubId },
                })
            : undefined
        }
      />
      {announcements === null ? (
        <ActivityIndicator />
      ) : announcements.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          No announcements yet.
        </ThemedText>
      ) : (
        announcements
          .slice(0, 2)
          .map((item) => (
            <AnnouncementCard key={item.messageId} item={item} lines={2} onPress={() => onShowInChat(item.messageId)} />
          ))
      )}

      <SectionHeading
        title="Events"
        count={events?.length}
        onSeeAll={
          events && events.length > shownEvents.length
            ? () =>
                router.push({
                  pathname: '/club-events/[clubId]',
                  params: { clubId },
                })
            : undefined
        }
      />
      {events === null ? (
        <ActivityIndicator />
      ) : events.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {officer ? 'No events yet. Tap Create event to add one; it shows in the Events tab too.' : 'No events yet.'}
        </ThemedText>
      ) : (
        shownEvents.map((event) => <ClubEventRow key={event.id} event={event} past={isPastClubEvent(event)} />)
      )}
    </View>
  );
}

function ToolButton({
  icon,
  label,
  onPress,
}: {
  icon: {
    ios: 'envelope.badge.fill' | 'calendar.badge.plus';
    android: string;
    web: string;
  };
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.tool, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
      <View style={[styles.toolIcon, { backgroundColor: theme.background }]}>
        <SymbolView name={icon as never} size={22} tintColor={theme.accent} />
      </View>
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
}

/** The chat's name and member count at the top. */
function ChatSummary({ channel, club }: { channel: StreamChannel; club: boolean }) {
  const theme = useTheme();
  const title = useChannelPreviewDisplayName(channel).trim() || 'Chat';
  const memberCount = channel.data?.member_count ?? 0;
  return (
    <View style={styles.summary}>
      <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
        {channelImage(channel) ? (
          // A Club's logo, when it has one.
          <Image source={{ uri: channelImage(channel)! }} style={styles.badgeImage} contentFit="cover" />
        ) : (
          <SymbolView
            name={
              club
                ? { ios: 'person.3.fill', android: 'groups', web: 'groups' }
                : { ios: 'book.fill', android: 'menu_book', web: 'menu_book' }
            }
            size={28}
            tintColor={theme.accent}
          />
        )}
      </View>
      <ThemedText type="subtitle" style={styles.centered} numberOfLines={2}>
        {title}
      </ThemedText>
      {memberCount > 0 && (
        // Tap to see who is in the chat.
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Shows everyone in this chat"
          onPress={() =>
            router.push({
              pathname: '/chat-members/[cid]',
              params: { cid: channel.cid },
            })
          }
          hitSlop={8}
          style={({ pressed }) => [styles.members, pressed && styles.pressed]}>
          <ThemedText type="small" style={{ color: theme.accent }}>
            {memberCount === 1 ? '1 member' : `${memberCount} members`}
          </ThemedText>
          <SymbolView
            name={{
              ios: 'chevron.right',
              android: 'chevron_right',
              web: 'chevron_right',
            }}
            size={11}
            tintColor={theme.accent}
          />
        </Pressable>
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
        name={
          muted
            ? {
                ios: 'bell.slash.fill',
                android: 'notifications_off',
                web: 'notifications_off',
              }
            : {
                ios: 'bell.fill',
                android: 'notifications',
                web: 'notifications',
              }
        }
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
/** A ticked or empty circle for select mode. */
function Checkmark({ checked }: { checked: boolean }) {
  const theme = useTheme();
  return (
    <SymbolView
      name={
        checked
          ? { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }
          : { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' }
      }
      size={24}
      tintColor={checked ? theme.accent : theme.textSecondary}
    />
  );
}

function ResourceRow({
  resource,
  onShowInChat,
  selecting,
  checked,
  onToggle,
}: {
  resource: SharedResource;
  onShowInChat: () => void;
  selecting: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const icon =
    resource.kind === 'file'
      ? ({
          ios: 'doc.fill',
          android: 'description',
          web: 'description',
        } as const)
      : ({ ios: 'link', android: 'link', web: 'link' } as const);
  return (
    <Pressable
      accessibilityRole={selecting ? 'checkbox' : 'link'}
      accessibilityLabel={`${selecting ? 'Select' : 'Open'} ${resource.title}`}
      accessibilityState={selecting ? { checked } : undefined}
      onPress={() => (selecting ? onToggle() : Linking.openURL(resource.url).catch(() => {}))}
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
      {selecting ? (
        <Checkmark checked={checked} />
      ) : (
        <Pressable accessibilityRole="button" onPress={onShowInChat} hitSlop={8}>
          <ThemedText type="small" style={{ color: theme.accent }}>
            Show in chat
          </ThemedText>
        </Pressable>
      )}
    </Pressable>
  );
}

/**
 * Messages matching the search box, from Stream's message search (like a full-text WHERE on the server), newest first.
 * Waits for a pause in typing. Returns null while a search is on its way.
 * If Stream's search is unavailable, it falls back to the history already loaded on this screen.
 */
function useChatSearch(
  client: ReturnType<typeof useChatContext>['client'],
  cid: string,
  trimmed: string,
  history: MessageResponse[] | null,
): MessageResponse[] | null {
  const [results, setResults] = useState<{
    query: string;
    messages: MessageResponse[];
  } | null>(null);

  useEffect(() => {
    if (!trimmed) return;
    let live = true;
    const timer = setTimeout(() => {
      searchChat(client, cid, trimmed)
        .catch(() => {
          const needle = trimmed.toLowerCase();
          return [...(history ?? [])].reverse().filter((message) => message.text?.toLowerCase().includes(needle));
        })
        .then((messages) => live && setResults({ query: trimmed, messages }));
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [client, cid, trimmed, history]);

  return results?.query === trimmed ? results.messages : null;
}

function SearchResultRow({ message, onPress }: { message: MessageResponse; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Shows this message in the chat"
      onPress={onPress}
      style={({ pressed }) => [styles.result, pressed && styles.pressed]}>
      <ThemedText type="small" themeColor="textSecondary">
        {message.user?.name || 'Someone'} · {shortDate(convertTimestampToDate(message.created_at))}
      </ThemedText>
      <ThemedText numberOfLines={3}>{message.text}</ThemedText>
    </Pressable>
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
  headerBlock: {
    gap: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  summary: { alignItems: 'center', gap: Spacing.one },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  centered: { textAlign: 'center' },
  badgeImage: { width: 64, height: 64, borderRadius: 32 },
  members: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  muteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 14,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 16 },
  tabs: { flexDirection: 'row', padding: 3, borderRadius: 10 },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: 8,
  },
  chips: { flexDirection: 'row', gap: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridRow: { flexDirection: 'row', gap: 2, marginBottom: 2 },
  syllabus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 14,
  },
  result: { gap: 2, paddingVertical: Spacing.two },
  clubPanel: { gap: Spacing.two },
  officerTools: { flexDirection: 'row', gap: Spacing.two },
  tool: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: 14,
  },
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  officers: { gap: Spacing.two },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.three,
  },
  loading: { paddingVertical: Spacing.five },
  pressed: { opacity: 0.7 },
  selectBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  forwardBar: { padding: Spacing.three, paddingBottom: Spacing.five },
});
