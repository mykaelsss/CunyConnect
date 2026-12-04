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
- **Backend:** [Supabase](https://supabase.com) for Students, Campuses, Courses, Sections, Posts and everything else outside of chat, in [`supabase/`](supabase/) (migrations, seed data, server functions and tests).
- **Chat:** [Stream Chat](https://getstream.io/chat/) for Section Chats and Direct Messages.

Supabase is the source of truth for Section enrollment.
Server-side functions mirror enrollment into Stream channel membership and mint Stream user tokens, so the Stream secret never ships in the app.
See [ADR 0001](docs/adr/0001-chat-on-stream-membership-in-supabase.md) for the reasoning.

## Status

Early development.
The app opens to a Campus picker backed by local Supabase, with placeholder tabs for Campus Feed, Chats, My Sections and Profile.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) (LTS) and npm.
- [Docker](https://www.docker.com/products/docker-desktop/), running, for local Supabase.
- The iOS simulator (Xcode) or the [Expo Go](https://expo.dev/go) app on a phone.

The Supabase CLI is a dev dependency of `supabase/`, so there is nothing else to install globally.

### One-time setup

```sh
cd supabase && npm install && npm run db:start
cd ../mobile && npm install && cp .env.example .env
```

`npm run db:start` starts local Supabase in Docker, applies the migrations and loads `supabase/seed.sql`.
Copy the publishable key from its output (or from `npx supabase status` in `supabase/`) into `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `mobile/.env`.
On a real phone, also change `EXPO_PUBLIC_SUPABASE_URL` to your computer's LAN IP address, since `127.0.0.1` would point at the phone itself.

Server function secrets (the Stream API secret, and later the Claude API key) go in `supabase/functions/.env`, copied from `supabase/functions/.env.example`.
Every `.env` file is gitignored; only the `.env.example` files are committed.

### Run the app

```sh
cd mobile && npm start
```

Press `i` to open the iOS simulator, or scan the QR code with Expo Go on a phone.
Local Supabase must be running (`npm run db:start` in `supabase/`).

### Run the tests

```sh
cd supabase && npm test
```

This starts local Supabase if needed, applies any new migrations, and runs the tests in `supabase/tests/`.
Each test signs in as a Student from `seed.sql` and calls the backend the same way the app does.

### Other commands

| Where       | Command             | What it does                                                         |
| ----------- | ------------------- | -------------------------------------------------------------------- |
| `supabase/` | `npm run db:reset`  | Rebuilds the local database from the migrations and `seed.sql`.     |
| `supabase/` | `npm run db:stop`   | Stops local Supabase.                                                |
| `supabase/` | `npm run gen:types` | Regenerates `mobile/src/lib/database.types.ts` from the local schema. |
| `supabase/` | `npm run seed:scrape` | Re-scrapes Courses and Sections from CUNY Global Class Search into `supabase/seeds/global-search.sql`. |
| `supabase/` | `npm run typecheck` | Typechecks the tests.                                                |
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
