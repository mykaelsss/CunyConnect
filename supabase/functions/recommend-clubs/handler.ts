import { ServerFunctionError } from '../_shared/validation.ts';

export type Meeting = { days: string[]; start_time: string; end_time: string };

export type Club = {
  id: string;
  campus_id: string;
  name: string;
  description: string | null;
  categories: string[];
  directory_url: string;
  directory_status: string;
  meeting_mode: string | null;
  club_meetings: Meeting[];
};

type Candidate = Pick<Club, 'id' | 'name' | 'description' | 'categories'>;

export type ClubRanker = (input: {
  answers: string[];
  fallbackLanguage: string;
  clubs: Candidate[];
  count: number;
}) => Promise<unknown>;

type ClubServices = {
  getStudent(id: string): Promise<{ home_campus_id: string; preferred_language: string | null } | null>;
  getClubs(campusId: string): Promise<Club[]>;
  getSectionMeetings(studentId: string): Promise<Meeting[]>;
  rankClubs: ClubRanker;
};

function overlaps(a: Meeting, b: Meeting) {
  return a.days.some((day) => b.days.includes(day)) && a.start_time < b.end_time && b.start_time < a.end_time;
}

export async function recommendClubs(services: ClubServices, studentId: string, body: Record<string, unknown>) {
  const answers = body.answers;
  if (
    !Array.isArray(answers) ||
    answers.length !== 5 ||
    answers.some((answer) => typeof answer !== 'string' || !answer.trim() || answer.length > 240)
  ) {
    throw new ServerFunctionError(400, 'Answer all five questions in 240 characters or fewer each.');
  }

  const student = await services.getStudent(studentId);
  if (!student) throw new ServerFunctionError(404, 'Student profile not found.');

  const [clubs, sectionMeetings] = await Promise.all([
    services.getClubs(student.home_campus_id),
    services.getSectionMeetings(studentId),
  ]);
  const candidates = clubs.filter(
    (club) =>
      club.campus_id === student.home_campus_id &&
      club.directory_status === 'listed' &&
      !club.club_meetings.some((meeting) => sectionMeetings.some((section) => overlaps(meeting, section))),
  );
  if (!candidates.length) return { recommendations: [] };

  const count = Math.min(3, candidates.length);
  const ranking = await services.rankClubs({
    answers: answers.map((answer) => answer.trim()),
    fallbackLanguage: student.preferred_language ?? 'en',
    clubs: candidates.map(({ id, name, description, categories }) => ({ id, name, description, categories })),
    count,
  });

  const allowed = new Map(candidates.map((club) => [club.id, club]));
  if (!Array.isArray(ranking) || ranking.length !== count) {
    throw new ServerFunctionError(502, 'Could not rank Clubs. Please try again.');
  }

  const recommendations = ranking.map((item) => {
    const club = allowed.get(item?.id);
    const reason = typeof item?.reason === 'string' ? item.reason.trim() : '';
    if (!club || !reason || reason.length > 300 || /[\r\n]/.test(reason)) {
      throw new ServerFunctionError(502, 'Could not rank Clubs. Please try again.');
    }
    allowed.delete(club.id);
    return {
      id: club.id,
      name: club.name,
      description: club.description,
      directoryUrl: club.directory_url,
      meetingMode: club.meeting_mode,
      meetings: club.club_meetings,
      reason,
    };
  });
  return { recommendations };
}
