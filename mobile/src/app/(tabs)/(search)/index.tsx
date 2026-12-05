import { router, Stack, useFocusEffect, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';

import { ChoiceChip } from '@/components/choice-chip';
import { postTimestamp } from '@/components/feed-post';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useSuggestedSearches, type SuggestedSearch, type SuggestionReason } from '@/hooks/use-suggested-searches';
import { useTheme } from '@/hooks/use-theme';
import { useChatClient } from '@/lib/chat';
import { errorMessage } from '@/lib/error-message';
import { posterUrl, whenLabel } from '@/lib/events';
import { postPlainText } from '@/lib/post-markdown';
import { useSignedInStudent } from '@/lib/session';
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
} from '@/lib/search';
import { profilePhotoUrl } from '@/lib/students';

/** How many of each type show under "All" before "See all". */
const PREVIEW = 3;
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
  const searchBar = useRef<SearchBarCommands>(null);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SearchKind | null>(null);
  const [searched, setSearched] = useState<Searched | null>(null);
  const [error, setError] = useState<{ query: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>(recentSearches);
  const communities = useMyCommunities();
  const suggestions = useSuggestedSearches(useSignedInStudent());
  // Each search gets a number; a response for an older one is dropped, so fast typing never shows stale results.
  const latest = useRef(0);

  const term = query.trim();

  const run = useCallback(
    async (text: string) => {
      const request = ++latest.current;
      setBusy(true);
      setError(null);
      try {
        const results = await searchEverything(text);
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
    searchBar.current?.setText(text);
    setQuery(text);
  }

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Search',
          headerLargeTitle: true,
          headerTransparent: false,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
          headerSearchBarOptions: {
            ref: searchBar,
            placeholder: 'People, Events, Posts, Clubs, Courses',
            autoCapitalize: 'none',
            hideWhenScrolling: false,
            onChangeText: (event) => setQuery(event.nativeEvent.text),
            onSearchButtonPress: () => setRecent(rememberSearch(term)),
            onCancelButtonPress: () => setQuery(''),
          },
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        {!term ? (
          <>
            <RecentSearches
              searches={recent}
              onPick={searchFor}
              onForget={(search) => setRecent(forgetSearch(search))}
              onClear={() => setRecent(clearRecentSearches())}
            />
            <YouMayLike suggestions={suggestions} onPick={searchFor} />
            {!recent.length && !suggestions.length && (
              <View style={styles.message}>
                <ThemedText themeColor="textSecondary">
                  Find people, Events, Posts, Clubs, Courses and your chats on your campus.
                </ThemedText>
              </View>
            )}
          </>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              accessibilityRole="radiogroup"
              accessibilityLabel="Show">
              <ChoiceChip label="All" selected={kind === null} onPress={() => setKind(null)} />
              {SEARCH_KINDS.map((item) => (
                <ChoiceChip
                  key={item.kind}
                  label={item.label}
                  selected={kind === item.kind}
                  onPress={() => setKind(item.kind)}
                />
              ))}
            </ScrollView>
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
  if (!searches.length) return null;
  return (
    <View>
      <View style={styles.groupHeader}>
        <ThemedText accessibilityRole="header" style={styles.groupTitle}>
          Recent
        </ThemedText>
        <Pressable accessibilityRole="button" onPress={onClear} hitSlop={8} style={styles.headerLink}>
          <ThemedText type="small" themeColor="accent">
            Clear
          </ThemedText>
        </Pressable>
      </View>
      {searches.map((search) => (
        <View key={search} style={[styles.row, { borderBottomColor: theme.backgroundSelected }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Search for ${search}`}
            onPress={() => onPick(search)}
            style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}>
            <SymbolView name={{ ios: 'clock', android: 'history', web: 'history' }} size={16} tintColor={theme.textSecondary} />
            <ThemedText numberOfLines={1} style={styles.flex}>
              {search}
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${search} from recent searches`}
            onPress={() => onForget(search)}
            hitSlop={8}
            style={styles.remove}>
            <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={13} tintColor={theme.textSecondary} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const SUGGESTION_ICONS: Record<SuggestionReason, { name: ComponentProps<typeof SymbolView>['name']; label: string }> = {
  trending: { name: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' }, label: 'Trending Event' },
  course: { name: { ios: 'book.closed', android: 'menu_book', web: 'menu_book' }, label: 'Your Course' },
  major: { name: { ios: 'graduationcap', android: 'school', web: 'school' }, label: 'Your major' },
  club: { name: { ios: 'person.3', android: 'groups', web: 'groups' }, label: 'Club' },
};

/**
 * "You may like", as in TikTok's search: suggested searches in two columns, each with a small icon for why it's
 * suggested. Trending Events lead, with a flame in the app's warning color.
 */
function YouMayLike({ suggestions, onPick }: { suggestions: SuggestedSearch[]; onPick: (text: string) => void }) {
  const theme = useTheme();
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
          const trending = suggestion.reason === 'trending';
          return (
            <Pressable
              key={suggestion.text}
              accessibilityRole="button"
              accessibilityLabel={`Search for ${suggestion.text}, ${icon.label}`}
              onPress={() => onPick(suggestion.text)}
              style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
              <SymbolView name={icon.name} size={14} tintColor={trending ? HOT : theme.textSecondary} />
              <ThemedText numberOfLines={1} style={[styles.flex, trending && styles.hotText]}>
                {suggestion.text}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The flame on trending suggestions: a warm orange-red, readable on light and dark backgrounds. */
const HOT = '#F0542D';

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
          lead={<ProfilePhoto uri={student.photo_path ? profilePhotoUrl(student.photo_path) : null} size={40} />}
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
          lead={<ProfilePhoto uri={post.author_photo_path ? profilePhotoUrl(post.author_photo_path) : null} size={40} />}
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
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}${aside ? `, ${aside}` : ''}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, styles.rowMain, { borderBottomColor: theme.backgroundSelected }, pressed && styles.pressed]}>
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
    return <Image source={{ uri: posterUrl(posterPath) }} style={styles.lead} accessibilityIgnoresInvertColors />;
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
  chips: { gap: Spacing.two, paddingVertical: Spacing.two },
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
  groupTitle: { fontFamily: Fonts.serif, fontSize: 21, lineHeight: 26 },
  headerLink: { minHeight: 44, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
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
  hotText: { fontWeight: '600' },
  lead: { width: 40, height: 40, borderRadius: 10 },
  dateLead: { alignItems: 'center', justifyContent: 'center' },
  dateMonth: { fontSize: 10, lineHeight: 12, fontWeight: '600' },
  dateDay: { fontFamily: Fonts.serif, fontSize: 17, lineHeight: 20 },
  iconLead: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
