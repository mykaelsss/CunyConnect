'use client';

import {
  clubChatCid,
  getClubChoices,
  getClubDirectory,
  getClubRecommendations,
  requestToJoinClub,
  setClubStar,
  withdrawJoinRequest,
  type ClubRecommendation,
} from '@cuny-connect/shared/clubs';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { formatMeeting, instructionModeLabels } from '@cuny-connect/shared/sections';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { chatHref } from '@/lib/routes';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

const questions = [
  'What topics or hobbies excite you?',
  'What would you like to learn or try?',
  'What activities do you enjoy doing with others?',
  'What matters most to you in a Club?',
  'What would you like to get out of joining?',
];
export default function ClubsPage() {
  const student = useSignedInStudent();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get('clubName') ?? '');
  const [tab, setTab] = useState(params.has('clubId') ? 'Discover' : '');
  const [expanded, setExpanded] = useState(params.get('clubId'));
  const [quiz, setQuiz] = useState(false);
  const [answers, setAnswers] = useState(questions.map(() => ''));
  const [matches, setMatches] = useState<ClubRecommendation[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { state: directory, reload: reloadDirectory } = useAsyncData(
    () => (student ? getClubDirectory(supabase, student.homeCampusId) : Promise.resolve([])),
    [student?.homeCampusId],
    'Could not load clubs.',
  );
  const { state, reload } = useAsyncData(
    () => (student ? getClubChoices(supabase, student.id) : Promise.resolve(null)),
    [student?.id],
    'Could not load your Clubs.',
  );
  const choices = state.status === 'loaded' && state.data;
  const selected =
    tab === 'Pending' && choices && !choices.pending.size
      ? 'Discover'
      : tab || (choices && choices.joined.size ? 'My Clubs' : 'Discover');
  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not complete your request.'));
    } finally {
      setBusy(false);
    }
  }
  function card(c: Omit<ClubRecommendation, 'reason'>, reason?: string) {
    if (!choices || !student) return null;
    const id = student.id;
    const joined = choices.joined.has(c.id),
      pending = choices.pending.has(c.id),
      starred = choices.starred.has(c.id);
    const open = quiz || expanded === c.id;
    return (
      <article className="space-y-2 rounded-xl border p-4" key={c.id}>
        <button
          className="text-left font-heading text-xl"
          aria-expanded={open}
          onClick={() => setExpanded(open ? null : c.id)}
        >
          {c.name}
        </button>
        {reason && <p>{reason}</p>}
        {open && (
          <>
            <p>{c.description}</p>
            {c.meetingMode && <p>{instructionModeLabels[c.meetingMode]}</p>}
            {c.meetings.map((m, i) => (
              <p key={i}>{formatMeeting({ days: m.days, startTime: m.start_time, endTime: m.end_time, room: null })}</p>
            ))}
            <a className="text-primary" href={c.directoryUrl}>
              Campus directory listing
            </a>
            <div className="flex flex-wrap items-center gap-2">
              {joined ? (
                <Link className="text-primary" href={chatHref(clubChatCid(c.id))}>
                  Open Club chat · {choices.joined.get(c.id) ?? 'Member'}
                </Link>
              ) : (
                <Button
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      if (pending) await withdrawJoinRequest(supabase, c.id, id);
                      else await requestToJoinClub(supabase, c.id);
                      reload();
                    })
                  }
                >
                  {pending ? 'Withdraw request' : 'Request to join'}
                </Button>
              )}
              <Button
                variant="outline"
                aria-pressed={starred}
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await setClubStar(supabase, c.id, id, !starred);
                    reload();
                  })
                }
              >
                {starred ? '★ Interested' : '☆ Interested'}
              </Button>
            </div>
          </>
        )}
      </article>
    );
  }
  const clubs =
    directory.status === 'loaded' && choices
      ? directory.data.filter((c) =>
          selected === 'My Clubs'
            ? choices.joined.has(c.id)
            : selected === 'Pending'
              ? choices.pending.has(c.id)
              : selected === 'Interested'
                ? choices.starred.has(c.id)
                : [c.name, ...c.categories, c.description].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
        )
      : [];
  if (choices && selected === 'My Clubs')
    clubs.sort((a, b) => Number(!!choices.joined.get(b.id)) - Number(!!choices.joined.get(a.id)));
  return (
    <PageColumn>
      <PageHeader title="Campus clubs" />
      {error && <p role="alert">{error}</p>}
      {[state, directory].map(
        (s, i) =>
          s.status === 'error' && (
            <p key={i} role="alert">
              {s.message} <button onClick={i ? reloadDirectory : reload}>Retry</button>
            </p>
          ),
      )}
      {quiz ? (
        <>
          <Button variant="outline" onClick={() => setQuiz(false)}>
            Back to directory
          </Button>
          {matches ? (
            <>
              {matches.map((c) => card(c, c.reason))}
              {!matches.length && <p>No matching Clubs.</p>}
              <Button onClick={() => setMatches(null)}>Edit answers</Button>
            </>
          ) : (
            <>
              {questions.map((q, i) => (
                <TextField
                  key={q}
                  label={q}
                  value={answers[i]}
                  onChange={(e) => setAnswers(answers.map((a, n) => (n === i ? e.target.value : a)))}
                />
              ))}
              <Button
                disabled={busy || answers.some((a) => !a.trim())}
                onClick={() => act(async () => setMatches(await getClubRecommendations(supabase, answers)))}
              >
                Find Clubs for me
              </Button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {['My Clubs', 'Discover', 'Interested', ...(choices && choices.pending.size ? ['Pending'] : [])].map(
              (t) => (
                <Button variant={t === selected ? 'default' : 'outline'} key={t} onClick={() => setTab(t)}>
                  {t}
                </Button>
              ),
            )}
          </div>
          {selected === 'Discover' && (
            <>
              <TextField label="Search your campus" value={query} onChange={(e) => setQuery(e.target.value)} />
              <Button variant="outline" onClick={() => setQuiz(true)}>
                Find Clubs for me
              </Button>
            </>
          )}
          {directory.status === 'loading' || state.status === 'loading' ? (
            <p>Loading Clubs…</p>
          ) : clubs.length ? (
            clubs.map((c) => card(c))
          ) : (
            <p>No Clubs match this view.</p>
          )}
        </>
      )}
    </PageColumn>
  );
}
