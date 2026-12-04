import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import type { TestProject } from 'vitest/node';

import type { LocalSupabase } from './local-supabase';

const supabaseCli = fileURLToPath(new URL('../../node_modules/.bin/supabase', import.meta.url));

/**
 * Reads the URL and keys of the local Supabase stack once per test run,
 * so every test talks to the same instance the app uses in development.
 */
export default function setup(project: TestProject) {
  let status: Record<string, string>;
  try {
    status = JSON.parse(
      execFileSync(supabaseCli, ['status', '--output', 'json'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
  } catch (error) {
    throw new Error(
      'Local Supabase is not running. Start it with `npm run db:start` in supabase/.',
      { cause: error },
    );
  }

  const local: LocalSupabase = {
    url: required(status, 'API_URL'),
    publishableKey: required(status, 'PUBLISHABLE_KEY'),
    serviceRoleKey: required(status, 'SERVICE_ROLE_KEY'),
    mailpitUrl: required(status, 'MAILPIT_URL'),
  };
  project.provide('localSupabase', local);
}

function required(status: Record<string, string>, key: string): string {
  const value = status[key];
  if (!value) {
    throw new Error(`\`supabase status\` did not report ${key}.`);
  }
  return value;
}
