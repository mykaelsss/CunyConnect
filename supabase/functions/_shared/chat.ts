import { StreamChat } from "npm:stream-chat@8";  // Deno imports npm packages with the "npm:" prefix

type ChatUser = { id: string; name:string}; // defines shape of ChatUser

/**
 * Extra fields a channel is created with: the name the Chats tab shows, and who Stream records as its creator
 * (the first member when left out). The creator becomes the channel's owner, who can change its members.
 */
export type ChannelData = { name?: string; created_by_id?: string };

export interface ChatAdapter {
    upsertUser(user: ChatUser): Promise<void>; // if user exists, update it. if not, create user in Stream
    createToken(userId: string): Promise<string>; // takes a user's id and resolves to their signed chat token
    getOrCreateChannel(channelId: string, memberIDs: string[], data?: ChannelData): Promise<void>; // finds a chat room by id, or makes it with those members (and name) if it doesn't exist.
    addMembers(channelId: string, userIds: string[]): Promise<void>; // adds users to a room. This is "join a class chat."
    removeMembers(channelId: string, userIds: string[]): Promise<void>; // takes users out of a room. This is "drop a class."
}

/** The fake also lets tests look inside it, like reading a Mongo collection after a request. */
export type FakeChatAdapter = ChatAdapter & {
  membersOf(channelId: string): string[] | undefined; // undefined = the channel was never created
  channelData(channelId: string): ChannelData | undefined;
  user(userId: string): ChatUser | undefined;
};

export function createFakeChatAdapter(): FakeChatAdapter {
  // In-memory "database": like two tiny Mongo collections that vanish when tests end
  const users = new Map<string, ChatUser>();        // key: userId, value: the user
  const channels = new Map<string, Set<string>>();  // key: channelId, value: set of member ids
  const channelDataById = new Map<string, ChannelData>();

  return {
    // Save the user. Map.set overwrites an existing key, so this is an upsert.
    async upsertUser(user) {
      users.set(user.id, user);
    },

    // Real Stream signs a JWT here. The fake just returns a predictable string tests can check.
    async createToken(userId) {
      return `fake-token-${userId}`;
    },

    // If the room doesn't exist yet, create it with these members. If it does, leave it alone.
    async getOrCreateChannel(id, memberIds, data = {}) {
      if (!channels.has(id)) {
        channels.set(id, new Set(memberIds));  // a Set ignores duplicates automatically
        channelDataById.set(id, data);
      }
    },

    // Look up the room (or create an empty one), then add each user to it.
    async addMembers(channelId, userIds) {
      const members = channels.get(channelId) ?? new Set<string>();  // ?? = "if missing, use this"
      userIds.forEach((uid) => members.add(uid));
      channels.set(channelId, members);
    },

    // Remove each user from the room. Does nothing if the room doesn't exist (?. = "only if it exists").
    async removeMembers(channelId, userIds) {
      const members = channels.get(channelId);
      userIds.forEach((uid) => members?.delete(uid));
    },

    membersOf: (channelId) => {
      const members = channels.get(channelId);
      return members && [...members].sort();
    },
    channelData: (channelId) => channelDataById.get(channelId),
    user: (userId) => users.get(userId),
  };
}

export function createStreamChatAdapter(apiKey: string, apiSecret: string): ChatAdapter {
  const client = StreamChat.getInstance(apiKey, apiSecret); // server client: the secret lets it sign tokens
  return {
    async upsertUser(user) { await client.upsertUser(user); },
    async createToken(userId) { return client.createToken(userId); },
    async getOrCreateChannel(id, memberIds, data = {}) {
      await client.channel("messaging", id, { members: memberIds, created_by_id: memberIds[0], ...data }).create();
    },
    async addMembers(channelId, userIds) { await client.channel("messaging", channelId).addMembers(userIds); },
    async removeMembers(channelId, userIds) { await client.channel("messaging", channelId).removeMembers(userIds); },
  };
}