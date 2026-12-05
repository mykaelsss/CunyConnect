// The real chat adapter, talking to Stream with the server-side secret. Only server functions import this.
import { StreamChat } from "npm:stream-chat@8";  // Deno imports npm packages with the "npm:" prefix

import type { ChatAdapter } from "./chat.ts";

export function createStreamChatAdapter(apiKey: string, apiSecret: string): ChatAdapter {
  const client = StreamChat.getInstance(apiKey, apiSecret); // server client: the secret lets it sign tokens
  return {
    async upsertUser(user) { await client.upsertUser(user); },
    async createToken(userId) { return client.createToken(userId); },
    async getOrCreateChannel(id, memberIds, data = {}) {
      const channel = client.channel("messaging", id, { members: memberIds, created_by_id: memberIds[0], ...data });
      await channel.create(); // creates it, or just loads it if that id already exists
      return channel.cid;
    },
    async addMembers(channelId, userIds) { await client.channel("messaging", channelId).addMembers(userIds); },
    async removeMembers(channelId, userIds) { await client.channel("messaging", channelId).removeMembers(userIds); },
    async channelInfo(channelId) {
      const [channel] = await client.queryChannels({ type: "messaging", id: channelId }, {}, { limit: 1, state: false });
      if (!channel) return null;
      // A messaging channel holds at most a few thousand members, so paging through them all is cheap.
      const memberIds: string[] = [];
      for (let offset = 0; ; offset += 100) {
        const { members } = await channel.queryMembers({}, {}, { limit: 100, offset });
        memberIds.push(...members.flatMap((member) => (member.user_id ? [member.user_id] : [])));
        if (members.length < 100) break;
      }
      return { createdById: (channel.data?.created_by as { id?: string } | undefined)?.id ?? "", memberIds };
    },
    async deleteChannel(channelId) { await client.channel("messaging", channelId).delete({ hard_delete: true }); },
    async blockedUserIds(userId) {
      const { blocks } = await client.getBlockedUsers(userId); // server-side, so we can ask on any user's behalf
      return blocks.map((block) => block.blocked_user_id);
    },
  };
}
