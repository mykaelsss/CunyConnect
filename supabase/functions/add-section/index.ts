// Add Section: enrolls the calling Student in a Section on their Home Campus.
// Called by the app as `supabase.functions.invoke('add-section', { body: { sectionId } })`.
// Adding a Section they are already in changes nothing.
import { joinSectionChat } from '../_shared/section-chat.ts';
import { chat, loadChatUser, loadSectionForChat } from '../_shared/section-chat-server.ts';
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

  // Join the Section Chat on Stream first (#7, docs/adr/0001), then record the enrollment: enrollments can never be
  // deleted (Sections are permanent), so a failed join must happen before there is anything to undo. Joining
  // again is harmless, so an already-enrolled Student who is missing from the chat gets put back in.
  try {
    const [sectionForChat, studentForChat] = await Promise.all([
      loadSectionForChat(sectionId),
      loadChatUser(studentId),
    ]);
    await joinSectionChat(chat, sectionForChat, studentForChat);
  } catch (chatError) {
    console.error(chatError);
    throw new ServerFunctionError(502, 'Could not join the Section Chat. Please try again.');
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

  return { sectionId };
});
