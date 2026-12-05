import { shouldAutoTranslateMessage } from '@cuny-connect/shared/language-guess';
import { canTranslateMessage } from '@cuny-connect/shared/translate';
import { useMessageContext } from 'stream-chat-expo';

import { TranslationBlock } from '@/components/translation-block';
import { useReaderLanguage, useTranslation } from '@/lib/translate';

/**
 * Sits at the bottom of every chat bubble (Stream's MessageContentBottomView slot, like a partial rendered
 * inside each message). Shows the translation under a message that isn't in the reader's language (#17),
 * or one the Student asked for with long-press > Translate.
 */
export function MessageTranslation() {
  const { message, isMyMessage } = useMessageContext();
  const reader = useReaderLanguage();
  const text = message.text ?? '';
  const translatable = canTranslateMessage(message);
  const auto = translatable && !isMyMessage && shouldAutoTranslateMessage(message, reader);
  const { translation } = useTranslation(translatable ? { messageId: message.id } : null, text, auto);
  return translation ? (
    <TranslationBlock translation={translation} bubble={isMyMessage ? 'outgoing' : 'incoming'} />
  ) : null;
}
