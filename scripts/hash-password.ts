/**
 * Print scrypt$v1 hash for a plaintext password. Paste output into SQL editor.
 *
 *   npx tsx scripts/hash-password.ts 'YourNewPassword123!'
 */

import { hashPassword } from "@/lib/password";

async function main() {
  const plaintext = process.argv[2];
  if (!plaintext) {
    console.error("Usage: npx tsx scripts/hash-password.ts '<password>'");
    process.exit(1);
  }
  if (plaintext.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const hash = await hashPassword(plaintext);
  process.stdout.write(`${hash}\n`);
}

void main();
