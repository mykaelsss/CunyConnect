// Fills the Events tab for the demo: the events in scripts/demo-events/content.ts with their posters, who is going,
// who starred them, and a few Invites between Classmates. Touches Supabase only, never Stream, and is safe to re-run,
// like a Rails db:seed with find_or_create_by: events keep their ids and are moved to the same days from today.
//
// Run from supabase/, after `npm run seed:demo` has created the demo Students:
//   npm run seed:demo-events                                      (local stack)
//   node --env-file=.env.hosted scripts/seed-demo-events.ts       (hosted: needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
import { readFile } from 'node:fs/promises';

import { DEMO_EVENTS } from './demo-events/content.ts';
import { serviceDatabase, supabaseCredentials } from './support/environment.ts';

const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);

const { data: campusRows, error: campusError } = await database.from('campuses').select('id, short_code');
if (campusError) throw campusError;
const campusIds = new Map(campusRows.map((row) => [row.short_code as string, row.id as string]));

const studentIds = await allAuthUsersByEmail();
const { data: studentRows, error: studentError } = await database.from('students').select('id, home_campus_id');
if (studentError) throw studentError;
const homeCampus = new Map(studentRows.map((row) => [row.id as string, row.home_campus_id as string]));

/** Ids of the Students that exist here, in order, skipping the rest. */
function present(emails: string[]): string[] {
  return emails.flatMap((email) => {
    const id = studentIds.get(email);
    return id ? [id] : [];
  });
}

for (const event of DEMO_EVENTS) {
  const campusId = campusIds.get(event.campus);
  if (!campusId) throw new Error(`No Campus ${event.campus}.`);
  const hostId = present(event.hosts).find((id) => homeCampus.get(id) === campusId);
  if (!hostId) {
    console.log(`Skipped "${event.title}": none of its hosts exist on ${event.campus}. Run \`npm run seed:demo\` first.`);
    continue;
  }

  const posterPath = `${hostId}/${event.poster}.jpg`;
  const { error: uploadError } = await database.storage
    .from('event-posters')
    .upload(posterPath, await readFile(new URL(`demo-events/posters/${event.poster}.jpg`, import.meta.url)), {
      contentType: 'image/jpeg',
      upsert: true,
    });
  if (uploadError) throw uploadError;

  const startsAt = newYorkTime(event.inDays, event.atHour);
  const { error } = await database.from('events').upsert({
    id: event.id,
    host_id: hostId,
    campus_id: campusId,
    title: event.title,
    host_label: event.hostLabel,
    location: event.location,
    address: event.address,
    scope: event.scope,
    description: event.description,
    starts_at: startsAt.toISOString(),
    ends_at: new Date(startsAt.getTime() + event.hours * 3600 * 1000).toISOString(),
    poster_path: posterPath,
  });
  if (error) throw error;

  const going = present(event.going).map((student_id) => ({ event_id: event.id, student_id }));
  const interested = present(event.interested).map((student_id) => ({ event_id: event.id, student_id }));
  const { error: goingError } = await database.from('event_attendees').upsert(going, { ignoreDuplicates: true });
  if (goingError) throw goingError;
  const { error: starError } = await database.from('event_interests').upsert(interested, { ignoreDuplicates: true });
  if (starError) throw starError;

  let invites = 0;
  for (const [inviterEmail, inviteeEmail] of event.invites) {
    const [inviter] = present([inviterEmail]);
    const [invitee] = present([inviteeEmail]);
    if (!inviter || !invitee || !(await areClassmates(inviter, invitee))) continue;
    const { error: inviteError } = await database
      .from('event_invites')
      .upsert(
        { event_id: event.id, inviter_id: inviter, invitee_id: invitee },
        { onConflict: 'event_id,invitee_id', ignoreDuplicates: true },
      );
    if (inviteError) throw inviteError;
    invites += 1;
  }
  console.log(`${event.title}: ${going.length} going, ${interested.length} interested, ${invites} invites`);
}

/** A time `days` from today at `hour` (such as 18.5 for 6:30pm) in New York, which is UTC-5 in December. */
function newYorkTime(days: number, hour: number): Date {
  const nowInNewYork = new Date(Date.now() - 5 * 3600 * 1000);
  const midnight = Date.UTC(nowInNewYork.getUTCFullYear(), nowInNewYork.getUTCMonth(), nowInNewYork.getUTCDate() + days);
  return new Date(midnight + (hour + 5) * 3600 * 1000);
}

/** Whether two Students share a Section, the same rule the app uses for Invites. */
async function areClassmates(a: string, b: string): Promise<boolean> {
  const { data, error } = await database.from('enrollments').select('section_id').eq('student_id', a);
  if (error) throw error;
  if (data.length === 0) return false;
  const { count, error: countError } = await database
    .from('enrollments')
    .select('section_id', { count: 'exact', head: true })
    .eq('student_id', b)
    .in('section_id', data.map((row) => row.section_id));
  if (countError) throw countError;
  return (count ?? 0) > 0;
}

/** Every account's id by email. listUsers pages like Rails' find_each, so read until a short page. */
async function allAuthUsersByEmail(): Promise<Map<string, string>> {
  const byEmail = new Map<string, string>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    data.users.forEach((user) => user.email && byEmail.set(user.email, user.id));
    if (data.users.length < 1000) return byEmail;
  }
}
