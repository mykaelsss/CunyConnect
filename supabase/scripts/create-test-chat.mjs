// Creates one sample chat containing both seeded Students, so the Chats tab has something to show.
// Safe to re-run (like a rails db:seed task that uses find_or_create_by).
// Run from supabase/:  node --env-file=functions/.env scripts/create-test-chat.mjs
import { StreamChat } from 'stream-chat';

const client = StreamChat.getInstance(process.env.STREAM_API_KEY, process.env.STREAM_API_SECRET);

// Same ids as supabase/seed.sql, so Stream user id === Supabase user id.
const students = [
  { id: 'a0000000-0000-4000-8000-000000000001', name: 'Test Student' },
  { id: 'a0000000-0000-4000-8000-000000000002', name: 'Other Student' },
];
const memberIds = students.map((student) => student.id);

await client.upsertUsers(students);

const channel = client.channel('messaging', 'test-chat', {
  name: 'Test chat',
  members: memberIds,
  created_by_id: memberIds[0],
});
await channel.create(); // creates it, or loads it if it already exists
await channel.addMembers(memberIds); // no-op if they are already in
await channel.sendMessage({ text: 'Hello from the test script 👋', user_id: memberIds[0] });

console.log(`Ready: ${channel.cid} with ${students.map((s) => s.name).join(' and ')}`);
