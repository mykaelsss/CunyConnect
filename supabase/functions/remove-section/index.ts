// Remove Section: takes the calling Student out of a Section they added.
// Called by the app as `supabase.functions.invoke('remove-section', { body: { sectionId } })`.
// Removing a Section they are not in changes nothing.
import { leaveSectionChat } from '../_shared/section-chat.ts';
import { chat, loadSectionForChat } from '../_shared/section-chat-server.ts';
import { database, ServerFunctionError, serveForStudent, uuidField } from '../_shared/server-function.ts';

serveForStudent(async (studentId, body) => {
  const sectionId = uuidField(body, 'sectionId');

  const { data: removed, error } = await database
    .from('enrollments')
    .delete()
    .eq('student_id', studentId)
    .eq('section_id', sectionId)
    .select(); // returns the deleted row, if there was one
  if (error) {
    throw error;
  }

  // Mirror the change into the Section Chat on Stream (#7, docs/adr/0001).
  if (removed?.length) {
    try {
      await leaveSectionChat(chat, await loadSectionForChat(sectionId), studentId);
    } catch (chatError) {
      console.error(chatError);
      // Put the enrollment back so Supabase and Stream never disagree about who is in the Section.
      await database.from('enrollments').insert(removed);
      throw new ServerFunctionError(502, 'Could not leave the Section Chat. Please try again.');
    }
  }

  return { sectionId };
});
