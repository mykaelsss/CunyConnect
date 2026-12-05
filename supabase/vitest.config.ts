import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // Server functions run on Deno, which imports npm packages as "npm:name@version".
      // Node doesn't understand that prefix, so point it at the same package in node_modules.
      'npm:stream-chat@8': 'stream-chat',
      'npm:@supabase/supabase-js@2': '@supabase/supabase-js',
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/support/global-setup.ts'],
    testTimeout: 15_000,
    // Every test file shares one local database and signs in as the same seeded Students.
    // Minting a sign-in code for a Student invalidates the previous one, so files run one at a time.
    fileParallelism: false,
  },
});
