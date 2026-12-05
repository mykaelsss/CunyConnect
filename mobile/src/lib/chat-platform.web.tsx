import { useChatClient } from './chat';

export { conversationName as useChannelPreviewDisplayName } from './browser-chat';

export function useConnectedChatClient() {
  const client = useChatClient();
  if (!client) throw new Error('The chat screen must be rendered within WithChat.');
  return client;
}
