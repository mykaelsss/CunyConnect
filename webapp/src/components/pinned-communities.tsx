'use client';

import { EllipsisIcon } from 'lucide-react';
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Channel, ChannelStateData } from 'stream-chat';
import {
  ChannelAvatar,
  useChannelListItemContext,
  useChannelPreviewInfo,
  useChatContext,
  useStateStore,
} from 'stream-chat-react';
import { toast } from 'sonner';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** iPhone Messages allows 9 pinned conversations; so do we. */
export const MAX_PINNED = 9;

type PinsValue = {
  /** Pinned chats, in pin order. */
  pinned: Channel[];
  pinnedCids: Set<string>;
  refresh: () => Promise<void>;
  pin: (channel: Channel) => void;
  unpin: (channel: Channel) => void;
  move: (from: number, to: number) => void;
};

const PinsContext = createContext<PinsValue | null>(null);

export function usePins() {
  const value = use(PinsContext);
  if (!value) throw new Error('usePins needs a PinsProvider');
  return value;
}

/**
 * Holds the signed-in Student's pinned chats. Stream stores a pin on each channel membership
 * (channel.pin() / channel.unpin()) with the time it was pinned, so pins follow the Student to every device,
 * the phone included, with no table of our own.
 * The order is oldest pin first, so moving a chat re-pins the chats from that point on in the new order.
 */
export function PinsProvider({ children }: { children: ReactNode }) {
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
        toast.error(failure);
      }
      await refresh();
    },
    [refresh],
  );

  const pin = useCallback(
    (channel: Channel) => {
      if (pinned.length >= MAX_PINNED) {
        toast.error('Pins are full', { description: `You can pin up to ${MAX_PINNED} communities. Unpin one first.` });
        return;
      }
      void run('Could not pin this community. Try again.', () => channel.pin());
    },
    [pinned.length, run],
  );

  const unpin = useCallback(
    (channel: Channel) => void run('Could not unpin this community. Try again.', () => channel.unpin()),
    [run],
  );

  const move = useCallback(
    (from: number, to: number) => {
      const order = [...pinned];
      const [moved] = order.splice(from, 1);
      order.splice(to, 0, moved);
      setPinned(order); // Show the new order straight away; Stream catches up below.
      void run('Could not move this community. Try again.', async () => {
        // Re-pin, one at a time, every chat from the first changed spot on, so their pin times follow the new order.
        for (const channel of order.slice(Math.min(from, to))) {
          await channel.unpin();
          await channel.pin();
        }
      });
    },
    [pinned, run],
  );

  const value = useMemo(
    () => ({ pinned, pinnedCids: new Set(pinned.map((c) => c.cid)), refresh, pin, unpin, move }),
    [pinned, refresh, pin, unpin, move],
  );
  return <PinsContext value={value}>{children}</PinsContext>;
}

/** The pin menu's items for one chat: Pin, or for a pinned chat Move left, Move right and Unpin. */
function PinMenuItems({ channel }: { channel: Channel }) {
  const { pinned, pin, unpin, move } = usePins();
  const index = pinned.findIndex((c) => c.cid === channel.cid);
  if (index === -1) {
    return <DropdownMenuItem onSelect={() => pin(channel)}>Pin</DropdownMenuItem>;
  }
  return (
    <>
      {index > 0 && <DropdownMenuItem onSelect={() => move(index, index - 1)}>Move left</DropdownMenuItem>}
      {index < pinned.length - 1 && (
        <DropdownMenuItem onSelect={() => move(index, index + 1)}>Move right</DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={() => unpin(channel)}>Unpin</DropdownMenuItem>
    </>
  );
}

/**
 * Takes the place of Stream's row action buttons, which show on hover or focus: one button that opens the pin menu.
 * Stream's own menu pins too, but behind our back, so the pinned chats above the list would not update.
 */
export function PinActionButton() {
  const { channel } = useChannelListItemContext();
  const { displayTitle } = useChannelPreviewInfo({ channel });
  const [open, setOpen] = useState(false);
  const title = displayTitle?.trim() || 'Community';
  return (
    <div
      className={cn(
        'str-chat__channel-list-item__action-buttons',
        open && 'str-chat__channel-list-item__action-buttons--active',
      )}>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          aria-label={`Pin options for ${title}`}
          className="flex size-8 items-center justify-center rounded-full hover:bg-accent">
          <EllipsisIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="max-w-60 truncate">{title}</DropdownMenuLabel>
          <PinMenuItems channel={channel} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Picks the signed-in Student's unread count out of a channel's state, as Stream's rows do. */
function unreadSelector(userId: string | undefined) {
  return ({ read }: ChannelStateData) => ({ unread: userId ? (read[userId]?.unread_messages ?? 0) : 0 });
}

/** Pins per row, like iPhone Messages. */
const PINS_PER_ROW = 3;

/** The pinned chats above the pills as big round avatars, 3 to a row, in pin order. */
export function PinnedList({ onOpen }: { onOpen: (channel: Channel) => void }) {
  const { pinned } = usePins();
  const { theme } = useChatContext();
  if (pinned.length === 0) return null;
  return (
    // str-chat and the theme class give Stream's avatars the variables they're drawn with.
    <ul
      aria-label="Pinned communities"
      className={cn('str-chat mx-auto grid w-full max-w-90 justify-center gap-x-4 gap-y-3 bg-transparent py-2', theme)}
      style={{ gridTemplateColumns: `repeat(${Math.min(pinned.length, PINS_PER_ROW)}, 6rem)` }}>
      {pinned.map((channel) => (
        <li key={channel.cid}>
          <PinnedAvatar channel={channel} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function PinnedAvatar({ channel, onOpen }: { channel: Channel; onOpen: (channel: Channel) => void }) {
  const { displayTitle, displayImage, groupChannelDisplayInfo } = useChannelPreviewInfo({ channel });
  // The same live unread count Stream's rows use, shown as a dot like Messages.
  const userId = channel.getClient().userID;
  const selectUnread = useMemo(() => unreadSelector(userId), [userId]);
  const { unread } = useStateStore(channel.state, selectUnread);
  const title = displayTitle?.trim() || 'Community';
  return (
    <div className="group relative flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => onOpen(channel)}
        aria-label={`Open ${title}${unread ? `, ${unread} unread` : ''}`}
        className="flex w-24 flex-col items-center gap-1 rounded-xl p-1 transition-opacity hover:opacity-70">
        <span className="relative">
          <ChannelAvatar
            aria-hidden
            displayMembers={groupChannelDisplayInfo?.members}
            imageUrl={displayImage}
            userName={title}
            size="2xl"
          />
          {!!unread && <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-primary" />}
        </span>
        <span className="w-full truncate text-center text-sm">{title}</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Pin options for ${title}`}
          className="absolute top-0 right-1 flex size-7 items-center justify-center rounded-full bg-background opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 max-md:opacity-100">
          <EllipsisIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel className="max-w-60 truncate">{title}</DropdownMenuLabel>
          <PinMenuItems channel={channel} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
