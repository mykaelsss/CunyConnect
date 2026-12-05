// The Supabase CLI from this workspace's dev dependency, wherever npm installed it.
// npm workspaces hoist it to the repository root, so supabase/node_modules/.bin may not have it.
import { execFileSync, type ExecFileSyncOptionsWithStringEncoding } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const manifestPath = createRequire(import.meta.url).resolve('supabase/package.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { bin: { supabase: string } };
const cli = path.join(path.dirname(manifestPath), manifest.bin.supabase);

/** Runs the Supabase CLI and returns what it printed. */
export function runSupabaseCli(args: string[], options: Partial<ExecFileSyncOptionsWithStringEncoding> = {}): string {
  return execFileSync(process.execPath, [cli, ...args], { ...options, encoding: 'utf8' });
}
