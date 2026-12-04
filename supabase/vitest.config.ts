import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Server functions run on Deno, which imports npm packages as `npm:name@version`.
    // Map those to the same packages in node_modules, so tests can import server function code.
    alias: [{ find: /^npm:(@?[^@]+)@[^/]+$/, replacement: '$1' }],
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
