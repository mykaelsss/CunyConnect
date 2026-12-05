// Puts Umarbin's demo account into a few BMCC Clubs (My Clubs) and stars a couple more (Interested).
// Supabase only, never Stream, and safe to re-run: like Rails find_or_create_by, existing rows are left alone.
//
// Run from supabase/:
//   npm run seed:demo-clubs                                     (local stack)
//   node --env-file=.env.hosted scripts/seed-demo-clubs.ts      (hosted: needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
import { serviceDatabase, supabaseCredentials } from './support/environment.ts';

const EMAIL = 'demo.umarbin.siddiki@stu.bmcc.cuny.edu';
// Name fragments matched case-insensitively against BMCC's listed Clubs; the first match of each is used.
const JOINED = ['computer science', 'coding', 'robotics', 'muslim', 'chess'];
const STARRED = ['entrepreneur', 'photography', 'math', 'film'];

const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);

const studentId = await findStudent(EMAIL);
if (!studentId) {
  console.log(`No Student ${EMAIL} here; nothing to seed.`);
  process.exit(0);
}
const { data: student, error: studentError } = await database
  .from('students')
  .select('home_campus_id')
  .eq('id', studentId)
  .single();
if (studentError) throw studentError;

const { data: clubs, error: clubError } = await database
  .from('clubs')
  .select('id, name')
  .eq('campus_id', student.home_campus_id)
  .eq('directory_status', 'listed')
  .order('name');
if (clubError) throw clubError;

const used = new Set<string>();
function pick(fragments: string[]): { id: string; name: string }[] {
  return fragments.flatMap((fragment) => {
    const club = clubs.find((row) => !used.has(row.id) && row.name.toLowerCase().includes(fragment));
    if (!club) return [];
    used.add(club.id);
    return [club];
  });
}
let joined = pick(JOINED);
if (joined.length < 3) joined = joined.concat(clubs.filter((c) => !used.has(c.id)).slice(0, 3 - joined.length));
joined.forEach((c) => used.add(c.id));
let starred = pick(STARRED);
if (starred.length < 2) starred = starred.concat(clubs.filter((c) => !used.has(c.id)).slice(0, 2 - starred.length));

for (const [table, rows] of [
  ['club_members', joined],
  ['club_interests', starred],
] as const) {
  const { error } = await database
    .from(table)
    .upsert(rows.map((club) => ({ club_id: club.id, student_id: studentId })), { ignoreDuplicates: true });
  if (error) throw error;
}
console.log(`Joined: ${joined.map((c) => c.name).join('; ')}`);
console.log(`Starred: ${starred.map((c) => c.name).join('; ')}`);

async function findStudent(email: string): Promise<string | undefined> {
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => u.email === email);
    if (user) return user.id;
    if (data.users.length < 1000) return undefined;
  }
}
