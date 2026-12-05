// Searching a Section Chat's Resources (#15): its files, links, syllabus and course book, never what people wrote.
import { expect, it } from 'vitest';

import { sectionResources, type StreamMessage } from '../functions/ask-assistant/resources.ts';

let clock = Date.parse('2026-11-01T15:00:00Z');
function message(overrides: Partial<StreamMessage> & { id: string }): StreamMessage {
  clock += 60_000;
  return {
    type: 'regular',
    text: '',
    created_at: new Date(clock).toISOString(),
    user: { id: 'bea', name: 'Bea' },
    attachments: [],
    ...overrides,
  };
}

const oldSyllabus = message({
  id: 'syllabus-1',
  text: 'Course syllabus: old.pdf',
  course_syllabus: true,
  attachments: [{ type: 'file', asset_url: 'https://cdn.example/old.pdf', title: 'old.pdf' }],
});
const syllabus = message({
  id: 'syllabus-2',
  text: 'Course syllabus: PSYCH100-syllabus.pdf',
  user: { id: 'ana', name: 'Ana' },
  course_syllabus: true,
  attachments: [{ type: 'file', asset_url: 'https://cdn.example/syllabus.pdf', title: 'PSYCH100-syllabus.pdf', file_size: 2_100_000 }],
});
const book = message({
  id: 'book-1',
  custom: { course_book: true },
  attachments: [{ type: 'file', asset_url: 'https://cdn.example/book.pdf', title: 'Psychology 2e.pdf' }],
});
const notes = message({
  id: 'notes',
  text: 'my secret thoughts on the midterm',
  attachments: [{ type: 'file', asset_url: 'https://cdn.example/week3-notes.docx', title: 'week3-notes.docx', file_size: 40_000 }],
});
const preview = message({
  id: 'preview',
  text: 'quizlet for chapter 2 https://quizlet.com/123',
  attachments: [{ type: 'link', og_scrape_url: 'https://quizlet.com/123', title: 'Chapter 2 flashcards' }],
});
const typedLink = message({ id: 'typed', text: 'slides at https://docs.google.com/presentation/abc).' });
const photo = message({
  id: 'photo',
  attachments: [{ type: 'image', image_url: 'https://cdn.example/board.jpg' }],
});
const deleted = message({
  id: 'gone',
  type: 'deleted',
  attachments: [{ type: 'file', asset_url: 'https://cdn.example/gone.pdf', title: 'gone.pdf' }],
});

const history = [oldSyllabus, syllabus, book, notes, preview, typedLink, photo, deleted];

it('keeps the syllabus available when a file URL has an invalid escape', () => {
  const file = message({ id: 'file', attachments: [{ type: 'file', asset_url: 'https://cdn.example/bad%name.pdf' }] });
  const result = sectionResources([syllabus, file], null);

  expect(result.syllabus?.title).toBe('PSYCH100-syllabus.pdf');
  expect(result.resources[0]?.title).toBe('bad%name.pdf');
});

it("finds the pinned syllabus and course book and the chat's files and links, newest first", () => {
  expect(sectionResources(history, null)).toEqual({
    syllabus: {
      kind: 'file',
      title: 'PSYCH100-syllabus.pdf',
      url: 'https://cdn.example/syllabus.pdf',
      detail: '2.1 MB · PDF',
      sharedBy: 'Ana',
      sharedAt: syllabus.created_at,
    },
    book: {
      kind: 'file',
      title: 'Psychology 2e.pdf',
      url: 'https://cdn.example/book.pdf',
      detail: 'PDF',
      sharedBy: 'Bea',
      sharedAt: book.created_at,
    },
    resources: [
      {
        kind: 'link',
        title: 'docs.google.com',
        url: 'https://docs.google.com/presentation/abc',
        detail: 'https://docs.google.com/presentation/abc',
        sharedBy: 'Bea',
        sharedAt: typedLink.created_at,
      },
      {
        kind: 'link',
        title: 'Chapter 2 flashcards',
        url: 'https://quizlet.com/123',
        detail: 'quizlet.com',
        sharedBy: 'Bea',
        sharedAt: preview.created_at,
      },
      {
        kind: 'file',
        title: 'week3-notes.docx',
        url: 'https://cdn.example/week3-notes.docx',
        detail: '40 KB · DOCX',
        sharedBy: 'Bea',
        sharedAt: notes.created_at,
      },
    ],
  });
});

it('never includes what people wrote', () => {
  const found = JSON.stringify(sectionResources(history, null));
  expect(found).not.toContain('secret thoughts');
  expect(found).not.toContain('quizlet for chapter 2');
  expect(found).not.toContain('slides at');
});

it('narrows Resources to the ones whose title or address match, keeping the syllabus and book', () => {
  const found = sectionResources(history, 'Flashcards');
  expect(found.resources.map((resource) => resource.url)).toEqual(['https://quizlet.com/123']);
  expect(found.syllabus?.title).toBe('PSYCH100-syllabus.pdf');
  expect(found.book?.title).toBe('Psychology 2e.pdf');
});
