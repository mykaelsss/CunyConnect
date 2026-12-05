'use client';

import { profilePhotoUrl, searchStudents, type StudentSearchResult } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ProfilePhoto } from '@/components/profile-photo';
import { TextField } from '@/components/text-field';
import { supabase } from '@/lib/supabase/browser';

export function StudentPicker({
  onPick,
  disabled,
  exclude,
}: {
  onPick?: (student: StudentSearchResult) => void;
  disabled?: boolean;
  exclude?: string;
}) {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { state, reload } = useAsyncData(() => searchStudents(supabase, term), [term], 'Could not search Students.');
  const results = state.status === 'loaded' ? state.data.filter((person) => person.id !== exclude) : [];
  const current = term === query.trim();
  return (
    <>
      <TextField
        label={onPick ? 'Send to' : 'Name'}
        hint="Students on your Home Campus."
        placeholder="Search by name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query.trim() && (!current || state.status === 'loading') && <p>Searching…</p>}
      {current && state.status === 'error' && (
        <p role="alert">
          {state.message} <button onClick={reload}>Try again</button>
        </p>
      )}
      {current && term && state.status === 'loaded' && !results.length && (
        <p>No Students on your Home Campus match “{term}”.</p>
      )}
      {current &&
        term &&
        results.map((person) => {
          const content = (
            <>
              <ProfilePhoto size={40} uri={person.photoPath ? profilePhotoUrl(supabase, person.photoPath) : null} />
              <span>
                {person.name}
                <small className="block text-muted-foreground">
                  {[person.major, person.classYear && 'Class of ' + person.classYear].filter(Boolean).join(' · ')}
                </small>
              </span>
            </>
          );
          const style = 'flex items-center gap-3 rounded-lg p-2 text-left hover:bg-muted';
          return onPick ? (
            <button key={person.id} className={style} disabled={disabled} onClick={() => onPick(person)}>
              {content}
            </button>
          ) : (
            <Link key={person.id} className={style} href={'/students/' + person.id}>
              {content}
            </Link>
          );
        })}
    </>
  );
}
