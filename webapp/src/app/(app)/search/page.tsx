'use client';

import { postPlainText } from '@cuny-connect/shared/post-markdown';
import {
  clearRecentSearches,
  communityOf,
  forgetSearch,
  matchCommunities,
  recentSearches,
  rememberSearch,
  searchEverything,
  SEARCH_KINDS,
  type SearchKind,
} from '@cuny-connect/shared/search';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { TextField } from '@/components/text-field';
import { useChatClient } from '@/lib/chat';
import { chatHref } from '@/lib/routes';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';
import { useSearchStarters } from '@/lib/use-suggested-searches';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [kind, setKind] = useState<SearchKind | null>(null);
  const [recents, setRecents] = useState(recentSearches);
  const { suggestions, trending } = useSearchStarters(useSignedInStudent());
  const client = useChatClient();
  const { state: chats } = useAsyncData(
    async () => {
      if (!client?.userID) return [];
      const id = client.userID;
      const channels = await client.queryChannelsAndHydrate({
        filter_conditions: { members: { $in: [id] } },
        limit: 100,
        state: true,
        watch: false,
      });
      return channels.map((c) => communityOf(c, id)).filter((c) => c !== null);
    },
    [client],
    'Could not load communities.',
  );
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { state, reload } = useAsyncData(
    () => (term ? searchEverything(supabase, term) : Promise.resolve(null)),
    [term],
    'Could not search your Campus.',
  );
  function submit(text: string) {
    setQuery(text);
    setTerm(text.trim());
    setRecents(rememberSearch(text));
  }
  const data = state.status === 'loaded' ? state.data : null;
  const groups = data && {
    students: data.students.map((s) => [s.name, s.major, '/students/' + s.id]),
    events: data.events.map((e) => [e.title, e.location, '/event/' + e.id]),
    posts: data.posts.map((p) => [p.author_name ?? 'Student', postPlainText(p.body), '/post/' + p.id]),
    clubs: data.clubs.map((c) => [
      c.name,
      c.categories.join(' · '),
      '/clubs?' + new URLSearchParams({ clubName: c.name, clubId: c.id }),
    ]),
    courses: data.courses.map((c) => [
      c.subject + ' ' + c.number,
      c.title,
      '/add-section?' + new URLSearchParams({ courseId: c.id, subject: c.subject, number: c.number, title: c.title }),
    ]),
    communities: matchCommunities(chats.status === 'loaded' ? chats.data : [], term).map((c) => [
      c.name,
      c.kind,
      chatHref(c.cid),
    ]),
  };
  return (
    <PageColumn>
      <PageHeader title="Search" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(query);
        }}
      >
        <TextField
          type="search"
          label="Search your Campus"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="People, Events, Posts, Clubs, Courses…"
        />
      </form>
      {!query.trim() ? (
        <>
          {!!recents.length && (
            <section>
              <h2 className="font-semibold">Recent searches</h2>
              <button onClick={() => setRecents(clearRecentSearches())}>Clear all</button>
              {recents.map((r) => (
                <div key={r} className="flex justify-between py-1">
                  <button onClick={() => submit(r)}>{r}</button>
                  <button aria-label={'Remove ' + r} onClick={() => setRecents(forgetSearch(r))}>
                    ×
                  </button>
                </div>
              ))}
            </section>
          )}
          {!!suggestions.length && (
            <section>
              <h2 className="font-semibold">You may like</h2>
              {suggestions.map((s) => (
                <button key={s.text} className="m-1 rounded-full border px-3 py-1" onClick={() => submit(s.text)}>
                  {s.text}
                </button>
              ))}
            </section>
          )}
          {!!trending.length && (
            <section>
              <h2 className="font-semibold">Trending events</h2>
              {trending.map((e) => (
                <Link key={e.id} className="block py-2" href={'/event/' + e.id}>
                  {e.title} · {e.location}
                </Link>
              ))}
            </section>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {[{ kind: null, label: 'All' }, ...SEARCH_KINDS].map((k) => (
              <button
                key={k.label}
                aria-pressed={kind === k.kind}
                className="rounded-full border px-3 py-1 aria-pressed:bg-accent"
                onClick={() => setKind(k.kind)}
              >
                {k.label}
              </button>
            ))}
          </div>
          {state.status === 'error' && (
            <p role="alert">
              {state.message} <button onClick={reload}>Retry</button>
            </p>
          )}
          {(term !== query.trim() || state.status === 'loading') && <p>Searching…</p>}
          {chats.status === 'error' && <p role="alert">{chats.message}</p>}
          {groups &&
            term === query.trim() &&
            SEARCH_KINDS.filter((k) => !kind || kind === k.kind).map((k) => (
              <section key={k.kind}>
                <h2 className="font-semibold">{k.label}</h2>
                {groups[k.kind].map(([name, detail, href]) => (
                  <Link
                    className="block border-b py-2"
                    key={href}
                    href={href!}
                    onClick={() => setRecents(rememberSearch(term))}
                  >
                    {name}
                    <small className="block truncate text-muted-foreground">{detail}</small>
                  </Link>
                ))}
                {!groups[k.kind].length && <p>No matches</p>}
              </section>
            ))}
        </>
      )}
    </PageColumn>
  );
}
