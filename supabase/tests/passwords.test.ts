import { describe, expect, it } from 'vitest';

import {
  readEmailedCode,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_PASSWORD,
  signedOutClient,
  signInAsStudent,
  signUpNewStudent,
} from './support/local-supabase';

describe('Signing in with a password', () => {
  it('signs a Student in with their email and password', async () => {
    const { data, error } = await signedOutClient().auth.signInWithPassword({
      email: SEEDED_STUDENT_EMAIL,
      password: SEEDED_STUDENT_PASSWORD,
    });

    expect(error).toBeNull();
    expect(data.user?.email).toBe(SEEDED_STUDENT_EMAIL);
  });

  it('rejects a wrong password', async () => {
    const { error } = await signedOutClient().auth.signInWithPassword({
      email: SEEDED_STUDENT_EMAIL,
      password: 'not-their-password',
    });

    expect(error?.code).toBe('invalid_credentials');
  });
});

describe('Creating a password', () => {
  it('tells a new Student who signed up with a code that they have no password yet, and then that they do', async () => {
    const { client } = await signUpNewStudent();
    expect((await client.rpc('has_password')).data).toBe(false);

    await client.auth.updateUser({ password: 'a-long-enough-password' });

    expect((await client.rpc('has_password')).data).toBe(true);
  });

  it('tells a seeded Student they have a password', async () => {
    const client = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data, error } = await client.rpc('has_password');

    expect(error).toBeNull();
    expect(data).toBe(true);
  });

  it('does not answer when nobody is signed in', async () => {
    const { data, error } = await signedOutClient().rpc('has_password');

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it('lets a new Student set a password after verifying their code, then sign in with it', async () => {
    const { email, client } = await signUpNewStudent();

    const { error } = await client.auth.updateUser({ password: 'a-long-enough-password' });
    expect(error).toBeNull();

    const { error: signInError } = await signedOutClient().auth.signInWithPassword({
      email,
      password: 'a-long-enough-password',
    });
    expect(signInError).toBeNull();
  });

  it('refuses a password shorter than 8 characters', async () => {
    const { client } = await signUpNewStudent();

    const { error } = await client.auth.updateUser({ password: 'short12' });

    expect(error?.code).toBe('weak_password');
  });
});

describe('Forgot password', () => {
  it('lets a Student set a new password with a 6-digit code from their email', async () => {
    const { email, client: newStudent } = await signUpNewStudent();
    await newStudent.auth.updateUser({ password: 'the-forgotten-password' });

    const client = signedOutClient();
    const { error: sendError } = await client.auth.resetPasswordForEmail(email);
    expect(sendError).toBeNull();

    const { error: verifyError } = await client.auth.verifyOtp({
      email,
      token: await readEmailedCode(email),
      type: 'recovery',
    });
    expect(verifyError).toBeNull();
    const { error: updateError } = await client.auth.updateUser({ password: 'the-new-password' });
    expect(updateError).toBeNull();

    const signIn = (password: string) => signedOutClient().auth.signInWithPassword({ email, password });
    expect((await signIn('the-new-password')).error).toBeNull();
    expect((await signIn('the-forgotten-password')).error?.code).toBe('invalid_credentials');
  });
});
