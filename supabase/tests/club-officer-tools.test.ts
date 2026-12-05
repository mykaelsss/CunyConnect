import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';

import { isDemoAddress, splitRecipients } from '../functions/_shared/email-blast';
import { campusId, serviceRoleClient, signUpNewStudent } from './support/local-supabase';

// Officer tools for Club Chats against the local stack: only a Club's Officers create Club events and tag
// Announcements; its Members read them; Students outside the Club see no Announcements.

type TestStudent = { id: string; client: SupabaseClient };

async function newStudent(): Promise<TestStudent> {
  const { client } = await signUpNewStudent();
  return { id: (await client.auth.getUser()).data.user!.id, client };
}

describe('Club officer tools', () => {
  let clubId: string;
  let officer: TestStudent;
  let member: TestStudent;
  let outsider: TestStudent;

  beforeAll(async () => {
    const { data } = await serviceRoleClient()
      .from('clubs')
      .insert({
        campus_id: await campusId('HTR'),
        name: `Test Club ${crypto.randomUUID()}`,
        directory_url: 'https://example.edu/clubs',
        directory_status: 'listed',
      })
      .select('id')
      .single()
      .throwOnError();
    clubId = data.id;
    [officer, member, outsider] = await Promise.all([newStudent(), newStudent(), newStudent()]);
    await serviceRoleClient()
      .from('club_members')
      .insert([
        { club_id: clubId, student_id: officer.id, officer_title: 'Vice President' },
        { club_id: clubId, student_id: member.id },
      ])
      .throwOnError();
  });

  const clubEvent = async (s: TestStudent) =>
    s.client.from('events').insert({
      campus_id: await campusId('HTR'),
      title: 'Hack night',
      location: 'Room 1',
      starts_at: new Date(Date.now() + 86400000).toISOString(),
      club_id: clubId,
    });

  it('lets only Officers create events for their Club', async () => {
    expect((await clubEvent(officer)).error).toBeNull();
    expect((await clubEvent(member)).error).not.toBeNull();
    expect((await clubEvent(outsider)).error).not.toBeNull();
  });

  it('lets only Officers tag Announcements, and only Members read them', async () => {
    const row = { club_id: clubId, message_id: 'msg-1', text: 'Meeting Thursday', sender_name: 'VP' };
    expect((await member.client.from('club_announcements').insert(row)).error).not.toBeNull();
    await officer.client.from('club_announcements').insert(row).throwOnError();

    const seenBy = async (s: TestStudent) =>
      (await s.client.from('club_announcements').select('message_id').eq('club_id', clubId).throwOnError()).data;
    expect(await seenBy(member)).toEqual([{ message_id: 'msg-1' }]);
    expect(await seenBy(outsider)).toEqual([]);

    await member.client.from('club_announcements').delete().eq('club_id', clubId);
    expect(await seenBy(member)).toHaveLength(1);
    await officer.client.from('club_announcements').delete().eq('club_id', clubId).throwOnError();
    expect(await seenBy(member)).toHaveLength(0);
  });

  it('does not let Students write email blast records themselves', async () => {
    const { error } = await officer.client
      .from('club_email_blasts')
      .insert({ club_id: clubId, sender_id: officer.id, subject: 'Hi', body: 'Hi', recipient_count: 0, sent_count: 0, demo_count: 0 });
    expect(error).not.toBeNull();
  });
});

describe('Email blast recipients', () => {
  it('counts demo and test addresses without emailing them', () => {
    expect(isDemoAddress('demo.camila.reyes@stu-mail.hunter.cuny.edu')).toBe(true);
    expect(isDemoAddress('test.student@stu-mail.hunter.cuny.edu')).toBe(true);
    expect(isDemoAddress('someone@example.com')).toBe(true);
    expect(isDemoAddress('jane.doe12@stu.bmcc.cuny.edu')).toBe(false);
    expect(splitRecipients(['a@stu.bmcc.cuny.edu', 'demo.x@stu-mail.hunter.cuny.edu', 'a@stu.bmcc.cuny.edu'])).toEqual({
      real: ['a@stu.bmcc.cuny.edu'],
      demo: ['demo.x@stu-mail.hunter.cuny.edu'],
    });
  });
});
