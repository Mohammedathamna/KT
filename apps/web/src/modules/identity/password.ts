import { hash, verify } from "@node-rs/argon2";

/**
 * Password hashing with argon2id (docs/SECURITY.md section 5). The parameters follow the
 * OWASP recommendation for argon2id: 19 MiB memory, 2 iterations, 1 degree of parallelism.
 * They are stored in the hash, so they can be raised later without breaking old hashes.
 */
const options = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export function hashPassword(password: string): Promise<string> {
  return hash(password, options);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    // A malformed stored hash never signs anyone in.
    return false;
  }
}
