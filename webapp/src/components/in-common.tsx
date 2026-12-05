'use client';

import { getInCommon, type InCommonItem } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { BookOpenIcon, CalendarIcon, UsersRoundIcon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';

import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

type Group = {
  kind: InCommonItem['kind'];
  icon: LucideIcon;
  /** The headline: names the one thing when there is one, counts them when there are more. */
  sentence: (items: InCommonItem[]) => string;
};

const groups: Group[] = [
  {
    kind: 'section',
    icon: BookOpenIcon,
    sentence: (items) =>
      items.length === 1 ? 'You took a class together' : `You've taken ${items.length} classes together`,
  },
  {
    kind: 'club',
    icon: UsersRoundIcon,
    sentence: (items) => (items.length === 1 ? `You're both in ${items[0].label}` : `You're both in ${items.length} clubs`),
  },
  {
    kind: 'event',
    icon: CalendarIcon,
    sentence: (items) =>
      items.length === 1 ? 'You both went to an event' : `You've been to ${items.length} events together`,
  },
];

/**
 * "In common" on another Student's profile: friendly sentences, such as "You've taken 2 classes together", each
 * with the classes, Clubs or Events underneath. Hidden on your own profile, while loading, on error and when empty.
 */
export function InCommon({ studentId }: { studentId: string }) {
  const me = useSignedInStudent();
  const isMe = !me || me.id === studentId;
  const { state } = useAsyncData(
    () => (isMe ? Promise.resolve([]) : getInCommon(supabase, studentId)),
    [studentId, isMe],
    'Could not load what you have in common.',
  );
  if (isMe || state.status !== 'loaded' || state.data.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-muted p-4">
      <h2 className="text-sm font-bold tracking-wide text-muted-foreground">IN COMMON</h2>
      {groups.map(({ kind, icon: Icon, sentence }) => {
        const items = state.data.filter((item) => item.kind === kind);
        if (items.length === 0) return null;
        // A single Club is already named in the sentence, so it needs no list underneath.
        const listed = kind === 'club' && items.length === 1 ? [] : items;
        return (
          <div key={kind} className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/12">
              <Icon aria-hidden className="size-4 text-primary" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-sm font-semibold">{sentence(items)}</p>
              {listed.map((item) => {
                const text = item.detail ? `${item.label} · ${item.detail}` : item.label;
                return kind === 'event' ? (
                  <Link key={item.id} href={`/event/${item.id}`} className="text-sm text-primary hover:underline">
                    {text}
                  </Link>
                ) : (
                  <p key={item.id} className="text-sm text-muted-foreground">
                    {text}
                  </p>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}
