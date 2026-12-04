// Server functions run on Deno and import npm packages as `npm:name@version`.
// Tests import some of that code, so tell TypeScript those are the same packages as in node_modules.
declare module 'npm:stream-chat@8' {
  export * from 'stream-chat';
}
