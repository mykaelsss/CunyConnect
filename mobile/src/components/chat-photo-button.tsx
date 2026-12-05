import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import type { TextComposerState } from 'stream-chat';
import {
  useMessageComposer,
  useMessageInputContext,
  useOwnCapabilitiesContext,
  useStateStore,
} from 'stream-chat-expo';

import { useTheme } from '@/hooks/use-theme';

/**
 * The file picker is native code, so it only exists in app builds made after it was added. On an older build the
 * paperclip is simply hidden instead of crashing the chat (like checking defined?(SomeGem) before using it).
 */
const hasFilePicker = requireOptionalNativeModule('ExpoDocumentPicker') != null;

const commandSelector = (state: TextComposerState) => ({ command: state.command });

/**
 * Fills the slot left of a chat's text box (Stream's MessageComposerLeadingView) with a photo button and a file button.
 * Photos open the photo library; Files opens the iPhone's Files app for PDFs, docs and slides (study guides),
 * which then show up under Resources in the chat's details.
 * Stream uploads each one and shows a preview above the text box until the message is sent.
 * It replaces the whole slot, not only AttachButton, because Stream's attach button drives Stream's picker sheet,
 * which the chat screen does not mount.
 */
export function ChatPhotoButton() {
  const theme = useTheme();
  const { attachmentManager, textComposer } = useMessageComposer();
  const { uploadNewFile } = useMessageInputContext();
  // Like Stream's own button: hidden when the Student cannot upload here, or while a /command is being typed.
  const { uploadFile: canUpload } = useOwnCapabilitiesContext();
  const { command } = useStateStore(textComposer.state, commandSelector);

  async function pickPhotos() {
    const slots = attachmentManager.availableUploadSlots;
    if (slots <= 0) {
      Alert.alert('Too many photos', 'Send this message before adding more photos.');
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) {
        Alert.alert('Allow access to your photos', 'Turn on photo access for CUNY Connect in Settings.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ]);
      }
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsMultipleSelection: true,
      selectionLimit: slots,
      quality: 0.8,
    });
    if (result.canceled) return;

    for (const asset of result.assets) {
      await uploadNewFile({
        uri: asset.uri,
        name: asset.fileName ?? `photo-${Date.now()}.jpg`,
        type: asset.mimeType ?? 'image/jpeg',
        size: asset.fileSize ?? 0,
        width: asset.width,
        height: asset.height,
      });
    }
  }

  async function pickFiles() {
    const slots = attachmentManager.availableUploadSlots;
    if (slots <= 0) {
      Alert.alert('Too many attachments', 'Send this message before adding more files.');
      return;
    }
    const DocumentPicker = await import('expo-document-picker');
    const result = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (result.canceled) return;

    for (const asset of result.assets.slice(0, slots)) {
      await uploadNewFile({
        uri: asset.uri,
        name: asset.name,
        type: asset.mimeType ?? 'application/octet-stream',
        size: asset.size ?? 0,
      });
    }
  }

  if (!canUpload || command) return null;

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add photos"
        onPress={pickPhotos}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' }} size={22} tintColor={theme.textSecondary} />
      </Pressable>
      {hasFilePicker && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add files"
          onPress={pickFiles}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <SymbolView name={{ ios: 'paperclip', android: 'attach_file', web: 'attach_file' }} size={22} tintColor={theme.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignSelf: 'flex-end' },
  button: { alignSelf: 'flex-end', width: 40, height: 44, marginBottom: 2, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
