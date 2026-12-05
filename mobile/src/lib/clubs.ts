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
