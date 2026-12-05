import { randomUUID } from 'node:crypto';

import { describe, expect, inject, it } from 'vitest';

import {
  campusId,
  readEmailedCode,
  SEEDED_STUDENT_EMAIL,
  signedOutClient,
  signInAsStudent,
} from './support/local-supabase';

/** A fresh address for each run, since every successful sign-up leaves a Student behind. */
function uniqueEmail(domain: string): string {
  return `sign-up.${Date.now()}.${Math.floor(Math.random() * 1e6)}@${domain}`;
}

function signUp(email: string, data: Record<string, string>, client = signedOutClient()) {
  return client.auth.signUp({
    email,
    password: `Aa1!${randomUUID()}`,
    options: { data },
  });
}

async function confirmationMessageIds(email: string): Promise<string[]> {
  const { mailpitUrl } = inject('localSupabase');
  const query = encodeURIComponent(`to:"${email}"`);
  const response = await fetch(`${mailpitUrl}/api/v1/search?query=${query}`);
  expect(response.ok).toBe(true);
  const { messages } = (await response.json()) as { messages: { ID: string }[] };
  return messages.map(({ ID }) => ID);
}

describe('Sign-up', () => {
  it('creates a Student on the picked Home Campus once they type in the 6-digit code from their email', async () => {
    const email = uniqueEmail('hunter.cuny.edu');
    const homeCampusId = await campusId('BMCC');
    const client = signedOutClient();

    const { data: signup, error: sendError } = await signUp(email, { home_campus_id: homeCampusId }, client);
    expect(sendError).toBeNull();
    expect(signup.session).toBeNull();
    expect(signup.user?.identities).toHaveLength(1);

    const code = await readEmailedCode(email);
    expect(code).toMatch(/^\d{6}$/);

    const { data: verified, error: verifyError } = await client.auth.verifyOtp({
      email,
      token: code,
      type: 'email',
    });
    expect(verifyError).toBeNull();

    const { data: student, error } = await client
      .from('students')
      .select('home_campus_id, name')
      .eq('id', verified.user!.id)
      .single();
    expect(error).toBeNull();
    // The profile itself is set up on the next screen, after sign-in.
    expect(student).toEqual({ home_campus_id: homeCampusId, name: null });

    const { data: hasPassword, error: passwordError } = await client.rpc('has_password');
    expect(passwordError).toBeNull();
    expect(hasPassword).toBe(false);
  });

  it('detects a confirmed account at signup without sending an email', async () => {
    const email = SEEDED_STUDENT_EMAIL;
    const homeCampusId = await campusId('HTR');
    const before = await confirmationMessageIds(email);

    const { data, error } = await signUp(email.toUpperCase(), { home_campus_id: homeCampusId });

    expect(data.session).toBeNull();
    if (error) {
      expect(['user_already_exists', 'email_exists']).toContain(error.code);
    } else {
      expect(data.user?.identities).toEqual([]);
    }
    expect(await confirmationMessageIds(email)).toEqual(before);
  });

  it.each(['gmail.com', 'notcuny.edu', 'cuny.edu.example.com'])(
    'rejects an email at %s, with a message saying to use a CUNY email',
    async (domain) => {
      const homeCampusId = await campusId('HTR');

      const { error } = await signUp(uniqueEmail(domain), { home_campus_id: homeCampusId });

      expect(error?.message).toBe('Use your CUNY email address (ending in cuny.edu) to sign up.');
    },
  );

  it.each([
    ['no Home Campus', {}],
    ['a Home Campus that does not exist', { home_campus_id: '00000000-0000-4000-8000-000000000000' }],
    ['a Home Campus that is not an id', { home_campus_id: 'HTR' }],
  ])('rejects a new Student with %s, with a message saying to pick one', async (_, data) => {
    const { error } = await signUp(uniqueEmail('hunter.cuny.edu'), data);

    expect(error?.message).toBe('Pick your Home Campus before signing up.');
  });
});

describe('Email change', () => {
  it('keeps a Student from moving their account to a non-CUNY email', async () => {
    const client = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { error } = await client.auth.updateUser({ email: 'test.student@gmail.com' });

    expect(error).not.toBeNull();
    const { data } = await client.auth.getUser();
    expect(data.user?.new_email).toBeUndefined();
    expect(data.user?.email).toBe(SEEDED_STUDENT_EMAIL);
  });
});
