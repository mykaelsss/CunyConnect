import { profilePhotoUrl, searchStudents } from '@cuny-connect/shared/students';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { supabase } from '@/lib/supabase';

/** How long to wait after the Student stops typing before searching. */
const SEARCH_DELAY_MS = 250;

/**
 * Opened from the Chats tab: the Student finds another Student on their Home Campus by name,
 * then opens their profile, where the Message button starts a Direct Message.
 */
export default function FindStudents() {
  const [query, setQuery] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearchedQuery(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const { state: results } = useAsyncData(
    () => searchStudents(supabase, searchedQuery),
    [searchedQuery],
    'Could not search Students.',
  );

  return (
    <ThemedView style={styles.screen}>
      {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled">
        <TextField
          label="Name"
          hint="Students on your Home Campus."
          placeholder="Search by name"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="words"
          autoCorrect={false}
          autoFocus
        />
        {searchedQuery !== '' && results.status === 'loading' && <ActivityIndicator />}
        {results.status === 'error' && <ThemedText themeColor="danger">{results.message}</ThemedText>}
        {searchedQuery !== '' && results.status === 'loaded' && results.data.length === 0 && (
          <ThemedText themeColor="textSecondary">No Students on your Home Campus match “{searchedQuery}”.</ThemedText>
        )}
        {results.status === 'loaded' && (
          <View style={styles.results}>
            {results.data.map((student) => (
              <Pressable
                key={student.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${student.name}'s profile`}
                onPress={() => router.push({ pathname: '/students/[id]', params: { id: student.id } })}
                style={({ pressed }) => [styles.result, { opacity: pressed ? 0.6 : 1 }]}>
                <ProfilePhoto uri={student.photoPath ? profilePhotoUrl(supabase, student.photoPath) : null} size={40} />
                <View style={styles.resultText}>
                  <ThemedText>{student.name}</ThemedText>
                  {student.major && (
                    <ThemedText type="small" themeColor="textSecondary">
                      {student.classYear ? `${student.major} · Class of ${student.classYear}` : student.major}
                    </ThemedText>
                  )}
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  results: {
    gap: Spacing.two,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  resultText: {
    flex: 1,
  },
});
