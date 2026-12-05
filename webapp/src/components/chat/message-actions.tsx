'use client';

// The message menu: Stream's own actions without thread replies (the mobile app has no threads), plus Translate /
// Hide translation (#17) and, for a Club's Officers, Pin as announcement.
import { shouldAutoTranslateMessage } from '@cuny-connect/shared/language-guess';
import { canTranslateMessage } from '@cuny-connect/shared/translate';
import { LanguagesIcon, MegaphoneIcon, MegaphoneOffIcon } from 'lucide-react';
import { createContext, use, useSyncExternalStore } from 'react';
import {
  ContextMenuButton,
  defaultMessageActionSet,
  MessageActions,
  useContextMenuContext,
  useMessageContext,
  type ContextMenuItemProps,
  type MessageActionSetItem,
} from 'stream-chat-react';

import { hideTranslation, showTranslation, translations, useReaderLanguage } from '@/lib/translate';

/** What the chat page knows about the Club behind a Club Chat, for the announcement action. */
export type AnnouncementTools = {
  officer: boolean;
  announcementIds: Set<string>;
  toggle: (message: { id: string; text?: string }, tagged: boolean) => void;
};

export const AnnouncementContext = createContext<AnnouncementTools | null>(null);

const itemClass = 'str-chat__message-actions-list-item-button';

function TranslateAction(props: ContextMenuItemProps) {
  const { closeMenu } = useContextMenuContext();
  const { message, isMyMessage } = useMessageContext();
  const reader = useReaderLanguage();
  useSyncExternalStore(translations.subscribe, translations.getVersion, translations.getVersion);
  const text = message.text ?? '';
  const target = { messageId: message.id };
  const auto = !isMyMessage() && shouldAutoTranslateMessage(message, reader);
  const shown = translations.isShown(target, text, auto);
  return (
    <ContextMenuButton
      {...props}
      className={itemClass}
      Icon={LanguagesIcon}
      onClick={() => {
        if (shown) hideTranslation(target, text);
        else showTranslation(target, text);
        closeMenu();
      }}>
      {shown ? 'Hide translation' : 'Translate'}
    </ContextMenuButton>
  );
}

function AnnouncementAction(props: ContextMenuItemProps) {
  const { closeMenu } = useContextMenuContext();
  const { message } = useMessageContext();
  const tools = use(AnnouncementContext);
  if (!tools?.officer || !message.text?.trim() || message.status === 'failed' || message.status === 'sending') {
    return null;
  }
  const tagged = tools.announcementIds.has(message.id);
  return (
    <ContextMenuButton
      {...props}
      className={itemClass}
      Icon={tagged ? MegaphoneOffIcon : MegaphoneIcon}
      onClick={() => {
        tools.toggle(message, tagged);
        closeMenu();
      }}>
      {tagged ? 'Unpin announcement' : 'Pin as announcement'}
    </ContextMenuButton>
  );
}

const ACTIONS: MessageActionSetItem[] = [
  ...defaultMessageActionSet.filter((item) => !('type' in item) || item.type !== 'reply'),
  { type: 'announcement', placement: 'dropdown', Component: AnnouncementAction },
  {
    type: 'translate',
    placement: 'dropdown',
    Component: TranslateAction,
    isVisible: ({ message }) => canTranslateMessage(message),
  },
];

/** Stream's MessageActions override. */
export function ChatMessageActions() {
  return <MessageActions messageActionSet={ACTIONS} />;
}
