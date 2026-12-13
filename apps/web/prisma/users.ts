import type { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword, PASSWORD_MIN_LENGTH } from "../src/modules/identity/password";

/**
 * Creates a user who signs in with a password, in the shape Better Auth expects
 * (decision 0011): the argon2id hash is stored on a "credential" Account.
 * Existing users are left alone, except that `resetTwoFactor` clears their two-factor setup.
 */
export async function ensurePasswordUser(
  db: PrismaClient,
  input: {
    email: string;
    name: string;
    password: string;
    platformRole: "SUPER_ADMIN" | "STAFF" | null;
    resetTwoFactor?: boolean;
  },
): Promise<"created" | "exists"> {
  const email = input.email.trim().toLowerCase();
  if (input.password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`The password for ${email} must have at least ${PASSWORD_MIN_LENGTH} characters.`);
  }

  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    if (input.resetTwoFactor) {
      await db.$transaction([
        db.twoFactor.deleteMany({ where: { userId: existing.id } }),
        db.session.deleteMany({ where: { userId: existing.id } }),
        db.user.update({ where: { id: existing.id }, data: { twoFactorEnabled: false } }),
      ]);
    }
    return "exists";
  }

  const passwordHash = await hashPassword(input.password);
  await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email, name: input.name, emailVerified: true, platformRole: input.platformRole },
    });
    await tx.account.create({
      data: { userId: user.id, providerId: "credential", accountId: user.id, password: passwordHash },
    });
  });
  return "created";
}
