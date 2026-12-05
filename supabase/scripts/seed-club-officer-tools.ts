// Gives Computer Programming Club (BMCC) a couple of Club events and Announcements for the demo, posted by Umarbin's
// demo account (its Vice President). Announcements are real messages in the Club Chat, with fixed ids, tagged in
// club_announcements. Safe to re-run, like Rails find_or_create_by: existing events and messages are left alone.
// Run scripts/seed-demo-clubs.ts and scripts/sync-club-chats.ts first.
//
// Run from supabase/:
//   node --env-file=functions/.env scripts/seed-club-officer-tools.ts                          (local stack)
//   node --env-file=functions/.env --env-file=.env.hosted scripts/seed-club-officer-tools.ts   (hosted)
import { clubChatId } from '../functions/_shared/club-chat.ts';
import { serviceDatabase, streamServerClient, supabaseCredentials } from './support/environment.ts';

const EMAIL = 'demo.umarbin.siddiki@stu-mail.bmcc.cuny.edu';

function daysFromNow(days: number, hour: number, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  // Times are New York local; the hosted database stores UTC. December is EST (UTC-5).
  date.setUTCHours(hour + 5, minute, 0, 0);
  return date.toISOString();
}

const EVENTS = [
  {
    title: 'Intro to Git & GitHub Workshop',
    description: 'Bring your laptop. We’ll set up Git, make your first repo and open a pull request together. No experience needed.',
    location: 'Fiterman Hall, room F-1001',
    address: '245 Greenwich St, New York, NY 10007',
    starts_at: daysFromNow(3, 17),
  },
  {
    title: 'Winter Hack Night',
    description: 'Build anything in 3 hours: games, bots, websites. Pizza provided. Teams of 1–4, prizes for the top 3.',
    location: 'Main Building, room N-451',
    address: '199 Chambers St, New York, NY 10007',
    starts_at: daysFromNow(8, 18),
  },
];

const ANNOUNCEMENTS = [
  {
    id: 'cpc-announcement-general-meeting',
    text: '📣 General meeting this Thursday at 2pm in N-451! We’re picking projects for the spring semester. Come with ideas.',
  },
  {
    id: 'cpc-announcement-hack-night',
    text: '📣 Winter Hack Night sign-ups are open! Check the Events list in the chat details and tap Going so we can order enough pizza.',
  },
];

const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);
const stream = streamServerClient();

const studentId = await findStudent(EMAIL);
if (!studentId) {
  console.log(`No Student ${EMAIL} here; nothing to seed.`);
  process.exit(0);
}
const { data: student } = await database
  .from('students')
  .select('name, home_campus_id')
  .eq('id', studentId)
  .single()
  .throwOnError();

const { data: membership } = await database
  .from('club_members')
  .select('club_id, clubs!inner (id, name)')
  .eq('student_id', studentId)
  .not('officer_title', 'is', null)
  .ilike('clubs.name', '%computer programming%')
  .maybeSingle()
  .throwOnError();
if (!membership) {
  console.log('The demo account is not an Officer of Computer Programming Club; run seed:demo-clubs first.');
  process.exit(0);
}
const club = membership.clubs as unknown as { id: string; name: string };

for (const event of EVENTS) {
  const { data: existing } = await database
    .from('events')
    .select('id')
    .eq('club_id', club.id)
    .eq('title', event.title)
    .maybeSingle()
    .throwOnError();
  if (existing) continue;
  await database
    .from('events')
    .insert({
      ...event,
      host_id: studentId,
      campus_id: student.home_campus_id,
      host_label: club.name,
      club_id: club.id,
    })
    .throwOnError();
}

const channel = stream.channel('messaging', clubChatId(club));
for (const announcement of ANNOUNCEMENTS) {
  let sentAt: string;
  try {
    const { message } = await stream.getMessage(announcement.id);
    sentAt = String(message.created_at);
  } catch {
    const { message } = await channel.sendMessage({ id: announcement.id, text: announcement.text, user_id: studentId });
    sentAt = String(message.created_at);
  }
  await database
    .from('club_announcements')
    .upsert(
      {
        club_id: club.id,
        message_id: announcement.id,
        text: announcement.text,
        sender_name: student.name,
        sent_at: new Date(sentAt).toISOString(),
        tagged_by: studentId,
      },
      { onConflict: 'club_id,message_id', ignoreDuplicates: true },
    )
    .throwOnError();
}

console.log(`${club.name}: ${EVENTS.length} Club events and ${ANNOUNCEMENTS.length} Announcements in place.`);

async function findStudent(email: string): Promise<string | undefined> {
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => u.email === email);
    if (user) return user.id;
    if (data.users.length < 1000) return undefined;
  }
}
