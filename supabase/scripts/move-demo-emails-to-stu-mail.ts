// One-off: moves every demo and test Student's email to CUNY's student mail domain, keeping the same account.
//   demo.umarbin.siddiki@stu.bmcc.cuny.edu  ->  demo.umarbin.siddiki@stu-mail.bmcc.cuny.edu
//   demo.priya.natarajan@hunter.cuny.edu    ->  demo.priya.natarajan@stu-mail.hunter.cuny.edu
// Only the address changes: the user id (which Students, Sections, Clubs, Events and Stream all key on), the password
// and the app_metadata stay, like `user.update_column(:email, ...)` in Rails. Real Students are never touched.
//
// Run from supabase/ (dry run by default; prints every change and writes nothing):
//   node --env-file=.env.hosted scripts/move-demo-emails-to-stu-mail.ts
//   node --env-file=.env.hosted scripts/move-demo-emails-to-stu-mail.ts --apply                  (all of them)
//   node --env-file=.env.hosted scripts/move-demo-emails-to-stu-mail.ts --apply --only <email>   (one, as a canary)
//   add --revert to move them back
import { serviceDatabase, supabaseCredentials } from './support/environment.ts';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const revert = args.includes('--revert');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1]?.toLowerCase() : undefined;

const FORWARD: Record<string, string> = { 'stu.bmcc.cuny.edu': 'stu-mail.bmcc.cuny.edu', 'hunter.cuny.edu': 'stu-mail.hunter.cuny.edu' };
const domains = revert ? Object.fromEntries(Object.entries(FORWARD).map(([a, b]) => [b, a])) : FORWARD;

const isDemoLocal = (local: string) => local.startsWith('demo.') || local === 'test.student' || local === 'other.student';

const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);

type User = { id: string; email?: string; email_confirmed_at?: string; app_metadata: Record<string, unknown> };
async function allUsers(): Promise<User[]> {
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...(data.users as User[]));
    if (data.users.length < 1000) return users;
  }
}

const users = await allUsers();
const taken = new Set(users.map((u) => u.email?.toLowerCase()));
const moves = users.flatMap((user) => {
  const email = user.email?.toLowerCase() ?? '';
  const [local, domain] = email.split('@');
  const to = domains[domain];
  if (!to || !isDemoLocal(local) || (only && email !== only)) return [];
  return [{ user, from: email, to: `${local}@${to}` }];
});

const clashes = moves.filter((m) => taken.has(m.to));
if (clashes.length) {
  console.error('Stopping: these new addresses already belong to an account:', clashes.map((m) => m.to));
  process.exit(1);
}

for (const m of moves) console.log(`${m.user.id}  ${m.from}  ->  ${m.to}`);
console.log(`\n${moves.length} of ${users.length} accounts ${apply ? 'to move' : 'would move (dry run, nothing written)'}.`);
if (!apply) process.exit(0);

let failed = 0;
for (const { user, from, to } of moves) {
  const { data, error } = await database.auth.admin.updateUserById(user.id, { email: to, email_confirm: true });
  const after = data?.user as User | undefined;
  const ok =
    !error &&
    after?.id === user.id &&
    after.email === to &&
    !!after.email_confirmed_at &&
    after.app_metadata?.has_password === user.app_metadata?.has_password;
  if (!ok) {
    failed++;
    console.error(`FAILED ${from}: ${error?.message ?? 'account changed in an unexpected way'}`);
  }
}

// Every moved account must still be a Student (the row the whole app hangs off).
const { data: students, error } = await database.from('students').select('id').in('id', moves.map((m) => m.user.id));
if (error) throw error;
const missing = moves.length - (students?.length ?? 0);
console.log(`Moved ${moves.length - failed}, failed ${failed}; Students missing afterwards: ${missing}.`);
process.exit(failed || missing ? 1 : 0);
