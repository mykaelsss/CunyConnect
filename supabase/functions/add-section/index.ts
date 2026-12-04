// Add Section: enrolls the calling Student in a Section on their Home Campus.
// Called by the app as `supabase.functions.invoke('add-section', { body: { sectionId } })`.
// Adding a Section they are already in changes nothing.
import { database, ServerFunctionError, serveForStudent, uuidField } from '../_shared/server-function.ts';

serveForStudent(async (studentId, body) => {
  const sectionId = uuidField(body, 'sectionId');

  const [{ data: section }, { data: student }] = await Promise.all([
    database.from('sections').select('campus_id').eq('id', sectionId).maybeSingle(),
    database.from('students').select('home_campus_id').eq('id', studentId).maybeSingle(),
  ]);
  if (!section) {
    throw new ServerFunctionError(404, 'That Section does not exist.');
  }
  if (!student) {
    throw new ServerFunctionError(403, 'Only Students can add Sections.');
  }
  if (section.campus_id !== student.home_campus_id) {
    throw new ServerFunctionError(403, 'You can only add Sections on your Home Campus.');
  }

  const { error } = await database
    .from('enrollments')
    .upsert(
      { student_id: studentId, section_id: sectionId, campus_id: section.campus_id },
      { onConflict: 'student_id,section_id', ignoreDuplicates: true },
    );
  if (error) {
    throw error;
  }
  // The Section Chat on Stream will be created here if needed, and the Student added to it (#7).

  return { sectionId };
});
