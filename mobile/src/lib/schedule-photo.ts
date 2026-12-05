import { SCHEDULE_PHOTO_LONGEST_SIDE, type SchedulePhoto } from '@cuny-connect/shared/schedule-import';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Where the Student's photo comes from. */
export type PhotoSource = 'camera' | 'library';

/**
 * Lets the Student take a photo or choose a screenshot, then shrinks it for sending.
 * Resolves null if they cancel. Throws, with a message to show, if they've denied access.
 */
export async function pickSchedulePhoto(source: PhotoSource): Promise<SchedulePhoto | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new PhotoAccessError(source);
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) {
    return null;
  }
  const [asset] = result.assets;
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > SCHEDULE_PHOTO_LONGEST_SIDE) {
    context.resize(asset.width >= asset.height ? { width: SCHEDULE_PHOTO_LONGEST_SIDE } : { height: SCHEDULE_PHOTO_LONGEST_SIDE });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) {
    throw new Error('Could not prepare that photo. Please try another.');
  }
  return { image: saved.base64, mediaType: 'image/jpeg' };
}

/** The Student hasn't allowed the camera or their photos; the app offers Settings. */
export class PhotoAccessError extends Error {
  readonly source: PhotoSource;

  constructor(source: PhotoSource) {
    super(
      source === 'camera'
        ? 'Allow camera access for CUNY Connect in Settings to take a photo.'
        : 'Allow photo access for CUNY Connect in Settings to choose a screenshot.',
    );
    this.source = source;
  }
}
