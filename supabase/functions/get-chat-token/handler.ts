import { openAssistantChat } from "../_shared/assistant.ts";
import type { ChatAdapter } from "../_shared/chat.ts";
import { chatUserFor, type FindStudent } from "../_shared/chat-students.ts";

// "Who is this?" is passed in, so tests can fake it too (like stubbing Devise's current_user)
export type GetUser = (jwt: string) => Promise<{ id: string; email?: string } | null>;

/** Everything the handler talks to, passed in so tests can hand it fakes (dependency injection). */
export type GetChatTokenDeps = {
  chat: ChatAdapter;
  getUser: GetUser;
  findStudent: FindStudent;
  /** The Supabase URL the app reaches, for profile photo links. */
  storageUrl: string;
};

export async function handleGetChatToken(req: Request, deps: GetChatTokenDeps): Promise<Response> {
  // Header looks like "Bearer eyJhbGci...". Strip the "Bearer " part to get the JWT.
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (!jwt) return Response.json({ error: "not signed in" }, { status: 401 });

  const user = await deps.getUser(jwt);     // ask Supabase Auth who owns this JWT
  if (!user) return Response.json({ error: "not signed in" }, { status: 401 });

  const student = await deps.findStudent(user.id); // their students row: name, photo, Home Campus
  if (!student) return Response.json({ error: "only Students can chat" }, { status: 403 });

  await deps.chat.upsertUser(chatUserFor(student, deps.storageUrl)); // make sure Stream knows them, as they are now
  // Every Student has one Assistant Chat in their Chats list (#65), made here the first time they connect.
  // If Stream fails here the rest of chat still works, and the next connect (or question) makes it.
  await openAssistantChat(deps.chat, deps.storageUrl, user.id).catch((error) =>
    console.error("Could not open the Assistant Chat:", error)
  );
  const token = await deps.chat.createToken(user.id);                // sign their chat pass
  return Response.json({ token });                                   // like res.json({ token })
}
