import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';

import { campusId, serviceRoleClient, signUpNewStudent } from './support/local-supabase';

// Join Requests and Club Officers against the local stack: Students ask to join, only the server adds Members,
// and a Club's Officers (not ordinary Members) can see the requests to it.

type TestStudent = { id: string; client: SupabaseClient };

async function newStudent(): Promise<TestStudent> {
  const { client } = await signUpNewStudent();
  return { id: (await client.auth.getUser()).data.user!.id, client };
}

describe('Club Join Requests', () => {
  let clubId: string;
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
  });

  it('lets a Student ask to join, once, and see their request as pending', async () => {
    const ana = await newStudent();
    await ana.client.from('club_join_requests').insert({ club_id: clubId }).throwOnError();
    await ana.client.from('club_join_requests').upsert({ club_id: clubId }, { ignoreDuplicates: true }).throwOnError();

    const { data } = await ana.client.from('club_join_requests').select('club_id, student_id').throwOnError();
    expect(data).toEqual([{ club_id: clubId, student_id: ana.id }]);
  });

  it('lets a Student withdraw their own request, but not someone else\'s', async () => {
    const dee = await newStudent();
    const eve = await newStudent();
    await dee.client.from('club_join_requests').insert({ club_id: clubId }).throwOnError();
    await eve.client.from('club_join_requests').insert({ club_id: clubId }).throwOnError();

    await eve.client.from('club_join_requests').delete().eq('club_id', clubId).eq('student_id', dee.id).throwOnError();
    const left = async (s: TestStudent) =>
      (await serviceRoleClient().from('club_join_requests').select('student_id').eq('student_id', s.id)).data;
    expect(await left(dee)).toHaveLength(1);

    await dee.client.from('club_join_requests').delete().eq('club_id', clubId).eq('student_id', dee.id).throwOnError();
    expect(await left(dee)).toHaveLength(0);
  });

  it('does not let a Student make themself a Member, or leave a Club', async () => {
    const ben = await newStudent();
    const { error: joinError } = await ben.client.from('club_members').insert({ club_id: clubId });
    expect(joinError).not.toBeNull();

    await serviceRoleClient().from('club_members').insert({ club_id: clubId, student_id: ben.id }).throwOnError();
    await ben.client.from('club_members').delete().eq('club_id', clubId).eq('student_id', ben.id);
    const { data } = await serviceRoleClient().from('club_members').select('student_id').eq('student_id', ben.id);
    expect(data).toHaveLength(1);
  });

  it('refuses a request from someone already in the Club', async () => {
    const cy = await newStudent();
    await serviceRoleClient().from('club_members').insert({ club_id: clubId, student_id: cy.id }).throwOnError();
    const { error } = await cy.client.from('club_join_requests').insert({ club_id: clubId });
    expect(error).not.toBeNull();
  });

  it("shows a Club's requests to its Officers but not to ordinary Members", async () => {
    const asker = await newStudent();
    const officer = await newStudent();
    const member = await newStudent();
    await serviceRoleClient()
      .from('club_members')
      .insert([
        { club_id: clubId, student_id: officer.id, officer_title: 'Vice President' },
        { club_id: clubId, student_id: member.id },
      ])
      .throwOnError();
    await asker.client.from('club_join_requests').insert({ club_id: clubId }).throwOnError();

    const seenBy = async (s: TestStudent) =>
      (await s.client.from('club_join_requests').select('student_id').eq('student_id', asker.id).throwOnError()).data;
    expect(await seenBy(officer)).toEqual([{ student_id: asker.id }]);
    expect(await seenBy(member)).toEqual([]);
  });
});
