// Translate (#17): translates one chat message, Post or comment into the calling Student's language with Claude.
// Called by the app as `supabase.functions.invoke('translate-message', { body: { messageId | postId | commentId, language } })`.
// The Claude and Stream secrets stay here on the server (ADR 0002), like Rails credentials never reaching the browser.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { StreamChat } from 'npm:stream-chat@8';

import { database, ServerFunctionError, serveForStudent } from '../_shared/server-function.ts';
import { SAME_LANGUAGE, translateText } from './handler.ts';

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
const stream = StreamChat.getInstance(Deno.env.get('STREAM_API_KEY')!, Deno.env.get('STREAM_API_SECRET')!);

const instructions = `You translate chat messages, posts and comments between university students.
Translate the message the user sends into the language they name. Reply with the translation only: no quotes, notes or explanations.
Keep these exactly as written: people's names, course codes such as PSYCH 100 or CSCI 13500, room numbers, links, email addresses, @mentions, emoji and code.
Keep the tone and formatting (line breaks, lists, markdown).
If the message is already in that language, or has no words to translate (only names, emoji, numbers or links), reply with exactly ${SAME_LANGUAGE} and nothing else.`;

serveForStudent((studentId, body) =>
  translateText(
    {
      async preferredLanguage(id) {
        const { data } = await database.from('students').select('preferred_language').eq('id', id).maybeSingle();
        return data?.preferred_language ?? null;
      },

      async readText(source, id) {
        if (source.kind === 'post' || source.kind === 'comment') {
          // Every signed-in Student can read every Post and comment (see the posts and comments policies).
          const { data } = await database
            .from(source.kind === 'post' ? 'posts' : 'comments')
            .select('body')
            .eq('id', source.id)
            .maybeSingle();
          return data?.body ?? null;
        }
        const { message } = await stream.getMessage(source.id).catch(() => ({ message: undefined }));
        if (!message?.cid) {
          return null;
        }
        // Only someone in the chat may read its messages, translated or not.
        const channels = await stream.queryChannels(
          { cid: message.cid, members: { $in: [id] } },
          {},
          { user_id: id, limit: 1 },
        );
        return channels.length > 0 ? (message.text ?? '') : null;
      },

      async cachedTranslation(key, language, sourceText) {
        const { data } = await database
          .from('message_translations')
          .select('source_text, translated_text')
          .eq('message_id', key)
          .eq('language', language)
          .maybeSingle();
        return data && data.source_text === sourceText ? data.translated_text : null;
      },

      async rememberTranslation(key, language, sourceText, translatedText) {
        const { error } = await database
          .from('message_translations')
          .upsert({ message_id: key, language, source_text: sourceText, translated_text: translatedText });
        if (error) {
          console.error(error); // a missed cache write only costs a second Claude call later
        }
      },

      async translate(text, language) {
        const response = await anthropic.beta.messages.create({
          model: 'claude-opus-5-5',
          max_tokens: 4000,
          output_config: { effort: 'low' },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: instructions,
          messages: [{ role: 'user', content: `Translate into ${language}:\n\n${text}` }],
        });
        if (response.stop_reason === 'refusal') {
          throw new ServerFunctionError(422, 'This text could not be translated.');
        }
        const translated = response.content
          .flatMap((block) => (block.type === 'text' ? [block.text] : []))
          .join('')
          .trim();
        if (!translated) {
          throw new ServerFunctionError(502, 'The translation came back empty. Please try again.');
        }
        return translated;
      },
    },
    studentId,
    body,
  ),
);
