import { ActionSheetIOS, Linking, Platform } from 'react-native';

import type { PickedPhoto } from './students';
import { supabase } from './supabase';

// Events (see GLOSSARY.md). Most reads go through the list_events database function, which returns each event with
// what its card shows (counts, whether you are going or starred it, who invited you, which Classmates are going),
// like a Rails scope with the joins and counts already done, so the app makes one request for the whole tab.

const posters = supabase.storage.from('event-posters');

/** The public address of an Event's poster, from its path in the event-posters bucket. */
export function posterUrl(path: string): string {
  return posters.getPublicUrl(path).data.publicUrl;
}

/** A Classmate going to an event, as shown on its card. */
export type Mutual = { id: string; name: string | null; photo_path: string | null };

/** Who an event is for: Students of its Campus, or all of CUNY. */
export type EventScope = 'campus' | 'cuny';

export type EventSummary = {
  id: string;
  title: string;
  description: string;
  location: string;
  startsAt: Date;
  endsAt: Date | null;
  hostLabel: string | null;
  scope: EventScope;
  /** A street address for the Directions button, or null when the host gave none. */
  address: string | null;
  hostId: string;
  hostName: string | null;
  campusId: string;
  campusShortCode: string;
  posterUrl: string | null;
  goingCount: number;
  interestedCount: number;
  going: boolean;
  interested: boolean;
  /** The name of the Classmate who invited the signed-in Student, or null if nobody did. */
  invitedBy: string | null;
  viewedAt: Date | null;
  mutualsGoing: Mutual[];
  mutualsGoingCount: number;
};

type EventRow = {
  id: string;
  title: string;
  description: string;
  location: string;
  starts_at: string;
  ends_at: string | null;
  host_label: string | null;
  poster_path: string | null;
  scope: EventScope;
  address: string | null;
  host_id: string;
  host_name: string | null;
  campus_id: string;
  campus_short_code: string;
  going_count: number;
  interested_count: number;
  going: boolean;
  interested: boolean;
  invited_by: string | null;
  viewed_at: string | null;
  mutuals_going: unknown;
  mutuals_going_count: number;
};

function toSummary(row: EventRow): EventSummary {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    location: row.location,
    startsAt: new Date(row.starts_at),
    endsAt: row.ends_at ? new Date(row.ends_at) : null,
    hostLabel: row.host_label,
    scope: row.scope,
    address: row.address,
    hostId: row.host_id,
    hostName: row.host_name,
    campusId: row.campus_id,
    campusShortCode: row.campus_short_code,
    posterUrl: row.poster_path ? posterUrl(row.poster_path) : null,
    goingCount: row.going_count,
    interestedCount: row.interested_count,
    going: row.going,
    interested: row.interested,
    invitedBy: row.invited_by,
    viewedAt: row.viewed_at ? new Date(row.viewed_at) : null,
    mutualsGoing: (row.mutuals_going as Mutual[] | null) ?? [],
    mutualsGoingCount: row.mutuals_going_count,
  };
}

/** Every upcoming or ongoing event, on every Campus, soonest first. */
export async function loadEvents(): Promise<EventSummary[]> {
  const { data } = await supabase.rpc('list_events').throwOnError();
  return (data as EventRow[]).map(toSummary);
}

/** One event, even if it is over. */
export async function loadEvent(id: string): Promise<EventSummary | null> {
  const { data } = await supabase.rpc('list_events', { only_event_id: id }).throwOnError();
  const row = (data as EventRow[])[0];
  return row ? toSummary(row) : null;
}

/** Everyone going to an event, Classmates first. */
export async function loadAttendees(eventId: string) {
  const { data } = await supabase
    .from('event_attendees')
    .select('created_at, student:students(id, name, photo_path)')
    .eq('event_id', eventId)
    .order('created_at')
    .throwOnError();
  return data.map((row) => row.student);
}

export async function setGoing(eventId: string, studentId: string, going: boolean) {
  if (going) {
    await supabase.from('event_attendees').upsert({ event_id: eventId }, { ignoreDuplicates: true }).throwOnError();
  } else {
    await supabase.from('event_attendees').delete().eq('event_id', eventId).eq('student_id', studentId).throwOnError();
  }
}

export async function setInterested(eventId: string, studentId: string, interested: boolean) {
  if (interested) {
    await supabase.from('event_interests').upsert({ event_id: eventId }, { ignoreDuplicates: true }).throwOnError();
  } else {
    await supabase.from('event_interests').delete().eq('event_id', eventId).eq('student_id', studentId).throwOnError();
  }
}

/** Remembers that the signed-in Student opened this event, for Recently viewed. */
export async function recordView(eventId: string) {
  await supabase.rpc('record_event_view', { event_id: eventId }).throwOnError();
}

export type InviteCandidate = {
  id: string;
  name: string;
  photo_path: string | null;
  invited: boolean;
  going: boolean;
};

/** The signed-in Student's Classmates, with whether each is already invited (by anyone) or going. */
export async function loadInviteCandidates(eventId: string): Promise<InviteCandidate[]> {
  const { data } = await supabase.rpc('event_invite_candidates', { event_id: eventId }).throwOnError();
  return data as InviteCandidate[];
}

/**
 * Invites a Classmate. Each Student can only be invited once per event, so if someone already invited them the
 * database refuses with a unique violation (23505), which counts as done: they are invited either way.
 */
export async function inviteClassmate(eventId: string, inviteeId: string) {
  const { error } = await supabase.from('event_invites').insert({ event_id: eventId, invitee_id: inviteeId });
  if (error && error.code !== '23505') throw error;
}

export type NewEvent = {
  title: string;
  location: string;
  description: string;
  hostLabel: string;
  address: string;
  scope: EventScope;
  startsAt: Date;
  poster: PickedPhoto | null;
  /** The Club hosting it, when an Officer creates it from the Club Chat. The database checks they are an Officer. */
  clubId?: string | null;
};

/** Hosts a new event on the Student's Home Campus and returns its id. */
export async function hostEvent(student: { id: string; homeCampusId: string }, event: NewEvent) {
  let path: string | null = null;
  if (event.poster) {
    path = `${student.id}/${Date.now()}.${event.poster.mimeType.split('/')[1] ?? 'jpg'}`;
    const bytes = await (await fetch(event.poster.uri)).arrayBuffer();
    const { error } = await posters.upload(path, bytes, { contentType: event.poster.mimeType });
    if (error) throw error;
  }
  const { data, error } = await supabase
    .from('events')
    .insert({
      campus_id: student.homeCampusId,
      title: event.title.trim(),
      location: event.location.trim(),
      description: event.description.trim(),
      host_label: event.hostLabel.trim() || null,
      address: event.address.trim() || null,
      scope: event.scope,
      starts_at: event.startsAt.toISOString(),
      poster_path: path,
      club_id: event.clubId ?? null,
    })
    .select('id')
    .single();
  if (error) {
    if (path) await posters.remove([path]);
    throw error;
  }
  return data.id;
}

// ---- How the Events tab sorts and labels events. Plain functions of the data, so they are easy to reason about.

export type MyEventsFilter = 'all' | 'going' | 'invites' | 'hosting' | 'interested';

export const myEventsFilters: { value: MyEventsFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'going', label: 'Going' },
  { value: 'invites', label: 'Invites' },
  { value: 'hosting', label: 'Hosting' },
  { value: 'interested', label: 'Interested' },
];

export function matchesFilter(event: EventSummary, filter: MyEventsFilter, studentId: string): boolean {
  const hosting = event.hostId === studentId;
  switch (filter) {
    case 'going':
      return event.going;
    case 'invites':
      return event.invitedBy !== null;
    case 'hosting':
      return hosting;
    case 'interested':
      return event.interested;
    case 'all':
      return event.going || event.invitedBy !== null || hosting || event.interested;
  }
}

/** Invites the Student has not answered by going yet: the number on the Invites chip. */
export function openInviteCount(events: EventSummary[]): number {
  return events.filter((event) => event.invitedBy !== null && !event.going).length;
}

/** How much buzz an event has: people going count most, then stars, with a boost when Classmates are going. */
export function trendingScore(event: EventSummary): number {
  return event.goingCount * 3 + event.interestedCount * 2 + event.mutualsGoingCount * 4;
}

/**
 * The events trending on one Campus (its own events plus every CUNY-wide event), or with no Campus, the CUNY-wide
 * events from every Campus. Most buzz first, then soonest.
 */
export function trending(events: EventSummary[], campusId?: string): EventSummary[] {
  return events
    .filter((event) => (campusId === undefined ? event.scope === 'cuny' : event.campusId === campusId || event.scope === 'cuny'))
    .sort((a, b) => trendingScore(b) - trendingScore(a) || a.startsAt.getTime() - b.startsAt.getTime());
}

export function recentlyViewed(events: EventSummary[], limit = 10): EventSummary[] {
  return events
    .filter((event) => event.viewedAt !== null)
    .sort((a, b) => b.viewedAt!.getTime() - a.viewedAt!.getTime())
    .slice(0, limit);
}

/**
 * The banner saying which Classmates are going, or null when none are: "Maya is going", or "Maya + 2 mutuals going"
 * on the event screen and the shorter "Maya + 2 going" on a card, where space is tight.
 */
export function mutualsBanner(event: EventSummary, { short = false } = {}): string | null {
  const first = event.mutualsGoing[0]?.name?.split(' ')[0];
  if (!first || event.mutualsGoingCount === 0) return null;
  const others = event.mutualsGoingCount - 1;
  if (others === 0) return `${first} is going`;
  if (short) return `${first} + ${others} going`;
  return `${first} + ${others} mutual${others === 1 ? '' : 's'} going`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function clock(date: Date): string {
  const hours = date.getHours() % 12 || 12;
  const minutes = date.getMinutes();
  const suffix = date.getHours() < 12 ? 'am' : 'pm';
  return minutes === 0 ? `${hours}${suffix}` : `${hours}:${String(minutes).padStart(2, '0')}${suffix}`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** When an event is, the way a friend would say it: "Today at 7pm", "Tomorrow at 11am", "Fri at 9pm", "Sat 12/13 at 6:30pm". */
export function whenLabel(date: Date, now = new Date()): string {
  const days = Math.round((startOfDay(date) - startOfDay(now)) / (24 * 3600 * 1000));
  const time = clock(date);
  if (days === 0) return date < now ? `Now · started ${time}` : `Today at ${time}`;
  if (days === 1) return `Tomorrow at ${time}`;
  if (days > 1 && days < 7) return `${WEEKDAYS[date.getDay()]} at ${time}`;
  return `${WEEKDAYS[date.getDay()]} ${date.getMonth() + 1}/${date.getDate()} at ${time}`;
}

/** Where an event is for its card: its Campus, or "All CUNY" for a CUNY-wide event hosted on that Campus. */
export function audienceLabel(event: EventSummary): string {
  return event.scope === 'cuny' ? `All CUNY · at ${event.campusShortCode}` : event.campusShortCode;
}

/**
 * Opens directions to an address. On iPhone the Student picks Apple Maps or Google Maps; elsewhere Google Maps opens
 * (in the app if installed, otherwise the browser), since a maps URL works everywhere.
 */
export function openDirections(address: string) {
  const destination = encodeURIComponent(address);
  const google = `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
  const apple = `https://maps.apple.com/?daddr=${destination}`;
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: address, options: ['Apple Maps', 'Google Maps', 'Cancel'], cancelButtonIndex: 2 },
      (index) => {
        if (index === 0) void Linking.openURL(apple);
        if (index === 1) void Linking.openURL(google);
      },
    );
    return;
  }
  void Linking.openURL(google);
}
