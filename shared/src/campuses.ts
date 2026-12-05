import type { CampusColors } from './campus-colors';
import type { CunyClient } from './client';

export type Campus = {
  id: string;
  name: string;
  shortCode: string;
  colors: CampusColors;
};

export async function listCampuses(db: CunyClient): Promise<Campus[]> {
  const { data, error } = await db
    .from('campuses')
    .select('id, name, short_code, primary_color, secondary_color')
    .order('name');
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    shortCode: row.short_code,
    colors: { primary: row.primary_color, secondary: row.secondary_color },
  }));
}
