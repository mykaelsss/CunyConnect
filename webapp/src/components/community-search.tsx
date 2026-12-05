'use client';

import { requestJump } from '@cuny-connect/shared/chat-library';
import { findMessageMatch, searchCommunityMessages, searchGroups } from '@cuny-connect/shared/community-search';
import { startDirectMessage } from '@cuny-connect/shared/direct-messages';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { profilePhotoUrl, searchStudents, type StudentSearchResult } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { ChevronRightIcon, MessageCircleIcon, MessageSquareTextIcon, SearchIcon, UsersRoundIcon, XIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useChatContext } from 'stream-chat-react';
import { toast } from 'sonner';

import { ProfilePhoto } from '@/components/profile-photo';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { chatHref } from '@/lib/routes';
import { supabase } from '@/lib/supabase/browser';

const SEARCH_DELAY_MS = 250;

type MessagePage = Awaited<ReturnType<typeof searchCommunityMessages>>;
type Result =
  | Awaited<ReturnType<typeof searchGroups>>[number]
  | (StudentSearchResult & { kind: 'person' })
  | MessagePage['items'][number];

/** A search field over the Student's chats: typing swaps `children` (the list) for matching groups, people and messages. */
export function CommunitySearch({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('');
  const [submittedTerm, setSubmittedTerm] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const term = query.trim();

  useEffect(() => {
    if (!term) return;
    const timer = setTimeout(() => setSubmittedTerm(term), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <div className="flex flex-col">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmittedTerm(term);
        }}
        className="mx-4 mb-2 flex min-h-11.5 items-center gap-2 rounded-[10px] border border-transparent bg-muted pl-3 focus-within:border-primary">
        <SearchIcon aria-hidden className="size-4.25 shrink-0 text-muted-foreground" />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search messages, groups, and people"
          placeholder="Search messages, groups, people"
          autoComplete="off"
          className="min-h-11 flex-1 bg-transparent py-2 pr-2 text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {query.length > 0 && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setSubmittedTerm('');
              input.current?.focus();
            }}
            className="flex size-11 items-center justify-center text-muted-foreground">
            <XIcon className="size-4.5" />
          </button>
        )}
      </form>
      <div hidden={!!term}>{children}</div>
      {term ? term === submittedTerm ? <SearchResults key={term} term={term} /> : <Searching /> : null}
    </div>
  );
}

function SearchResults({ term }: { term: string }) {
  const { client } = useChatContext();
  const router = useRouter();
  const userId = client.userID!;
  const groups = useAsyncData(() => searchGroups(client, userId, term), [client, userId, term], 'Could not search groups.');
  const people = useAsyncData(() => searchStudents(supabase, term), [term], 'Could not search people.');
  const messages = useAsyncData(
    () => searchCommunityMessages(client, userId, term),
    [client, userId, term],
    'Could not search messages.',
  );
  const [more, setMore] = useState<MessagePage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [openingPerson, setOpeningPerson] = useState<string | null>(null);
  const current = useRef(false);

  useEffect(() => {
    current.current = true;
    return () => {
      current.current = false;
    };
  }, []);

  const firstPage = messages.state.status === 'loaded' ? messages.state.data : null;
  const next = more ? more.next : firstPage?.next;
  const messageItems = [...(firstPage?.items ?? []), ...(more?.items ?? [])];
  const sections = [
    { title: 'Groups', data: groups.state.status === 'loaded' ? groups.state.data : [] },
    {
      title: 'People',
      data:
        people.state.status === 'loaded'
          ? people.state.data.map((person) => ({ ...person, kind: 'person' as const }))
          : [],
    },
    { title: 'Messages', data: messageItems },
  ].filter(({ data }) => data.length > 0);
  const searches = [
    { label: 'groups', ...groups },
    { label: 'people', ...people },
    { label: 'messages', ...messages },
  ];
  const pending = searches.some(({ state }) => state.status === 'loading');
  const failed = searches.filter(({ state }) => state.status === 'error');

  async function loadMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = await searchCommunityMessages(client, userId, term, next);
      const seen = new Set(messageItems.map((item) => item.id));
      setMore({
        items: [...(more?.items ?? []), ...page.items.filter((item) => !seen.has(item.id))],
        next: page.next,
      });
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  async function open(item: Result) {
    if (openingPerson) return;
    if (item.kind !== 'person') {
      if (item.kind === 'message') requestJump(item.cid, item.id);
      router.push(chatHref(item.cid));
      return;
    }

    setOpeningPerson(item.id);
    try {
      const cid = await startDirectMessage(supabase, item.id);
      if (current.current) router.push(chatHref(cid));
    } catch (cause) {
      if (current.current) toast.error("Couldn't open chat", { description: errorMessage(cause, 'Please try again.') });
    } finally {
      if (current.current) setOpeningPerson(null);
    }
  }

  return (
    <div className="px-4 pb-6">
      {sections.map((section) => (
        <section key={section.title}>
          <h2 className="pt-4 pb-2 text-sm font-semibold">{section.title}</h2>
          <ul className="divide-y">
            {section.data.map((item) => (
              <li key={item.id}>
                <SearchRow
                  item={item}
                  term={term}
                  onOpen={() => void open(item)}
                  busy={openingPerson === item.id}
                  disabled={openingPerson !== null}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!sections.length && !pending && !failed.length && !next && (
        <p aria-live="polite" className="mt-4 text-muted-foreground">
          No matches. Try a name or a few words from the message.
        </p>
      )}
      {pending && <Searching />}
      {failed.length > 0 && (
        <SearchAction label="Retry search" onClick={() => failed.forEach(({ reload }) => reload())}>
          {`Couldn’t load ${failed.map(({ label }) => label).join(', ')}. Check your connection.`}
        </SearchAction>
      )}
      {loadingMore ? (
        <Searching />
      ) : next ? (
        <SearchAction label={moreFailed ? 'Retry more messages' : 'Load more messages'} onClick={() => void loadMore()}>
          {moreFailed ? 'Couldn’t load more messages.' : undefined}
        </SearchAction>
      ) : null}
    </div>
  );
}

function Searching() {
  return (
    <div className="mt-4 flex justify-center" role="status" aria-label="Searching">
      <Spinner className="size-6 text-primary" />
    </div>
  );
}

function SearchAction({ label, children, onClick }: { label: string; children?: string; onClick: () => void }) {
  return (
    <div className="pt-2">
      {children && (
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {children}
        </p>
      )}
      <Button variant="link" onClick={onClick} className="h-11 px-0 font-semibold">
        {label}
      </Button>
    </div>
  );
}

function SearchRow({
  item,
  term,
  onOpen,
  busy,
  disabled,
}: {
  item: Result;
  term: string;
  onOpen: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  const title = item.kind === 'person' ? item.name : item.title;
  const detail = item.kind === 'person' ? item.major : item.detail;
  const Icon = item.kind === 'group' ? UsersRoundIcon : MessageSquareTextIcon;
  const hint =
    item.kind === 'person' ? 'Opens a direct message' : item.kind === 'message' ? 'Jumps to this message' : 'Opens group chat';

  return (
    <button
      type="button"
      title={hint}
      aria-busy={busy}
      disabled={disabled}
      onClick={onOpen}
      className="flex min-h-14 w-full items-center gap-3 py-2 text-left transition-colors hover:bg-muted disabled:opacity-60 md:rounded-lg md:px-2">
      {item.kind === 'person' ? (
        <ProfilePhoto uri={item.photoPath ? profilePhotoUrl(supabase, item.photoPath) : null} size={36} />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted">
          <Icon aria-hidden className="size-4.25 text-muted-foreground" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{title}</span>
        {item.kind === 'message' ? (
          <span className="line-clamp-2 text-sm text-muted-foreground">
            {detail && <strong className="font-semibold">{detail}&nbsp;&nbsp;</strong>}
            <MessageExcerpt text={item.text} term={term} />
          </span>
        ) : (
          detail && <span className="truncate text-sm text-muted-foreground">{detail}</span>
        )}
      </span>
      {busy ? (
        <Spinner className="text-primary" />
      ) : item.kind === 'person' ? (
        <MessageCircleIcon aria-hidden className="size-4 shrink-0 text-primary" />
      ) : (
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  );
}

function MessageExcerpt({ text, term }: { text: string; term: string }) {
  const line = text.replace(/\s+/g, ' ').trim();
  const match = findMessageMatch(line, term);
  if (!match) return <>{line}</>;

  const start = Math.max(0, match.start - 24);
  return (
    <>
      {start > 0 ? '…' : ''}
      {line.slice(start, match.start)}
      <strong className="font-semibold text-primary">{line.slice(match.start, match.end)}</strong>
      {line.slice(match.end)}
    </>
  );
}
