# CUNY Connect

A social platform for CUNY students, scoped to each campus, where students find and talk with the people in their classes.

## What it does

Every student signs up with a verified CUNY email and picks one Home Campus.
From there they can:

- **Find their Classmates** by joining the Sections they are enrolled in for the current Term.
- **Talk in Section Chats**, group conversations whose members are exactly the Students enrolled in that Section.
- **Send Direct Messages** to other Students.
- **Post to the Campus Feed**, where other Students on the same campus can like and comment.
- **Discover Clubs** on their campus and the meetings and events they hold.
- **Share Class Resources** such as notes, syllabi, links to free open textbooks, and used-book listings.

Students can also describe their Student Type (freshman, transfer, international, returning adult or student parent) so they can find others in the same situation.

## Stack

- **Mobile app:** [Expo](https://expo.dev) (React Native, TypeScript, Expo Router), in [`mobile/`](mobile/).
- **Shared code:** types, Supabase queries, Stream helpers and platform-neutral React hooks, in [`shared/`](shared/), so every app talks to the backend the same way.
- **Backend:** [Supabase](https://supabase.com) for Students, Campuses, Courses, Sections, Posts and everything else outside of chat, in [`supabase/`](supabase/) (migrations, seed data, server functions and tests).
- **Chat:** [Stream Chat](https://getstream.io/chat/) for Section Chats and Direct Messages.

The repository is an npm workspaces monorepo with one lockfile: `shared/`, `mobile/` and `supabase/` are workspaces, and one `npm install` at the root installs them all.
Each function in `shared/` takes the Supabase client to use as its first argument.
The mobile app passes its single signed-in client.
Code that needs React Native or Expo stays in the app.

Supabase is the source of truth for Section enrollment.
Server-side functions mirror enrollment into Stream channel membership and mint Stream user tokens, so the Stream secret never ships in the app.
See [ADR 0001](docs/adr/0001-chat-on-stream-membership-in-supabase.md) for the reasoning.

## Status

Early development.
A Student picks their Home Campus, signs up with a 6-digit code emailed to their CUNY address, creates a password, and sets up a profile they can edit later from the Profile tab.
After that they sign in with their email and password, or have a code emailed to them instead.
A forgotten password is reset with an emailed code.
In My Sections they find their Home Campus's Courses by subject and number, add the Sections they are enrolled in for Fall 2026 or Spring 2027, and see their Classmates in each.
Students can post photos and text, like Posts, and comment in their Home Campus Feed.
The Chats tab is still a placeholder.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) (LTS) and npm.
- [Docker](https://www.docker.com/products/docker-desktop/), running, for local Supabase.
- The iOS simulator (Xcode) or the [Expo Go](https://expo.dev/go) app on a phone.

The Supabase CLI is a dev dependency of `supabase/`, so there is nothing else to install globally.

### One-time setup

From the repository root:

```sh
npm install
npm run db:start
cp mobile/.env.example mobile/.env
```

`npm run db:start` starts local Supabase in Docker, applies the migrations and loads `supabase/seed.sql`.
Copy the publishable key from its output (or from `npx supabase status` in `supabase/`) into `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `mobile/.env`.
Leave `EXPO_PUBLIC_SUPABASE_URL` as `127.0.0.1`, even on a real phone.
In development the app swaps it for the address of the computer running the dev server, since `127.0.0.1` on a phone is the phone itself.
The phone needs to be on the same network as your computer, and tunnel mode (`npx expo start --tunnel`) does not reach local Supabase.

Server function secrets (the Stream API secret, and later the Claude API key) go in `supabase/functions/.env`, copied from `supabase/functions/.env.example`.
Every `.env` file is gitignored; only the `.env.example` files are committed.

### Run the app

```sh
npm run mobile
```

Press `i` to open the iOS simulator, or scan the QR code with Expo Go on a phone.
Local Supabase must be running (`npm run db:start`).

Local Supabase sends no real email.
Sign-up, sign-in and password reset codes land in Mailpit at http://127.0.0.1:54324, for any address ending in `cuny.edu`.
The seeded Students are `test.student@stu-mail.hunter.cuny.edu` and `other.student@stu-mail.bmcc.cuny.edu`, and both have the password `cuny-connect-local`.
To skip signing in, tap "Sign in as the test Student (dev only)" on the first screen.
It only appears in development builds that use local Supabase.

### Hosted Supabase

The team shares one hosted project. To run the app against it, or to deploy to it, follow [docs/hosted-supabase.md](docs/hosted-supabase.md).

Signing up and signing in depend on Auth settings that `supabase/config.jsonc` applies locally but a hosted project needs set by hand in the Supabase dashboard:

- **Authentication > Hooks:** add a Before User Created hook that calls the Postgres function `public.check_new_student_sign_up`.
  It rejects emails outside `cuny.edu` and sign-ups without a valid Home Campus.
- **Authentication > Sign In / Providers > Email:** turn on Confirm email, so a new Student only exists once they enter their code.
  Set the minimum password length to 8.
- **Authentication > Emails:** set both the Confirm signup and Magic Link templates to the contents of `supabase/templates/sign-in-code.html`, with the subject `{{ .Token }} is your CUNY Connect code`.
  Set the Reset Password template to the contents of `supabase/templates/password-reset-code.html`, with the subject `{{ .Token }} is your CUNY Connect password reset code`.
  The default templates send a link, and the app only accepts the 6-digit code.

The migrations need no dashboard step.
They include the trigger that records when a Student has chosen a password, which is how the app knows to ask a new Student to create one.

### Run the tests

```sh
npm test
```

This starts local Supabase if needed, applies any new migrations, and runs the tests in `supabase/tests/`.
Each test signs in as a Student from `seed.sql`, or signs up a new one with an emailed code, and calls the backend the same way the app does.

### Other commands

| Where       | Command             | What it does                                                         |
| ----------- | ------------------- | -------------------------------------------------------------------- |
| root        | `npm run typecheck` | Typechecks every workspace.                                          |
| root        | `npm run lint`      | Lints every workspace that has a linter.                             |
| `supabase/` | `npm run db:reset`  | Rebuilds the local database from the migrations and `seed.sql`.     |
| `supabase/` | `npm run db:stop`   | Stops local Supabase.                                                |
| `supabase/` | `npm run gen:types` | Regenerates `shared/src/database.types.ts` from the local schema. |
| `supabase/` | `npm run seed:scrape` | Re-scrapes Courses and Sections from CUNY Global Class Search into `supabase/seeds/global-search.sql`. |
| `supabase/` | `npm run typecheck` | Typechecks the tests.                                                |
| `shared/`   | `npm run typecheck` | Typechecks the shared code.                                          |
| `mobile/`   | `npm run typecheck` | Typechecks the app.                                                  |
| `mobile/`   | `npm run lint`      | Lints the app.                                                       |

### Course and Section data

Real Courses and Sections for Hunter and BMCC, for Fall 2026 and Spring 2027, come from the public [CUNY Global Class Search](https://globalsearch.cuny.edu/CFGlobalSearchTool/search.jsp).
They live in `supabase/seeds/global-search.sql`, which `npm run db:reset` loads after `supabase/seed.sql`, so there is nothing to do by hand.

To refresh them, for example when Global Search publishes changes:

```sh
cd supabase && npm run seed:scrape && npm run db:reset
```

The scraper is `supabase/scripts/scrape-global-search.ts` and needs Node.js 22.18 or later, which runs TypeScript directly.
It takes about a minute, pausing between requests to be gentle with CUNY's servers.
The Campuses, Terms and subjects it scrapes, and how many Courses per subject it keeps, are constants at the top of the file.
Global Search refuses subjects with too many Sections in one search (Biology, for example); the scraper stops with an error naming the subject, so pick another.
A scrape can change the seeded Sections, so check `npm test` afterwards: one test names a specific Section from Global Search.

### Club data and recommendations

The Club scraper reads the public [BMCC](https://www.bmcc.cuny.edu/student-affairs/student-activities/clubs/) and [Hunter](https://www.hunter.cuny.edu/students/campus-life/student-clubs/) directories with Python 3.10+ and writes an idempotent SQL import.
It retains Hunter's inactive listings for the catalog and excludes them from recommendations.
Descriptions and meeting formats can be missing, and only verified weekly meetings belong in `club_meetings`.
The import includes the weekly times published for BMCC's Math Club and Computer Programming Club. [BMCC Mathematics](https://www.bmcc.cuny.edu/academics/departments/math/math-stem-student-activities/) · [BMCC Computer Information Systems](https://www.bmcc.cuny.edu/academics/departments/cis/computer-network-technology/)
The recommendation screen flags unpublished meeting times for the Student to confirm.

From `supabase/`, against the local stack:

```sh
npx supabase migration up
python3 scripts/scrape-clubs.py > /tmp/cuny-clubs.sql
npx supabase db query --file /tmp/cuny-clubs.sql
```

Set `ANTHROPIC_API_KEY` in `supabase/functions/.env` for the Clubs tab.
If the local gateway returns `Function not found`, run `npx supabase functions serve` from `supabase/` and leave it running while you test.
Open Clubs, answer all five questions in any language, and tap a result for its details.
For the shared project, use the [hosted instructions](docs/hosted-supabase.md#import-clubs-and-enable-recommendations).

### Server functions

Server functions live in `supabase/functions/`, one folder per function, and run on Supabase's Deno edge runtime.
Local Supabase serves them as soon as it starts, at `http://127.0.0.1:54321/functions/v1/<name>`; the app calls them with `supabase.functions.invoke`.
Edits to a function take effect on the next request, but a new function folder only appears after `npm run db:stop && npm run db:start`.

| Function         | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `add-section`    | Enrolls the calling Student in a Section on their Home Campus.       |
| `remove-section` | Retired: always refuses, since Sections can never be removed.          |
| `get-chat-token` | Saves the calling Student's profile on Stream and returns their Stream token. |
| `start-direct-message` | Opens (creating if needed) the Direct Message with another Student on the same Home Campus. |
| `import-schedule` | Reads a photo of the calling Student's Schedule with Claude and proposes the Sections it shows. Adds nothing: the app adds each confirmed Section through `add-section`. |

`import-schedule` keeps its matching rules in `handler.ts` too, with Claude behind a swappable image reader, so `supabase/tests/schedule-import.test.ts` runs them against local Supabase with a fake reader and never calls Claude.
The chat functions' logic lives in a `handler.ts` beside each `index.ts`, with Stream behind the adapter in `functions/_shared/chat.ts`, so `supabase/tests/direct-messages.test.ts` tests it with the in-memory fake instead of a real Stream account.
Set `APP_SUPABASE_URL` in `supabase/functions/.env` (see `.env.example`) so profile photos show up on chat avatars locally.

Section enrollment only changes through these functions, so Section Chat membership on Stream can follow it (see [ADR 0001](docs/adr/0001-chat-on-stream-membership-in-supabase.md)).

### Demo data

To open the demo on a busy app instead of empty screens, run this from `supabase/` after `npm run db:start` (it is safe to re-run):

```sh
npm run seed:demo
```

It creates 30 fictional Students across Hunter and BMCC (names, majors, Student Types, profile photos from randomuser.me), enrolls them in Fall 2026 and Spring 2027 Sections, fills those Section Chats and a few Direct Messages with messages, and puts about 20 Posts with comments and likes on the two Campus Feeds.
`npm run seed:demo-chats` still works and runs the same thing.

**Presenter sign-in.** Every demo Student signs in with a password, so no code is emailed:

| Who | Email | Shows |
| --- | --- | --- |
| Camila Reyes, the demo Transfer Student (BMCC → Hunter) | `demo.camila.reyes@stu-mail.hunter.cuny.edu` | Spring 2027 Hunter Sections with Classmates, their Section Chats, a Direct Message with Marcus, the Hunter Feed |
| Test Student (Hunter) | `test.student@stu-mail.hunter.cuny.edu` | Fall 2026 Section Chats, Direct Messages, the Hunter Feed |
| Other Student (BMCC) | `other.student@stu-mail.bmcc.cuny.edu` | The BMCC side |

The password is `cuny-connect-local`. Against hosted Supabase, also set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and a `DEMO_STUDENT_PASSWORD` of your own, and that is the password instead.
The content is in `supabase/scripts/demo-chats/content.ts` (Students, Sections, messages) and `feed.ts` (Posts).

## Run the web app locally

From the repository root, run `npm ci`.
Copy `webapp/.env.example` to `webapp/.env.local`.
Use the values of `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `EXPO_PUBLIC_STREAM_API_KEY` from `mobile/.env` for their corresponding `NEXT_PUBLIC_` variables.
The local web app uses the same production data and chat service as mobile.
Run `npm run web` and open the local URL printed by Next.js.
To check a production build, run `npm run build --workspace webapp`.

## Vercel setup

Import the repository into Vercel, choose the Next.js preset, and set the root directory to `webapp`.
Enable access to source files outside the root directory so the build can compile `shared/`.
Set the three public variables listed in `webapp/.env.example` in Vercel for each deployment environment.
Use the hosted Supabase URL and publishable key for production and the public Stream key that matches the backend's chat configuration.
Keep Stream and Anthropic secrets in Supabase function secrets.
Redeploy after changing public variables so Next.js builds them into the browser bundle.

## Project docs

| Path                             | What it holds                                                          |
| -------------------------------- | ---------------------------------------------------------------------- |
| [`GLOSSARY.md`](GLOSSARY.md)     | The shared vocabulary for the domain (Campus, Section, Classmate, ...). |
| [`docs/adr/`](docs/adr/)         | Architecture decision records.                                         |
| [`docs/agents/`](docs/agents/)   | Conventions for AI coding agents working in this repo.                 |
| [`AGENTS.md`](AGENTS.md)         | Entry point for agent instructions.                                    |

Please use the terms defined in `GLOSSARY.md` in code, issues and PRs, and avoid the synonyms it lists.
For example, say "Section" rather than "class", and "Student" rather than "user".

## Contributing

Work is tracked in [GitHub Issues](https://github.com/mykaelsss/CunyConnect/issues).
New issues are labelled `needs-triage` until a maintainer reviews them.

## License

[MIT](LICENSE)
