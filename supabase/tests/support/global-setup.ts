import type { TestProject } from 'vitest/node';

import { runSupabaseCli } from '../../scripts/support/supabase-cli.ts';
import type { LocalSupabase } from './local-supabase';

/**
 * Reads the URL and keys of the local Supabase stack once per test run,
 * so every test talks to the same instance the app uses in development.
 */
export default function setup(project: TestProject) {
  let status: Record<string, string>;
  try {
    status = JSON.parse(
      runSupabaseCli(['status', '--output', 'json'], { stdio: ['ignore', 'pipe', 'pipe'] }),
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
    mailpitUrl: required(status, 'MAILPIT_URL'),
    serviceRoleKey: required(status, 'SERVICE_ROLE_KEY'),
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
