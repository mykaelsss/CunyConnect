'use client';

import { PenSquareIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, use, useEffect, useMemo, useState } from 'react';
import { ChannelPaginator, type Channel, type PaginatorState } from 'stream-chat';
import { ChannelList, ChannelListItem, useChatContext, useStateStore, WithComponents } from 'stream-chat-react';

import { ChoiceChip } from '@/components/choice-chip';
import { CommunitySearch } from '@/components/community-search';
import { PinActionButton, PinnedList, PinsProvider, usePins } from '@/components/pinned-communities';
import { WithChat } from '@/lib/chat';
import { chatHref } from '@/lib/routes';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';

export default function CommunitiesPage() {
  return (
    <main className="mx-auto w-full max-w-170 pb-10 md:pt-6">
      <title>Communities · CUNY Connect</title>
      <header className="flex items-center justify-between gap-2 px-4 py-2">
        <h1 className="text-2xl font-semibold">Communities</h1>
        <Link
          href="/find-students"
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-primary hover:bg-muted">
          <PenSquareIcon aria-hidden className="size-4" />
          New message
        </Link>
      </header>
      <WithChat>
        <CommunitySearch>
          <PinsProvider>
            <MyChannels />
          </PinsProvider>
        </CommunitySearch>
      </WithChat>
    </main>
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
 * Stream's own chat row, shown only when the chat is in the chosen pill (or no pill is picked) and isn't pinned,
 * since pinned chats already show above the pills. Opening it goes to the chat's own page.
 * Stream reads its component overrides once, so this row stays the same and looks the pill up from context.
 */
function CommunityRow({ item }: { item: unknown }) {
  const channel = item as Channel;
  const category = use(PillContext);
  const { pinnedCids } = usePins();
  const router = useRouter();
  if (category && categoryOf(channel) !== category) return null;
  if (pinnedCids.has(channel.cid)) return null;
  return <ChannelListItem channel={channel} onSelect={() => router.push(chatHref(channel.cid))} />;
}

/** With a pill picked, the list keeps loading pages until at least this many chats in it show, or none are left. */
const MIN_PILL_ROWS = 12;

const selectPage = ({ items, hasMoreTail, isLoading }: PaginatorState<Channel>) => ({ items, hasMoreTail, isLoading });

const ROW_OVERRIDES = { ListItem: CommunityRow, ChannelListItemActionButtons: PinActionButton };

/**
 * Every channel the signed-in Student is a member of, newest message first, with unread counts.
 * The pills narrow it to Sections, Clubs or DMs; with none picked, every chat shows.
 * Pinned chats sit above the pills as big avatars instead of in the list.
 */
function MyChannels() {
  const { client } = useChatContext();
  const router = useRouter();
  const [category, setCategory] = useState<Category | null>(null);
  const { pinnedCids, refresh: refreshPins } = usePins();

  // Load the Student's pins once the list opens.
  useEffect(() => {
    void refreshPins();
  }, [refreshPins]);

  // Channels where the Student is a member, sorted by their latest message.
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

  // Coming back to the browser tab refreshes the list in the background, so a Section Chat joined elsewhere shows up.
  // keepPreviousItems + silent keeps the current chats on screen instead of flashing an empty list.
  useRefetchOnFocus(() => {
    void refreshPins();
    void paginator.executeQuery({ reset: 'yes', keepPreviousItems: true, silent: true });
  });

  // The pills filter the loaded chats here in the browser, since a chat's kind is only in its id. A page of mostly
  // other kinds would leave a pill short or empty, so keep loading pages while too few chats in it show.
  const { items, hasMoreTail, isLoading } = useStateStore(paginator.state, selectPage);
  const shown = category
    ? (items ?? []).filter((channel) => categoryOf(channel) === category && !pinnedCids.has(channel.cid)).length
    : null;
  useEffect(() => {
    if (shown !== null && items && shown < MIN_PILL_ROWS && hasMoreTail && !isLoading) void paginator.toTail();
  }, [shown, items, hasMoreTail, isLoading, paginator]);
  const pillLabel = PILLS.find((pill) => pill.key === category)?.label;

  return (
    <div className="flex flex-col">
      <PinnedList onOpen={(channel) => router.push(chatHref(channel.cid))} />
      <div role="radiogroup" aria-label="Show" className="flex gap-2 px-4 pb-2">
        {PILLS.map((pill) => (
          <ChoiceChip
            key={pill.key}
            label={pill.label}
            selected={category === pill.key}
            onSelect={() => setCategory(category === pill.key ? null : pill.key)}
          />
        ))}
      </div>
      <PillContext value={category}>
        <WithComponents overrides={ROW_OVERRIDES}>
          <ChannelList paginator={paginator} listboxProps={{ 'aria-label': 'Your chats' }} />
        </WithComponents>
      </PillContext>
      {shown === 0 && items && !hasMoreTail && !isLoading && (
        <p className="px-4 py-8 text-center text-muted-foreground">No {pillLabel} chats here yet.</p>
      )}
    </div>
  );
}
