import { randomBytes, scryptSync } from "node:crypto";

/**
 * Produces a credential password hash compatible with Better Auth / Neon Auth
 * (`saltHex:derivedKeyHex`, scrypt N=16384, r=16, p=1, dkLen=64).
 */
export function hashCredentialPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password.normalize("NFKC"), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  });
  return `${salt}:${derived.toString("hex")}`;
}
