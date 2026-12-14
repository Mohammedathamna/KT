import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { RequestContext } from "@/lib/request-context";
import { recordAudit } from "@/modules/audit";
import { type CaseStudyInput, contentLocales, type InsightInput } from "./admin-form";
import type { ServiceCopy } from "./service-copy";

/**
 * Database access for content management (decision 0014). A save writes the item, its
 * translations and the audit entry in one transaction. A language left empty in the form is
 * removed from the item; items themselves are never deleted (archive instead).
 */

export type SaveOutcome = { status: "saved"; id: string } | { status: "slugTaken"; locale: "en" | "ar" | null } | { status: "notFound" };

/** A slug taken between the check and the save (two saves at once): the language is not known. */
function slugRace(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && JSON.stringify(error.meta ?? {}).includes("slug");
}

export function listCaseStudiesForAdmin() {
  return getDb().caseStudy.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: { id: true, kind: true, status: true, publishedAt: true, updatedAt: true, translations: { select: { locale: true, title: true, slug: true } } },
  });
}

export function findCaseStudyForEdit(id: string) {
  return getDb().caseStudy.findUnique({ where: { id }, include: { translations: true } });
}

export function listInsightsForAdmin() {
  return getDb().insightPost.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, publishedAt: true, updatedAt: true, translations: { select: { locale: true, title: true, slug: true } } },
  });
}

export function findInsightForEdit(id: string) {
  return getDb().insightPost.findUnique({ where: { id }, include: { translations: true } });
}

export function listServicesForAdmin() {
  return getDb().service.findMany({ select: { key: true, updatedAt: true, translations: { select: { locale: true, title: true } } } });
}

export function findServiceForEdit(key: string) {
  return getDb().service.findUnique({ where: { key }, include: { translations: true } });
}

/** Which language's slug is already used by another item (checked before saving, for a clear message). */
async function takenSlug(
  tx: Prisma.TransactionClient,
  model: "caseStudy" | "insight",
  ownerId: string | null,
  translations: Partial<Record<"en" | "ar", { slug: string }>>,
): Promise<"en" | "ar" | null> {
  for (const locale of contentLocales) {
    const slug = translations[locale]?.slug;
    if (!slug) continue;
    const other =
      model === "caseStudy"
        ? await tx.caseStudyTranslation.findUnique({ where: { locale_slug: { locale, slug } }, select: { caseStudyId: true } }).then((row) => row?.caseStudyId)
        : await tx.insightPostTranslation.findUnique({ where: { locale_slug: { locale, slug } }, select: { postId: true } }).then((row) => row?.postId);
    if (other && other !== ownerId) return locale;
  }
  return null;
}

export async function saveCaseStudy(id: string | null, input: CaseStudyInput, actorId: string, context: RequestContext): Promise<SaveOutcome> {
  try {
    return await getDb().$transaction(async (tx) => {
      if (id && !(await tx.caseStudy.findUnique({ where: { id }, select: { id: true } }))) return { status: "notFound" } as const;
      const taken = await takenSlug(tx, "caseStudy", id, input.translations);
      if (taken) return { status: "slugTaken", locale: taken } as const;
      const data = {
        kind: input.kind,
        status: input.status,
        publishedAt: input.publishedAt,
        clientPermissionAt: input.clientPermissionAt,
        sortOrder: input.sortOrder,
        measuredOutcomes: input.measuredOutcomes.length > 0 ? (input.measuredOutcomes as Prisma.InputJsonValue) : Prisma.DbNull,
      };
      const item = id ? await tx.caseStudy.update({ where: { id }, data, select: { id: true } }) : await tx.caseStudy.create({ data, select: { id: true } });
      for (const locale of contentLocales) {
        const translation = input.translations[locale];
        if (translation) {
          await tx.caseStudyTranslation.upsert({
            where: { caseStudyId_locale: { caseStudyId: item.id, locale } },
            create: { caseStudyId: item.id, locale, ...translation },
            update: translation,
          });
        } else {
          await tx.caseStudyTranslation.deleteMany({ where: { caseStudyId: item.id, locale } });
        }
      }
      await recordAudit(
        {
          actorId,
          action: id ? "content.updated" : "content.created",
          targetType: "CaseStudy",
          targetId: item.id,
          metadata: { status: input.status, kind: input.kind, languages: Object.keys(input.translations) },
          context,
        },
        tx,
      );
      return { status: "saved", id: item.id } as const;
    });
  } catch (error) {
    if (slugRace(error)) return { status: "slugTaken", locale: null };
    throw error;
  }
}

export async function saveInsight(id: string | null, input: InsightInput, actorId: string, context: RequestContext): Promise<SaveOutcome> {
  try {
    return await getDb().$transaction(async (tx) => {
      if (id && !(await tx.insightPost.findUnique({ where: { id }, select: { id: true } }))) return { status: "notFound" } as const;
      const taken = await takenSlug(tx, "insight", id, input.translations);
      if (taken) return { status: "slugTaken", locale: taken } as const;
      const data = { status: input.status, publishedAt: input.publishedAt };
      const item = id ? await tx.insightPost.update({ where: { id }, data, select: { id: true } }) : await tx.insightPost.create({ data, select: { id: true } });
      for (const locale of contentLocales) {
        const translation = input.translations[locale];
        if (translation) {
          await tx.insightPostTranslation.upsert({
            where: { postId_locale: { postId: item.id, locale } },
            create: { postId: item.id, locale, ...translation },
            update: translation,
          });
        } else {
          await tx.insightPostTranslation.deleteMany({ where: { postId: item.id, locale } });
        }
      }
      await recordAudit(
        {
          actorId,
          action: id ? "content.updated" : "content.created",
          targetType: "InsightPost",
          targetId: item.id,
          metadata: { status: input.status, languages: Object.keys(input.translations) },
          context,
        },
        tx,
      );
      return { status: "saved", id: item.id } as const;
    });
  } catch (error) {
    if (slugRace(error)) return { status: "slugTaken", locale: null };
    throw error;
  }
}

export async function saveService(key: string, copy: Record<"en" | "ar", ServiceCopy>, actorId: string, context: RequestContext) {
  await getDb().$transaction(async (tx) => {
    const service = await tx.service.upsert({ where: { key }, create: { key }, update: { updatedAt: new Date() }, select: { id: true } });
    for (const locale of contentLocales) {
      const data = { ...copy[locale], deliverables: [...copy[locale].deliverables], includes: [...copy[locale].includes] };
      await tx.serviceTranslation.upsert({
        where: { serviceId_locale: { serviceId: service.id, locale } },
        create: { serviceId: service.id, locale, ...data },
        update: data,
      });
    }
    await recordAudit({ actorId, action: "content.updated", targetType: "Service", targetId: service.id, metadata: { key }, context }, tx);
  });
}
