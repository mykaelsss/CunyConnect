// The parts of server-function.ts that don't need Deno, kept apart so handlers that use them
// can be tested with Vitest in Node (like keeping plain Ruby objects out of a controller so specs can load them).

/** A failure to report to the app: an HTTP status and a message the app can show the Student as-is. */
export class ServerFunctionError extends Error {
  // A plain field rather than a `readonly status` constructor parameter, so Node scripts can load this file as-is.
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Reads a uuid field from a request body, or refuses the request. */
export function uuidField(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new ServerFunctionError(400, `${field} must be an id.`);
  }
  return value;
}
