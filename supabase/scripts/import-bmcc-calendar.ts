// Imports BMCC's official events calendar (an .ics export of https://www.bmcc.cuny.edu/events-calendar/list/) into the
// Events tab as BMCC Campus events. Touches Supabase only, never Stream, and is safe to re-run: each event's id is
// derived from its iCal UID, so a re-run updates the same rows, like a Rails rake task using find_or_create_by(uid:).
//
// Events that have already ended are skipped. Repeats of the same session (such as a weekly admissions info session)
// become one event, on its next date, with the later dates listed in the description.
//
// Events need a host Student, so the calendar is hosted by a "BMCC Events" account that nobody signs in to.
//
// Run from supabase/:
//   node scripts/import-bmcc-calendar.ts --dry-run                                   (just print what it would import)
//   node --env-file=.env.hosted scripts/import-bmcc-calendar.ts [path/to/calendar.ics]
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { serviceDatabase, supabaseCredentials } from './support/environment.ts';

const HOST_EMAIL = 'events.calendar@bmcc.cuny.edu';
const HOST_NAME = 'BMCC Events';
const CAMPUS_ADDRESS = '199 Chambers St, New York, NY 10007';

type CalendarEvent = {
  uid: string;
  title: string;
  description: string;
  url: string | null;
  location: string;
  address: string | null;
  startsAt: Date;
  endsAt: Date | null;
};

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const icsPath = args.find((arg) => !arg.startsWith('--')) ?? new URL('bmcc-calendar/bmcc.ics', import.meta.url);

const now = new Date();
const upcoming = collapseRepeats(
  parseCalendar(await readFile(icsPath, 'utf8')).filter((event) => (event.endsAt ?? event.startsAt) > now),
);

if (dryRun) {
  for (const event of upcoming) {
    console.log(`${event.startsAt.toISOString()}  ${event.title}\n    ${event.location} | ${event.address ?? 'online'}`);
  }
  console.log(`${upcoming.length} events.`);
  process.exit(0);
}

const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);

const { data: campus, error: campusError } = await database
  .from('campuses')
  .select('id')
  .eq('short_code', 'BMCC')
  .single();
if (campusError) throw campusError;
const hostId = await calendarHost(campus.id);

const { error } = await database.from('events').upsert(
  upcoming.map((event) => ({
    id: idFor(event.uid),
    host_id: hostId,
    campus_id: campus.id,
    title: event.title,
    host_label: 'BMCC',
    location: event.location,
    address: event.address,
    scope: 'campus',
    description: event.description,
    starts_at: event.startsAt.toISOString(),
    ends_at: event.endsAt?.toISOString() ?? null,
    poster_path: null,
  })),
);
if (error) throw error;
console.log(`Imported ${upcoming.length} BMCC calendar events.`);

/** The "BMCC Events" Student that hosts calendar events, created on the first run. */
async function calendarHost(campusId: string): Promise<string> {
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const existing = data.users.find((user) => user.email === HOST_EMAIL);
    if (existing) return existing.id;
    if (data.users.length < 1000) break;
  }
  const { data, error } = await database.auth.admin.createUser({
    email: HOST_EMAIL,
    password: randomBytes(24).toString('base64url'),
    email_confirm: true,
    user_metadata: { home_campus_id: campusId },
  });
  if (error) throw error;
  // The sign-up trigger creates the Student row; give it a name for the event card.
  const { error: nameError } = await database.from('students').update({ name: HOST_NAME }).eq('id', data.user.id);
  if (nameError) throw nameError;
  return data.user.id;
}

/** A stable UUID from the iCal UID, so re-runs update the same row (a name-based UUID, like UUID v5). */
function idFor(uid: string): string {
  const hex = createHash('sha1').update(`bmcc-calendar:${uid}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 3) | 8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** One event per title: the next session, with the dates of the later ones added to its description. */
function collapseRepeats(events: CalendarEvent[]): CalendarEvent[] {
  const groups = new Map<string, CalendarEvent[]>();
  for (const event of [...events].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())) {
    const key = event.title.toLowerCase().replace(/^pride month:\s*/, '').replace(/\s+/g, ' ').trim();
    groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return [...groups.values()].map(([first, ...later]) => {
    if (later.length === 0) return first;
    const dates = later
      .map((event) => event.startsAt.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }))
      .filter((date, index, all) => all.indexOf(date) === index);
    const also = dates.length > 0 ? `Also on ${dates.join(', ')}.\n\n` : '';
    return { ...first, description: (also + first.description).slice(0, 2000) };
  });
}

/** Reads the VEVENTs of an .ics file: unfolds continuation lines and unescapes text values. */
function parseCalendar(ics: string): CalendarEvent[] {
  const lines = ics.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events: CalendarEvent[] = [];
  let fields: Map<string, { params: string; value: string }> | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') fields = new Map();
    else if (line === 'END:VEVENT' && fields) {
      events.push(toEvent(fields));
      fields = null;
    } else if (fields) {
      const match = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(line);
      if (match) fields.set(match[1], { params: match[2], value: match[3] });
    }
  }
  return events;
}

function toEvent(fields: Map<string, { params: string; value: string }>): CalendarEvent {
  const text = (name: string) => unescape(fields.get(name)?.value ?? '').trim();
  const rawLocation = text('LOCATION');
  const online = /^zoom$|^online$/i.test(rawLocation) || rawLocation === '';
  const url = text('URL') || null;
  const summary = trimDescription(text('DESCRIPTION'));
  return {
    uid: text('UID'),
    title: text('SUMMARY').replace(/\s+/g, ' ').slice(0, 120),
    description: [summary, url && `More info: ${url}`].filter(Boolean).join('\n\n').slice(0, 2000),
    url,
    location: online ? 'Online (Zoom)' : placeName(rawLocation),
    address: online ? null : streetAddress(rawLocation),
    startsAt: toDate(fields.get('DTSTART')!),
    endsAt: fields.has('DTEND') ? toDate(fields.get('DTEND')!) : null,
  };
}

function unescape(value: string): string {
  return value.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

/** The first few paragraphs, up to about 600 characters, cut at a sentence. */
function trimDescription(description: string): string {
  const clean = description.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (clean.length <= 600) return clean;
  const cut = clean.slice(0, 600);
  const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return (sentenceEnd > 200 ? cut.slice(0, sentenceEnd + 1) : `${cut.trimEnd()}…`).trim();
}

/** The room or venue: LOCATION without the street address, city, state, zip and country that BMCC appends. */
function placeName(location: string): string {
  const parts = splitOutsideParentheses(location)
    .map((part) => part.trim().replace(/^\d+ [A-Za-z]+ (Street|St)\b\.?\s*/i, '').trim())
    .filter((part) => part && !/^(new york|ny|united states|\d{5})$/i.test(part))
    .filter((part, index, all) => all.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === index);
  const street = location.split(',')[0].trim().replace(/\.$/, '');
  return (parts.join(', ') || street || 'BMCC').slice(0, 160);
}

/** A street address for the Directions button: BMCC's other buildings and venues by street, else 199 Chambers. */
function streetAddress(location: string): string {
  const known: [RegExp, string][] = [
    [/245 Greenwich/i, '245 Greenwich St, New York, NY 10007'],
    [/70 Murray/i, '70 Murray St, New York, NY 10007'],
    [/251 Fulton/i, '251 Fulton St, New York, NY 10007'],
  ];
  return known.find(([pattern]) => pattern.test(location))?.[1] ?? CAMPUS_ADDRESS;
}

function splitOutsideParentheses(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  return [...parts, current];
}

/** DTSTART/DTEND as a Date: New York local times (with TZID), UTC times (ending in Z), or all-day dates. */
function toDate({ params, value }: { params: string; value: string }): Date {
  const [, y, m, d, hh = '00', mm = '00', z] = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/.exec(value)!;
  const asUtc = Date.UTC(+y, +m - 1, +d, +hh, +mm);
  if (z) return new Date(asUtc);
  if (params.includes('TZID') && !params.includes('America/New_York')) throw new Error(`Unexpected time zone ${params}`);
  return new Date(asUtc + newYorkOffsetHours(asUtc) * 3600 * 1000);
}

/** How many hours New York is behind UTC at that moment: 5 in winter, 4 in summer. */
function newYorkOffsetHours(utcMillis: number): number {
  const hour = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' })
    .format(new Date(utcMillis + 5 * 3600 * 1000));
  const expected = new Date(utcMillis).getUTCHours();
  return hour === expected ? 5 : 4;
}
