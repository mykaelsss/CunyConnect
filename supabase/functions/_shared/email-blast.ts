// Rules for a Club email blast, kept free of Deno imports so Vitest can test them.

/**
 * Whether an address belongs to a fictional demo or test account, which would bounce if emailed: the seeded
 * demo.* Students, the test accounts, and reserved example domains. The blast counts these as delivered without
 * sending anything, so the demo shows a real recipient count and no stranger's inbox is ever touched.
 */
export function isDemoAddress(email: string): boolean {
  const [local = '', domain = ''] = email.toLowerCase().trim().split('@');
  return (
    local.startsWith('demo.') ||
    local === 'test.student' ||
    local === 'other.student' ||
    /(^|\.)(example\.(com|org|net|edu)|test|invalid|localhost)$/.test(domain)
  );
}

/** Splits recipients into real addresses to email and demo ones to only count. */
export function splitRecipients(emails: string[]): { real: string[]; demo: string[] } {
  const unique = [...new Set(emails.map((email) => email.trim()).filter(Boolean))];
  return { real: unique.filter((email) => !isDemoAddress(email)), demo: unique.filter(isDemoAddress) };
}
