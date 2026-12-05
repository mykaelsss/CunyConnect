import { useEffect, useState } from 'react';

import { getClubDirectory } from '@/lib/clubs';
import { loadEvents, trending } from '@/lib/events';
import { courseCode, listMySections, termTabs } from '@/lib/sections';
import type { Student } from '@/lib/students';

/** Why a search is suggested, which also picks its icon. */
export type SuggestionReason = 'trending' | 'course' | 'major' | 'club';

export type SuggestedSearch = { text: string; reason: SuggestionReason };

/** How many suggestions "You may like" shows. */
const LIMIT = 8;

/**
 * Searches the Search tab suggests before the Student types, like TikTok's "You may like" (#89), all from real
 * things on their Campus: trending Events first, then their Courses this Term, their major, and a few Clubs that
 * change each day. Each source is optional: whatever loads is shown, and nothing is invented.
 */
export function useSuggestedSearches(student: Student | null): SuggestedSearch[] {
  const [suggestions, setSuggestions] = useState<SuggestedSearch[]>([]);
  const studentId = student?.id;
  const campusId = student?.homeCampusId;
  const major = student?.profile?.major.trim() ?? '';

  useEffect(() => {
    if (!studentId || !campusId) return;
    let live = true;
    const now = new Date();
    void Promise.allSettled([
      loadEvents().then((events) => trending(events, campusId).slice(0, 3).map((event) => event.title)),
      listMySections(studentId).then((sections) => {
        const { tabs, openIndex } = termTabs(sections, now);
        return (tabs[openIndex]?.sections ?? []).map((section) => courseCode(section.course));
      }),
      getClubDirectory(campusId).then((clubs) => dailyPick(clubs.map((club) => club.name), 2, now)),
    ]).then(([events, courses, clubs]) => {
      if (!live) return;
      const value = <T,>(result: PromiseSettledResult<T[]>) => (result.status === 'fulfilled' ? result.value : []);
      setSuggestions(
        unique([
          ...value(events).map((text) => ({ text, reason: 'trending' as const })),
          ...value(courses).slice(0, 2).map((text) => ({ text, reason: 'course' as const })),
          ...(major ? [{ text: major, reason: 'major' as const }] : []),
          ...value(clubs).map((text) => ({ text, reason: 'club' as const })),
        ]).slice(0, LIMIT),
      );
    });
    return () => {
      live = false;
    };
  }, [studentId, campusId, major]);

  return suggestions;
}

/** The same few items all day, different ones the next day, so the suggestions feel fresh without jumping around. */
function dailyPick(items: string[], count: number, today: Date): string[] {
  if (!items.length) return [];
  const day = Math.floor(today.getTime() / (24 * 3600 * 1000));
  return Array.from({ length: Math.min(count, items.length) }, (_, i) => items[(day * 7 + i * 13) % items.length]);
}

function unique(suggestions: SuggestedSearch[]): SuggestedSearch[] {
  const seen = new Set<string>();
  return suggestions.filter(({ text }) => {
    const key = text.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
