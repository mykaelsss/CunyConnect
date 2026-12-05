import type { Channel } from 'stream-chat';

export function conversationName(channel: Channel): string {
  const name = (channel.data?.custom as { name?: unknown } | undefined)?.name ?? (channel.data as { name?: unknown } | undefined)?.name;
  if (typeof name === 'string' && name.trim()) return name;
  const students = Object.values(channel.state.members)
    .filter((member) => member.user?.id !== channel.getClient().userID)
    .map((member) => member.user?.name)
    .filter(Boolean);
  return students.join(', ') || 'Conversation';
}
