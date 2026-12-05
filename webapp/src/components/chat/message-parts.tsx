'use client';

// What a chat bubble holds beyond Stream's own parts, in the order the mobile app draws them: above the text, the
// question a private answer replies to (#65) and a shared Post or event's card; below it, the translation (#17)
// and what CUNYConnect's messages offer.
import {
  ASSISTANT,
  askedInOf,
  assistantChatCid,
  assistantDraftOf,
  isSharedAnswer,
  sendAssistantDraft,
  sentPrivatelyTo,
  shareAssistantAnswer,
} from '@cuny-connect/shared/assistant';
import { requestJump } from '@cuny-connect/shared/chat-library';
import { shouldAutoTranslateMessage } from '@cuny-connect/shared/language-guess';
import { sharedItemOf } from '@cuny-connect/shared/share';
import { canTranslateMessage } from '@cuny-connect/shared/translate';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  defaultMessageBubbleContentSet,
  MessageBubbleContent,
  useChatContext,
  useMessageContext,
  type MessageBubbleContentSetItem,
} from 'stream-chat-react';

import { ProfilePhoto } from '@/components/profile-photo';
import { TranslationBlock } from '@/components/translation-block';
import { Spinner } from '@/components/ui/spinner';
import { confirmAction } from '@/lib/confirm';
import { chatHref } from '@/lib/routes';
import { supabase } from '@/lib/supabase/browser';
import { useReaderLanguage, useTranslation } from '@/lib/translate';
import { cn } from '@/lib/utils';

const fromAssistant = (message: { user?: { id?: string } | null }) => message.user?.id === ASSISTANT.id;

/** "Asked in PSYCH 10000" and the question, above a private answer. */
function AskedIn() {
  const { message } = useMessageContext();
  const askedIn = askedInOf(message);
  if (!askedIn) return null;
  return (
    <div className="flex flex-col gap-0.5 text-sm text-muted-foreground">
      <p className="truncate">Asked in {askedIn.name}</p>
      {askedIn.question && <p className="line-clamp-2 italic">“{askedIn.question}”</p>}
    </div>
  );
}

/** A preview card for a shared Post or event that opens it. */
function SharedCard() {
  const { message } = useMessageContext();
  const item = sharedItemOf(message);
  if (!item) return null;
  return (
    <Link
      href={item.kind === 'post' ? `/post/${item.id}` : `/event/${item.id}`}
      aria-label={`Open ${item.kind === 'post' ? `Post by ${item.title}` : `event ${item.title}`}`}
      className="block w-60 max-w-full overflow-hidden rounded-xl border bg-background text-foreground hover:opacity-90">
      {item.kind === 'event' && item.imageUrl && (
        // Storage URLs come from Supabase, which next/image would need configuring for per deployment.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt="" className="h-30 w-full object-cover" />
      )}
      <div className="flex flex-col gap-1 p-2.5">
        <div className="flex items-center gap-1.5">
          {item.kind === 'post' && <ProfilePhoto uri={item.imageUrl ?? null} size={22} />}
          <p className="truncate text-sm font-semibold">{item.title}</p>
        </div>
        {item.snippet && <p className="line-clamp-3 text-sm">{item.snippet}</p>}
        <p className="text-sm text-primary">{item.kind === 'post' ? 'View Post' : 'View event'}</p>
      </div>
    </Link>
  );
}

/** The translation under a message that isn't in the reader's language, or one the Student asked for. */
function MessageTranslation() {
  const { message, isMyMessage } = useMessageContext();
  const reader = useReaderLanguage();
  const mine = isMyMessage();
  const text = message.text ?? '';
  const translatable = canTranslateMessage(message);
  const auto = translatable && !mine && shouldAutoTranslateMessage(message, reader);
  const { translation } = useTranslation(translatable ? { messageId: message.id } : null, text, auto);
  return translation ? <TranslationBlock translation={translation} outgoing={mine} /> : null;
}

const actionClass = 'flex min-h-7 items-center self-start text-sm font-semibold underline-offset-2 hover:underline';

/** A link-styled button in a bubble that waits on the server, like Share to chat. */
function BubbleAction({ label, busy, onClick }: { label: string; busy: boolean; onClick: () => void }) {
  const { isMyMessage } = useMessageContext();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy}
      className={cn(actionClass, isMyMessage() ? 'text-primary-foreground' : 'text-primary')}>
      {busy ? <Spinner aria-label={`${label}…`} /> : label}
    </button>
  );
}

/**
 * Under a private answer in the Student's own Assistant Chat: Share to chat, once, or "Shared to …".
 * Sharing goes back to the Section Chat, at the shared answer.
 */
function ShareToChat() {
  const { client } = useChatContext();
  const { message } = useMessageContext();
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'sharing' | 'shared'>('idle');
  const askedIn = askedInOf(message);
  if (!askedIn || !client.userID || message.cid !== assistantChatCid(client.userID)) return null;
  if (state === 'shared' || isSharedAnswer(message)) {
    return <p className="text-sm text-muted-foreground">Shared to {askedIn.name}</p>;
  }

  const share = async () => {
    const yes = await confirmAction(
      `Share to ${askedIn.name}?`,
      'Everyone in that chat will see this answer. You can share it once.',
      'Share',
    );
    if (!yes) return;
    setState('sharing');
    try {
      const shared = await shareAssistantAnswer(supabase, message.id);
      setState('shared');
      requestJump(shared.cid, shared.messageId);
      router.push(chatHref(shared.cid));
    } catch (cause) {
      setState('idle');
      toast.error("Couldn't share", { description: errorText(cause) });
    }
  };
  return <BubbleAction label="Share to chat" busy={state === 'sharing'} onClick={() => void share()} />;
}

/** A private draft stays in the Assistant Chat until the Student confirms Send. */
function SendDraft() {
  const { client } = useChatContext();
  const { message } = useMessageContext();
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const draft = assistantDraftOf(message);
  if (!draft || !client.userID || message.cid !== assistantChatCid(client.userID)) return null;
  if (state === 'sent' || draft.sent) {
    return <p className="text-sm text-muted-foreground">Sent to {draft.name}</p>;
  }

  const label = `Send to ${draft.name}`;
  const send = async () => {
    const yes = await confirmAction(
      `${label}?`,
      'CUNYConnect will post this draft with your name for everyone in that chat to see.',
      'Send',
    );
    if (!yes) return;
    setState('sending');
    try {
      const sent = await sendAssistantDraft(supabase, message.id);
      setState('sent');
      requestJump(sent.cid, sent.messageId);
      router.push(chatHref(sent.cid));
    } catch (cause) {
      setState('idle');
      toast.error("Couldn't send", { description: errorText(cause) });
    }
  };
  return <BubbleAction label={label} busy={state === 'sending'} onClick={() => void send()} />;
}

/** Under CUNYConnect's "answered privately" note: opens the reader's own Assistant Chat, never anyone else's. */
function OpenAssistantChat() {
  const { client } = useChatContext();
  const { message } = useMessageContext();
  const askerId = sentPrivatelyTo(message);
  if (!askerId || !client.userID) return null;
  return (
    <Link href={chatHref(assistantChatCid(client.userID))} className={cn(actionClass, 'text-primary')}>
      {askerId === client.userID ? 'See your answer from CUNYConnect' : 'Ask CUNYConnect privately'}
    </Link>
  );
}

function AssistantActions() {
  return (
    <>
      <ShareToChat />
      <SendDraft />
      <OpenAssistantChat />
    </>
  );
}

function errorText(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Check your connection and try again.';
}

const BUBBLE_CONTENT: MessageBubbleContentSetItem[] = [
  { type: 'askedIn', Component: AskedIn, isVisible: ({ message }) => fromAssistant(message) && !!askedInOf(message) },
  { type: 'sharedCard', Component: SharedCard, isVisible: ({ message }) => !!sharedItemOf(message) },
  ...defaultMessageBubbleContentSet,
  { type: 'translation', Component: MessageTranslation, isVisible: ({ message }) => canTranslateMessage(message) },
  {
    type: 'assistantActions',
    Component: AssistantActions,
    isVisible: ({ message }) =>
      fromAssistant(message) && !!(askedInOf(message) || assistantDraftOf(message) || sentPrivatelyTo(message)),
  },
];

/** Stream's MessageBubbleContent override: its own parts, with ours around them. */
export function ChatBubbleContent() {
  return <MessageBubbleContent messageBubbleContentSet={BUBBLE_CONTENT} />;
}
