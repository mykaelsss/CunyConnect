// What the Node scripts in scripts/ share for reaching Supabase and Stream, like a Rails initializer.
// Run them from supabase/ with:  node --env-file=functions/.env scripts/<script>.ts
// They read STREAM_API_KEY and STREAM_API_SECRET from that file. Against hosted Supabase, also set SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY; otherwise they use the local stack that `npm run db:start` runs.
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';
import { StreamChat } from 'stream-chat';

import type { ChatAdapter } from '../../functions/_shared/chat.ts';

export function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Set ${name} (see scripts/support/environment.ts).`);
  }
  return value;
}

export function supabaseCredentials(): { url: string; serviceRoleKey: string } {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { url: process.env.SUPABASE_URL, serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY };
  }
  const status = JSON.parse(
    execFileSync('node_modules/.bin/supabase', ['status', '--output', 'json'], { encoding: 'utf8' }),
  );
  return { url: status.API_URL, serviceRoleKey: status.SERVICE_ROLE_KEY };
}

/** A Supabase client with the service role key, which skips row level security (like a Rails console). */
export function serviceDatabase(url: string, serviceRoleKey: string) {
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** The Stream server client: the secret lets it act as any user. */
export function streamServerClient(): StreamChat {
  return StreamChat.getInstance(required('STREAM_API_KEY'), required('STREAM_API_SECRET'));
}

/** The same calls the server functions' Stream adapter makes (functions/_shared/stream-chat.ts), with Node's import. */
export function nodeChatAdapter(stream: StreamChat): ChatAdapter {
  return {
    async upsertUser(user) {
      await stream.upsertUser(user);
    },
    async createToken(userId) {
      return stream.createToken(userId);
    },
    async getOrCreateChannel(id, memberIds, data = {}) {
      const channel = stream.channel('messaging', id, { members: memberIds, created_by_id: memberIds[0], ...data });
      await channel.create();
      return channel.cid;
    },
    async addMembers(channelId, userIds) {
      await stream.channel('messaging', channelId).addMembers(userIds);
    },
    async removeMembers(channelId, userIds) {
      await stream.channel('messaging', channelId).removeMembers(userIds);
    },
    async channelInfo(channelId) {
      const [channel] = await stream.queryChannels({ type: 'messaging', id: channelId }, {}, { limit: 1, state: false });
      if (!channel) return null;
      const memberIds: string[] = [];
      for (let offset = 0; ; offset += 100) {
        const { members } = await channel.queryMembers({}, {}, { limit: 100, offset });
        memberIds.push(...members.flatMap((member) => (member.user_id ? [member.user_id] : [])));
        if (members.length < 100) break;
      }
      return { createdById: (channel.data?.created_by as { id?: string } | undefined)?.id ?? '', memberIds };
    },
    async deleteChannel(channelId) {
      await stream.channel('messaging', channelId).delete({ hard_delete: true });
    },
    async blockedUserIds(userId) {
      const { blocks } = await stream.getBlockedUsers(userId);
      return blocks.map((block) => block.blocked_user_id);
    },
  };
}
