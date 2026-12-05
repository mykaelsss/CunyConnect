// The chat adapter: the only door from our server functions into Stream (see docs/adr/0001).
// Like wrapping a payment gateway in a Rails service object, so specs can swap in a fake.
// This file has no Deno or npm imports, so Vitest can load it; the real Stream adapter is in stream-chat.ts.

/** A Student as Stream knows them. Stream calls these "users"; the extra fields show up on avatars and in search. */
export type ChatUser = {
  id: string; // the Student's id, same as auth.users.id in Supabase
  name: string;
  image?: string; // URL of their profile photo
  home_campus_id?: string;
};

/**
 * Extra fields a channel is created with: the name the Chats tab shows, and who Stream records as its creator
 * (the first member when left out). The creator becomes the channel's owner, who can change its members.
 */
export type ChannelData = { name?: string; image?: string; created_by_id?: string };

/** Who made a chat room, its owner, and who is in it now. */
export type ChannelInfo = { createdById: string; memberIds: string[] };

export interface ChatAdapter {
  upsertUser(user: ChatUser): Promise<void>; // if user exists, update it. if not, create user in Stream
  createToken(userId: string): Promise<string>; // takes a user's id and resolves to their signed chat token
  getOrCreateChannel(channelId: string, memberIds: string[], data?: ChannelData): Promise<string>; // finds a chat room by id, or makes it with those members (and name); resolves to its cid ("messaging:<id>")
  addMembers(channelId: string, userIds: string[]): Promise<void>; // adds users to a room. This is "join a class chat."
  removeMembers(channelId: string, userIds: string[]): Promise<void>; // takes users out of a room. This is "drop a class."
  channelInfo(channelId: string): Promise<ChannelInfo | null>; // who made a room and who is in it now; null when it doesn't exist
  deleteChannel(channelId: string): Promise<void>; // deletes a room and its messages for good
  blockedUserIds(userId: string): Promise<string[]>; // who this user has blocked from the chat UI's "Block User" action
}

/** The fake also lets tests look inside, like checking a test double's recorded calls in RSpec. */
export type FakeChatAdapter = ChatAdapter & {
  users: Map<string, ChatUser>;
  channels: Map<string, Set<string>>;
  /** Stands in for a Student tapping "Block User" in the app. */
  block(blockerId: string, blockedId: string): void;
  membersOf(channelId: string): string[] | undefined; // sorted; undefined = the channel was never created
  channelData(channelId: string): ChannelData | undefined;
  user(userId: string): ChatUser | undefined;
};

export function createFakeChatAdapter(): FakeChatAdapter {
  // In-memory "database": like two tiny Mongo collections that vanish when tests end
  const users = new Map<string, ChatUser>();        // key: userId, value: the user
  const channels = new Map<string, Set<string>>();  // key: channelId, value: set of member ids
  const blocks = new Map<string, Set<string>>();    // key: blocker's id, value: ids they blocked
  const channelDataById = new Map<string, ChannelData>(); // key: channelId, value: what it was created with
  const creators = new Map<string, string>(); // key: channelId, value: who made it, as Stream defaults it

  return {
    users,
    channels,

    block(blockerId, blockedId) {
      blocks.set(blockerId, (blocks.get(blockerId) ?? new Set<string>()).add(blockedId));
    },

    async blockedUserIds(userId) {
      return [...(blocks.get(userId) ?? [])];
    },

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
        creators.set(id, data.created_by_id ?? memberIds[0]);
      }
      return `messaging:${id}`;
    },

    // Look up the room (or create an empty one), then add each user to it.
    async addMembers(channelId, userIds) {
      const members = channels.get(channelId) ?? new Set<string>();  // ?? = "if missing, use this"
      userIds.forEach((uid) => members.add(uid));
      channels.set(channelId, members);
      if (!creators.has(channelId)) creators.set(channelId, userIds[0]);
    },

    // Remove each user from the room. Does nothing if the room doesn't exist (?. = "only if it exists").
    async removeMembers(channelId, userIds) {
      const members = channels.get(channelId);
      userIds.forEach((uid) => members?.delete(uid));
    },

    async channelInfo(channelId) {
      const members = channels.get(channelId);
      return members ? { createdById: creators.get(channelId)!, memberIds: [...members] } : null;
    },

    async deleteChannel(channelId) {
      channels.delete(channelId);
      channelDataById.delete(channelId);
      creators.delete(channelId);
    },

    membersOf(channelId) {
      const members = channels.get(channelId);
      return members && [...members].sort();
    },
    channelData: (channelId) => channelDataById.get(channelId),
    user: (userId) => users.get(userId),
  };
}
