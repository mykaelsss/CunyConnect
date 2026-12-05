import { ProfileMenu } from '@/components/profile-menu';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PostPhoto } from '@/components/post-photo';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';
import { useCampuses } from '@/lib/campuses';
import { confirmDestructive } from '@/lib/confirm';
import { errorMessage } from '@/lib/error-message';
import { publishPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';
import { profilePhotoUrl, type PickedPhoto } from '@/lib/students';

/** Matches the Campus Feed, so the draft reads like the Post it becomes. */
const CONTENT_WIDTH = 680;

/**
 * Opened from the Campus Feed or the Profile tab: the Student writes a Post for their Home Campus,
 * optionally with one photo. The draft is laid out like a Post in the feed, under their own name.
 */
export default function ComposePost() {
  const student = useSignedInStudent();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { state: campuses } = useCampuses();
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const campus =
    campuses.status === 'loaded'
      ? campuses.campuses.find((item) => item.id === student?.homeCampusId)
      : undefined;
  const name = student?.profile?.name ?? 'You';
  const photoPath = student?.profile?.photoPath;
  const canPost = !busy && body.trim().length > 0;
  const hasDraft = body.trim().length > 0 || photo !== null;

  async function pickPhoto() {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        quality: 0.8,
      });
      const asset = result.assets?.[0];
      if (asset) {
        setPhoto({
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'image/jpeg',
          width: asset.width,
          height: asset.height,
        });
      }
    } catch (cause) {
      setError(errorMessage(cause, 'Could not open your photos.'));
    }
  }

  async function post() {
    if (!student || !canPost) return;
    setBusy(true);
    setError(null);
    try {
      await publishPost(student, body, photo);
      router.back();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not post. Check your connection and try again.'));
      setBusy(false);
    }
  }

  async function cancel() {
    if (busy) return;
    if (hasDraft) {
      const discard = await confirmDestructive(
        'Discard this Post?',
        'Your text and photo will not be saved.',
        'Discard',
      );
      if (!discard) return;
    }
    router.back();
  }

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          title: 'New post',
          // Swiping the sheet down would lose the draft without asking.
          gestureEnabled: !hasDraft,
          headerBackVisible: false,
          headerLeft: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <ProfileMenu />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                disabled={busy}
                onPress={cancel}
                hitSlop={8}
                style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
              >
                <ThemedText themeColor="accent">Cancel</ThemedText>
              </Pressable>
            </View>
          ),
        }}
      />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 56 : 0}
      >
        {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.byline}>
            <ProfilePhoto uri={photoPath ? profilePhotoUrl(photoPath) : null} size={40} />
            <View style={styles.who}>
              <ThemedText type="smallBold" style={styles.name} numberOfLines={1}>
                {name}
              </ThemedText>
              <View style={styles.audience}>
                <SymbolView
                  name={{ ios: 'building.columns', android: 'account_balance', web: 'account_balance' }}
                  size={12}
                  tintColor={theme.textSecondary}
                />
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.campus}>
                  {campus ? `Everyone at ${campus.name}` : 'Everyone on your Home Campus'}
                </ThemedText>
              </View>
            </View>
          </View>

          <TextInput
            accessibilityLabel="Post text"
            placeholder="Share something with your campus"
            placeholderTextColor={theme.textSecondary}
            value={body}
            onChangeText={setBody}
            editable={!busy}
            multiline
            autoFocus
            scrollEnabled={false}
            style={[styles.body, { color: theme.text }]}
          />

          {photo && (
            <View style={styles.photo}>
              <PostPhoto uri={photo.uri} ratio={photo.width / photo.height} label="Photo you picked" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                disabled={busy}
                onPress={() => setPhoto(null)}
                hitSlop={6}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <SymbolView
                  name={{ ios: 'xmark', android: 'close', web: 'close' }}
                  size={13}
                  weight="bold"
                  tintColor="#FFFFFF"
                />
              </Pressable>
            </View>
          )}

          {error && (
            <ThemedText themeColor="danger" accessibilityRole="alert" style={styles.error}>
              {error}
            </ThemedText>
          )}
        </ScrollView>

        <View
          style={[
            styles.toolbar,
            {
              borderColor: theme.backgroundSelected,
              backgroundColor: theme.background,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={styles.toolbarRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={photo ? 'Replace photo' : 'Add photo'}
              disabled={busy}
              onPress={pickPhoto}
              style={({ pressed }) => [
                styles.tool,
                { backgroundColor: theme.backgroundElement },
                pressed && styles.pressed,
              ]}
            >
              <SymbolView
                name={{ ios: 'photo', android: 'image', web: 'image' }}
                size={18}
                tintColor={theme.accent}
              />
              <ThemedText type="smallBold" themeColor="accent">
                {photo ? 'Replace photo' : 'Add photo'}
              </ThemedText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Post"
              accessibilityState={{ disabled: !canPost, busy }}
              disabled={!canPost}
              onPress={post}
              style={({ pressed }) => [
                styles.post,
                { backgroundColor: theme.accent, opacity: !canPost && !busy ? 0.4 : pressed ? 0.8 : 1 },
              ]}
            >
              {busy ? (
                <ActivityIndicator color={theme.onAccent} />
              ) : (
                <ThemedText type="smallBold" themeColor="onAccent" style={styles.postLabel}>
                  Post
                </ThemedText>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: CONTENT_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  headerButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  who: { flex: 1, gap: 1 },
  name: { fontSize: 15 },
  audience: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  campus: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  // Same size and leading as a Post's text in the feed.
  body: {
    fontSize: 17,
    lineHeight: 25,
    minHeight: 120,
    paddingTop: 14,
    paddingBottom: 8,
    paddingHorizontal: 0,
    textAlignVertical: 'top',
  },
  photo: { position: 'relative' },
  remove: {
    position: 'absolute',
    top: 16,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  error: { marginTop: 12 },
  toolbar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, paddingHorizontal: 20 },
  toolbarRow: {
    width: '100%',
    maxWidth: CONTENT_WIDTH - 40,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  tool: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 22,
  },
  post: {
    minHeight: 44,
    minWidth: 88,
    paddingHorizontal: 22,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postLabel: { fontSize: 16 },
  pressed: { opacity: 0.7 },
});
