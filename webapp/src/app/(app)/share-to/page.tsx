'use client';

import { channelImage } from '@cuny-connect/shared/club-tools';
import { startDirectMessage } from '@cuny-connect/shared/direct-messages';
import { inviteClassmate } from '@cuny-connect/shared/events';
import { clearShare, peekShare, sendShare } from '@cuny-connect/shared/share';
import { profilePhotoUrl, searchStudents, type StudentSearchResult } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Channel } from 'stream-chat';
import { useChatContext } from 'stream-chat-react';

import { TextField } from '@/components/text-field';
import { WithChat } from '@/lib/chat';
import { confirmAction } from '@/lib/confirm';
import { chatHref } from '@/lib/routes';
import { PageColumn, PageHeader } from '@/components/page-header';
import { ProfilePhoto } from '@/components/profile-photo';
import { supabase } from '@/lib/supabase/browser';

const SEARCH_DELAY_MS = 250;
const CHAT_LIMIT = 30;

export default function SharePage() {
  return (
    <PageColumn>
      <PageHeader title="Share to" />
      <WithChat>
        <ShareTo />
      </WithChat>
    </PageColumn>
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
  const router = useRouter();
  const [error, setError] = useState('');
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
    return <p>Nothing to share. Choose Share on a Post or an event first.</p>;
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
      router.replace(chatHref(channel.cid));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not share. Try again.');
      setSendingTo(null);
    }
  };

  function row(target: Target) {
    return (
      <button
        key={target.key}
        disabled={!!sendingTo}
        className="flex w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-muted"
        onClick={async () => {
          if (await confirmAction('Send to ' + target.name + '?', item!.title, 'Send')) await send(target);
        }}
      >
        <ProfilePhoto size={40} uri={target.image} />
        <span>
          {target.name}
          <small className="block">{target.subtitle}</small>
        </span>
        {sendingTo === target.key && 'Sending…'}
      </button>
    );
  }
  return (
    <>
      <strong>{item.title}</strong>
      <TextField
        label="Send to"
        placeholder="Search chats and Students"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <section>
        <h2 className="font-semibold">Chats</h2>
        {chats.status === 'loading' && 'Loading chats…'}
        {chats.status === 'error' && <p role="alert">{chats.message}</p>}
        {chatTargets.map(row)}
      </section>
      {searchedQuery && (
        <section>
          <h2 className="font-semibold">Students</h2>
          {students.status === 'loading' && 'Searching…'}
          {students.status === 'error' && <p role="alert">{students.message}</p>}
          {studentTargets.map(row)}
          {students.status === 'loaded' && !studentTargets.length && <p>No Students match your search.</p>}
        </section>
      )}
    </>
  );
}
