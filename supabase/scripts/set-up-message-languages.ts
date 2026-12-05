// Message Language setup: points Stream's webhook at the detect-message-language server function, so every new or
// edited chat message gets its language saved, then sends it the messages already in chats, which have none yet.
// Safe to re-run: messages that already have a language for their current text are skipped by the function.
//
// Run from supabase/, after deploying the function to hosted Supabase:
//   DETECT_LANGUAGE_URL=https://<project-ref>.supabase.co/functions/v1/detect-message-language \
//     node --env-file=functions/.env scripts/set-up-message-languages.ts
// It reads STREAM_API_KEY and STREAM_API_SECRET from functions/.env.
// The Stream app is shared by hosted and local Supabase, so point it at the hosted function, never a local one.
import { createHmac } from 'node:crypto';

import { required, streamServerClient } from './support/environment.ts';

const functionUrl = required('DETECT_LANGUAGE_URL');
if (!functionUrl.startsWith('https://')) {
  throw new Error('DETECT_LANGUAGE_URL must be the hosted function (https://...), since every Supabase shares one Stream app.');
}
const apiSecret = required('STREAM_API_SECRET');
const stream = streamServerClient();

// Stream's webhooks are a list of event hooks, and saving replaces the whole list: keep every other hook and swap in
// this one, so a re-run never adds a duplicate.
type EventHook = { id?: string; hook_type: string; enabled: boolean; webhook_url?: string; event_types?: string[] };
const { app } = await stream.getAppSettings();
const otherHooks = ((app as { event_hooks?: EventHook[] }).event_hooks ?? []).filter(
  (hook) => hook.webhook_url !== functionUrl,
);
await stream.updateAppSettings({
  event_hooks: [
    ...otherHooks,
    // Only the events the function reads, so Stream does not call it for typing, reactions and the rest.
    { hook_type: 'webhook', enabled: true, webhook_url: functionUrl, event_types: ['message.new', 'message.updated'] },
  ],
} as Parameters<typeof stream.updateAppSettings>[0]);
console.log(`Stream now sends new and edited messages to ${functionUrl}`);

// The existing messages: the function is sent the same signed message.new event Stream would have sent.
let sent = 0;
for (let offset = 0; ; offset += 30) {
  const channels = await stream.queryChannels({ type: 'messaging' }, { created_at: 1 }, { limit: 30, offset, message_limit: 300 });
  for (const channel of channels) {
    for (const message of channel.state.messages) {
      if (message.type !== 'regular' || !message.text?.trim() || (message as Record<string, unknown>).cuny_language) {
        continue;
      }
      const body = JSON.stringify({ type: 'message.new', cid: channel.cid, message });
      const response = await fetch(functionUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Signature': createHmac('sha256', apiSecret).update(body).digest('hex') },
        body,
      });
      if (!response.ok) {
        throw new Error(`The function answered ${response.status}: ${await response.text()}`);
      }
      sent++;
    }
  }
  if (channels.length < 30) {
    break;
  }
}
console.log(`Sent ${sent} existing messages to have their language detected.`);
