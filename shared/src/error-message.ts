/** What to tell the Student when something throws: the error's own message, or a fallback for anything else thrown. */
export function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}
