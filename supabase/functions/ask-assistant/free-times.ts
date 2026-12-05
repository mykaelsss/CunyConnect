// Free times for a study group (#15), found in the asking Student's own Schedule.
// It is never given a Classmate's Schedule: a Classmate's availability only counts when they wrote it in the chat.
import type { ScheduleSection } from './handler.ts';

/** CUNY's Campuses are all in New York City. */
const timeZone = 'America/New_York';

/** Study groups meet between 8 in the morning and 10 at night. */
const earliest = 8 * 60;
const latest = 22 * 60;

const dayCodes = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** Offered on weekdays when no class gives a time to meet next to. */
const afternoon = 16 * 60;

/** How many times to offer, at most. */
const maxTimes = 6;

export type FreeTime = {
  /** Such as "2026-12-07". */
  date: string;
  /** Such as "Monday, December 7". */
  day: string;
  /** 24-hour times in New York, such as "11:15". */
  start: string;
  end: string;
  /** Such as "right after PSYCH 10000", or null when the time is not next to a class. */
  next: string | null;
};

export type FreeTimesRequest = {
  /** The asking Student's own Sections. */
  sections: ScheduleSection[];
  /** The Section Chat the study group is for. It is one of `sections`. */
  sectionChat: string;
  minutes: number;
  now: Date;
};

type Candidate = FreeTime & { startMinutes: number; preferred: boolean };

/**
 * Times in the next seven days when the Student has no class, the first ones right before or after the Section's
 * meetings, then ones next to their other classes in the same Term. With no class to meet next to, weekday afternoons.
 */
export function findFreeTimes({ sections, sectionChat, minutes, now }: FreeTimesRequest): FreeTime[] {
  const target = sections.find((section) => section.chatCid === sectionChat);
  if (!target) return [];
  const term = sections.filter((section) => section.term === target.term);
  const today = localNow(now);

  const candidates: Candidate[] = [];
  const afternoons: Candidate[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
    const dayCode = dayCodes[date.getUTCDay()];
    const busy = term.flatMap((section) =>
      section.meetings.filter((meeting) => meeting.days.includes(dayCode)).map(toMinutes),
    );
    const notBefore = offset === 0 ? today.minutes : earliest;
    const free = (start: number) =>
      start >= Math.max(earliest, notBefore) &&
      start + minutes <= latest &&
      busy.every((meeting) => start + minutes <= meeting.start || start >= meeting.end);

    const slot = (start: number, next: string | null, preferred: boolean): Candidate => ({
      date: date.toISOString().slice(0, 10),
      day: date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }),
      start: clock(start),
      end: clock(start + minutes),
      next,
      startMinutes: start,
      preferred,
    });
    if (!['Sa', 'Su'].includes(dayCode) && free(afternoon)) afternoons.push(slot(afternoon, null, false));

    for (const section of term) {
      const code = section.course.split(' · ')[0];
      for (const meeting of section.meetings.filter((meeting) => meeting.days.includes(dayCode))) {
        const { start, end } = toMinutes(meeting);
        for (const [slotStart, next] of [
          [start - minutes, `right before ${code}`],
          [end, `right after ${code}`],
        ] as const) {
          if (free(slotStart)) candidates.push(slot(slotStart, next, section === target));
        }
      }
    }
  }

  const seen = new Set<string>();
  return (candidates.length ? candidates : afternoons)
    .sort(
      (a, b) =>
        Number(b.preferred) - Number(a.preferred) || a.date.localeCompare(b.date) || a.startMinutes - b.startMinutes,
    )
    .filter((candidate) => {
      const key = `${candidate.date} ${candidate.start}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, maxTimes)
    .map(({ startMinutes: _startMinutes, preferred: _preferred, ...time }) => time);
}

/** The date and minute of the day in New York. */
function localNow(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, Number(value)]),
  );
  return { year: parts.year, month: parts.month, day: parts.day, minutes: parts.hour * 60 + parts.minute };
}

function toMinutes(meeting: { startTime: string; endTime: string }) {
  const minutesOf = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };
  return { start: minutesOf(meeting.startTime), end: minutesOf(meeting.endTime) };
}

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
