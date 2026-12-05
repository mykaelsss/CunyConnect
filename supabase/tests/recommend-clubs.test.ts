import { describe, expect, it, vi } from 'vitest';

import { recommendClubs, type Club, type Meeting } from '../functions/recommend-clubs/handler.ts';

const mondayClass: Meeting = { days: ['Mo'], start_time: '13:00:00', end_time: '14:00:00' };
const tuesdayClub: Meeting = { ...mondayClass, days: ['Tu'] };

function club(name: string, overrides: Partial<Club> = {}): Club {
  return {
    id: name,
    name,
    campus_id: 'hunter',
    description: 'Take part in campus activities.',
    categories: ['Special Interest'],
    directory_url: 'https://www.hunter.cuny.edu/students/campus-life/student-clubs/',
    directory_status: 'listed',
    meeting_mode: null,
    club_meetings: [],
    ...overrides,
  };
}

const answers = ['Arte', 'Teatro', 'Pintar', 'Colaboración', 'Conocer gente'];
const spanishReason = 'Coincide con tus intereses.';

function setup(clubs: Club[]) {
  const getStudent = vi.fn(async () => ({ home_campus_id: 'hunter', preferred_language: 'en' }));
  const getClubs = vi.fn(async () => clubs);
  const getSectionMeetings = vi.fn(async () => [mondayClass]);
  const rankClubs = vi.fn<Parameters<typeof recommendClubs>[0]['rankClubs']>(async ({ clubs: candidates, count }) =>
    candidates.slice(0, count).map(({ id }) => ({ id, reason: spanishReason })),
  );

  return { getStudent, getClubs, getSectionMeetings, rankClubs };
}

describe('Recommend Clubs', () => {
  it('returns three Home Campus Clubs and filters conflicts before ranking', async () => {
    const services = setup([
      club('Overlap', {
        club_meetings: [{ days: ['Mo', 'We'], start_time: '13:45:00', end_time: '14:45:00' }],
      }),
      club('Other Campus', { campus_id: 'bmcc' }),
      club('Inactive', { directory_status: 'inactive' }),
      club('Painting', { club_meetings: [tuesdayClub] }),
      club('Acting', {
        club_meetings: [{ ...mondayClass, start_time: '14:00:00', end_time: '15:00:00' }],
      }),
      club('Drawing'),
      club('Robotics'),
    ]);

    const result = await recommendClubs(services, 'student', { answers });

    expect(services.getClubs).toHaveBeenCalledWith('hunter');
    expect(services.getSectionMeetings).toHaveBeenCalledWith('student');
    const ranking = services.rankClubs.mock.calls[0][0];
    expect(ranking.answers).toEqual(answers);
    expect(ranking.count).toBe(3);
    expect(ranking.clubs.map(({ id }) => id)).toEqual(['Painting', 'Acting', 'Drawing', 'Robotics']);
    expect(result.recommendations.map(({ id, reason }) => [id, reason])).toEqual([
      ['Painting', spanishReason],
      ['Acting', spanishReason],
      ['Drawing', spanishReason],
    ]);
    expect(result.recommendations[0].meetings).toEqual([tuesdayClub]);
    expect(result.recommendations[2].meetings).toEqual([]);
  });

  it('rejects a conflicting Club even if the ranker supplies its ID', async () => {
    const services = setup([club('Overlap', { club_meetings: [mondayClass] }), club('Safe')]);
    services.rankClubs.mockResolvedValue([{ id: 'Overlap', reason: spanishReason }]);

    await expect(recommendClubs(services, 'student', { answers })).rejects.toMatchObject({ status: 502 });
  });

  it('returns no results without requesting a ranking when all Clubs clash', async () => {
    const services = setup([club('Overlap', { club_meetings: [mondayClass] })]);

    await expect(recommendClubs(services, 'student', { answers })).resolves.toEqual({ recommendations: [] });
    expect(services.rankClubs).not.toHaveBeenCalled();
  });

  it('returns the available Clubs when fewer than three fit', async () => {
    const services = setup([club('Painting')]);

    const result = await recommendClubs(services, 'student', { answers });
    expect(result.recommendations).toHaveLength(1);
  });

  it('requires five nonblank answers', async () => {
    const services = setup([]);

    await expect(recommendClubs(services, 'student', { answers: ['Painting'] })).rejects.toMatchObject({ status: 400 });
    expect(services.getStudent).not.toHaveBeenCalled();
  });
});
