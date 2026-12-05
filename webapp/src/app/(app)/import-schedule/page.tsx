'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  proposeForTerm,
  proposeFromPhoto,
  type MatchedSection,
  type ScheduleProposal,
} from '@cuny-connect/shared/schedule-import';
import { addSection, courseCode, listSections } from '@cuny-connect/shared/sections';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import Link from 'next/link';
import { useState } from 'react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { SectionDetails } from '@/components/section-details';
import { Button } from '@/components/ui/button';
import { schedulePhoto } from '@/lib/schedule-photo';
import { supabase } from '@/lib/supabase/browser';

type Proposal = Extract<ScheduleProposal, { status: 'proposed' }>;

export default function ImportSchedule() {
  const [proposal, setProposal] = useState<ScheduleProposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function read(load: () => Promise<ScheduleProposal>) {
    setBusy(true);
    setError('');
    try {
      setProposal(await load());
    } catch (cause) {
      setError(errorMessage(cause, 'Could not read your schedule.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <PageColumn>
      <PageHeader title="Import schedule" fallbackHref="/sections" />
      {!proposal && (
        <p>Choose a screenshot or photo of your own schedule. You can review each Section before adding it.</p>
      )}
      {proposal?.status !== 'proposed' && (
        <label>
          Schedule photo
          <input
            type="file"
            className="block"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void read(async () => proposeFromPhoto(supabase, await schedulePhoto(file)));
            }}
          />
        </label>
      )}
      {busy && <p role="status">Reading schedule…</p>}
      {error && <p role="alert">{error}</p>}
      {proposal?.status === 'no_schedule' && <p>No schedule found. Choose a clearer photo.</p>}
      {(proposal?.status === 'term_needed' || proposal?.status === 'term_not_offered') && (
        <>
          <h2>
            {proposal.status === 'term_not_offered'
              ? proposal.term + ' is unavailable. Choose a Term.'
              : 'Which Term is this schedule for?'}
          </h2>
          {proposal.terms.map((t) => (
            <Button key={t} disabled={busy} onClick={() => read(() => proposeForTerm(supabase, proposal.reading, t))}>
              {t}
            </Button>
          ))}
        </>
      )}
      {proposal?.status === 'proposed' && <Review proposal={proposal} restart={() => setProposal(null)} />}
      <Link href="/add-section" className="text-primary">
        Add a Section manually
      </Link>
    </PageColumn>
  );
}

function Review({ proposal, restart }: { proposal: Proposal; restart: () => void }) {
  const [choices, setChoices] = useState(() =>
    proposal.items.map((item) => (item.outcome === 'add' ? item.section : null)),
  );
  const [saved, setSaved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = choices.filter((s): s is MatchedSection => !!s && !saved.includes(s.id));
  function choose(index: number, section: MatchedSection | null) {
    setChoices((prev) => prev.map((s, i) => (i === index ? section : s)));
  }
  async function confirm() {
    setBusy(true);
    setError('');
    try {
      for (const id of new Set(pending.map((s) => s.id))) {
        await addSection(supabase, id);
        setSaved((prev) => [...prev, id]);
      }
    } catch (cause) {
      setError(errorMessage(cause, 'Could not add Section. Try again.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="space-y-4">
      <legend className="font-heading text-xl">Review {proposal.term.name}</legend>
      {proposal.items.map((item, i) => {
        if (item.outcome !== 'add')
          return (
            <p key={i}>
              {[item.read.subject, item.read.number, item.read.title].filter(Boolean).join(' ')} ·{' '}
              {
                { already_added: 'Already added', other_campus: 'Other Campus', not_found: 'No matching Section' }[
                  item.outcome
                ]
              }
            </p>
          );
        const section = choices[i] ?? item.section;
        return (
          <div key={i} className="rounded-xl border p-3">
            <label>
              <input
                type="checkbox"
                checked={!!choices[i]}
                disabled={saved.includes(section.id)}
                onChange={(e) => choose(i, e.target.checked ? section : null)}
              />{' '}
              {courseCode(section.course)} · {section.course.title}
            </label>
            <SectionDetails section={section} />
            {saved.includes(section.id) ? (
              'Added'
            ) : (
              <SwapSection term={proposal.term.id} section={section} choose={(s) => choose(i, s)} />
            )}
          </div>
        );
      })}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!pending.length} onClick={confirm}>
          Add selected Sections ({pending.length})
        </Button>
        <Button variant="outline" onClick={restart}>
          Choose another photo
        </Button>
        <Link href="/sections">My Sections</Link>
      </div>
    </fieldset>
  );
}

function SwapSection({
  term,
  section,
  choose,
}: {
  term: string;
  section: MatchedSection;
  choose: (s: MatchedSection) => void;
}) {
  const [open, setOpen] = useState(false);
  const { state } = useAsyncData(
    () => (open ? listSections(supabase, section.course.id, term) : Promise.resolve([])),
    [open, section.course.id, term],
    'Could not load Sections.',
  );
  return (
    <>
      <button className="text-primary" onClick={() => setOpen(!open)}>
        Change Section
      </button>
      {open && state.status === 'error' && <p role="alert">{state.message}</p>}
      {open &&
        state.status === 'loaded' &&
        state.data.map((s) => (
          <button
            className="block p-2 text-left"
            key={s.id}
            onClick={() => {
              choose({ ...s, course: section.course });
              setOpen(false);
            }}
          >
            <SectionDetails section={s} />
          </button>
        ))}
    </>
  );
}
