import { getClubDirectory } from '@cuny-connect/shared/clubs';
import { loadEvents, trending, type EventSummary } from '@cuny-connect/shared/events';
import { courseCode, listMySections, termTabs } from '@cuny-connect/shared/sections';
import type { Student } from '@cuny-connect/shared/students';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase/browser';

/** Why a search is suggested, which also picks its icon. */
export type SuggestionReason = 'course' | 'major' | 'club';

export type SuggestedSearch = { text: string; reason: SuggestionReason };

/** How many suggestions "You may like" shows, and how many Events "Trending" ranks. */
const LIMIT = 6;
const TRENDING = 5;

export type SearchStarters = {
  /** "You may like": searches from the Student's own Courses, major and Clubs on their Campus. */
  suggestions: SuggestedSearch[];
  /** The Events trending on their Campus right now, most buzz first, for the ranked "Trending" list. */
  trending: EventSummary[];
};

/**
 * What the Search tab shows before the Student types, like TikTok's search page (#89), all from real things on their
 * Campus: suggested searches from their Courses this Term, their major and a few Clubs that change each day, and the
 * Events trending now. Each source is optional: whatever loads is shown, and nothing is invented.
 */
export function useSearchStarters(student: Student | null): SearchStarters {
  const [starters, setStarters] = useState<SearchStarters>({ suggestions: [], trending: [] });
  const studentId = student?.id;
  const campusId = student?.homeCampusId;
  const major = student?.profile?.major.trim() ?? '';

  useEffect(() => {
    if (!studentId || !campusId) return;
    let live = true;
    const now = new Date();
    void Promise.allSettled([
      loadEvents(supabase).then((events) => trending(events, campusId).slice(0, TRENDING)),
      listMySections(supabase, studentId).then((sections) => {
        const { tabs, openIndex } = termTabs(sections, now);
        return (tabs[openIndex]?.sections ?? []).map((section) => courseCode(section.course));
      }),
      getClubDirectory(supabase, campusId).then((clubs) =>
        dailyPick(
          clubs.map((club) => club.name),
          3,
          now,
        ),
      ),
    ]).then(([events, courses, clubs]) => {
      if (!live) return;
      const value = <T>(result: PromiseSettledResult<T[]>) => (result.status === 'fulfilled' ? result.value : []);
      setStarters({
        suggestions: unique([
          ...value(courses)
            .slice(0, 3)
            .map((text) => ({ text, reason: 'course' as const })),
          ...(major ? [{ text: major, reason: 'major' as const }] : []),
          ...value(clubs).map((text) => ({ text, reason: 'club' as const })),
        ]).slice(0, LIMIT),
        trending: value(events),
      });
    });
    return () => {
      live = false;
    };
  }, [studentId, campusId, major]);

  return starters;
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
