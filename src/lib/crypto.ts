import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  type CipherGCM,
  type DecipherGCM,
} from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;

let cachedKey: Buffer | null = null;

function getMasterKey(): Buffer {
  if (cachedKey) return cachedKey;

  const raw = process.env.MASTER_KEY;
  if (!raw) {
    throw new Error("MASTER_KEY env var is not set");
  }

  const key = Buffer.from(raw, "hex");
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `MASTER_KEY must be ${KEY_BYTES} bytes (${KEY_BYTES * 2} hex chars); got ${key.length} bytes`,
    );
  }

  cachedKey = key;
  return key;
}

export type EncryptedPayload = {
  value: Buffer;
  iv: Buffer;
  authTag: Buffer;
};

export function encryptString(plaintext: string): EncryptedPayload {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, getMasterKey(), iv) as CipherGCM;
  const value = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return { value, iv, authTag };
}

export function decryptString(payload: EncryptedPayload): string {
  const decipher = createDecipheriv(ALGO, getMasterKey(), payload.iv) as DecipherGCM;
  decipher.setAuthTag(payload.authTag);
  const plain = Buffer.concat([decipher.update(payload.value), decipher.final()]);
  return plain.toString("utf8");
}

export function isCryptoConfigured(): boolean {
  try {
    getMasterKey();
    return true;
  } catch {
    return false;
  }
}
