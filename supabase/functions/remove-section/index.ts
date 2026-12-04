// Remove Section: takes the calling Student out of a Section they added.
// Called by the app as `supabase.functions.invoke('remove-section', { body: { sectionId } })`.
// Removing a Section they are not in changes nothing.
import { database, serveForStudent, uuidField } from '../_shared/server-function.ts';

serveForStudent(async (studentId, body) => {
  const sectionId = uuidField(body, 'sectionId');

  const { error } = await database
    .from('enrollments')
    .delete()
    .eq('student_id', studentId)
    .eq('section_id', sectionId);
  if (error) {
    throw error;
  }
  // The Student will be removed from the Section Chat on Stream here (#7).

  return { sectionId };
});
