import { errorMessage } from '@cuny-connect/shared/error-message';
import { hostEvent, type EventScope } from '@cuny-connect/shared/events';
import type { PickedPhoto } from '@cuny-connect/shared/students';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChoiceChip } from '@/components/choice-chip';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Start times every half hour from 8am to 11pm, as minutes after midnight. */
const TIMES = Array.from({ length: 31 }, (_, index) => 8 * 60 + index * 30);

function timeLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const suffix = hours < 12 ? 'am' : 'pm';
  const minute = minutes % 60;
  return `${hours % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''}${suffix}`;
}

/**
 * Host an event on your Home Campus: a title, where and when, an optional "hosted by" (such as a club) and a poster.
 * Days and times are chips rather than a date picker, so it needs no extra native module.
 * Opened from a Club Chat's details as /host-event?clubId=…&clubName=…, the event belongs to that Club.
 */
export default function HostEvent() {
  const { clubId, clubName } = useLocalSearchParams<{ clubId?: string; clubName?: string }>();
  const student = useSignedInStudent();
  const theme = useTheme();
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 21 }, (_, index) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + index));
  }, []);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [hostLabel, setHostLabel] = useState(clubName ?? '');
  const [address, setAddress] = useState('');
  const [scope, setScope] = useState<EventScope>('campus');
  const { state: campuses } = useCampuses(supabase);
  const campusCode =
    (campuses.status === 'loaded' && campuses.campuses.find((item) => item.id === student?.homeCampusId)?.shortCode) ||
    'my campus';
  const [day, setDay] = useState(1);
  const [time, setTime] = useState(18 * 60);
  const [poster, setPoster] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startsAt = new Date(days[day].getTime() + time * 60 * 1000);
  const ready = title.trim().length > 0 && location.trim().length > 0 && startsAt > new Date();

  async function pickPoster() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.8, allowsEditing: true, aspect: [1, 1] });
      const asset = result.assets?.[0];
      if (asset) {
        setPoster({ uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height });
      }
    } catch (cause) {
      setError(errorMessage(cause, 'Could not open your photos.'));
    }
  }

  async function submit() {
    if (!student || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const id = await hostEvent(supabase, student, { title, location, description, hostLabel, address, scope, startsAt, poster, clubId: clubId ?? null });
      router.replace({ pathname: '/event/[id]', params: { id } });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not create the event.'));
      setBusy(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={poster ? 'Change poster' : 'Add a poster'}
            onPress={pickPoster}
            style={[styles.poster, { backgroundColor: theme.backgroundElement }]}>
            {poster ? (
              <Image source={poster.uri} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <>
                <SymbolView name={{ ios: 'photo.badge.plus', android: 'add_photo_alternate', web: 'add_photo_alternate' }} size={32} tintColor={theme.textSecondary} />
                <ThemedText themeColor="textSecondary">Add a poster</ThemedText>
              </>
            )}
          </Pressable>
          <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Board game night" maxLength={120} />
          <TextField label="Where" value={location} onChangeText={setLocation} placeholder="Fiterman Hall, room 1001" maxLength={160} />
          <TextField
            label="Address for directions (optional)"
            value={address}
            onChangeText={setAddress}
            placeholder="199 Chambers St, New York, NY 10007"
            hint="Guests get a Directions button that opens Apple Maps or Google Maps."
            maxLength={200}
            textContentType="fullStreetAddress"
          />
          <View style={styles.group}>
            <ThemedText type="smallBold">Who is it for?</ThemedText>
            <View style={styles.wrap}>
              <ChoiceChip label={`Just ${campusCode}`} selected={scope === 'campus'} onPress={() => setScope('campus')} />
              <ChoiceChip label="All of CUNY" selected={scope === 'cuny'} onPress={() => setScope('cuny')} />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {scope === 'cuny'
                ? `Shows in Trending CUNY-wide and on every campus, including ${campusCode}.`
                : `Shows in Trending at ${campusCode} only.`}
            </ThemedText>
          </View>
          <View style={styles.group}>
            <ThemedText type="smallBold">Day</ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {days.map((date, index) => (
                <ChoiceChip
                  key={date.toISOString()}
                  label={index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : `${WEEKDAYS[date.getDay()]} ${date.getMonth() + 1}/${date.getDate()}`}
                  selected={day === index}
                  onPress={() => setDay(index)}
                />
              ))}
            </ScrollView>
          </View>
          <View style={styles.group}>
            <ThemedText type="smallBold">Time</ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {TIMES.map((minutes) => (
                <ChoiceChip key={minutes} label={timeLabel(minutes)} selected={time === minutes} onPress={() => setTime(minutes)} />
              ))}
            </ScrollView>
          </View>
          <TextField label="Hosted by (optional)" value={hostLabel} onChangeText={setHostLabel} placeholder="BMCC Coding Club" maxLength={80} />
          <TextField label="Details (optional)" value={description} onChangeText={setDescription} multiline maxLength={2000} placeholder="What to bring, who it's for…" />
          {error && (
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}
          {!ready && title.trim() && location.trim() && (
            <ThemedText themeColor="textSecondary">Pick a time that hasn’t passed yet.</ThemedText>
          )}
          <Button label="Create event" busy={busy} disabled={!ready} onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, gap: Spacing.three, paddingBottom: Spacing.six },
  poster: {
    width: 200,
    height: 200,
    borderRadius: 16,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  group: { gap: Spacing.two },
  chips: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
