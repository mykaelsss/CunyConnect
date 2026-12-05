import { SCHEDULE_PHOTO_LONGEST_SIDE, type SchedulePhoto } from '@cuny-connect/shared/schedule-import';

import { preparePhoto } from '@/lib/pick-photo';

export async function schedulePhoto(file: File): Promise<SchedulePhoto> {
  const photo = await preparePhoto(file, { maxSize: SCHEDULE_PHOTO_LONGEST_SIDE });
  try {
    const blob = await (await fetch(photo.uri)).blob();
    const image = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    return { image, mediaType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(photo.uri);
  }
}
