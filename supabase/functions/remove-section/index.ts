// Remove Section is retired: Sections can never be removed (see migrations/20261205090000_keep_sections_permanent.sql).
// The function stays deployed only so app builds that still show the old button get a clear answer.
import { ServerFunctionError, serveForStudent } from '../_shared/server-function.ts';

serveForStudent(async () => {
  throw new ServerFunctionError(403, 'Sections cannot be removed.');
});
