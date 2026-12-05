import { errorMessage } from '@cuny-connect/shared/error-message';
import { publishPost } from '@cuny-connect/shared/feed';
import { isWebLink } from '@cuny-connect/shared/post-markdown';
import { profilePhotoUrl, type PickedPhoto } from '@cuny-connect/shared/students';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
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
import {
  EnrichedMarkdownTextInput,
  type EnrichedMarkdownTextInputInstance,
  type StyleState,
} from 'react-native-enriched-markdown';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PostPhoto } from '@/components/post-photo';
import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';
import { confirmDestructive } from '@/lib/confirm';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** The link being added or changed in the toolbar: its address, the text to show for a new link, and any error. */
type LinkDraft = { url: string; label: string; error: string | null };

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
  const { state: campuses } = useCampuses(supabase);
  const editor = useRef<EnrichedMarkdownTextInputInstance>(null);
  // The editor is uncontrolled: it reports the Post as Markdown (what's published) and as plain text (whether
  // anything has been written: formatting alone doesn't count).
  const [markdown, setMarkdown] = useState('');
  const [text, setText] = useState('');
  const [format, setFormat] = useState<StyleState | null>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [linkDraft, setLinkDraft] = useState<LinkDraft | null>(null);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const campus =
    campuses.status === 'loaded'
      ? campuses.campuses.find((item) => item.id === student?.homeCampusId)
      : undefined;
  const name = student?.profile?.name ?? 'You';
  const photoPath = student?.profile?.photoPath;
  const canPost = !busy && text.trim().length > 0;
  const hasDraft = text.trim().length > 0 || photo !== null;
  const onLink = format?.link.isActive ?? false;
  const linkFieldStyle = [styles.linkField, { color: theme.text, backgroundColor: theme.backgroundElement }];
  const hasSelection = selection.end > selection.start;

  function openLink() {
    setLinkDraft({ url: onLink ? (format?.link.destination ?? '') : '', label: '', error: null });
  }

  /** Links the selected words (or changes the link the cursor is on), or else adds a new link with its own text. */
  function closeLink() {
    setLinkDraft(null);
    editor.current?.focus();
  }

  function saveLink() {
    if (!linkDraft) return;
    const typed = linkDraft.url.trim();
    const url = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
    if (!typed || !isWebLink(url)) {
      setLinkDraft({ ...linkDraft, error: 'Enter a web address, like forms.gle/abc or https://hunter.cuny.edu.' });
      return;
    }
    if (onLink || hasSelection) editor.current?.setLink(url);
    else editor.current?.insertLink(linkDraft.label.trim() || typed, url);
    closeLink();
  }

  function removeLink() {
    editor.current?.removeLink();
    closeLink();
  }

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
      await publishPost(supabase, student, markdown, photo);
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
            <ProfilePhoto uri={photoPath ? profilePhotoUrl(supabase, photoPath) : null} size={40} />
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

          <EnrichedMarkdownTextInput
            ref={editor}
            accessibilityLabel="Post text"
            placeholder="Share something with your campus"
            placeholderTextColor={theme.textSecondary}
            onChangeMarkdown={setMarkdown}
            onChangeText={setText}
            onChangeState={setFormat}
            onChangeSelection={setSelection}
            editable={!busy}
            multiline
            autoFocus
            scrollEnabled={false}
            cursorColor={theme.accent}
            selectionColor={theme.accent}
            // Only the formatting a Post can have (#84): no underline, strikethrough or spoilers.
            formatMenuConfig={{ underline: { enabled: false }, strikethrough: { enabled: false }, spoiler: { enabled: false } }}
            markdownStyle={{ link: { color: theme.accent, underline: true }, list: { itemSpacing: 2 } }}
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
          {linkDraft ? (
            <View style={styles.linkPanel}>
              <TextInput
                accessibilityLabel="Link address"
                placeholder="Web address"
                placeholderTextColor={theme.textSecondary}
                value={linkDraft.url}
                onChangeText={(url) => setLinkDraft({ ...linkDraft, url, error: null })}
                onSubmitEditing={saveLink}
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="done"
                style={linkFieldStyle}
              />
              {!onLink && !hasSelection && (
                <TextInput
                  accessibilityLabel="Link text"
                  placeholder="Text to show (optional)"
                  placeholderTextColor={theme.textSecondary}
                  value={linkDraft.label}
                  onChangeText={(label) => setLinkDraft({ ...linkDraft, label })}
                  onSubmitEditing={saveLink}
                  returnKeyType="done"
                  style={linkFieldStyle}
                />
              )}
              {linkDraft.error && (
                <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
                  {linkDraft.error}
                </ThemedText>
              )}
              <View style={styles.linkActions}>
                {onLink && (
                  <Pressable accessibilityRole="button" onPress={removeLink} hitSlop={8} style={styles.linkAction}>
                    <ThemedText themeColor="danger">Remove link</ThemedText>
                  </Pressable>
                )}
                <View style={styles.spacer} />
                <Pressable
                  accessibilityRole="button"
                  onPress={closeLink}
                  hitSlop={8}
                  style={styles.linkAction}
                >
                  <ThemedText themeColor="textSecondary">Cancel</ThemedText>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={saveLink} hitSlop={8} style={styles.linkAction}>
                  <ThemedText type="smallBold" themeColor="accent" style={styles.linkSave}>
                    {onLink ? 'Update link' : 'Add link'}
                  </ThemedText>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.formatRow} accessibilityRole="toolbar" accessibilityLabel="Formatting">
              <FormatButton
                label="Bold"
                symbol={{ ios: 'bold', android: 'format_bold', web: 'format_bold' }}
                active={format?.bold.isActive}
                disabled={busy}
                onPress={() => editor.current?.toggleBold()}
              />
              <FormatButton
                label="Italic"
                symbol={{ ios: 'italic', android: 'format_italic', web: 'format_italic' }}
                active={format?.italic.isActive}
                disabled={busy}
                onPress={() => editor.current?.toggleItalic()}
              />
              <FormatButton
                label="Bulleted list"
                symbol={{ ios: 'list.bullet', android: 'format_list_bulleted', web: 'format_list_bulleted' }}
                active={format?.unorderedList.isActive}
                disabled={busy}
                onPress={() => editor.current?.toggleUnorderedList()}
              />
              <FormatButton
                label="Numbered list"
                symbol={{ ios: 'list.number', android: 'format_list_numbered', web: 'format_list_numbered' }}
                active={format?.orderedList.isActive}
                disabled={busy}
                onPress={() => editor.current?.toggleOrderedList()}
              />
              <FormatButton
                label="Link"
                symbol={{ ios: 'link', android: 'link', web: 'link' }}
                active={onLink}
                disabled={busy}
                onPress={openLink}
              />
            </View>
          )}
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

/** One formatting toggle above the keyboard: filled in the accent color while its style is on where the cursor is. */
function FormatButton({
  label,
  symbol,
  active = false,
  disabled,
  onPress,
}: {
  label: string;
  symbol: React.ComponentProps<typeof SymbolView>['name'];
  active?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.format,
        { backgroundColor: active ? theme.accent : 'transparent' },
        pressed && styles.pressed,
      ]}
    >
      <SymbolView name={symbol} size={18} weight="semibold" tintColor={active ? theme.onAccent : theme.text} />
    </Pressable>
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
  toolbar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6, paddingHorizontal: 20, gap: 6 },
  formatRow: {
    width: '100%',
    maxWidth: CONTENT_WIDTH - 40,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  format: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  linkPanel: { width: '100%', maxWidth: CONTENT_WIDTH - 40, alignSelf: 'center', gap: 8, paddingVertical: 4 },
  linkField: { minHeight: 44, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  linkActions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  linkAction: { minHeight: 44, justifyContent: 'center' },
  linkSave: { fontSize: 16 },
  spacer: { flex: 1 },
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
