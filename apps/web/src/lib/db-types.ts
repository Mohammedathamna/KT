import type { Prisma } from "@/generated/prisma/client";

/** The Prisma client or a transaction: repositories accept either, so writes can share a transaction. */
export type DbClient = Prisma.TransactionClient;
