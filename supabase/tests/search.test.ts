import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  campusId,
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_ID,
  serviceRoleClient,
  signedOutClient,
  signUpNewStudent,
} from './support/local-supabase';

// Search (#89) is the search_everything database function, which the Search tab calls with `supabase.rpc`.

type Results = {
  students: { id: string; name: string; major: string | null }[];
  events: { id: string; title: string }[];
  posts: { id: string; body: string }[];
  clubs: { id: string; name: string }[];
  courses: { id: string; subject: string; number: string; title: string }[];
};

async function search(client: SupabaseClient, query: string): Promise<Results> {
  const { data, error } = await client.rpc('search_everything', { query });
  expect(error).toBeNull();
  return data as Results;
}

/** A unique word, so each test only finds what it made. */
const unique = (label: string) => `${label}${Date.now()}${Math.floor(Math.random() * 1e4)}`;

async function namedStudent(name: string, major: string | null = null) {
  const student = await signUpNewStudent();
  const id = (await student.client.auth.getUser()).data.user!.id;
  await student.client.from('students').update({ name, major, class_year: 2028 }).eq('id', id);
  return { ...student, id };
}

const hours = (n: number) => new Date(Date.now() + n * 3600 * 1000).toISOString();

/** An Event hosted by a seeded Student: Hunter's "Test Student" or BMCC's "Other Student". */
async function hostEvent(
  campus: 'HTR' | 'BMCC',
  fields: { title: string; location?: string; host_label?: string; scope?: 'campus' | 'cuny'; starts: number; ends?: number },
) {
  const { data, error } = await serviceRoleClient()
    .from('events')
    .insert({
      host_id: campus === 'HTR' ? SEEDED_STUDENT_ID : OTHER_SEEDED_STUDENT_ID,
      campus_id: await campusId(campus),
      title: fields.title,
      location: fields.location ?? 'Room 101',
      host_label: fields.host_label ?? null,
      scope: fields.scope ?? 'campus',
      starts_at: hours(fields.starts),
      ends_at: fields.ends === undefined ? null : hours(fields.ends),
    })
    .select('id')
    .single();
  expect(error).toBeNull();
  return data!.id as string;
}

describe('Search', () => {
  it('finds Students on the Home Campus by part of their name or their major', async () => {
    const word = unique('Zed');
    const byName = await namedStudent(`Ada ${word}`);
    const byMajor = await namedStudent('Grace Hopper', `Robotics ${word}`);
    const { client: searcher } = await signUpNewStudent();

    const results = await search(searcher, word.toLowerCase());

    // By name: "Ada …" before "Grace Hopper".
    expect(results.students.map((student) => student.id)).toEqual([byName.id, byMajor.id]);
  });

  it('finds Events on the Home Campus and CUNY-wide ones that are not over, soonest first', async () => {
    const word = unique('Gala');
    const later = await hostEvent('HTR', { title: `Spring ${word}`, starts: 48 });
    const byPlace = await hostEvent('HTR', { title: 'Open mic', location: `${word} Hall`, starts: 2 });
    const byHost = await hostEvent('HTR', { title: 'Mixer', host_label: `${word} Club`, starts: 5 });
    const cunyWide = await hostEvent('BMCC', { title: `CUNY ${word}`, scope: 'cuny', starts: 24 });
    const stillOn = await hostEvent('HTR', { title: `Ongoing ${word}`, starts: -4 }); // no end: on for 6 hours
    await hostEvent('BMCC', { title: `BMCC-only ${word}`, starts: 3 });
    await hostEvent('HTR', { title: `Over ${word}`, starts: -5, ends: -4 });
    await hostEvent('HTR', { title: `Long over ${word}`, starts: -7 }); // no end, started over 6 hours ago
    const { client: searcher } = await signUpNewStudent();

    const results = await search(searcher, word);

    expect(results.events.map((event) => event.id)).toEqual([stillOn, byPlace, byHost, cunyWide, later]);
  });

  it('finds Posts on the Home Campus Feed by their text, newest first', async () => {
    const word = unique('Calculator');
    const admin = serviceRoleClient();
    const post = async (campus: 'HTR' | 'BMCC', body: string, minutesAgo: number) => {
      const { data, error } = await admin
        .from('posts')
        .insert({
          author_id: campus === 'HTR' ? SEEDED_STUDENT_ID : OTHER_SEEDED_STUDENT_ID,
          campus_id: await campusId(campus),
          body,
          created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
        })
        .select('id')
        .single();
      expect(error).toBeNull();
      return data!.id as string;
    };
    const older = await post('HTR', `Anyone selling a **${word}**?`, 30);
    const newer = await post('HTR', `Found a ${word} in room 714`, 5);
    await post('BMCC', `BMCC ${word} swap`, 1);
    const { client: searcher } = await signUpNewStudent();

    const results = await search(searcher, word);

    expect(results.posts.map((found) => found.id)).toEqual([newer, older]);
  });

  it('finds listed Clubs on the Home Campus by name or description, by name', async () => {
    const word = unique('Origami');
    const admin = serviceRoleClient();
    const club = async (campus: 'HTR' | 'BMCC', name: string, description: string, status = 'listed') => {
      const { data, error } = await admin
        .from('clubs')
        .insert({
          campus_id: await campusId(campus),
          name,
          description,
          directory_url: 'https://example.edu/club',
          directory_status: status,
        })
        .select('id')
        .single();
      expect(error).toBeNull();
      return data!.id as string;
    };
    const byDescription = await club('HTR', `Paper Arts Society ${word.slice(-4)}`, `We fold ${word} cranes`);
    const byName = await club('HTR', `${word} Club`, 'Folding together');
    await club('HTR', `${word} Inactive`, '', 'inactive');
    await club('BMCC', `BMCC ${word}`, '');
    const { client: searcher } = await signUpNewStudent();

    const results = await search(searcher, word);

    expect(results.clubs.map((found) => found.id)).toEqual([byName, byDescription]);
  });

  it('finds Courses on the Home Campus by code, with or without the space, or by title', async () => {
    const letters = () => Array.from({ length: 4 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
    const subject = `Z${letters()}`;
    const title = unique('Data Structures ');
    const admin = serviceRoleClient();
    const course = async (campus: 'HTR' | 'BMCC', number: string, courseTitle: string) => {
      const { data, error } = await admin
        .from('courses')
        .insert({ campus_id: await campusId(campus), subject, number, title: courseTitle })
        .select('id')
        .single();
      expect(error).toBeNull();
      return data!.id as string;
    };
    const csc331 = await course('HTR', '331', title);
    const csc350 = await course('HTR', '350', 'Software Development');
    await course('BMCC', '331', title);
    const { client: searcher } = await signUpNewStudent();

    expect((await search(searcher, `${subject.toLowerCase()} 331`)).courses.map((c) => c.id)).toEqual([csc331]);
    expect((await search(searcher, `${subject}331`)).courses.map((c) => c.id)).toEqual([csc331]);
    expect((await search(searcher, subject)).courses.map((c) => c.id)).toEqual([csc331, csc350]);
    expect((await search(searcher, title.toUpperCase())).courses.map((c) => c.id)).toEqual([csc331]);
  });

  it('leaves out the searcher and other Campuses, and finds nothing for an empty or wildcard query', async () => {
    const word = unique('Self');
    const searcher = await namedStudent(`Me ${word}`);
    const empty = { students: [], events: [], posts: [], clubs: [], courses: [] };

    expect((await search(searcher.client, word)).students).toEqual([]);
    // The seeded "Other Student" is on BMCC; the searcher is on Hunter.
    expect((await search(searcher.client, 'Other Student')).students.map((s) => s.id)).not.toContain(OTHER_SEEDED_STUDENT_ID);
    expect(await search(searcher.client, '   ')).toEqual(empty);
    expect(await search(searcher.client, '%')).toEqual(empty);
    expect(await search(searcher.client, '_')).toEqual(empty);
  });

  it('cannot be used signed out', async () => {
    const { error } = await signedOutClient().rpc('search_everything', { query: 'Student' });

    expect(error).not.toBeNull();
  });

  it('matches "%" and "_" literally, and gives at most 20 of a type', async () => {
    const word = unique('Pct');
    const admin = serviceRoleClient();
    const htr = await campusId('HTR');
    const { error } = await admin.from('posts').insert(
      Array.from({ length: 22 }, (_, i) => ({
        author_id: SEEDED_STUDENT_ID,
        campus_id: htr,
        body: `${word} ${i === 0 ? 'save 50% today' : `deal ${i}`}`,
      })),
    );
    expect(error).toBeNull();
    const { client: searcher } = await signUpNewStudent();

    expect((await search(searcher, `${word} save 50%`)).posts.map((post) => post.body)).toEqual([`${word} save 50% today`]);
    expect((await search(searcher, word)).posts).toHaveLength(20);
  });
});
