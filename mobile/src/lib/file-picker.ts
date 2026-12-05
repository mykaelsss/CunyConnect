import type { PickedFile } from '@cuny-connect/shared/chat-library';
import { requireOptionalNativeModule } from 'expo';

/**
 * The file picker is native code, so it only exists in app builds made after it was added. On an older build the
 * file buttons are simply hidden instead of crashing (like checking defined?(SomeGem) before using it).
 */
export const hasFilePicker = requireOptionalNativeModule('ExpoDocumentPicker') != null;

/** Opens the iPhone's Files app for PDFs, docs and slides. Returns nothing if the Student cancels. */
export async function pickDocuments({ multiple }: { multiple: boolean }): Promise<Extract<PickedFile, { uri: string }>[]> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({ multiple, copyToCacheDirectory: true });
  if (result.canceled) return [];
  return result.assets.map((asset) => ({
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType ?? 'application/octet-stream',
    size: asset.size ?? 0,
  }));
}
