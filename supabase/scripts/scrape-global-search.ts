/**
 * Scrapes Courses and Sections from the public CUNY Global Class Search
 * (https://globalsearch.cuny.edu) and writes them to `seeds/global-search.sql`,
 * which `supabase db reset` loads after `seed.sql`.
 *
 * Run from `supabase/` with `npm run seed:scrape`, then `npm run db:reset`.
 * Needs Node 22.18 or later, which runs TypeScript files directly.
 *
 * Global Search has no API: it is a three-step HTML form (pick an institution and term,
 * then a subject, then read the results table), tied together by a session cookie.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Global Search's subject codes to scrape: the same at every Campus. Biology is too big for one search. */
const subjects = ['PSYC', 'CMSC', 'MATH', 'ENGL', 'SOCI', 'ECON', 'PHYS'];

/** The Campuses to scrape, keyed by the short code `seed.sql` gives them. */
const campuses = [
  {
    shortCode: 'HTR',
    institution: { id: 'HTR01', name: 'Hunter College' },
  },
  {
    shortCode: 'BMCC',
    institution: { id: 'BMC01', name: 'Borough of Manhattan CC' },
  },
];

/** The Terms to scrape, keyed by the name `seed.sql` gives them, with their Global Search label. */
const terms = [
  { name: 'Fall 2026', label: '2026 Fall Term' },
  { name: 'Spring 2027', label: '2027 Spring Term' },
];

/** Pause between requests, to be gentle with a public CUNY service. */
const requestDelayMs = 500;

const baseUrl = 'https://globalsearch.cuny.edu/CFGlobalSearchTool';
const outputPath = fileURLToPath(new URL('../seeds/global-search.sql', import.meta.url));

const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
type Weekday = (typeof weekdays)[number];
type InstructionMode = 'in_person' | 'online' | 'hybrid';

type Meeting = { days: Weekday[]; startTime: string; endTime: string; room: string | null };

type ScrapedSection = {
  classNumber: number;
  sectionCode: string;
  instructor: string | null;
  instructionMode: InstructionMode;
  meetings: Meeting[];
};

/** A Course is identified within its Campus by catalog subject and number, such as PSYCH 10000. */
type CourseKey = { subject: string; number: string };
const sameCourse = (a: CourseKey, b: CourseKey) => a.subject === b.subject && a.number === b.number;

type ScrapedCourse = CourseKey & { title: string; sections: ScrapedSection[] };

type CampusCatalog = {
  campusShortCode: string;
  courses: (CourseKey & { title: string })[];
  sections: (ScrapedSection & CourseKey & { termName: string })[];
};

async function main() {
  const catalogs: CampusCatalog[] = [];
  for (const campus of campuses) {
    const catalog: CampusCatalog = { campusShortCode: campus.shortCode, courses: [], sections: [] };
    for (const term of terms) {
      for (const subject of subjects) {
        const session = await GlobalSearchSession.start(campus.institution, term.label);
        const courses = (await session.searchSubject(subject))
          .filter((course) => course.sections.length > 0)
          .sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }));
        console.log(`${campus.shortCode} ${term.name} ${subject}: ${summarize(courses)}`);

        for (const course of courses) {
          if (!catalog.courses.some((c) => sameCourse(c, course))) {
            catalog.courses.push({ subject: course.subject, number: course.number, title: course.title });
          }
          for (const section of course.sections) {
            catalog.sections.push({ ...section, termName: term.name, subject: course.subject, number: course.number });
          }
        }
      }
    }
    catalogs.push(catalog);
  }

  writeFileSync(outputPath, toSeedSql(catalogs));
  console.log(`Wrote ${outputPath}`);
}

function summarize(courses: ScrapedCourse[]): string {
  const sections = courses.reduce((n, course) => n + course.sections.length, 0);
  return `${courses.length} Courses, ${sections} Sections`;
}

/** One browsing session on Global Search, with an institution and term already picked. */
class GlobalSearchSession {
  private cookies = new Map<string, string>();

  static async start(institution: { id: string; name: string }, termLabel: string) {
    const session = new GlobalSearchSession();
    const landing = await session.request('GET', 'search.jsp');
    const termId = optionValue(landing, 'term_value', termLabel);
    await session.request('POST', 'CFSearchToolController', {
      selectedInstName: `${institution.name} | `,
      inst_selection: institution.id,
      selectedTermName: termLabel,
      term_value: termId,
      next_btn: 'Next',
    });
    return session;
  }

  /** Every Section of every Undergraduate Course in one subject, open or closed. */
  async searchSubject(subject: string): Promise<ScrapedCourse[]> {
    // Global Search errors out unless every field the browser sends is present.
    const html = await this.request('POST', 'CFSearchToolController', {
      selectedSubjectName: subject,
      subject_name: subject,
      selectedCCareerName: 'Undergraduate',
      courseCareer: 'UGRD',
      selectedCAttrName: '',
      courseAttr: '',
      selectedCAttrVName: '',
      courseAttValue: '',
      selectedReqDName: '',
      reqDesignation: '',
      selectedSessionName: '',
      class_session: '',
      selectedModeInsName: '',
      meetingStart: 'LT',
      selectedMeetingStartName: 'less than',
      meetingStartText: '',
      AndMeetingStartText: '',
      meetingEnd: 'LE',
      selectedMeetingEndName: 'less than or equal to',
      meetingEndText: '',
      AndMeetingEndText: '',
      daysOfWeek: 'I',
      selectedDaysOfWeekName: 'include only these days',
      instructor: 'B',
      selectedInstructorName: 'begins with',
      instructorName: '',
      search_btn_search: 'Search',
    });
    if (html.includes('exceed the maximum limit')) {
      throw new Error(`${subject} has more Sections than Global Search returns in one search. Pick a smaller subject.`);
    }
    if (!html.includes('class section(s) found')) {
      throw new Error(`Global Search did not return results for ${subject}.`);
    }
    return parseResults(html);
  }

  private async request(method: 'GET' | 'POST', path: string, form?: Record<string, string>) {
    await new Promise((resolve) => setTimeout(resolve, requestDelayMs));
    const response = await fetch(`${baseUrl}/${path}`, {
      method,
      headers: {
        cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        ...(form && { 'content-type': 'application/x-www-form-urlencoded' }),
      },
      body: form && new URLSearchParams(form).toString(),
      redirect: 'follow',
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const separator = pair.indexOf('=');
      this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    const html = await response.text();
    if (!response.ok || html.includes('an error has been encountered')) {
      throw new Error(`Global Search failed on ${method} ${path} (HTTP ${response.status}).`);
    }
    return html;
  }
}

/** The `value` of the option labelled `label` in the `<select name="...">` called `selectName`. */
function optionValue(html: string, selectName: string, label: string): string {
  const select = html.match(new RegExp(`<select[^>]*name="${selectName}"[^>]*>([\\s\\S]*?)</select>`));
  const options = [...(select?.[1] ?? '').matchAll(/<option value=['"]([^'"]*)['"][^>]*>([^<]*)/g)];
  const option = options.find(([, , text]) => text.trim() === label);
  if (!option) {
    throw new Error(`Global Search does not offer "${label}" in ${selectName}.`);
  }
  return option[1];
}

/**
 * Reads the results page: one expandable heading per Course (`<a id='imageDivLinkN'>` followed by
 * "PSYCH 10000 - Introduction to Psychology"), then a table with one row per Section.
 */
function parseResults(html: string): ScrapedCourse[] {
  const courses: ScrapedCourse[] = [];
  for (const block of html.split(/<a id='imageDivLink\d+'/).slice(1)) {
    const heading = htmlToText(block.match(/<\/a>([\s\S]*?)<\/span>/)?.[1] ?? '');
    const match = heading.match(/^(\S+) (\S+) - (.+)$/);
    if (!match) {
      throw new Error(`Unexpected Course heading: "${heading}"`);
    }
    const [, subject, number, title] = match;
    const sections = block.split('<tr>').slice(1).filter((row) => row.includes('data-label="Class"')).map(parseSection);

    const existing = courses.find((c) => sameCourse(c, { subject, number }));
    if (existing) {
      existing.sections.push(...sections);
    } else {
      courses.push({ subject, number, title, sections });
    }
  }
  return courses;
}

function parseSection(row: string): ScrapedSection {
  const cell = (label: string) => {
    const html = row.match(new RegExp(`data-label="${label}"[^>]*>([\\s\\S]*?)</td>`))?.[1];
    if (html === undefined) {
      throw new Error(`Section row has no ${label} cell.`);
    }
    return html;
  };
  const lines = (label: string) => cell(label).split(/<br\s*\/?>/i).map(htmlToText);

  const rooms = lines('Room');
  const meetings = lines('DaysAndTimes').flatMap((daysAndTimes, i): Meeting[] => {
    // TBA, "-" and times with no days ("9:15AM - 12:55PM") are not a regular weekly meeting.
    if (['TBA', '-', ''].includes(daysAndTimes) || /^\d/.test(daysAndTimes)) {
      return [];
    }
    const match = daysAndTimes.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)+) (\d{1,2}:\d{2}[AP]M) - (\d{1,2}:\d{2}[AP]M)$/);
    if (!match) {
      throw new Error(`Unexpected meeting days and times: "${daysAndTimes}"`);
    }
    // One room line applies to every meeting; otherwise rooms line up with meetings.
    const room = rooms.length === 1 ? rooms[0] : rooms[i];
    return [
      {
        days: match[1].match(/../g) as Weekday[],
        startTime: to24Hour(match[2]),
        endTime: to24Hour(match[3]),
        room: room && room !== 'TBA' ? room : null,
      },
    ];
  });

  const instructors = [
    ...new Set(lines('Instructor').flatMap((line) => line.split(/,\s*/)).filter((name) => name && name !== 'TBA' && name !== 'Staff')),
  ];

  return {
    classNumber: Number(htmlToText(cell('Class'))),
    sectionCode: htmlToText(cell('Section')).split(' ')[0],
    instructor: instructors.length > 0 ? instructors.join(', ') : null,
    instructionMode: toInstructionMode(htmlToText(cell('Instruction Mode'))),
    meetings,
  };
}

function toInstructionMode(mode: string): InstructionMode {
  if (mode === 'In Person') return 'in_person';
  if (mode.startsWith('Online')) return 'online';
  if (mode.startsWith('Hybrid') || mode.startsWith('HyFlex')) return 'hybrid';
  throw new Error(`Unexpected instruction mode: "${mode}"`);
}

/** "2:30PM" → "14:30" */
function to24Hour(time: string): string {
  const [, hours, minutes, meridiem] = time.match(/^(\d{1,2}):(\d{2})([AP]M)$/)!;
  const hour = (Number(hours) % 12) + (meridiem === 'PM' ? 12 : 0);
  return `${String(hour).padStart(2, '0')}:${minutes}`;
}

/** Strips tags, decodes the entities Global Search uses and collapses whitespace. */
function htmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function toSeedSql(catalogs: CampusCatalog[]): string {
  const lines = [
    '-- Courses and Sections from CUNY Global Class Search (https://globalsearch.cuny.edu).',
    '-- Generated by scripts/scrape-global-search.ts. Do not edit by hand:',
    '-- re-run `npm run seed:scrape` in supabase/ instead.',
    '-- Loaded after seed.sql, which creates the Campuses and Terms referenced here by short code and name.',
    '-- Additive: Courses and Sections already present are left as they are, so it can also be run on a',
    '-- database that already has an earlier scrape (such as the hosted project) without touching enrollments.',
    '',
  ];

  for (const { campusShortCode: campus, courses, sections } of catalogs) {
    lines.push(
      `-- ${campus}: ${courses.length} Courses, ${sections.length} Sections`,
      'insert into public.courses (campus_id, subject, number, title)',
      'select campuses.id, v.subject, v.number, v.title',
      'from (values',
      courses.map((c) => `  (${sqlLiteral(c.subject)}, ${sqlLiteral(c.number)}, ${sqlLiteral(c.title)})`).join(',\n'),
      ') as v (subject, number, title)',
      `join public.campuses on campuses.short_code = ${sqlLiteral(campus)}`,
      'on conflict (campus_id, subject, number) do nothing;',
      '',
      'insert into public.sections (course_id, campus_id, term_id, class_number, section_code, instructor, instruction_mode)',
      'select courses.id, courses.campus_id, terms.id, v.class_number, v.section_code, v.instructor, v.instruction_mode',
      'from (values',
      sections
        .map(
          (s) =>
            `  (${sqlLiteral(s.termName)}, ${sqlLiteral(s.subject)}, ${sqlLiteral(s.number)}, ${s.classNumber}, ` +
            `${sqlLiteral(s.sectionCode)}, ${sqlLiteral(s.instructor)}, ${sqlLiteral(s.instructionMode)})`,
        )
        .join(',\n'),
      ') as v (term, subject, number, class_number, section_code, instructor, instruction_mode)',
      `join public.campuses on campuses.short_code = ${sqlLiteral(campus)}`,
      'join public.courses on courses.campus_id = campuses.id and courses.subject = v.subject and courses.number = v.number',
      'join public.terms on terms.name = v.term',
      'on conflict (campus_id, term_id, class_number) do nothing;',
      '',
      'insert into public.section_meetings (section_id, days, start_time, end_time, room)',
      'select sections.id, v.days, v.start_time::time, v.end_time::time, v.room',
      'from (values',
      sections
        .flatMap((s) =>
          s.meetings.map(
            (m) =>
              `  (${sqlLiteral(s.termName)}, ${s.classNumber}, array[${m.days.map(sqlLiteral).join(', ')}], ` +
              `${sqlLiteral(m.startTime)}, ${sqlLiteral(m.endTime)}, ${sqlLiteral(m.room)})`,
          ),
        )
        .join(',\n'),
      ') as v (term, class_number, days, start_time, end_time, room)',
      `join public.campuses on campuses.short_code = ${sqlLiteral(campus)}`,
      'join public.terms on terms.name = v.term',
      'join public.sections on sections.campus_id = campuses.id and sections.term_id = terms.id',
      '  and sections.class_number = v.class_number',
      '-- Only Sections without meetings yet, so an earlier scrape\'s meetings are not doubled.',
      'where not exists (select 1 from public.section_meetings existing where existing.section_id = sections.id);',
      '',
    );
  }
  return lines.join('\n');
}

/** A SQL literal for a string or null. */
function sqlLiteral(value: string | null): string {
  return value === null ? 'null' : `'${value.replaceAll("'", "''")}'`;
}

await main();
