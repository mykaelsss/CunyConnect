'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  addSection,
  courseCode,
  listSections,
  listTerms,
  searchCourses,
  type Course,
} from '@cuny-connect/shared/sections';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { PageColumn, PageHeader } from '@/components/page-header';
import { SectionDetails } from '@/components/section-details';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

export default function AddSectionPage() {
  const router = useRouter();
  const params = useSearchParams();
  const student = useSignedInStudent();
  const [course, choose] = useState<Course | null>(() => {
    const [id, subject, number, title] = ['courseId', 'subject', 'number', 'title'].map((k) => params.get(k));
    return id && subject && number && title ? { id, subject, number, title } : null;
  });
  const [term, setTerm] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { state: terms } = useAsyncData(() => listTerms(supabase), [], 'Could not load Terms.');
  const termId = term || (terms.status === 'loaded' && terms.data[0]?.id);
  const { state: courses } = useAsyncData(
    () => (student && search && !course ? searchCourses(supabase, student.homeCampusId, search) : Promise.resolve([])),
    [student?.homeCampusId, search, course],
    'Could not load Courses.',
  );
  const { state: sections } = useAsyncData(
    () => (course && termId ? listSections(supabase, course.id, termId) : Promise.resolve([])),
    [course, termId],
    'Could not load Sections.',
  );
  async function add(id: string) {
    setBusy(true);
    setError('');
    try {
      await addSection(supabase, id);
      router.replace('/sections');
    } catch (cause) {
      setError(errorMessage(cause, 'Could not add Section.'));
      setBusy(false);
    }
  }
  return (
    <PageColumn>
      <PageHeader title="Add a Section" fallbackHref="/sections" />
      {terms.status === 'loaded' && (
        <label>
          Term{' '}
          <select className="rounded border p-2" value={termId || ''} onChange={(e) => setTerm(e.target.value)}>
            {terms.data.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {[terms, courses, sections].map(
        (s, i) =>
          s.status === 'error' && (
            <p key={i} role="alert">
              {s.message}
            </p>
          ),
      )}
      {course ? (
        <>
          <h2 className="font-heading text-xl">
            {courseCode(course)} · {course.title}
          </h2>
          <Button variant="outline" onClick={() => choose(null)}>
            Choose another Course
          </Button>
          {sections.status === 'loaded' && !sections.data.length && <p>No Sections for this Term.</p>}
          {sections.status === 'loaded' &&
            sections.data.map((s) => (
              <article key={s.id} className="space-y-2 rounded-xl border p-4">
                <SectionDetails section={s} />
                <Button disabled={busy || !termId} onClick={() => add(s.id)}>
                  Add this Section
                </Button>
              </article>
            ))}
        </>
      ) : (
        <>
          <TextField
            label="Course"
            placeholder="Subject or course code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {courses.status === 'loaded' &&
            search === query.trim() &&
            courses.data.map((c) => (
              <Button variant="outline" key={c.id} onClick={() => choose(c)}>
                {courseCode(c)} · {c.title}
              </Button>
            ))}
          {courses.status === 'loaded' && search && !courses.data.length && <p>No matching Courses.</p>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </PageColumn>
  );
}
