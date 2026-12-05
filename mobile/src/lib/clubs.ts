import { FunctionsHttpError } from '@supabase/supabase-js';

import type { InstructionMode } from './sections';
import { supabase } from './supabase';

export type ClubRecommendation = {
  id: string;
  name: string;
  reason: string;
  description: string | null;
  directoryUrl: string;
  meetingMode: InstructionMode | null;
  meetings: { days: string[]; start_time: string; end_time: string }[];
};

export async function getClubRecommendations(answers: string[]): Promise<ClubRecommendation[]> {
  const { data, error } = await supabase.functions.invoke<{ recommendations: ClubRecommendation[] }>(
    'recommend-clubs',
    { body: { answers } },
  );

  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    if (typeof body?.error === 'string') throw new Error(body.error);
  }
  if (error || !data) throw new Error('Could not load Club recommendations. Please try again.');
  return data.recommendations;
}

type DirectoryClub = Omit<ClubRecommendation, 'reason'> & { categories: string[] };

export async function getClubDirectory(campusId: string): Promise<DirectoryClub[]> {
  const clubs: DirectoryClub[] = [];
  const pageSize = 250;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('clubs')
      .select(
        'id, name, description, categories, directory_url, meeting_mode, club_meetings(days, start_time, end_time)',
      )
      .eq('campus_id', campusId)
      .eq('directory_status', 'listed')
      .order('name')
      .order('id')
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    for (const row of data) {
      const mode = row.meeting_mode;
      clubs.push({
        id: row.id,
        name: row.name,
        description: row.description,
        categories: row.categories,
        directoryUrl: row.directory_url,
        meetingMode: mode === 'in_person' || mode === 'online' || mode === 'hybrid' ? mode : null,
        meetings: row.club_meetings,
      });
    }
    if (data.length < pageSize) return clubs;
  }
}

/**
 * The signed-in Student's Clubs: joined (with any officer title, null for an ordinary Member), asked to join
 * (Pending approval) and starred (Interested).
 */
export type ClubChoices = { joined: Map<string, string | null>; pending: Set<string>; starred: Set<string> };

export async function getClubChoices(studentId: string): Promise<ClubChoices> {
  const [members, requests, interests] = await Promise.all([
    supabase.from('club_members').select('club_id, officer_title').eq('student_id', studentId),
    supabase.from('club_join_requests').select('club_id').eq('student_id', studentId),
    supabase.from('club_interests').select('club_id').eq('student_id', studentId),
  ]);
  if (members.error) throw members.error;
  if (requests.error) throw requests.error;
  if (interests.error) throw interests.error;
  return {
    joined: new Map(members.data.map((row) => [row.club_id, row.officer_title])),
    pending: new Set(requests.data.map((row) => row.club_id)),
    starred: new Set(interests.data.map((row) => row.club_id)),
  };
}

/** A Club the Student has joined, with their officer title (null for an ordinary Member). */
export type MyClub = { id: string; name: string; officerTitle: string | null };

/** The Clubs the Student has joined, by name. */
export async function listMyClubs(studentId: string): Promise<MyClub[]> {
  const { data, error } = await supabase
    .from('club_members')
    .select('officer_title, clubs!inner (id, name)')
    .eq('student_id', studentId);
  if (error) throw error;
  return data
    .map((row) => ({ id: row.clubs.id, name: row.clubs.name, officerTitle: row.officer_title }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Sends a Join Request for the signed-in Student. Asking again changes nothing. */
export async function requestToJoinClub(clubId: string): Promise<void> {
  const { error } = await supabase.from('club_join_requests').upsert({ club_id: clubId }, { ignoreDuplicates: true });
  if (error) throw error;
}

/** Withdraws the signed-in Student's Join Request while it is Pending approval. */
export async function withdrawJoinRequest(clubId: string, studentId: string): Promise<void> {
  const { error } = await supabase.from('club_join_requests').delete().eq('club_id', clubId).eq('student_id', studentId);
  if (error) throw error;
}

/** Stars or unstars a Club (Interested) for the signed-in Student. */
export async function setClubStar(clubId: string, studentId: string, on: boolean): Promise<void> {
  const { error } = on
    ? await supabase.from('club_interests').upsert({ club_id: clubId }, { ignoreDuplicates: true })
    : await supabase.from('club_interests').delete().eq('club_id', clubId).eq('student_id', studentId);
  if (error) throw error;
}

/**
 * The Club Chat's Stream channel id (cid), such as "messaging:club-0b6c…". Must match clubChatId in
 * supabase/functions/_shared/club-chat.ts.
 */
export function clubChatCid(clubId: string): string {
  return `messaging:club-${clubId}`;
}
