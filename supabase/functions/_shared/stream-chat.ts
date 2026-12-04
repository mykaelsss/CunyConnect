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
    async blockedUserIds(userId) {
      const { blocks } = await client.getBlockedUsers(userId); // server-side, so we can ask on any user's behalf
      return blocks.map((block) => block.blocked_user_id);
    },
  };
}
