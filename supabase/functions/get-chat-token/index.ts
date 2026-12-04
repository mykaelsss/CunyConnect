import { createClient } from "npm:@supabase/supabase-js@2";
import { createStreamChatAdapter } from "../_shared/stream-chat.ts";
import { findStudent, storageUrl } from "../_shared/students.ts";
import { handleGetChatToken } from "./handler.ts";

// Deno.env.get = process.env in Node. Supabase fills in SUPABASE_URL and SUPABASE_ANON_KEY automatically.
const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
const chat = createStreamChatAdapter(Deno.env.get("STREAM_API_KEY")!, Deno.env.get("STREAM_API_SECRET")!);

// Deno.serve = start a server. Every request to this function runs this callback.
Deno.serve((req) =>
  handleGetChatToken(req, {
    chat,
    getUser: async (jwt) => {
      const { data } = await supabase.auth.getUser(jwt); // verifies the JWT, returns the user or null
      return data.user;
    },
    findStudent,
    storageUrl,
  })
);
