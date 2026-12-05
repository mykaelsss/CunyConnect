import { useChatContext } from 'stream-chat-expo';

export { useChannelPreviewDisplayName } from 'stream-chat-expo';

export function useConnectedChatClient() {
  return useChatContext().client;
}
