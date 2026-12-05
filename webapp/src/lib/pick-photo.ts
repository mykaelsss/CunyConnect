import type { PickedPhoto } from '@cuny-connect/shared/students';

/**
 * Opens the browser's file picker for one image. Resolves to the chosen file, or null if the Student cancels.
 */
export function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/**
 * Turns a picked image into a JPEG the shared upload code can send, like the mobile picker does:
 * cropped to the middle square when `square` (profile photos), scaled down to at most `maxSize` pixels on its
 * longer side, and compressed. Returns an object URL the caller should revoke once it is uploaded or discarded.
 */
export async function preparePhoto(file: File, { square = false, maxSize = 2048 } = {}): Promise<PickedPhoto> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const source = square
    ? { x: (bitmap.width - side) / 2, y: (bitmap.height - side) / 2, width: side, height: side }
    : { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
  const scale = Math.min(1, maxSize / Math.max(source.width, source.height));
  const width = Math.round(source.width * scale);
  const height = Math.round(source.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('This browser cannot prepare photos.');
  }
  context.drawImage(bitmap, source.x, source.y, source.width, source.height, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  if (!blob) {
    throw new Error('Could not prepare that photo.');
  }
  return { uri: URL.createObjectURL(blob), mimeType: 'image/jpeg', width, height };
}
