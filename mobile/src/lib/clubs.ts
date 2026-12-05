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

export type ClubChoices = { joined: Set<string>; starred: Set<string> };

/** The Clubs this Student joined (My Clubs) and starred (Interested). */
export async function getClubChoices(studentId: string): Promise<ClubChoices> {
  const [members, interests] = await Promise.all([
    supabase.from('club_members').select('club_id').eq('student_id', studentId),
    supabase.from('club_interests').select('club_id').eq('student_id', studentId),
  ]);
  if (members.error) throw members.error;
  if (interests.error) throw interests.error;
  return {
    joined: new Set(members.data.map((row) => row.club_id)),
    starred: new Set(interests.data.map((row) => row.club_id)),
  };
}

/** Join or leave (club_members), or star or unstar (club_interests), a Club for the signed-in Student. */
export async function setClubChoice(
  table: 'club_members' | 'club_interests',
  clubId: string,
  studentId: string,
  on: boolean,
): Promise<void> {
  const { error } = on
    ? await supabase.from(table).upsert({ club_id: clubId }, { ignoreDuplicates: true })
    : await supabase.from(table).delete().eq('club_id', clubId).eq('student_id', studentId);
  if (error) throw error;
}
