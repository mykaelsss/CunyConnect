import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { Alert, Linking, Pressable, StyleSheet } from 'react-native';
import type { TextComposerState } from 'stream-chat';
import {
  useMessageComposer,
  useMessageInputContext,
  useOwnCapabilitiesContext,
  useStateStore,
} from 'stream-chat-expo';

import { useTheme } from '@/hooks/use-theme';

const commandSelector = (state: TextComposerState) => ({ command: state.command });

/**
 * Fills the slot left of a chat's text box (Stream's MessageComposerLeadingView) with one photo button.
 * It opens the photo library straight away, for photos only, and adds what the Student picks to the message.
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

  if (!canUpload || command) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add photos"
      onPress={pickPhotos}
      hitSlop={6}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' }} size={20} tintColor={theme.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The same 44pt circle and grey as the Add photo tool in the Post composer.
  button: { alignSelf: 'flex-end', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
