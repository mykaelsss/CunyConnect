// Message Language rules, with fakes in place of Claude and Stream.
import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  detectMessageLanguage,
  hasValidSignature,
  textFingerprint,
  toLanguageCode,
  type DetectLanguageServices,
} from '../functions/detect-message-language/handler.ts';

function fakeServices(answer = 'es') {
  const claudeCalls: string[] = [];
  const saved: { messageId: string; senderId: string; fields: Record<string, string> }[] = [];
  const services: DetectLanguageServices = {
    async detectLanguage(text) {
      claudeCalls.push(text);
      return answer;
    },
    async saveLanguage(messageId, senderId, fields) {
      saved.push({ messageId, senderId, fields });
    },
  };
  return { services, claudeCalls, saved };
}

function newMessage(text: string, extra: Record<string, unknown> = {}) {
  return { type: 'message.new', message: { id: 'msg-1', type: 'regular', text, user: { id: 'student-1' }, ...extra } };
}

describe('Message Language', () => {
  it('saves the language Claude names on the message, as its sender', async () => {
    const fake = fakeServices('es');

    const language = await detectMessageLanguage(fake.services, newMessage('Hola, ¿quién va a la clase?'));

    expect(language).toBe('es');
    expect(fake.saved).toEqual([
      {
        messageId: 'msg-1',
        senderId: 'student-1',
        fields: { cuny_language: 'es', cuny_language_for: await textFingerprint('Hola, ¿quién va a la clase?') },
      },
    ]);
  });

  it('does not ask Claude again when Stream reports the save it just made', async () => {
    const fake = fakeServices();
    const fingerprint = await textFingerprint('Hola');

    const language = await detectMessageLanguage(fake.services, {
      ...newMessage('Hola', { cuny_language: 'es', cuny_language_for: fingerprint }),
      type: 'message.updated',
    });

    expect(language).toBeNull();
    expect(fake.claudeCalls).toHaveLength(0);
  });

  it('detects again when the message text is edited', async () => {
    const fake = fakeServices('en');

    const language = await detectMessageLanguage(fake.services, {
      ...newMessage('See you at 5', { cuny_language: 'es', cuny_language_for: await textFingerprint('Hola') }),
      type: 'message.updated',
    });

    expect(language).toBe('en');
    expect(fake.claudeCalls).toEqual(['See you at 5']);
  });

  it('skips photos without text, system messages and other events', async () => {
    const fake = fakeServices();

    await detectMessageLanguage(fake.services, newMessage(''));
    await detectMessageLanguage(fake.services, newMessage('Ana joined', { type: 'system' }));
    await detectMessageLanguage(fake.services, { ...newMessage('Hola'), type: 'reaction.new' });

    expect(fake.claudeCalls).toHaveLength(0);
    expect(fake.saved).toHaveLength(0);
  });

  it('saves "und" when Claude answers with something that is not a language code', async () => {
    const fake = fakeServices('The message is in Spanish.');

    expect(await detectMessageLanguage(fake.services, newMessage('Hola'))).toBe('und');
  });

  it('reads language codes the way Claude may write them', () => {
    expect(toLanguageCode(' ES\n')).toBe('es');
    expect(toLanguageCode('zh-Hant')).toBe('zh-Hant');
    expect(toLanguageCode('"ht"')).toBe('ht');
    expect(toLanguageCode('und')).toBe('und');
    expect(toLanguageCode('Spanish')).toBe('und');
  });

  it("accepts only requests signed with Stream's secret", async () => {
    const body = JSON.stringify(newMessage('Hola'));
    const signature = createHmac('sha256', 'stream-secret').update(body).digest('hex');

    expect(await hasValidSignature(body, signature, 'stream-secret')).toBe(true);
    expect(await hasValidSignature(body, signature, 'another-secret')).toBe(false);
    expect(await hasValidSignature(`${body} `, signature, 'stream-secret')).toBe(false);
    expect(await hasValidSignature(body, null, 'stream-secret')).toBe(false);
  });
});
