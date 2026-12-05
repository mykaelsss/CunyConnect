// Fills two Club Chats for the demo (scripts/demo-clubs/community.ts): Computer Programming Club with 60 Members and
// Myanmar Student Association with 30, each with its President, Vice President, Secretary and Treasurer, its logo as
// the chat's picture, and a busy conversation with some messages tagged as Announcements. Safe to re-run, like a Rails
// db:seed built on find_or_create_by: existing Students, messages and Announcements are left alone. It never removes
// anyone from a Club. Run seed-demo-clubs.ts (and seed-my-sections.ts, for the extra Students) first.
//
// Run from supabase/ against the local stack:  node --env-file=functions/.env scripts/seed-club-communities.ts
// Against hosted:  node --env-file=functions/.env --env-file=.env.hosted scripts/seed-club-communities.ts
import { readFile } from 'node:fs/promises';

import { chatUserFor } from '../functions/_shared/chat-students.ts';
import { clubChatId, joinClubChat } from '../functions/_shared/club-chat.ts';
import {
  MYANMAR,
  MYANMAR_ANNOUNCEMENTS,
  MYANMAR_MESSAGES,
  PROGRAMMING,
  PROGRAMMING_ANNOUNCEMENTS,
  PROGRAMMING_MESSAGES,
  type NewStudent,
} from './demo-clubs/community.ts';
import { nodeChatAdapter, serviceDatabase, streamServerClient, supabaseCredentials } from './support/environment.ts';

const stream = streamServerClient();
const chat = nodeChatAdapter(stream);
const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);
const storageUrl = process.env.APP_SUPABASE_URL ?? url;
const password = process.env.DEMO_STUDENT_PASSWORD ?? 'cuny-connect-local';

const { data: campus, error: campusError } = await database.from('campuses').select('id').eq('short_code', 'BMCC').single();
if (campusError) throw campusError;

const idsByEmail = await authIdsByEmail();

const clubs = [
  { ...PROGRAMMING, slug: 'cpc', messages: PROGRAMMING_MESSAGES, announcements: PROGRAMMING_ANNOUNCEMENTS },
  { ...MYANMAR, slug: 'msa', messages: MYANMAR_MESSAGES, announcements: MYANMAR_ANNOUNCEMENTS },
];

for (const club of clubs) {
  // 1. The fictional Students this Club needs, created once (a confirmed account creates the Student row).
  for (const extra of club.newStudents) await findOrCreateStudent(extra);
  // Officers with a real photo get it every run (a new file name, so phones don't show a cached portrait).
  for (const extra of club.newStudents) if (extra.photoFile) await setPhotoFile(idsByEmail.get(extra.email)!, extra.photoFile);

  const { data: row, error } = await database
    .from('clubs')
    .select('id, name')
    .eq('campus_id', campus!.id)
    .ilike('name', `%${club.nameFragment}%`)
    .order('name')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!row) {
    console.log(`No BMCC Club matching "${club.nameFragment}"; run seed-demo-clubs.ts first.`);
    continue;
  }

  // 2. Members and Officers. Officers' titles are always written; other Members keep any title they already have.
  const officerIds = new Map(club.officers.map((o) => [idOf(o.email), o.title]));
  const memberIds = [...new Set(club.members.map(idOf))].filter((id) => id && !officerIds.has(id)) as string[];
  const { error: officerError } = await database
    .from('club_members')
    .upsert([...officerIds].map(([student_id, officer_title]) => ({ club_id: row.id, student_id, officer_title })));
  if (officerError) throw officerError;
  const { error: memberError } = await database
    .from('club_members')
    .upsert(memberIds.map((student_id) => ({ club_id: row.id, student_id })), { ignoreDuplicates: true });
  if (memberError) throw memberError;

  // 3. The Club Chat on Stream: everyone in it, then the logo as its picture.
  const allIds = [...officerIds.keys(), ...memberIds] as string[];
  const { data: students, error: studentError } = await database
    .from('students')
    .select('id, home_campus_id, name, photo_path')
    .in('id', allIds);
  if (studentError) throw studentError;
  for (const s of students ?? []) {
    await joinClubChat(chat, row, chatUserFor({ id: s.id, homeCampusId: s.home_campus_id, name: s.name, photoPath: s.photo_path }, storageUrl));
  }
  const channel = stream.channel('messaging', clubChatId(row));
  const logoPath = `club-logos/${club.logo}`;
  const upload = await database.storage
    .from('event-posters')
    .upload(logoPath, await readFile(new URL(`./demo-clubs/logos/${club.logo}`, import.meta.url)), {
      contentType: 'image/jpeg',
      upsert: true,
    });
  if (upload.error) throw upload.error;
  // The public URL as phones reach it: the hosted URL when running against hosted.
  const image = `${process.env.SUPABASE_URL ? url : storageUrl}/storage/v1/object/public/event-posters/${logoPath}`;
  await channel.updatePartial({ set: { image } });

  // 4. The conversation, in order, with fixed ids so a re-run sends only what is missing.
  const existing = await existingMessageIds(channel, club.slug);
  const sentAt = new Map<number, string>();
  for (const [index, [email, text]] of club.messages.entries()) {
    const id = `seed-${club.slug}-${String(index).padStart(3, '0')}`;
    const userId = idOf(email);
    if (!userId) continue;
    if (existing.has(id)) {
      sentAt.set(index, existing.get(id)!);
      continue;
    }
    const { message } = await channel.sendMessage({ id, text, user_id: userId });
    sentAt.set(index, String(message.created_at));
  }

  // 5. Announcements: the Officers' tagged messages.
  const names = new Map((students ?? []).map((s) => [s.id, s.name]));
  const announcements = club.announcements.flatMap((index) => {
    const [email, text] = club.messages[index];
    const userId = idOf(email);
    if (!userId || !sentAt.has(index)) return [];
    return [
      {
        club_id: row.id,
        message_id: `seed-${club.slug}-${String(index).padStart(3, '0')}`,
        text,
        sender_name: names.get(userId) ?? null,
        sent_at: new Date(sentAt.get(index)!).toISOString(),
        tagged_by: [...officerIds.keys()][0] ?? userId,
      },
    ];
  });
  const { error: announcementError } = await database
    .from('club_announcements')
    .upsert(announcements, { onConflict: 'club_id,message_id', ignoreDuplicates: true });
  if (announcementError) throw announcementError;

  const { count } = await database.from('club_members').select('*', { count: 'exact', head: true }).eq('club_id', row.id);
  console.log(`${row.name}: ${count} Members, ${officerIds.size} Officers, ${club.messages.length} messages, ${announcements.length} Announcements.`);
}

function idOf(email: string): string | undefined {
  const id = idsByEmail.get(email);
  if (!id) console.warn(`No account for ${email}; skipped.`);
  return id;
}

async function findOrCreateStudent(extra: NewStudent) {
  if (idsByEmail.has(extra.email)) return;
  const { data, error } = await database.auth.admin.createUser({
    email: extra.email,
    password,
    email_confirm: true, // pre-verified, so no code is ever emailed
    user_metadata: { home_campus_id: campus!.id },
    app_metadata: { has_password: true },
  });
  if (error) throw error;
  idsByEmail.set(extra.email, data.user.id);
  const { error: updateError } = await database
    .from('students')
    .update({ name: extra.name, major: extra.major, class_year: extra.classYear })
    .eq('id', data.user.id);
  if (updateError) throw updateError;
  await addProfilePhoto(data.user.id, extra.photo);
  console.log(`Created ${extra.name} (${extra.email})`);
}

async function setPhotoFile(id: string, file: string) {
  const path = `${id}/officer-${file}`;
  const upload = await database.storage
    .from('profile-photos')
    .upload(path, await readFile(new URL(`./demo-clubs/officer-photos/${file}`, import.meta.url)), {
      contentType: 'image/jpeg',
      upsert: true,
    });
  if (upload.error) throw upload.error;
  const { error } = await database.from('students').update({ photo_path: path }).eq('id', id);
  if (error) throw error;
}

/** The ids (and send times) of this seed's messages already in the chat. */
async function existingMessageIds(channel: ReturnType<typeof stream.channel>, slug: string) {
  const found = new Map<string, string>();
  const state = await channel.query({ messages: { limit: 300 } });
  for (const message of state.messages ?? []) {
    if (message.id.startsWith(`seed-${slug}-`)) found.set(message.id, String(message.created_at));
  }
  return found;
}

/** Uploads a randomuser.me portrait as the Student's profile photo, as the other seeds do. A failure only warns. */
async function addProfilePhoto(id: string, photo: string): Promise<void> {
  try {
    const response = await fetch(`https://randomuser.me/api/portraits/${photo}.jpg`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const path = `${id}/demo.jpg`;
    const upload = await database.storage
      .from('profile-photos')
      .upload(path, await response.arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
    if (upload.error) throw upload.error;
    const { error } = await database.from('students').update({ photo_path: path }).eq('id', id);
    if (error) throw error;
  } catch (error) {
    console.warn(`No profile photo for ${id}: ${error}`);
  }
}

async function authIdsByEmail(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    data.users.forEach((user) => user.email && ids.set(user.email, user.id));
    if (data.users.length < 1000) return ids;
  }
}
