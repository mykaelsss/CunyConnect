import 'expo-sqlite/localStorage/install';
import type { Channel } from 'stream-chat';

import { supabase } from './supabase';

/** What Search (#89) finds, by type, in the order the Search tab shows them. */
export type SearchKind = 'students' | 'events' | 'posts' | 'clubs' | 'courses' | 'communities';

export const SEARCH_KINDS: { kind: SearchKind; label: string }[] = [
  { kind: 'students', label: 'People' },
  { kind: 'events', label: 'Events' },
  { kind: 'posts', label: 'Posts' },
  { kind: 'clubs', label: 'Clubs' },
  { kind: 'courses', label: 'Courses' },
  { kind: 'communities', label: 'Your communities' },
];

export type FoundStudent = {
  id: string;
  name: string;
  photo_path: string | null;
  major: string | null;
  class_year: number | null;
};
export type FoundEvent = {
  id: string;
  title: string;
  location: string;
  starts_at: string;
  ends_at: string | null;
  poster_path: string | null;
  scope: 'campus' | 'cuny';
};
export type FoundPost = {
  id: string;
  body: string;
  photo_path: string | null;
  created_at: string;
  author_id: string;
  author_name: string | null;
  author_photo_path: string | null;
};
export type FoundClub = { id: string; name: string; description: string | null; categories: string[] };
export type FoundCourse = { id: string; subject: string; number: string; title: string };
/** One of the Student's own chats: a Section Chat, Club Chat or Direct Message. */
export type FoundCommunity = { cid: string; name: string; kind: 'Section' | 'Club' | 'Direct Message' };

export type SearchResults = {
  students: FoundStudent[];
  events: FoundEvent[];
  posts: FoundPost[];
  clubs: FoundClub[];
  courses: FoundCourse[];
};

/**
 * Students, Events, Posts, Clubs and Courses whose text contains the query, from the search_everything database
 * function, which applies the campus rules: the Home Campus, plus CUNY-wide Events.
 */
export async function searchEverything(query: string): Promise<SearchResults> {
  const { data, error } = await supabase.rpc('search_everything', { query });
  if (error) throw error;
  return data as SearchResults;
}

/** What a chat is called in Communities: its name, or for a Direct Message the other Student's name. */
export function communityOf(channel: Channel, userId: string): FoundCommunity | null {
  const id = channel.id ?? '';
  if (id.startsWith('dm-')) {
    const other = Object.values(channel.state.members).find((member) => member.user_id !== userId)?.user;
    return other?.name ? { cid: channel.cid, name: other.name, kind: 'Direct Message' } : null;
  }
  const name = (channel.data as { name?: unknown } | undefined)?.name;
  if (typeof name !== 'string' || !name) return null;
  if (id.startsWith('section-')) return { cid: channel.cid, name, kind: 'Section' };
  if (id.startsWith('club-')) return { cid: channel.cid, name, kind: 'Club' };
  return null;
}

/** The Student's own chats whose name contains the query, matched on the phone (chats live on Stream). */
export function matchCommunities(communities: FoundCommunity[], query: string): FoundCommunity[] {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  return communities.filter((community) => community.name.toLowerCase().includes(term));
}

/** Recent searches, kept only on this device (like the appearance setting), newest first. */
const RECENT_KEY = 'cuny-connect.recent-searches';
const RECENT_LIMIT = 10;

export function recentSearches(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function saveRecent(searches: string[]): string[] {
  if (typeof localStorage !== 'undefined') localStorage.setItem(RECENT_KEY, JSON.stringify(searches));
  return searches;
}

/** Puts a search at the top of the recent searches, once, keeping the newest ten. */
export function rememberSearch(query: string): string[] {
  const search = query.trim();
  if (!search) return recentSearches();
  const others = recentSearches().filter((item) => item.toLowerCase() !== search.toLowerCase());
  return saveRecent([search, ...others].slice(0, RECENT_LIMIT));
}

export function forgetSearch(query: string): string[] {
  return saveRecent(recentSearches().filter((item) => item !== query));
}

export function clearRecentSearches(): string[] {
  return saveRecent([]);
}
