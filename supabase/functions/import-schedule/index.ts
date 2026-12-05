// Schedule Import (#14): proposes the Sections a photo of a Student's Schedule shows, read by Claude.
// Called by the app as `supabase.functions.invoke('import-schedule', { body: { image, mediaType } })`,
// or `{ reading, term }` to match an earlier reading for the Term the Student chose.
// It never enrolls anyone: the Student confirms, and the app adds each Section through Add Section (ADR 0002).
// The photo is read and discarded; nothing here stores or logs it, since CUNYfirst pages show a name and EMPLID.
import Anthropic from 'npm:@anthropic-ai/sdk';

import { database, ServerFunctionError, serveForStudent } from '../_shared/server-function.ts';
import { proposeSchedule, type ReadClass, type ScheduleImage, type ScheduleReading } from './handler.ts';

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });

const instructions = `You read photos and screenshots of university students' class schedules from the City University of New York (CUNY): usually CUNYfirst, CUNY's student system, or Schedule Builder, its class planner.
CUNYfirst shows a schedule as a weekly calendar or as a list of classes. Each class has a subject and catalog number (such as PSYCH 10000 or CSC 101), a section (such as 01-LEC or 1LEC), a 4 or 5 digit class number, its meeting days and times, a room and an instructor. The page may also name the Term (such as Spring 2027) and the college (such as Hunter College, or a code such as HTR01).
Schedule Builder shows each class as a card: the subject and catalog number in a colored box (such as MAT over 302), the title, a status badge (such as Enrolled, Waitlisted or In cart), and a line such as "Stay enrolled in 16967-LEC". There, the digits before "-LEC" are the class number (16967), and LEC is only the kind of class, not a section: leave section null. When a lecture and a lab are listed together, such as "19637-LEC - 18224-LAB", report the class once, with the lecture's class number (19637). Ignore checkboxes, pins, trash and other icons, and wording such as "Stay enrolled in".

Report what the image shows, exactly as written. Never guess or invent a value: use null for anything the image does not show or that you cannot read clearly.
- found_schedule: true only if the image shows a class schedule. A blurry photo you cannot read, or an image of something else, is false.
- term: the Term as written, or null.
- classes: each class once, even when a weekly calendar shows it on several days.
- enrollment_status: "enrolled" if the class is marked Enrolled, or the page shows no status at all (such as a CUNYfirst weekly calendar of enrolled classes); "not_enrolled" if it is marked anything else, such as Waitlisted, In cart, Dropped or Not enrolled.
- college: the college printed beside that class, or at the top of the page if it applies to every class, or null.
- subject and catalog_number: separately, such as "PSYCH" and "10000".
- class_number: digits only, as a number.`;

const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] };

const readingSchema = {
  type: 'object',
  properties: {
    found_schedule: { type: 'boolean' },
    term: nullableString,
    classes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          subject: nullableString,
          catalog_number: nullableString,
          class_number: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
          section: nullableString,
          college: nullableString,
          title: nullableString,
          days: nullableString,
          times: nullableString,
          instructor: nullableString,
          enrollment_status: { type: 'string', enum: ['enrolled', 'not_enrolled'] },
        },
        required: [
          'enrollment_status',
          'subject',
          'catalog_number',
          'class_number',
          'section',
          'college',
          'title',
          'days',
          'times',
          'instructor',
        ],
        additionalProperties: false,
      },
    },
  },
  required: ['found_schedule', 'term', 'classes'],
  additionalProperties: false,
};

type ClaudeReading = {
  found_schedule: boolean;
  term: string | null;
  classes: {
    subject: string | null;
    catalog_number: string | null;
    class_number: number | null;
    section: string | null;
    college: string | null;
    title: string | null;
    days: string | null;
    times: string | null;
    instructor: string | null;
    enrollment_status: 'enrolled' | 'not_enrolled';
  }[];
};

const unreadable = "Couldn't read this image. Try a screenshot of your CUNYfirst schedule.";

async function readSchedule(image: ScheduleImage): Promise<ScheduleReading> {
  const response = await anthropic.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: readingSchema } },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: instructions,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: image.mediaType as 'image/jpeg' | 'image/png' | 'image/webp',
              data: image.data,
            },
          },
          { type: 'text', text: 'Read the class schedule in this image.' },
        ],
      },
    ],
  });
  if (response.stop_reason === 'refusal') {
    // Declined to read it, even after the fallback model: tell the Student, as for any image with no Schedule.
    return { foundSchedule: false };
  }
  if (response.stop_reason === 'max_tokens') {
    throw new ServerFunctionError(502, 'Reading this Schedule took too long. Try a smaller screenshot.');
  }
  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  let parsed: ClaudeReading;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ServerFunctionError(502, unreadable);
  }
  if (!parsed.found_schedule) {
    return { foundSchedule: false };
  }
  return {
    foundSchedule: true,
    term: parsed.term,
    // Only Sections the Student is actually in: not waitlisted classes, or ones still in their cart.
    classes: parsed.classes.filter((read) => read.enrollment_status === 'enrolled').map(
      (read): ReadClass => ({
        subject: read.subject,
        number: read.catalog_number,
        classNumber: read.class_number,
        sectionCode: read.section,
        college: read.college,
        title: read.title,
        days: read.days,
        times: read.times,
        instructor: read.instructor,
      }),
    ),
  };
}

serveForStudent((studentId, body) => proposeSchedule({ database, readSchedule }, studentId, body));
