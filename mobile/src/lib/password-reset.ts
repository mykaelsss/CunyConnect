/**
 * Remembers that a Student verified a password reset code but has not chosen a new password yet,
 * so closing the app on that screen does not let them skip it.
 * It is kept next to the saved session: in expo-sqlite's localStorage on phones and the browser's on web.
 */
const PENDING_RESET_KEY = 'cuny-connect.password-reset-pending';

function storage(): Storage | null {
  // Static web rendering has no localStorage; nothing is signed in there anyway.
  return typeof localStorage !== 'undefined' ? localStorage : null;
}

export function markPasswordResetPending(studentId: string) {
  storage()?.setItem(PENDING_RESET_KEY, studentId);
}

export function isPasswordResetPending(studentId: string): boolean {
  return storage()?.getItem(PENDING_RESET_KEY) === studentId;
}

export function clearPasswordResetPending() {
  storage()?.removeItem(PENDING_RESET_KEY);
}
