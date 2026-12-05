'use client';

import { isAssistantChat, watchAssistantQuestions } from '@cuny-connect/shared/assistant';
import { useChatAlerts } from '@cuny-connect/shared/chat-alerts';
import { takeJump } from '@cuny-connect/shared/chat-library';
import { channelImage, clubIdFromCid, tagAnnouncement, untagAnnouncement } from '@cuny-connect/shared/club-tools';
import { useAnnouncementIds, useClubRole } from '@cuny-connect/shared/use-club-tools';
import { useUnreadBoundary } from '@cuny-connect/shared/use-unread-boundary';
import { ArrowLeftIcon, BookOpenIcon, InfoIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import type { Channel as StreamChannel } from 'stream-chat';
import {
  Channel,
  MessageComposer,
  MessageList,
  useChannelMembersState,
  useChannelPreviewInfo,
  useChatContext,
  WithComponents,
} from 'stream-chat-react';

import { CatchUpBar } from '@/components/chat/catch-up-bar';
import { AnnouncementContext, ChatMessageActions, type AnnouncementTools } from '@/components/chat/message-actions';
import { ChatBubbleContent } from '@/components/chat/message-parts';
import { PageSpinner } from '@/components/page-spinner';
import { ProfilePhoto } from '@/components/profile-photo';
import { WithChat } from '@/lib/chat';
import { chatDetailsHref } from '@/lib/routes';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';

const MESSAGE_OVERRIDES = { MessageBubbleContent: ChatBubbleContent, MessageActions: ChatMessageActions };
// CUNYConnect can't read files, so the Assistant Chat's composer has no attachment button.
const ASSISTANT_OVERRIDES = { ...MESSAGE_OVERRIDES, AttachmentSelector: () => null };

/** One chat: a Section, Club, Direct Message or the Student's own Assistant Chat. */
export default function ChatPage() {
  const cid = decodeURIComponent(useParams<{ cid: string }>().cid);
  return (
    // Fills the window between the top bar and tab bar on narrow screens, and the whole height on wide ones.
    <main className="flex h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] flex-col md:h-dvh">
      <WithChat>
        <Conversation key={cid} cid={cid} />
      </WithChat>
    </main>
  );
}

function Conversation({ cid }: { cid: string }) {
  const { client } = useChatContext();
  const { setOpenChat } = useChatAlerts();
  const [type, id] = cid.split(':');
  const channel = useMemo(() => client.channel(type, id), [client, type, id]);
  const assistantChat = isAssistantChat(channel.id);

  // While this chat is open, its new messages don't pop up as toasts.
  useEffect(() => {
    setOpenChat(cid);
    return () => setOpenChat(null);
  }, [cid, setOpenChat]);

  // The Student's own questions to CUNYConnect, asked here, go to the server.
  useEffect(
    () =>
      watchAssistantQuestions(supabase, channel, client.userID, (message) =>
        toast.error("CUNYConnect couldn't answer", { description: message }),
      ),
    [channel, client.userID],
  );

  // Noted before <Channel> mounts, because opening the chat marks every message read (#63).
  const { ready, boundary } = useUnreadBoundary(channel, client.userID);

  // In a Club Chat, Officers can pin messages as announcements. The database refuses anyone else.
  const clubId = clubIdFromCid(cid);
  const officer = Boolean(useClubRole(supabase, clubId)?.officerTitle);
  const { ids: announcementIds, refresh: refreshAnnouncements } = useAnnouncementIds(supabase, clubId);
  useRefetchOnFocus(refreshAnnouncements);
  const announcements = useMemo<AnnouncementTools>(
    () => ({
      officer,
      announcementIds,
      toggle: (message, tagged) => {
        if (!clubId) return;
        (tagged ? untagAnnouncement(supabase, clubId, message.id) : tagAnnouncement(supabase, clubId, message))
          .then(refreshAnnouncements)
          .catch((cause: unknown) =>
            toast.error("Couldn't save that", {
              description: cause instanceof Error ? cause.message : 'Check your connection and try again.',
            }),
          );
      },
    }),
    [officer, announcementIds, clubId, refreshAnnouncements],
  );

  // Opened from search, "Show in chat" or a shared answer: once loaded, scroll to that message.
  useEffect(() => {
    if (!ready) return;
    const messageId = takeJump(cid);
    if (!messageId) return;
    let live = true;
    const unavailable = () => {
      if (live) {
        toast.error("Couldn't open that message", {
          description: 'It may no longer be available. You can still browse the chat.',
        });
      }
    };
    channel
      .watch()
      .then(async () => {
        if (live && !(await channel.messagePaginator.jumpToMessage(messageId))) unavailable();
      })
      .catch(unavailable);
    return () => {
      live = false;
    };
  }, [cid, channel, ready]);

  return (
    <>
      <ChatHeader channel={channel} assistantChat={assistantChat} />
      {/* A one-to-one chat with CUNYConnect has nothing to catch up on. */}
      {!assistantChat && <CatchUpBar cid={cid} boundary={boundary} />}
      {ready ? (
        <div className="min-h-0 flex-1">
          <AnnouncementContext value={announcements}>
            <WithComponents overrides={assistantChat ? ASSISTANT_OVERRIDES : MESSAGE_OVERRIDES}>
              <Channel channel={channel}>
                <div className="flex h-full flex-col">
                  <MessageList />
                  <MessageComposer />
                </div>
              </Channel>
            </WithComponents>
          </AnnouncementContext>
        </div>
      ) : (
        <PageSpinner />
      )}
    </>
  );
}

/** Back to Communities, then who or what this chat is, with a way into its details. */
function ChatHeader({ channel, assistantChat }: { channel: StreamChannel; assistantChat: boolean }) {
  const { client } = useChatContext();
  const { displayTitle, displayImage } = useChannelPreviewInfo({ channel });
  const members = useChannelMembersState(channel);
  const others = Object.values(members ?? {}).filter((member) => member.user?.id !== client.userID);
  // start-direct-message gives every Direct Message an id starting with "dm-".
  const dmWith = channel.id?.startsWith('dm-') && others.length === 1 ? others[0].user : null;
  const memberCount = channel.data?.member_count ?? Object.keys(members ?? {}).length;
  const title = displayTitle ?? 'Chat';

  let body;
  if (assistantChat) {
    body = (
      <div className="flex min-w-0 items-center gap-2.5">
        <ProfilePhoto uri={displayImage ?? null} size={36} />
        <h1 className="truncate text-lg font-semibold">{title}</h1>
      </div>
    );
  } else if (dmWith) {
    body = (
      <Link href={`/students/${dmWith.id}`} className="flex min-w-0 items-center gap-2.5 rounded-lg hover:opacity-80">
        <ProfilePhoto uri={dmWith.image ?? null} size={36} />
        <h1 className="truncate text-lg font-semibold">{dmWith.name ?? title}</h1>
      </Link>
    );
  } else {
    const image = channelImage(channel);
    body = (
      <Link
        href={chatDetailsHref(channel.cid)}
        aria-label={`${title}, ${memberCount} members. Chat details`}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg hover:opacity-80">
        {image ? (
          <ProfilePhoto uri={image} size={36} />
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
            <BookOpenIcon aria-hidden className="size-4.5 text-muted-foreground" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {memberCount} {memberCount === 1 ? 'member' : 'members'}
          </p>
        </div>
        <InfoIcon aria-hidden className="size-5 text-primary" />
      </Link>
    );
  }

  return (
    <header className="flex items-center gap-2 border-b px-2 py-2">
      <title>{`${title} · CUNY Connect`}</title>
      <Link
        href="/chats"
        aria-label="Back to Communities"
        className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted">
        <ArrowLeftIcon className="size-5" />
      </Link>
      {body}
    </header>
  );
}
