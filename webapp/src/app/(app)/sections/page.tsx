'use client';

import { courseCode, listMySections, termTabs } from '@cuny-connect/shared/sections';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import Link from 'next/link';
import { useState } from 'react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { ProfilePhoto } from '@/components/profile-photo';
import { SectionDetails } from '@/components/section-details';
import { chatHref } from '@/lib/routes';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';

export default function SectionsPage() {
  const student = useSignedInStudent();
  const [selected, select] = useState('');
  const { state, reload } = useAsyncData(
    () => (student ? listMySections(supabase, student.id) : Promise.resolve([])),
    [student?.id],
    'Could not load your Sections.',
  );
  useRefetchOnFocus(reload);
  const { tabs, openIndex } = termTabs(state.status === 'loaded' ? state.data : []);
  const tab = tabs.find((t) => t.term.id === selected) ?? tabs[openIndex];
  return (
    <PageColumn>
      <PageHeader title="My Sections" />
      <nav className="flex gap-4 text-primary">
        <Link href="/add-section">Add a Section</Link>
        <Link href="/import-schedule">Import schedule</Link>
      </nav>
      {state.status === 'loading' && <p>Loading Sections…</p>}
      {state.status === 'error' && (
        <p role="alert">
          {state.message} <button onClick={reload}>Retry</button>
        </p>
      )}
      {state.status === 'loaded' && !tabs.length && <p>Add your Sections to meet your Classmates.</p>}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            className="rounded-full border px-3 py-1 aria-pressed:bg-accent"
            key={t.term.id}
            aria-pressed={tab === t}
            onClick={() => select(t.term.id)}
          >
            {t.term.name}
          </button>
        ))}
      </div>
      {tab?.sections.map((s) => (
        <article key={s.id} className="space-y-3 rounded-xl border p-4">
          <h2 className="font-heading text-xl">
            {courseCode(s.course)} · {s.course.title}
          </h2>
          <SectionDetails section={s} />
          <Link className="text-primary" href={chatHref(s.chatCid)}>
            Open Section Chat
          </Link>
          <h3 className="font-semibold">Classmates ({s.classmates.length})</h3>
          {s.classmates.map((person) => (
            <Link className="flex items-center gap-2" href={'/students/' + person.id} key={person.id}>
              <ProfilePhoto size={32} uri={person.photoPath ? profilePhotoUrl(supabase, person.photoPath) : null} />
              {person.name ?? 'Student'}
            </Link>
          ))}
        </article>
      ))}
    </PageColumn>
  );
}
