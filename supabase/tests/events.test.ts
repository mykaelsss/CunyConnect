import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';

import {
  campusId,
  OTHER_SEEDED_STUDENT_EMAIL,
  serviceRoleClient,
  signInAsStudent,
  signUpNewStudent,
} from './support/local-supabase';

// Each test run signs up fresh Hunter Students and enrolls some of them in one Section, so they are Classmates
// ("mutuals") of each other and of nobody left over from earlier runs.

type TestStudent = { id: string; client: SupabaseClient };

async function newStudent(name: string): Promise<TestStudent> {
  const { client } = await signUpNewStudent();
  const id = (await client.auth.getUser()).data.user!.id;
  await client.from('students').update({ name, major: 'Undeclared', class_year: 2029 }).eq('id', id).throwOnError();
  return { id, client };
}

/** Enrolls Students in one Hunter Section the way the add-section function would, without Stream. */
async function enrollTogether(students: TestStudent[]) {
  const service = serviceRoleClient();
  const hunter = await campusId('HTR');
  const { data: section } = await service
    .from('sections')
    .select('id')
    .eq('campus_id', hunter)
    .order('class_number')
    .limit(1)
    .single()
    .throwOnError();
  await service
    .from('enrollments')
    .insert(students.map((student) => ({ student_id: student.id, section_id: section.id, campus_id: hunter })))
    .throwOnError();
}

async function hostEvent(host: TestStudent, title = 'Board game night'): Promise<string> {
  const { data } = await host.client
    .from('events')
    .insert({
      campus_id: await campusId('HTR'),
      title,
      location: 'Hunter West, room 615',
      starts_at: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
    })
    .select('id')
    .single()
    .throwOnError();
  onTestFinished(async () => {
    await serviceRoleClient().from('events').delete().eq('id', data.id).throwOnError();
  });
  return data.id;
}

async function listEvent(client: SupabaseClient, eventId: string) {
  const { data } = await client.rpc('list_events', { only_event_id: eventId }).single().throwOnError();
  return data as Record<string, unknown>;
}

let host: TestStudent;
let maya: TestStudent;
let jo: TestStudent;
let stranger: TestStudent;

beforeAll(async () => {
  [host, maya, jo, stranger] = await Promise.all([
    newStudent('Host Student'),
    newStudent('Maya Classmate'),
    newStudent('Jo Classmate'),
    newStudent('Stranger Student'),
  ]);
  await enrollTogether([host, maya, jo]);
});

describe('hosting', () => {
  it('lets a Student host an event on their Home Campus only', async () => {
    const eventId = await hostEvent(host);
    expect(await listEvent(host.client, eventId)).toMatchObject({
      title: 'Board game night',
      host_name: 'Host Student',
      campus_short_code: 'HTR',
      going_count: 0,
    });

    const elsewhere = await host.client.from('events').insert({
      campus_id: await campusId('BMCC'),
      title: 'Wrong campus',
      location: 'BMCC',
      starts_at: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
    expect(elsewhere.error).not.toBeNull();
  });

  it('does not let another Student edit or delete the event', async () => {
    const eventId = await hostEvent(host);
    const { data: edited } = await maya.client
      .from('events')
      .update({ title: 'Hijacked' })
      .eq('id', eventId)
      .select()
      .throwOnError();
    expect(edited).toEqual([]);
    const { data: deleted } = await maya.client.from('events').delete().eq('id', eventId).select().throwOnError();
    expect(deleted).toEqual([]);
  });
});

describe('going and interested', () => {
  it('shows which Classmates are going, and only Classmates', async () => {
    const eventId = await hostEvent(host);
    await maya.client.from('event_attendees').insert({ event_id: eventId }).throwOnError();
    await stranger.client.from('event_attendees').insert({ event_id: eventId }).throwOnError();
    await jo.client.from('event_interests').insert({ event_id: eventId }).throwOnError();

    const forJo = await listEvent(jo.client, eventId);
    expect(forJo).toMatchObject({
      going_count: 2,
      interested_count: 1,
      going: false,
      interested: true,
      mutuals_going_count: 1,
    });
    expect(forJo.mutuals_going).toEqual([{ id: maya.id, name: 'Maya Classmate', photo_path: null }]);

    const forStranger = await listEvent(stranger.client, eventId);
    expect(forStranger).toMatchObject({ going: true, mutuals_going_count: 0, mutuals_going: [] });
  });

  it('does not let a Student RSVP as someone else', async () => {
    const eventId = await hostEvent(host);
    const forged = await stranger.client.from('event_attendees').insert({ event_id: eventId, student_id: maya.id });
    expect(forged.error?.code).toBe('42501');
  });
});

describe('invites', () => {
  it('lets a Student invite a Classmate, who sees who invited them', async () => {
    const eventId = await hostEvent(host);
    await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: maya.id }).throwOnError();

    expect(await listEvent(maya.client, eventId)).toMatchObject({ invited_by: 'Host Student' });
    expect(await listEvent(jo.client, eventId)).toMatchObject({ invited_by: null });
  });

  it('invites each Student only once per event, whoever sends it', async () => {
    const eventId = await hostEvent(host);
    await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: maya.id }).throwOnError();

    const again = await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: maya.id });
    expect(again.error?.code).toBe('23505');
    const fromSomeoneElse = await jo.client.from('event_invites').insert({ event_id: eventId, invitee_id: maya.id });
    expect(fromSomeoneElse.error?.code).toBe('23505');
  });

  it('only invites Classmates, never yourself, and Invites cannot be deleted', async () => {
    const eventId = await hostEvent(host);
    const toStranger = await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: stranger.id });
    expect(toStranger.error?.code).toBe('42501');
    const toSelf = await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: host.id });
    expect(toSelf.error).not.toBeNull();

    await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: jo.id }).throwOnError();
    await host.client.from('event_invites').delete().eq('event_id', eventId);
    const { count } = await serviceRoleClient()
      .from('event_invites')
      .select('*', { count: 'exact', head: true })
      .eq('event_id', eventId);
    expect(count).toBe(1);
  });

  it('keeps Invites private to the two Students in them', async () => {
    const eventId = await hostEvent(host);
    await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: maya.id }).throwOnError();
    const { data } = await jo.client.from('event_invites').select().eq('event_id', eventId).throwOnError();
    expect(data).toEqual([]);
  });

  it('lists a Student’s Classmates with who is already invited or going', async () => {
    const eventId = await hostEvent(host);
    await host.client.from('event_invites').insert({ event_id: eventId, invitee_id: maya.id }).throwOnError();
    await jo.client.from('event_attendees').insert({ event_id: eventId }).throwOnError();

    const { data } = await host.client.rpc('event_invite_candidates', { event_id: eventId }).throwOnError();
    // Other test files enroll their own Students in Sections too, so look only at this file's Students.
    const ours = (data as { id: string }[]).filter((person) => [maya.id, jo.id, stranger.id].includes(person.id));
    expect(ours).toEqual([
      { id: jo.id, name: 'Jo Classmate', photo_path: null, invited: false, going: true },
      { id: maya.id, name: 'Maya Classmate', photo_path: null, invited: true, going: false },
    ]);

    const { data: none } = await stranger.client.rpc('event_invite_candidates', { event_id: eventId }).throwOnError();
    expect(none).toEqual([]);
  });
});

describe('recently viewed', () => {
  it('records when a Student last viewed an event, privately', async () => {
    const eventId = await hostEvent(host);
    await maya.client.rpc('record_event_view', { event_id: eventId }).throwOnError();
    await maya.client.rpc('record_event_view', { event_id: eventId }).throwOnError();

    expect((await listEvent(maya.client, eventId)).viewed_at).not.toBeNull();
    expect((await listEvent(jo.client, eventId)).viewed_at).toBeNull();
    const { data } = await jo.client.from('event_views').select().eq('event_id', eventId).throwOnError();
    expect(data).toEqual([]);
  });
});

it('lists events on every Campus, not just past ones', async () => {
  const eventId = await hostEvent(host, 'Visible from BMCC');
  const bmcc = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
  const { data } = await bmcc.rpc('list_events').throwOnError();
  expect((data as { id: string }[]).some((event) => event.id === eventId)).toBe(true);
});

describe('campus or CUNY-wide, with an address', () => {
  it('makes events Campus events by default, with no address', async () => {
    const eventId = await hostEvent(host);
    expect(await listEvent(host.client, eventId)).toMatchObject({ scope: 'campus', address: null });
  });

  it('lets the host open an event to all of CUNY and give an address for directions', async () => {
    const { data } = await host.client
      .from('events')
      .insert({
        campus_id: await campusId('HTR'),
        title: 'CUNY-wide career fair',
        location: 'Hunter West gym',
        address: '695 Park Ave, New York, NY 10065',
        scope: 'cuny',
        starts_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      })
      .select('id')
      .single()
      .throwOnError();
    onTestFinished(async () => {
      await serviceRoleClient().from('events').delete().eq('id', data.id).throwOnError();
    });

    const bmcc = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);
    expect(await listEvent(bmcc, data.id)).toMatchObject({
      scope: 'cuny',
      address: '695 Park Ave, New York, NY 10065',
    });

    await host.client.from('events').update({ scope: 'campus' }).eq('id', data.id).throwOnError();
    expect(await listEvent(host.client, data.id)).toMatchObject({ scope: 'campus' });
  });

  it('refuses a blank address', async () => {
    const blank = await host.client.from('events').insert({
      campus_id: await campusId('HTR'),
      title: 'Blank address',
      location: 'Somewhere',
      address: '   ',
      starts_at: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
    expect(blank.error?.code).toBe('23514');
  });
});
