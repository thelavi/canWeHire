#!/usr/bin/env node
// Usage: node scripts/hash-password.mjs <plaintext>
// Prints a `scrypt$v1$<salt>$<hash>` string compatible with lib/password.ts.

import { randomBytes, scrypt as scryptCb } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);
const KEY_LEN = 64;
const SALT_BYTES = 16;
const VERSION = "scrypt$v1";

const [, , plaintext] = process.argv;
if (!plaintext) {
  console.error("Usage: node scripts/hash-password.mjs <plaintext>");
  process.exit(1);
}
if (plaintext.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

const salt = randomBytes(SALT_BYTES);
const derived = await scrypt(plaintext, salt, KEY_LEN);
console.log(`${VERSION}$${salt.toString("hex")}$${derived.toString("hex")}`);
