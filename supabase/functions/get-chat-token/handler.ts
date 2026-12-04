import type { ChatAdapter } from "../_shared/chat.ts";

// "Who is this?" is passed in, so tests can fake it too (like stubbing Devise's current_user)
export type GetUser = (jwt: string) => Promise<{ id: string; email?: string } | null>;

export async function handleGetChatToken(req: Request, chat: ChatAdapter, getUser: GetUser): Promise<Response> {
  // Header looks like "Bearer eyJhbGci...". Strip the "Bearer " part to get the JWT.
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (!jwt) return Response.json({ error: "not signed in" }, { status: 401 });

  const user = await getUser(jwt);          // ask Supabase Auth who owns this JWT
  if (!user) return Response.json({ error: "not signed in" }, { status: 401 });

  await chat.upsertUser({ id: user.id, name: user.email ?? user.id }); // make sure Stream knows them
  const token = await chat.createToken(user.id);                      // sign their chat pass
  return Response.json({ token });                                    // like res.json({ token })
}