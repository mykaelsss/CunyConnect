import { describe, expect, it } from 'vitest';

import {
  DEMO_STUDENTS,
  DIRECT_MESSAGES,
  SECTION_CHATS,
  SIGN_IN_STUDENTS,
  type StudentKey,
} from '../scripts/demo-chats/content.ts';
import { POSTS, type DemoComment } from '../scripts/demo-chats/feed.ts';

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

describe('demo Students', () => {
  it('has about 30 Students across both Campuses, each with a photo', () => {
    const all = Object.values(DEMO_STUDENTS);
    expect(all.length).toBeGreaterThanOrEqual(28);
    expect(all.filter((student) => student.campus === 'HTR').length).toBeGreaterThanOrEqual(12);
    expect(all.filter((student) => student.campus === 'BMCC').length).toBeGreaterThanOrEqual(12);
    expect(new Set(all.map((student) => student.photo)).size).toBe(all.length);
    expect(new Set(all.map((student) => student.email)).size).toBe(all.length);
  });

  it('enrolls the demo Transfer Student in Spring 2027 Hunter Sections that have Classmates', () => {
    expect(DEMO_STUDENTS.camila).toMatchObject({ campus: 'HTR', studentType: 'transfer', transferredFrom: 'BMCC' });
    const spring = SECTION_CHATS.filter(({ members }) => members.includes('camila'));
    expect(spring.length).toBeGreaterThanOrEqual(3);
    for (const { section, members } of spring) {
      expect(section).toMatchObject({ campus: 'HTR', term: 'Spring 2027' });
      expect(members.length).toBeGreaterThan(1);
    }
  });
});

describe('demo Campus Feed content', () => {
  it('gives every Post and comment its own id', () => {
    const ids = POSTS.map((post) => post.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has every reply after the comment it answers, from and liked by Students on the Post’s Campus (#96)', () => {
    let replies = 0;
    const check = (comment: DemoComment, campus: string, parentAge: number) => {
      expect(students[comment.from].campus, `${comment.from}: ${comment.text}`).toBe(campus);
      expect(comment.minutesAgo, comment.text).toBeLessThan(parentAge);
      for (const key of comment.likedBy ?? []) expect(students[key].campus, `${key} likes ${comment.text}`).toBe(campus);
      expect(new Set(comment.likedBy ?? []).size).toBe((comment.likedBy ?? []).length);
      for (const reply of comment.replies ?? []) {
        replies++;
        check(reply, campus, comment.minutesAgo);
      }
    };
    for (const post of POSTS) {
      for (const comment of post.comments) check(comment, students[post.from].campus, post.minutesAgo);
    }
    expect(replies).toBeGreaterThanOrEqual(10);
    // One thread runs deeper than the four levels the app indents, so "Continue this thread" shows.
    const depth = (comment: DemoComment): number => 1 + Math.max(0, ...(comment.replies ?? []).map(depth));
    expect(Math.max(...POSTS.flatMap((post) => post.comments.map(depth)))).toBeGreaterThan(4);
  });

  it('only has Students comment on and like Posts from their own Home Campus, after the Post', () => {
    for (const post of POSTS) {
      const campus = students[post.from].campus;
      for (const comment of post.comments) {
        expect(students[comment.from].campus, `${comment.from} on ${post.id}`).toBe(campus);
        expect(comment.minutesAgo).toBeLessThan(post.minutesAgo);
      }
      for (const key of post.likedBy) {
        expect(students[key].campus, `${key} likes ${post.id}`).toBe(campus);
      }
      expect(new Set(post.likedBy).size).toBe(post.likedBy.length);
      const ages = post.comments.map((comment) => comment.minutesAgo);
      expect(ages).toEqual([...ages].sort((a, b) => b - a));
    }
  });

  it('fills both Campus Feeds over the last couple of days', () => {
    for (const campus of ['HTR', 'BMCC'] as const) {
      const posts = POSTS.filter((post) => students[post.from].campus === campus);
      expect(posts.length).toBeGreaterThanOrEqual(8);
      expect(Math.max(...posts.map((post) => post.minutesAgo))).toBeGreaterThan(24 * 60);
    }
  });
});
