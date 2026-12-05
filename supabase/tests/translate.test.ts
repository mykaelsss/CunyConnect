// Translate (#17) rules, with fake services in place of Claude, Stream and the database.
import { describe, expect, it } from 'vitest';

import {
  cacheKey,
  SAME_LANGUAGE,
  translateText,
  type TranslateServices,
  type TranslationSource,
} from '../functions/translate-message/handler.ts';

const studentId = '00000000-0000-4000-8000-000000000001';
const postId = '11111111-1111-4111-8111-111111111111';
const commentId = '22222222-2222-4222-8222-222222222222';

function fakeServices(texts: Record<string, string>, preferred: string | null = null) {
  const cache = new Map<string, { sourceText: string; translatedText: string }>();
  const claudeCalls: string[] = [];
  const reads: TranslationSource[] = [];
  const services: TranslateServices = {
    async preferredLanguage() {
      return preferred;
    },
    async readText(source) {
      reads.push(source);
      return texts[cacheKey(source)] ?? null;
    },
    async cachedTranslation(key, language, sourceText) {
      const row = cache.get(`${key}|${language}`);
      return row && row.sourceText === sourceText ? row.translatedText : null;
    },
    async rememberTranslation(key, language, sourceText, translatedText) {
      cache.set(`${key}|${language}`, { sourceText, translatedText });
    },
    async translate(text, language) {
      claudeCalls.push(text);
      if (text.startsWith(`(${language})`)) return SAME_LANGUAGE;
      return `[${language}] ${text}`;
    },
  };
  return { services, cache, claudeCalls, reads };
}

describe('Translate', () => {
  it('translates a Post into the Preferred Language, and asks Claude only once', async () => {
    const fake = fakeServices({ [`post:${postId}`]: 'Anyone selling a calculator?' }, 'Spanish');

    const first = await translateText(fake.services, studentId, { postId, language: 'fr-FR' });
    const second = await translateText(fake.services, studentId, { postId });

    expect(first).toMatchObject({ kind: 'post', id: postId, language: 'Spanish', cached: false });
    expect(first.translatedText).toBe('[Spanish] Anyone selling a calculator?');
    expect(second.cached).toBe(true);
    expect(fake.claudeCalls).toHaveLength(1);
    expect(fake.reads[0]).toEqual({ kind: 'post', id: postId });
  });

  it('hands a formatted Post to the translator exactly as written, and keeps its formatting (#84)', async () => {
    const body = 'Study group **tonight**:\n\n- bring *notes*\n- [sign up](https://forms.example.edu/study)';
    const fake = fakeServices({ [`post:${postId}`]: body }, 'Spanish');

    const result = await translateText(fake.services, studentId, { postId });

    expect(fake.claudeCalls).toEqual([body]);
    expect(result.translatedText).toBe(`[Spanish] ${body}`);
  });

  it('translates a comment into the device language when no Preferred Language is set', async () => {
    const fake = fakeServices({ [`comment:${commentId}`]: 'See you in the library' });

    const result = await translateText(fake.services, studentId, { commentId, language: 'Korean' });

    expect(result).toMatchObject({ kind: 'comment', language: 'Korean', translatedText: '[Korean] See you in the library' });
    expect(fake.cache.has(`comment:${commentId}|Korean`)).toBe(true);
  });

  it('keeps chat messages under their bare id, so translations cached earlier still count', async () => {
    const fake = fakeServices({ 'msg-1': 'Hola' });

    const result = await translateText(fake.services, studentId, { messageId: 'msg-1', language: 'English' });

    expect(result).toMatchObject({ kind: 'message', messageId: 'msg-1', translatedText: '[English] Hola' });
    expect(fake.cache.has('msg-1|English')).toBe(true);
  });

  it('translates again after a Post is edited', async () => {
    const texts = { [`post:${postId}`]: 'Study group at 5' };
    const fake = fakeServices(texts, 'Spanish');
    await translateText(fake.services, studentId, { postId });

    texts[`post:${postId}`] = 'Study group at 6';
    const result = await translateText(fake.services, studentId, { postId });

    expect(result.cached).toBe(false);
    expect(fake.claudeCalls).toEqual(['Study group at 5', 'Study group at 6']);
  });

  it('refuses a bad id, a missing Post and empty text', async () => {
    const fake = fakeServices({ [`comment:${commentId}`]: '   ' });

    await expect(translateText(fake.services, studentId, { postId: 'not-a-uuid' })).rejects.toMatchObject({ status: 400 });
    await expect(translateText(fake.services, studentId, {})).rejects.toMatchObject({ status: 400 });
    await expect(translateText(fake.services, studentId, { postId })).rejects.toMatchObject({
      status: 404,
      message: 'That Post does not exist.',
    });
    await expect(translateText(fake.services, studentId, { commentId })).rejects.toMatchObject({ status: 400 });
    expect(fake.claudeCalls).toHaveLength(0);
  });

  it('answers "same language" when the text needs no translation, and remembers that', async () => {
    const fake = fakeServices({ [`post:${postId}`]: '(Spanish) Hola a todos' }, 'Spanish');

    const first = await translateText(fake.services, studentId, { postId });
    const second = await translateText(fake.services, studentId, { postId });

    expect(first).toMatchObject({ sameLanguage: true, translatedText: '(Spanish) Hola a todos', cached: false });
    expect(second).toMatchObject({ sameLanguage: true, cached: true });
    expect(fake.claudeCalls).toHaveLength(1);
  });

  it('says sameLanguage is false for a real translation', async () => {
    const fake = fakeServices({ [`comment:${commentId}`]: 'Hello' });
    const result = await translateText(fake.services, studentId, { commentId, language: 'Spanish' });
    expect(result.sameLanguage).toBe(false);
  });
});
