import { database, serveForStudent } from '../_shared/server-function.ts';

import { anthropicClubRanker } from './anthropic.ts';
import { recommendClubs } from './handler.ts';

serveForStudent((studentId, body) =>
  recommendClubs(
    {
      async getStudent(id) {
        const { data, error } = await database
          .from('students')
          .select('home_campus_id, preferred_language')
          .eq('id', id)
          .maybeSingle();
        if (error) throw error;
        return data;
      },
      async getClubs(campusId) {
        const { data, error } = await database
          .from('clubs')
          .select(
            'id, campus_id, name, description, categories, directory_url, directory_status, meeting_mode, club_meetings(days, start_time, end_time)',
          )
          .eq('campus_id', campusId)
          .eq('directory_status', 'listed')
          .order('name');
        if (error) throw error;
        return data;
      },
      async getSectionMeetings(id) {
        const { data, error } = await database
          .from('enrollments')
          .select('sections!inner(section_meetings(days, start_time, end_time))')
          .eq('student_id', id);
        if (error) throw error;
        return data.flatMap(({ sections }) => sections.section_meetings);
      },
      rankClubs: anthropicClubRanker(Deno.env.get('ANTHROPIC_API_KEY')),
    },
    studentId,
    body,
  ),
);
