import { requestJump } from '@cuny-connect/shared/chat-library';
import { findMessageMatch, searchCommunityMessages, searchGroups } from '@cuny-connect/shared/community-search';
import { startDirectMessage } from '@cuny-connect/shared/direct-messages';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { profilePhotoUrl, searchStudents, type StudentSearchResult } from '@cuny-connect/shared/students';
import { router, useNavigation } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Pressable,
  SectionList,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useChatContext } from 'stream-chat-expo';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

const SEARCH_DELAY_MS = 250;

type MessagePage = Awaited<ReturnType<typeof searchCommunityMessages>>;
type Result =
  | Awaited<ReturnType<typeof searchGroups>>[number]
  | (StudentSearchResult & { kind: 'person' })
  | MessagePage['items'][number];

export function CommunitySearch({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [submittedTerm, setSubmittedTerm] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const term = query.trim();

  useEffect(() => {
    if (!term) return;
    const timer = setTimeout(() => setSubmittedTerm(term), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <View style={styles.fill}>
      <View style={[
        styles.field,
        { backgroundColor: theme.backgroundElement, borderColor: focused ? theme.accent : 'transparent' },
      ]}>
        <SymbolView
          name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
          size={17}
          tintColor={focused ? theme.accent : theme.textSecondary}
        />
        <TextInput
          ref={input}
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => setSubmittedTerm(term)}
          accessibilityLabel="Search messages, groups, and people"
          placeholder="Search messages, groups, people"
          placeholderTextColor={theme.textSecondary}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: theme.text }]}
        />
        {query.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => {
              setQuery('');
              setSubmittedTerm('');
              input.current?.focus();
            }}
            style={styles.clear}>
            <SymbolView
              name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
              size={18}
              tintColor={theme.textSecondary}
            />
          </Pressable>
        )}
      </View>
      <View style={term ? styles.hidden : styles.fill}>{children}</View>
      {term ? (
        term === submittedTerm ? <SearchResults key={term} term={term} /> : <Searching />
      ) : null}
    </View>
  );
}

function SearchResults({ term }: { term: string }) {
  const { client } = useChatContext();
  const navigation = useNavigation();
  const theme = useTheme();
  const userId = client.userID!;
  const groups = useAsyncData(() => searchGroups(client, userId, term), [client, userId, term], 'Could not search groups.');
  const people = useAsyncData(() => searchStudents(supabase, term), [term], 'Could not search people.');
  const messages = useAsyncData(
    () => searchCommunityMessages(client, userId, term),
    [client, userId, term],
    'Could not search messages.',
  );
  const [more, setMore] = useState<MessagePage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [openingPerson, setOpeningPerson] = useState<string | null>(null);
  const current = useRef(false);

  useEffect(() => {
    current.current = true;
    return () => { current.current = false; };
  }, []);

  const firstPage = messages.state.status === 'loaded' ? messages.state.data : null;
  const next = more ? more.next : firstPage?.next;
  const messageItems = [...(firstPage?.items ?? []), ...(more?.items ?? [])];
  const sections = [
    { title: 'Groups', data: groups.state.status === 'loaded' ? groups.state.data : [] },
    {
      title: 'People',
      data: people.state.status === 'loaded'
        ? people.state.data.map((person) => ({ ...person, kind: 'person' as const }))
        : [],
    },
    { title: 'Messages', data: messageItems },
  ].filter(({ data }) => data.length > 0);
  const searches = [
    { label: 'groups', ...groups },
    { label: 'people', ...people },
    { label: 'messages', ...messages },
  ];
  const pending = searches.some(({ state }) => state.status === 'loading');
  const failed = searches.filter(({ state }) => state.status === 'error');

  async function loadMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const page = await searchCommunityMessages(client, userId, term, next);
      const seen = new Set(messageItems.map((item) => item.id));
      setMore({
        items: [...(more?.items ?? []), ...page.items.filter((item) => !seen.has(item.id))],
        next: page.next,
      });
    } catch {
      setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  async function open(item: Result) {
    if (openingPerson) return;
    Keyboard.dismiss();
    if (item.kind !== 'person') {
      if (item.kind === 'message') requestJump(item.cid, item.id);
      router.push({ pathname: '/chat/[cid]', params: { cid: item.cid } });
      return;
    }

    setOpeningPerson(item.id);
    try {
      const cid = await startDirectMessage(supabase, item.id);
      if (current.current && navigation.isFocused()) router.push({ pathname: '/chat/[cid]', params: { cid } });
    } catch (cause) {
      if (current.current && navigation.isFocused()) {
        Alert.alert("Couldn't open chat", errorMessage(cause, 'Please try again.'));
      }
    } finally {
      if (current.current) setOpeningPerson(null);
    }
  }

  return (
    <SectionList<Result>
      style={styles.fill}
      contentContainerStyle={styles.results}
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      renderSectionHeader={({ section }) => (
        <ThemedText accessibilityRole="header" type="smallBold" style={styles.sectionTitle}>
          {section.title}
        </ThemedText>
      )}
      ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.backgroundSelected }} />}
      renderItem={({ item }) => (
        <SearchRow item={item} term={term} onPress={() => void open(item)} busy={openingPerson === item.id} disabled={openingPerson !== null} />
      )}
      ListEmptyComponent={!pending && !failed.length && !next ? (
        <ThemedText accessibilityLiveRegion="polite" themeColor="textSecondary" style={styles.status}>
          No matches. Try a name or a few words from the message.
        </ThemedText>
      ) : undefined}
      ListFooterComponent={(
        <View style={styles.footer}>
          {pending ? <Searching /> : null}
          {failed.length > 0 ? (
            <SearchAction label="Retry search" onPress={() => failed.forEach(({ reload }) => reload())}>
              {`Couldn’t load ${failed.map(({ label }) => label).join(', ')}. Check your connection.`}
            </SearchAction>
          ) : null}
          {loadingMore ? <Searching /> : next ? (
            <SearchAction label={moreFailed ? 'Retry more messages' : 'Load more messages'} onPress={() => void loadMore()}>
              {moreFailed ? 'Couldn’t load more messages.' : undefined}
            </SearchAction>
          ) : null}
        </View>
      )}
    />
  );
}

function Searching() {
  const theme = useTheme();
  return <ActivityIndicator style={styles.status} color={theme.accent} accessibilityLabel="Searching" />;
}

function SearchAction({ label, children, onPress }: { label: string; children?: string; onPress: () => void }) {
  return (
    <View style={styles.action}>
      {children ? <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">{children}</ThemedText> : null}
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.actionButton}>
        <ThemedText type="smallBold" themeColor="accent">{label}</ThemedText>
      </Pressable>
    </View>
  );
}

function SearchRow({ item, term, onPress, busy, disabled }: {
  item: Result;
  term: string;
  onPress: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  const theme = useTheme();
  const title = item.kind === 'person' ? item.name : item.title;
  const detail = item.kind === 'person' ? item.major : item.detail;
  const icon = item.kind === 'group'
    ? { ios: 'person.2.fill', android: 'group', web: 'group' } as const
    : { ios: 'text.bubble', android: 'chat_bubble', web: 'chat_bubble' } as const;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={item.kind === 'person' ? 'Opens a direct message' : item.kind === 'message' ? 'Jumps to this message' : 'Opens group chat'}
      accessibilityState={{ busy, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.backgroundElement : theme.background }]}>
      {item.kind === 'person' ? (
        <ProfilePhoto uri={item.photoPath ? profilePhotoUrl(supabase, item.photoPath) : null} size={36} />
      ) : (
        <View style={[styles.icon, { backgroundColor: theme.backgroundElement }]}>
          <SymbolView name={icon} size={17} tintColor={theme.textSecondary} />
        </View>
      )}
      <View style={styles.rowText}>
        <ThemedText type="smallBold" numberOfLines={1}>{title}</ThemedText>
        {item.kind === 'message' ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {detail ? <ThemedText type="smallBold" themeColor="textSecondary">{detail}{'  '}</ThemedText> : null}
            <MessageExcerpt text={item.text} term={term} />
          </ThemedText>
        ) : detail ? <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{detail}</ThemedText> : null}
      </View>
      {busy ? <ActivityIndicator color={theme.accent} /> : (
        <SymbolView
          name={item.kind === 'person'
            ? { ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' }
            : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={16}
          tintColor={item.kind === 'person' ? theme.accent : theme.textSecondary}
        />
      )}
    </Pressable>
  );
}

function MessageExcerpt({ text, term }: { text: string; term: string }) {
  const line = text.replace(/\s+/g, ' ').trim();
  const match = findMessageMatch(line, term);
  if (!match) return <>{line}</>;

  const start = Math.max(0, match.start - 24);
  return (
    <>
      {start > 0 ? '…' : ''}{line.slice(start, match.start)}
      <ThemedText type="smallBold" themeColor="accent">{line.slice(match.start, match.end)}</ThemedText>
      {line.slice(match.end)}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  field: {
    minHeight: 46,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    paddingLeft: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
  },
  input: { flex: 1, fontSize: 16, minHeight: 44, paddingVertical: Spacing.two, paddingRight: Spacing.two },
  clear: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  results: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.four },
  sectionTitle: { paddingTop: Spacing.three, paddingBottom: Spacing.two },
  row: { flexDirection: 'row', minHeight: 56, alignItems: 'center', gap: 12, paddingVertical: Spacing.two },
  rowText: { flex: 1 },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  status: { marginTop: Spacing.three, marginHorizontal: Spacing.three },
  footer: { gap: Spacing.two },
  action: { paddingTop: Spacing.two },
  actionButton: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
});
