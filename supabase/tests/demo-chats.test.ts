import { describe, expect, it } from 'vitest';

import {
  DEMO_STUDENTS,
  DIRECT_MESSAGES,
  SECTION_CHATS,
  SIGN_IN_STUDENTS,
  type StudentKey,
} from '../scripts/demo-chats/content.ts';

// Unit tests: no database or Stream. They check that the demo content obeys the app's rules,
// so scripts/seed-demo-chats.ts doesn't fail halfway through a demo setup.

const students: Record<StudentKey, { email: string; campus: 'HTR' | 'BMCC' }> = { ...SIGN_IN_STUDENTS, ...DEMO_STUDENTS };

describe('demo chat content', () => {
  it('gives every Student a CUNY email', () => {
    for (const student of Object.values(students)) {
      expect(student.email).toMatch(/^[^@]+@([a-z0-9-]+\.)*cuny\.edu$/);
    }
  });

  it('only enrolls Students in Sections on their Home Campus', () => {
    for (const { section, members } of SECTION_CHATS) {
      for (const key of members) {
        expect(students[key].campus, `${key} in ${section.label}`).toBe(section.campus);
      }
    }
  });

  it('only has Students post in chats they are members of', () => {
    for (const { section, members, messages } of SECTION_CHATS) {
      for (const message of messages) {
        expect(members, `${message.from} in ${section.label}`).toContain(message.from);
      }
    }
    for (const { between, messages } of DIRECT_MESSAGES) {
      for (const message of messages) {
        expect(between).toContain(message.from);
      }
    }
  });

  it('only has Direct Messages between two different Students on the same Home Campus', () => {
    for (const { between: [one, other] } of DIRECT_MESSAGES) {
      expect(one).not.toBe(other);
      expect(students[one].campus).toBe(students[other].campus);
    }
  });

  it('lists each chat in time order, oldest first', () => {
    for (const { messages } of [...SECTION_CHATS, ...DIRECT_MESSAGES]) {
      const ages = messages.map((message) => message.minutesAgo);
      expect(ages).toEqual([...ages].sort((a, b) => b - a));
    }
  });

  it('marks transfer Students with a different Campus they came from', () => {
    for (const student of Object.values(DEMO_STUDENTS)) {
      if (student.transferredFrom) {
        expect(student.studentType).toBe('transfer');
        expect(student.transferredFrom).not.toBe(student.campus);
      }
    }
  });
});
