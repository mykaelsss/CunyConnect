// Free times for a study group (#15): found in the asking Student's own Schedule only, next to the Section's meetings.
import { expect, it } from 'vitest';

import { findFreeTimes } from '../functions/ask-assistant/free-times.ts';
import type { ScheduleSection } from '../functions/ask-assistant/handler.ts';

const psych: ScheduleSection = {
  chatCid: 'messaging:section-htr-spring-2027-12345',
  term: 'Spring 2027',
  course: 'PSYCH 10000 · Introduction to Psychology',
  sectionCode: '01-LEC',
  instructor: 'Ana Ruiz',
  instructionMode: 'in_person',
  meetings: [{ days: ['Mo', 'We'], startTime: '10:00', endTime: '11:15', room: 'HW 615' }],
};

function course(overrides: Partial<ScheduleSection> & Pick<ScheduleSection, 'chatCid' | 'meetings'>): ScheduleSection {
  return { ...psych, course: 'MATH 15000 · Calculus I', ...overrides };
}

/** Saturday 5 December 2026, noon in New York. */
const saturdayNoon = new Date('2026-12-05T17:00:00Z');

it('offers the hour before and after each meeting of the Section in the next seven days', () => {
  expect(findFreeTimes({ sections: [psych], sectionChat: psych.chatCid, minutes: 60, now: saturdayNoon })).toEqual([
    { date: '2026-12-07', day: 'Monday, December 7', start: '09:00', end: '10:00', next: 'right before PSYCH 10000' },
    { date: '2026-12-07', day: 'Monday, December 7', start: '11:15', end: '12:15', next: 'right after PSYCH 10000' },
    { date: '2026-12-09', day: 'Wednesday, December 9', start: '09:00', end: '10:00', next: 'right before PSYCH 10000' },
    { date: '2026-12-09', day: 'Wednesday, December 9', start: '11:15', end: '12:15', next: 'right after PSYCH 10000' },
  ]);
});

it('skips times taken by the Student\'s other classes, then offers times next to those classes', () => {
  const math = course({
    chatCid: 'messaging:section-htr-spring-2027-22222',
    meetings: [{ days: ['Mo'], startTime: '11:30', endTime: '12:45', room: null }],
  });

  expect(findFreeTimes({ sections: [psych, math], sectionChat: psych.chatCid, minutes: 60, now: saturdayNoon })).toEqual([
    { date: '2026-12-07', day: 'Monday, December 7', start: '09:00', end: '10:00', next: 'right before PSYCH 10000' },
    { date: '2026-12-09', day: 'Wednesday, December 9', start: '09:00', end: '10:00', next: 'right before PSYCH 10000' },
    { date: '2026-12-09', day: 'Wednesday, December 9', start: '11:15', end: '12:15', next: 'right after PSYCH 10000' },
    { date: '2026-12-07', day: 'Monday, December 7', start: '12:45', end: '13:45', next: 'right after MATH 15000' },
  ]);
});

it('does not offer times that have passed today, or days more than a week away', () => {
  const mondayAfterClassStarts = new Date('2026-12-07T15:30:00Z'); // 10:30 in New York

  expect(
    findFreeTimes({ sections: [psych], sectionChat: psych.chatCid, minutes: 60, now: mondayAfterClassStarts }),
  ).toEqual([
    { date: '2026-12-07', day: 'Monday, December 7', start: '11:15', end: '12:15', next: 'right after PSYCH 10000' },
    { date: '2026-12-09', day: 'Wednesday, December 9', start: '09:00', end: '10:00', next: 'right before PSYCH 10000' },
    { date: '2026-12-09', day: 'Wednesday, December 9', start: '11:15', end: '12:15', next: 'right after PSYCH 10000' },
  ]);
});

it('ignores Sections in other Terms', () => {
  const lastTerm = course({
    chatCid: 'messaging:section-htr-fall-2026-33333',
    term: 'Fall 2026',
    meetings: [{ days: ['Mo'], startTime: '09:00', endTime: '10:00', room: null }],
  });

  expect(
    findFreeTimes({ sections: [psych, lastTerm], sectionChat: psych.chatCid, minutes: 60, now: saturdayNoon })[0],
  ).toEqual({ date: '2026-12-07', day: 'Monday, December 7', start: '09:00', end: '10:00', next: 'right before PSYCH 10000' });
});

it('offers weekday afternoons when no class meets at a set time', () => {
  const online = { ...psych, instructionMode: 'online_async', meetings: [] };

  expect(findFreeTimes({ sections: [online], sectionChat: psych.chatCid, minutes: 90, now: saturdayNoon })).toEqual([
    { date: '2026-12-07', day: 'Monday, December 7', start: '16:00', end: '17:30', next: null },
    { date: '2026-12-08', day: 'Tuesday, December 8', start: '16:00', end: '17:30', next: null },
    { date: '2026-12-09', day: 'Wednesday, December 9', start: '16:00', end: '17:30', next: null },
    { date: '2026-12-10', day: 'Thursday, December 10', start: '16:00', end: '17:30', next: null },
    { date: '2026-12-11', day: 'Friday, December 11', start: '16:00', end: '17:30', next: null },
  ]);
});
