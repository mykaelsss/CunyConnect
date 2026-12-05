import { DEFAULT_CAMPUS_COLORS } from '@cuny-connect/shared/campus-colors';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { posterUrl, whenLabel, type EventSummary } from '@cuny-connect/shared/events';
import { postPlainText } from '@cuny-connect/shared/post-markdown';
import {
  clearRecentSearches,
  communityOf,
  forgetSearch,
  matchCommunities,
  recentSearches,
  rememberSearch,
  SEARCH_KINDS,
  searchEverything,
  type FoundCommunity,
  type SearchKind,
  type SearchResults,
} from '@cuny-connect/shared/search';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { postTimestamp } from '@cuny-connect/shared/timestamp';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { router, Stack, useFocusEffect, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { ActivityIndicator, Image, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSearchStarters, type SuggestedSearch, type SuggestionReason } from '@/hooks/use-suggested-searches';
import { useTheme } from '@/hooks/use-theme';
import { useChatClient } from '@/lib/chat';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** How many of each type show under "All" before "See all". */
const PREVIEW = 3;
/** Recent searches shown before "See more". */
const RECENT_PREVIEW = 4;
/** Wait this long after the last keystroke before searching. */
const DEBOUNCE_MS = 250;

/** Results for one search; `query` says which, so results for an older query can be shown as stale. */
type Found = SearchResults & { communities: FoundCommunity[] };
type Searched = SearchResults & { query: string };

/**
 * The Search tab (#89): one field that finds Students, Events, Posts, Clubs and Courses on the Student's Home Campus
 * (plus CUNY-wide Events), and their own chats. Results are grouped by type, three of each, with chips to show one
 * type in full. Before typing, recent searches from this phone.
 */
export default function SearchTab() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind | null>(null);
  const [searched, setSearched] = useState<Searched | null>(null);
  const [error, setError] = useState<{ query: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>(recentSearches);
  const communities = useMyCommunities();
  const student = useSignedInStudent();
  const starters = useSearchStarters(student);
  const { campus, tint } = useHomeCampus(student?.homeCampusId);
  // Each search gets a number; a response for an older one is dropped, so fast typing never shows stale results.
  const latest = useRef(0);

  const term = query.trim();

  const run = useCallback(
    async (text: string) => {
      const request = ++latest.current;
      setBusy(true);
      setError(null);
      try {
        const results = await searchEverything(supabase, text);
        if (request !== latest.current) return;
        setSearched({ ...results, query: text });
      } catch (cause) {
        if (request !== latest.current) return;
        setError({ query: text, message: errorMessage(cause, 'Search didn’t work. Check your connection and try again.') });
      } finally {
        if (request === latest.current) setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!term) {
      // Clearing the field cancels a search still on its way.
      latest.current++;
      return;
    }
    const timer = setTimeout(() => void run(term), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term, run]);

  // The Student's own chats are matched here on the phone, as they type, whatever the database search does.
  const myCommunities = useMemo(() => matchCommunities(communities, term), [communities, term]);
  const empty: SearchResults = { students: [], events: [], posts: [], clubs: [], courses: [] };
  const found: Found | null =
    searched || myCommunities.length
      ? { ...(searched?.query === term ? searched : (searched ?? empty)), communities: myCommunities }
      : null;

  /** Opens a result, remembering what was searched for. */
  const open = useCallback(
    (href: Href) => {
      setRecent(rememberSearch(term));
      router.push(href);
    },
    [term],
  );

  function searchFor(text: string) {
    setQuery(text);
    setKind(null);
    setRecent(rememberSearch(text));
    Keyboard.dismiss();
  }

  /** The Search button: remembers what was typed, or puts the cursor in the field when it's empty. */
  function submit() {
    if (!term) {
      field.current?.focus();
      return;
    }
    setRecent(rememberSearch(term));
    Keyboard.dismiss();
  }

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* Like TikTok's search: a filled field across the top, with Search beside it in the Home Campus color. */}
      <View style={[styles.bar, { paddingTop: insets.top + Spacing.two }]}>
        <View style={[styles.field, { backgroundColor: theme.backgroundElement }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={17} tintColor={theme.textSecondary} />
          <TextInput
            ref={field}
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              if (!text.trim()) setKind(null);
            }}
            onSubmitEditing={submit}
            placeholder="Search people, Events, Posts, Clubs"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="never"
            accessibilityLabel="Search"
            style={[styles.input, { color: theme.text }]}
          />
          {!!query && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => {
                setQuery('');
                setKind(null);
                field.current?.focus();
              }}
              hitSlop={10}>
              <SymbolView
                name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                size={17}
                tintColor={theme.textSecondary}
              />
            </Pressable>
          )}
        </View>
        <Pressable accessibilityRole="button" onPress={submit} hitSlop={6} style={styles.searchButton}>
          <ThemedText style={[styles.searchButtonText, { color: tint }]}>Search</ThemedText>
        </Pressable>
      </View>
      {!!term && <ResultTabs kind={kind} onPick={setKind} tint={tint} />}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        {!term ? (
          <View style={styles.starters}>
            <RecentSearches
              searches={recent}
              onPick={searchFor}
              onForget={(search) => setRecent(forgetSearch(search))}
              onClear={() => setRecent(clearRecentSearches())}
            />
            <YouMayLike suggestions={starters.suggestions} onPick={searchFor} tint={tint} />
            <Trending events={starters.trending} campusName={campus?.name} tint={tint} />
            {!recent.length && !starters.suggestions.length && !starters.trending.length && <SearchIntro />}
          </View>
        ) : (
          <>
            {error?.query === term && (
              <View style={styles.message}>
                <ThemedText accessibilityRole="alert">{error.message}</ThemedText>
                <Pressable accessibilityRole="button" onPress={() => void run(term)} style={styles.headerLink}>
                  <ThemedText type="smallBold" themeColor="accent">
                    Try again
                  </ThemedText>
                </Pressable>
              </View>
            )}
            {!found ? (
              error?.query !== term && <ActivityIndicator style={styles.message} accessibilityLabel="Searching" />
            ) : (
              <Results
                found={found}
                query={term}
                kind={kind}
                stale={busy || searched?.query !== term}
                onSeeAll={setKind}
                open={open}
              />
            )}
          </>
        )}
      </ScrollView>
    </ThemedView>
  );
}

/** The Student's own chats, named as Communities names them, loaded whenever the tab comes into view. */
function useMyCommunities(): FoundCommunity[] {
  const client = useChatClient();
  const [communities, setCommunities] = useState<FoundCommunity[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (!client?.userID) return;
      const userId = client.userID;
      let live = true;
      client
        .queryChannelsAndHydrate({
          filter_conditions: { members: { $in: [userId] } },
          sort: [{ field: 'last_message_at', direction: -1 }],
          limit: 100,
          message_limit: 0,
          state: true,
          watch: false,
        })
        .then((channels) => {
          if (live) setCommunities(channels.flatMap((channel) => communityOf(channel, userId) ?? []));
        })
        // Chats are a bonus here: if they don't load, the rest of Search still works.
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [client]),
  );
  return communities;
}

/**
 * Recent searches as TikTok lists them: no heading, a clock and an ✕ on each, the newest four, then "See more".
 * Once expanded, "Clear all recent searches" ends the list.
 */
function RecentSearches({
  searches,
  onPick,
  onForget,
  onClear,
}: {
  searches: string[];
  onPick: (search: string) => void;
  onForget: (search: string) => void;
  onClear: () => void;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  if (!searches.length) return null;
  const shown = expanded ? searches : searches.slice(0, RECENT_PREVIEW);
  const hidden = searches.length - shown.length;
  return (
    <View style={styles.recent}>
      {shown.map((search) => (
        <View key={search} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Recent search, ${search}`}
            onPress={() => onPick(search)}
            style={({ pressed }) => [styles.recentMain, pressed && styles.pressed]}>
            <SymbolView name={{ ios: 'clock', android: 'history', web: 'history' }} size={17} tintColor={theme.textSecondary} />
            <ThemedText numberOfLines={1} style={styles.flex}>
              {search}
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${search} from recent searches`}
            onPress={() => onForget(search)}
            style={styles.remove}>
            <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={13} tintColor={theme.textSecondary} />
          </Pressable>
        </View>
      ))}
      {hidden > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`See ${hidden} more recent searches`}
          onPress={() => setExpanded(true)}
          style={({ pressed }) => [styles.recentFooter, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            See more
          </ThemedText>
          <SymbolView name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={11} tintColor={theme.textSecondary} />
        </Pressable>
      ) : (
        expanded && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setExpanded(false);
              onClear();
            }}
            style={({ pressed }) => [styles.recentFooter, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              Clear all recent searches
            </ThemedText>
          </Pressable>
        )
      )}
    </View>
  );
}

const SUGGESTION_ICONS: Record<SuggestionReason, { name: ComponentProps<typeof SymbolView>['name']; label: string }> = {
  course: { name: { ios: 'book.closed', android: 'menu_book', web: 'menu_book' }, label: 'Your Course' },
  major: { name: { ios: 'graduationcap', android: 'school', web: 'school' }, label: 'Your major' },
  club: { name: { ios: 'person.3', android: 'groups', web: 'groups' }, label: 'Club' },
};

/**
 * "You may like", as in TikTok's search: suggested searches in two columns, each with a small icon in the Home
 * Campus color for why it's suggested (a Course, the Student's major, a Club).
 */
function YouMayLike({
  suggestions,
  onPick,
  tint,
}: {
  suggestions: SuggestedSearch[];
  onPick: (text: string) => void;
  tint: string;
}) {
  if (!suggestions.length) return null;
  return (
    <View>
      <View style={styles.groupHeader}>
        <ThemedText accessibilityRole="header" style={styles.groupTitle}>
          You may like
        </ThemedText>
      </View>
      <View style={styles.suggestions}>
        {suggestions.map((suggestion) => {
          const icon = SUGGESTION_ICONS[suggestion.reason];
          return (
            <Pressable
              key={suggestion.text}
              accessibilityRole="button"
              accessibilityLabel={`Search for ${suggestion.text}, ${icon.label}`}
              onPress={() => onPick(suggestion.text)}
              style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
              <SymbolView name={icon.name} size={14} tintColor={tint} />
              <ThemedText numberOfLines={1} style={styles.flex}>
                {suggestion.text}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The flame by the Trending heading: a warm orange-red, readable on light and dark backgrounds. */
const HOT = '#F0542D';

/**
 * Trending on the Student's Campus, as TikTok ranks its trending searches: the rank in large numerals (the top three
 * in the Home Campus color, since this really is a ranking), the Event's title, when it is and how many are going,
 * and its poster when it has one. Tapping opens the Event.
 */
function Trending({ events, campusName, tint }: { events: EventSummary[]; campusName?: string; tint: string }) {
  const theme = useTheme();
  if (!events.length) return null;
  return (
    <View>
      <View style={styles.sectionHeader}>
        <SymbolView name={{ ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' }} size={16} tintColor={HOT} />
        <ThemedText accessibilityRole="header" style={[styles.groupTitle, styles.flex]}>
          {campusName ? `Trending at ${campusName}` : 'Trending'}
        </ThemedText>
      </View>
      {events.map((event, index) => {
        const going = event.goingCount ? `${event.goingCount} going` : null;
        const detail = [whenLabel(event.startsAt), going].filter(Boolean).join(', ');
        return (
          <Pressable
            key={event.id}
            accessibilityRole="button"
            accessibilityLabel={`Number ${index + 1} trending, ${event.title}, ${detail}`}
            onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}
            style={({ pressed }) => [styles.trendRow, pressed && styles.pressed]}>
            <ThemedText
              style={[styles.rank, { color: index < 3 ? tint : theme.textSecondary }]}
              accessibilityElementsHidden
              importantForAccessibility="no">
              {index + 1}
            </ThemedText>
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.rowTitle}>
                {event.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {detail}
              </ThemedText>
            </View>
            {event.posterUrl && (
              <Image source={{ uri: event.posterUrl }} style={styles.trendPoster} accessibilityIgnoresInvertColors />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Before anything is searched or suggested: what Search finds, as an invitation to type. */
function SearchIntro() {
  const theme = useTheme();
  return (
    <View style={styles.intro}>
      <View style={[styles.introIcon, { backgroundColor: theme.backgroundElement }]}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={26} tintColor={theme.textSecondary} />
      </View>
      <ThemedText style={styles.groupTitle}>Search your Campus</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.introText}>
        Find people, Events, Posts, Clubs, Courses and your chats.
      </ThemedText>
    </View>
  );
}

/** The result tabs' names: TikTok's "Top" for everything, and a short name for chats. */
const TABS: { kind: SearchKind | null; label: string }[] = [
  { kind: null, label: 'Top' },
  ...SEARCH_KINDS.map((item) => ({ kind: item.kind, label: item.kind === 'communities' ? 'Chats' : item.label })),
];

/**
 * TikTok-style result tabs under the field: plain words that scroll sideways, the open one bold with a bar under
 * it in the Home Campus color, over a hairline.
 */
function ResultTabs({ kind, onPick, tint }: { kind: SearchKind | null; onPick: (kind: SearchKind | null) => void; tint: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.tabsWrap, { borderBottomColor: theme.backgroundSelected }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        accessibilityRole="tablist">
        {TABS.map((tab) => {
          const selected = tab.kind === kind;
          return (
            <Pressable
              key={tab.label}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onPick(tab.kind)}
              style={styles.tab}>
              <ThemedText
                style={[styles.tabText, selected && styles.tabTextSelected]}
                themeColor={selected ? 'text' : 'textSecondary'}>
                {tab.label}
              </ThemedText>
              <View style={[styles.tabBar, selected && { backgroundColor: tint }]} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * The Home Campus's color for Search's few colored marks (the Search button, the open tab, suggestion icons):
 * its primary color in light mode, and its brighter secondary color in dark mode, where the primary is too dark.
 */
function useHomeCampus(homeCampusId: string | undefined) {
  const scheme = useColorScheme();
  const { state } = useCampuses(supabase);
  const campus = state.status === 'loaded' ? state.campuses.find((item) => item.id === homeCampusId) : undefined;
  const colors = campus?.colors ?? DEFAULT_CAMPUS_COLORS;
  return { campus, tint: scheme === 'dark' ? colors.secondary : colors.primary };
}

function Results({
  found,
  query,
  kind,
  stale,
  onSeeAll,
  open,
}: {
  found: Found;
  query: string;
  kind: SearchKind | null;
  /** True while a newer search is on its way: the older results stay, faded. */
  stale: boolean;
  onSeeAll: (kind: SearchKind) => void;
  open: (href: Href) => void;
}) {
  const groups = SEARCH_KINDS.filter((item) => (kind ? item.kind === kind : found[item.kind].length > 0));
  const total = SEARCH_KINDS.reduce((sum, item) => sum + found[item.kind].length, 0);
  if (!total || (kind && !found[kind].length)) {
    return (
      <View style={styles.message} accessibilityLiveRegion="polite">
        <ThemedText>
          Nothing{kind ? ` in ${SEARCH_KINDS.find((item) => item.kind === kind)!.label}` : ''} matches “{query}”.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Try fewer or different words, or part of a name.
        </ThemedText>
      </View>
    );
  }
  return (
    <View style={[styles.groups, stale && styles.stale]}>
      {groups.map(({ kind: groupKind, label }) => {
        const shown = kind ? found[groupKind] : found[groupKind].slice(0, PREVIEW);
        const more = !kind && found[groupKind].length > PREVIEW;
        return (
          <View key={groupKind}>
            <View style={styles.groupHeader}>
              <ThemedText accessibilityRole="header" style={styles.groupTitle}>
                {label}
              </ThemedText>
              {more && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`See all ${label}`}
                  onPress={() => onSeeAll(groupKind)}
                  hitSlop={8}
                  style={styles.headerLink}>
                  <ThemedText type="small" themeColor="accent">
                    See all
                  </ThemedText>
                </Pressable>
              )}
            </View>
            {renderRows(groupKind, shown, open)}
          </View>
        );
      })}
    </View>
  );
}

function renderRows(kind: SearchKind, items: Found[SearchKind], open: (href: Href) => void): ReactNode {
  switch (kind) {
    case 'students':
      return (items as Found['students']).map((student) => (
        <ResultRow
          key={student.id}
          label={`${student.name}, Student`}
          lead={<ProfilePhoto uri={student.photo_path ? profilePhotoUrl(supabase, student.photo_path) : null} size={40} />}
          title={student.name}
          detail={[student.major, student.class_year ? `Class of ${student.class_year}` : null].filter(Boolean).join(', ')}
          onPress={() => open({ pathname: '/student/[id]', params: { id: student.id } })}
        />
      ));
    case 'events':
      return (items as Found['events']).map((event) => (
        <ResultRow
          key={event.id}
          label={`${event.title}, Event`}
          lead={<EventLead posterPath={event.poster_path} startsAt={event.starts_at} />}
          title={event.title}
          detail={`${whenLabel(new Date(event.starts_at))}, ${event.location}${event.scope === 'cuny' ? ', all CUNY' : ''}`}
          onPress={() => open({ pathname: '/event/[id]', params: { id: event.id } })}
        />
      ));
    case 'posts':
      return (items as Found['posts']).map((post) => (
        <ResultRow
          key={post.id}
          label={`Post by ${post.author_name ?? 'a Student'}`}
          lead={<ProfilePhoto uri={post.author_photo_path ? profilePhotoUrl(supabase, post.author_photo_path) : null} size={40} />}
          title={post.author_name ?? 'Student'}
          aside={postTimestamp(post.created_at)}
          detail={postPlainText(post.body)}
          detailLines={2}
          onPress={() => open({ pathname: '/post/[id]', params: { id: post.id } })}
        />
      ));
    case 'clubs':
      return (items as Found['clubs']).map((club) => (
        <ResultRow
          key={club.id}
          label={`${club.name}, Club`}
          lead={<IconLead name={{ ios: 'person.3', android: 'groups', web: 'groups' }} />}
          title={club.name}
          detail={club.categories.join(', ') || club.description || 'Club'}
          onPress={() => open({ pathname: '/clubs', params: { clubId: club.id, clubName: club.name } })}
        />
      ));
    case 'courses':
      return (items as Found['courses']).map((course) => (
        <ResultRow
          key={course.id}
          label={`${course.subject} ${course.number}, ${course.title}, Course`}
          lead={<IconLead name={{ ios: 'book.closed', android: 'menu_book', web: 'menu_book' }} />}
          title={`${course.subject} ${course.number}`}
          detail={course.title}
          onPress={() =>
            open({
              pathname: '/add-section',
              params: { courseId: course.id, subject: course.subject, number: course.number, title: course.title },
            })
          }
        />
      ));
    case 'communities':
      return (items as Found['communities']).map((community) => (
        <ResultRow
          key={community.cid}
          label={`${community.name}, ${community.kind} chat`}
          lead={
            <IconLead
              name={{
                ios: community.kind === 'Direct Message' ? 'bubble.left' : 'bubble.left.and.bubble.right',
                android: 'forum',
                web: 'forum',
              }}
            />
          }
          title={community.name}
          detail={community.kind === 'Direct Message' ? 'Direct Message' : `${community.kind} Chat`}
          onPress={() => open({ pathname: '/chat/[cid]', params: { cid: community.cid } })}
        />
      ));
  }
}

function ResultRow({
  label,
  lead,
  title,
  aside,
  detail,
  detailLines = 1,
  onPress,
}: {
  label: string;
  lead: ReactNode;
  title: string;
  /** A short note at the end of the title line, such as when a Post was written. */
  aside?: string;
  detail: string;
  detailLines?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}${aside ? `, ${aside}` : ''}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, styles.rowMain, pressed && styles.pressed]}>
      {lead}
      <View style={styles.flex}>
        <View style={styles.titleLine}>
          <ThemedText type="smallBold" numberOfLines={1} style={[styles.rowTitle, styles.flex]}>
            {title}
          </ThemedText>
          {!!aside && (
            <ThemedText type="small" themeColor="textSecondary">
              {aside}
            </ThemedText>
          )}
        </View>
        {!!detail && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={detailLines}>
            {detail}
          </ThemedText>
        )}
      </View>
    </Pressable>
  );
}

/** An Event's poster, or a small calendar leaf with its date when it has none. */
function EventLead({ posterPath, startsAt }: { posterPath: string | null; startsAt: string }) {
  const theme = useTheme();
  if (posterPath) {
    return <Image source={{ uri: posterUrl(supabase, posterPath) }} style={styles.lead} accessibilityIgnoresInvertColors />;
  }
  const date = new Date(startsAt);
  return (
    <View style={[styles.lead, styles.dateLead, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="small" themeColor="accent" style={styles.dateMonth}>
        {date.toLocaleString('en-US', { month: 'short' })}
      </ThemedText>
      <ThemedText style={styles.dateDay}>{date.getDate()}</ThemedText>
    </View>
  );
}

function IconLead({ name }: { name: ComponentProps<typeof SymbolView>['name'] }) {
  const theme = useTheme();
  return (
    <View style={[styles.lead, styles.iconLead, { backgroundColor: theme.backgroundElement }]}>
      <SymbolView name={name} size={18} tintColor={theme.textSecondary} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.six,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  field: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  input: { flex: 1, fontSize: 16, height: 40, paddingVertical: 0 },
  searchButton: { minHeight: 44, justifyContent: 'center' },
  searchButtonText: { fontSize: 16, fontWeight: '600' },
  tabsWrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  tabs: { paddingHorizontal: Spacing.two },
  tab: { minHeight: 44, paddingHorizontal: Spacing.three, justifyContent: 'flex-end', alignItems: 'center' },
  tabText: { fontSize: 15, fontWeight: '500', paddingBottom: Spacing.two },
  tabTextSelected: { fontWeight: '700' },
  tabBar: { alignSelf: 'stretch', height: 2, borderRadius: 1 },
  recent: { paddingTop: Spacing.two },
  recentMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 44 },
  recentFooter: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  message: { paddingVertical: Spacing.four, gap: Spacing.two, alignItems: 'flex-start' },
  groups: { gap: Spacing.three },
  stale: { opacity: 0.6 },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingTop: Spacing.three,
    paddingBottom: Spacing.one,
  },
  groupTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  headerLink: { minHeight: 44, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 60, paddingVertical: Spacing.two },
  rowTitle: { fontSize: 16 },
  titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  flex: { flex: 1 },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three },
  suggestion: {
    width: '47%',
    flexGrow: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  starters: { gap: Spacing.three },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.three, paddingBottom: Spacing.one },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56, paddingVertical: Spacing.one },
  rank: { width: 26, fontSize: 22, lineHeight: 28, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'center' },
  trendPoster: { width: 44, height: 44, borderRadius: 6 },
  intro: { alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.six, paddingHorizontal: Spacing.four },
  introIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.two },
  introText: { textAlign: 'center' },
  lead: { width: 40, height: 40, borderRadius: 10 },
  dateLead: { alignItems: 'center', justifyContent: 'center' },
  dateMonth: { fontSize: 10, lineHeight: 12, fontWeight: '600' },
  dateDay: { fontFamily: Fonts.serif, fontSize: 17, lineHeight: 20 },
  iconLead: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
