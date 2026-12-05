'use client';

import { ArrowLeftIcon, ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useChatContext } from 'stream-chat-react';

import { ProfilePhoto } from '@/components/profile-photo';
import { Spinner } from '@/components/ui/spinner';
import { WithChat } from '@/lib/chat';
import { chatDetailsHref } from '@/lib/routes';

type Member = { id: string; name: string; image: string | null };

/** Everyone in a chat, opened from "N members" in its details. A Classmate opens their profile. */
export default function ChatMembersPage() {
  const cid = decodeURIComponent(useParams<{ cid: string }>().cid);
  return (
    <main className="mx-auto w-full max-w-170 px-4 pb-10 md:pt-4">
      <title>Members · CUNY Connect</title>
      <header className="flex items-center gap-2 py-2">
        <Link
          href={chatDetailsHref(cid)}
          aria-label="Back to chat details"
          className="flex size-10 items-center justify-center rounded-full hover:bg-muted">
          <ArrowLeftIcon className="size-5" />
        </Link>
        <h1 className="text-xl font-semibold">Members</h1>
      </header>
      <WithChat>
        <MemberList key={cid} cid={cid} />
      </WithChat>
    </main>
  );
}

function MemberList({ cid }: { cid: string }) {
  const { client } = useChatContext();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const [type, id] = cid.split(':');
    // Up to 300 Students, from Stream's member list.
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
        list.sort((a, b) => (a.id === client.userID ? -1 : b.id === client.userID ? 1 : a.name.localeCompare(b.name)));
        setMembers(list);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [client, cid]);

  if (failed) {
    return <p className="py-8 text-center text-muted-foreground">Couldn’t load the members. Check your connection and try again.</p>;
  }
  if (!members) {
    return (
      <div className="flex justify-center py-8">
        <Spinner className="size-5 text-muted-foreground" />
      </div>
    );
  }
  return (
    <ul className="flex flex-col">
      {members.map((member) => {
        const isYou = member.id === client.userID;
        const body = (
          <>
            <ProfilePhoto uri={member.image} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{member.name}</span>
              {isYou && <span className="block text-sm text-muted-foreground">You</span>}
            </span>
          </>
        );
        return (
          <li key={member.id}>
            {isYou ? (
              <div className="flex items-center gap-3 px-1 py-2">{body}</div>
            ) : (
              <Link href={`/students/${member.id}`} className="flex items-center gap-3 rounded-lg px-1 py-2 hover:bg-muted/50">
                {body}
                <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
