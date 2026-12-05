// Puts Umarbin's demo account into exactly the BMCC Clubs below (My Clubs, with any officer title) and stars a couple
// more (Interested). Adds Myanmar Student Association to BMCC first, since the scraped directory doesn't list it.
// Supabase only: run scripts/sync-club-chats.ts afterwards for the Club Chats. Safe to re-run, like Rails
// find_or_create_by; the demo account's other memberships are removed so My Clubs matches this list.
//
// Run from supabase/:
//   npm run seed:demo-clubs                                     (local stack)
//   node --env-file=.env.hosted scripts/seed-demo-clubs.ts      (hosted: needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
import { serviceDatabase, supabaseCredentials } from './support/environment.ts';

const EMAIL = 'demo.umarbin.siddiki@stu-mail.bmcc.cuny.edu';
// Name fragments matched case-insensitively against BMCC's listed Clubs; the first match of each is used.
const JOINED: { fragment: string; officerTitle?: string }[] = [
  { fragment: 'computer programming', officerTitle: 'Vice President' },
  { fragment: 'coalition' },
  { fragment: 'myanmar' },
];
const ADDED_CLUB = {
  name: 'Myanmar Student Association',
  description: 'Celebrate Myanmar culture, food and language, and meet other Burmese and Myanmar students at BMCC.',
  categories: ['Diversity/Multicultural Clubs'],
  directory_url: 'https://www.bmcc.cuny.edu/student-affairs/student-activities/clubs/',
  directory_status: 'listed',
};
const STARRED = ['entrepreneur', 'math'];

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

const { error: addError } = await database
  .from('clubs')
  .upsert({ ...ADDED_CLUB, campus_id: student.home_campus_id }, { onConflict: 'campus_id,name', ignoreDuplicates: true });
if (addError) throw addError;

const { data: clubs, error: clubError } = await database
  .from('clubs')
  .select('id, name')
  .eq('campus_id', student.home_campus_id)
  .eq('directory_status', 'listed')
  .order('name');
if (clubError) throw clubError;
const listed = clubs ?? [];

const used = new Set<string>();
function pick(fragments: string[]): { id: string; name: string }[] {
  return fragments.flatMap((fragment) => {
    const club = listed.find((row) => !used.has(row.id) && row.name.toLowerCase().includes(fragment));
    if (!club) return [];
    used.add(club.id);
    return [club];
  });
}
const joined = JOINED.flatMap(({ fragment, officerTitle }) =>
  pick([fragment]).map((club) => ({ ...club, officerTitle: officerTitle ?? null })),
);
const starred = pick(STARRED);

// Upsert (not ignore) so a changed officer title is written; then drop memberships not in the list.
const { error: memberError } = await database
  .from('club_members')
  .upsert(joined.map((club) => ({ club_id: club.id, student_id: studentId, officer_title: club.officerTitle })));
if (memberError) throw memberError;
const others = database.from('club_members').delete().eq('student_id', studentId);
const { error: dropError } = joined.length
  ? await others.not('club_id', 'in', `(${joined.map((club) => club.id).join(',')})`)
  : await others;
if (dropError) throw dropError;

const { error: starError } = await database
  .from('club_interests')
  .upsert(starred.map((club) => ({ club_id: club.id, student_id: studentId })), { ignoreDuplicates: true });
if (starError) throw starError;
console.log(`Joined: ${joined.map((c) => (c.officerTitle ? `${c.name} (${c.officerTitle})` : c.name)).join('; ')}`);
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
