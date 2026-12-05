// Send Club Email Blast: emails every Member of a Club, from inside the app. Only the Club's Officers may call it.
// Called as `supabase.functions.invoke('send-club-email-blast', { body: { clubId, subject, body } })`.
//
// Like a Rails mailer action behind `before_action :require_officer!`: the function checks the caller is an Officer,
// reads Members' emails from auth.users with the service role (Students can't read emails), sends, and records the
// blast in club_email_blasts. Fictional demo/test addresses are counted as delivered without sending (see
// _shared/email-blast.ts). Real addresses go out through SMTP when SMTP_HOST, SMTP_USER and SMTP_PASS are set as
// function secrets (SMTP_PORT defaults to 465, SMTP_FROM to SMTP_USER); otherwise they are reported as not sent.
import nodemailer from 'npm:nodemailer@6';

import { splitRecipients } from '../_shared/email-blast.ts';
import { database, ServerFunctionError, serveForStudent, uuidField } from '../_shared/server-function.ts';

function textField(body: Record<string, unknown>, name: string, max: number): string {
  const value = body[name];
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new ServerFunctionError(400, `Write a ${name} (up to ${max} characters).`);
  }
  return value.trim();
}

serveForStudent(async (studentId, body) => {
  const clubId = uuidField(body, 'clubId');
  const subject = textField(body, 'subject', 200);
  const message = textField(body, 'body', 10000);

  const { data: me } = await database
    .from('club_members')
    .select('officer_title, students (name), clubs (name)')
    .eq('club_id', clubId)
    .eq('student_id', studentId)
    .maybeSingle();
  if (!me?.officer_title) {
    throw new ServerFunctionError(403, "Only a Club's Officers can email its Members.");
  }
  const sender = (me.students as unknown as { name: string | null } | null)?.name ?? 'A Club Officer';
  const clubName = (me.clubs as unknown as { name: string } | null)?.name ?? 'Your Club';

  const { data: members, error } = await database.from('club_members').select('student_id').eq('club_id', clubId);
  if (error) throw error;
  const emails: string[] = [];
  for (const { student_id } of members ?? []) {
    if (student_id === studentId) continue;
    const { data } = await database.auth.admin.getUserById(student_id);
    if (data?.user?.email) emails.push(data.user.email);
  }
  const { real, demo } = splitRecipients(emails);

  let sent = 0;
  let unsent = 0;
  const host = Deno.env.get('SMTP_HOST');
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  if (real.length && host && user && pass) {
    const port = Number(Deno.env.get('SMTP_PORT') ?? 465);
    const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    const from = `${clubName} via CUNY Connect <${Deno.env.get('SMTP_FROM') ?? user}>`;
    // Bcc in batches, so Members never see each other's addresses.
    for (let i = 0; i < real.length; i += 50) {
      const batch = real.slice(i, i + 50);
      try {
        await transport.sendMail({ from, to: from, bcc: batch, subject: `[${clubName}] ${subject}`, text: `${message}\n\n— ${sender}, ${me.officer_title}` });
        sent += batch.length;
      } catch (sendError) {
        console.error(sendError);
        unsent += batch.length;
      }
    }
  } else {
    unsent = real.length;
  }

  const recipients = real.length + demo.length;
  const { error: logError } = await database.from('club_email_blasts').insert({
    club_id: clubId,
    sender_id: studentId,
    subject,
    body: message,
    recipient_count: recipients,
    sent_count: sent,
    demo_count: demo.length,
  });
  if (logError) throw logError;

  return { recipients, sent, demo: demo.length, unsent };
});
