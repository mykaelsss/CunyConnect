// Message Language: the webhook Stream calls for message.new and message.updated (set up by
// scripts/set-up-stream-webhook.ts). It answers Stream at once, then asks Claude for the message's language
// and saves it on the message. The Claude and Stream secrets stay here on the server (ADR 0002).
// Stream sends no Supabase sign-in, so this function is deployed with --no-verify-jwt; the Stream signature
// check below is what keeps strangers out.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { StreamChat } from 'npm:stream-chat@8';

import { detectMessageLanguage, hasValidSignature, type DetectLanguageServices } from './handler.ts';

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

const streamApiSecret = Deno.env.get('STREAM_API_SECRET')!;
const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
const stream = StreamChat.getInstance(Deno.env.get('STREAM_API_KEY')!, streamApiSecret);

const instructions = `You name the language a chat message between university students is written in.
Reply with only a language code, nothing else:
- the ISO 639-1 code, such as en, es, bn, ht, ru, ar, ko, fr, ur
- zh-Hans for Simplified Chinese, zh-Hant for Traditional Chinese
- und when the message reads the same in any language (only emoji, numbers, names, links, course codes, or words like "ok" or "lol") or you cannot tell.
When a message mixes languages, name the one most of it is written in.`;

const services: DetectLanguageServices = {
  async detectLanguage(text) {
    const response = await anthropic.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: instructions,
      messages: [{ role: 'user', content: text }],
    });
    if (response.stop_reason === 'refusal') {
      return 'und';
    }
    return response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  },

  async saveLanguage(messageId, senderId, fields) {
    await stream.partialUpdateMessage(messageId, { set: fields }, senderId);
  },
};

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }
  const rawBody = await request.text();
  if (!(await hasValidSignature(rawBody, request.headers.get('x-signature'), streamApiSecret))) {
    return new Response('Invalid signature', { status: 401 });
  }
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response('The body must be JSON', { status: 400 });
  }
  // Stream waits only a few seconds for an answer, and Claude can take longer, so the work finishes after replying.
  EdgeRuntime.waitUntil(
    detectMessageLanguage(services, event).catch((error) => {
      // A missed language only means that message offers Translate from the long-press menu, not inline.
      console.error('Could not detect a message language:', error);
    }),
  );
  return new Response('ok');
});
