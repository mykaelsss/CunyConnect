# Shared hosted Supabase

The team shares one hosted Supabase project, **CUNY Connect** (ref `tbisidhwsjaetkydeszd`), so everyone's app talks to the same database and Stream chats.
It is like pointing every laptop at one Heroku Postgres instead of each running its own.
Local Supabase in Docker still works for tests and experiments (see the README).

No keys live in this repo. Ask Umarbin for an invite to the Supabase organization, or for the values below, over the team chat.

## Run the app against the shared project

You need only `mobile/.env`, and every value in it is public (it ships inside the app):

From the repository root:

```sh
npm install && cp mobile/.env.example mobile/.env
```

Then set, in `mobile/.env`:

- `EXPO_PUBLIC_SUPABASE_URL=https://tbisidhwsjaetkydeszd.supabase.co`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase dashboard > Project Settings > API Keys > Publishable key (`sb_publishable_...`).
- `EXPO_PUBLIC_STREAM_API_KEY`: the same Stream key as before.

Start Expo with a clean cache so it picks up the new values: `npx expo start -c`.
You do not need Docker, `supabase/functions/.env` or any secret for this.

To switch back to local Supabase, put the local URL and key in `mobile/.env.local`, which Expo reads before `mobile/.env`. Delete it to go back to hosted.

## Sign in

New sign-ups do not work on the hosted project yet: on the free plan without a custom email provider, Supabase sends its default link email instead of the app's 6-digit code.
Sign in with an existing account instead, each teammate as a different Student so you can message each other:

- `test.student@stu-mail.hunter.cuny.edu` (Hunter) and `other.student@stu-mail.bmcc.cuny.edu` (BMCC), password `cuny-connect-local`.
- Any demo Student in `supabase/scripts/demo-chats/content.ts` (for example `demo.priya.natarajan@stu-mail.hunter.cuny.edu`), with the demo password Umarbin shares.

## Changing the backend (whoever has CLI access)

Run these from `supabase/` after `npx supabase login` and `npx supabase link --project-ref tbisidhwsjaetkydeszd`.
CLI 3 commands target the local stack unless told otherwise, so pass `--remote` where shown.

| Change | Command |
| --- | --- |
| New migration | `npx supabase db push --remote` |
| Server function code | `npx supabase functions deploy` |
| Server function secret | `npx supabase secrets set NAME=value` |
| Auth settings in `config.jsonc` | `npx supabase config diff`, then `npx supabase config push` |

`config push` is refused while `config.jsonc` declares email templates, because the free plan only allows template changes with a custom SMTP provider.
The first setup pushed a copy of the config with the `auth.email.template` block removed.

The Node scripts read the hosted service key from `supabase/.env.hosted` (gitignored: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_SUPABASE_URL`, `DEMO_STUDENT_PASSWORD`):

```sh
node --env-file=functions/.env --env-file=.env.hosted scripts/seed-demo-chats.ts
node --env-file=functions/.env --env-file=.env.hosted scripts/sync-section-chats.ts
```

The hosted project and everyone's local Supabase share one Stream app, and Section Chat ids are the same in both.
So run `seed-demo-chats.ts` and `sync-section-chats.ts` against hosted only, never against local Supabase.
A local run adds chats for local-only Students to the shared Stream app, which shows up as duplicate Direct Messages for the seeded Students, and a local sync removes the hosted Students from Section Chats.

## Message languages (the Translate link in chats)

A chat message shows the Translate link only when it is in a language other than the reader's.
Stream calls the `detect-message-language` server function as a webhook for each new or edited message, and the function saves the language Claude names on the message.
It needs the `STREAM_API_KEY`, `STREAM_API_SECRET` and `ANTHROPIC_API_KEY` secrets on the project it is deployed to.
Set it up once, then re-run the script any time to fill in messages that have no language:

```sh
npx supabase functions deploy detect-message-language --no-verify-jwt
DETECT_LANGUAGE_URL=https://<project-ref>.supabase.co/functions/v1/detect-message-language \
  node --env-file=functions/.env scripts/set-up-message-languages.ts
```

The Stream app is shared, so its webhook points at one hosted function for everyone; never point it at a local one.

## Import Clubs and enable recommendations

From `supabase/`, use the production project ref from the app's Supabase URL.
Apply the Club migration before loading the directory or deploying the function.

```sh
npx supabase db push --remote=tbisidhwsjaetkydeszd
python3 scripts/scrape-clubs.py > /tmp/cuny-clubs.sql
npx supabase db query --remote=tbisidhwsjaetkydeszd --file /tmp/cuny-clubs.sql
npx supabase functions deploy recommend-clubs --remote=tbisidhwsjaetkydeszd --no-verify-jwt
```

The function verifies the Student with Supabase Auth and reads `ANTHROPIC_API_KEY` from the project's function secrets.
It can share the secret used by Translate.
The SQL upserts catalog entries by Campus and name and keeps existing verified meeting times.
