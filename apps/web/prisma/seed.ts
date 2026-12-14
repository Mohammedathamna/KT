import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { readFileSync } from "node:fs";
import { serviceCopyFromCatalog, serviceKeys } from "../src/modules/content/service-copy";
import { ensurePasswordUser } from "./users";

/**
 * Seed data (docs/DATABASE.md section 8). Safe to run more than once: rows have fixed IDs
 * and are upserted.
 *
 * Contents:
 * - The three concept projects for Our Work (homepage specification section 9). They are
 *   CONCEPT case studies: always labeled on the website, never with client names or results.
 *   The copy is a draft for founder review (decision 0010).
 *
 * - M3: the first SUPER_ADMIN, when SEED_SUPER_ADMIN_EMAIL, SEED_SUPER_ADMIN_NAME and
 *   SEED_SUPER_ADMIN_PASSWORD are set (decision 0011). An existing account is never changed.
 *   Two-factor authentication is set up at the first sign-in. Remove the password from the
 *   environment afterwards.
 *
 * - M5: the four service pages, copied once from the message catalogs (decision 0014). A
 *   language that already has a row is left as it is, so edits made in the admin are kept.
 *
 * Not seeded: insights (no invented articles), clients, leads, measured outcomes.
 */

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required to seed the database.");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

interface Translation {
  slug: string;
  title: string;
  projectType: string;
  summary: string;
  challenge: string;
  solution: string;
  body: string;
}

interface ConceptProject {
  id: string;
  sortOrder: number;
  en: Translation;
  ar: Translation;
}

const conceptProjects: ConceptProject[] = [
  {
    id: "01939a2c-0000-7000-8000-000000000001",
    sortOrder: 1,
    en: {
      slug: "ecommerce-modernization",
      title: "E-commerce storefront modernization",
      projectType: "E-commerce",
      summary: "How we would modernize an online store that has grown slow and hard to shop on a phone.",
      challenge:
        "A typical growing online store: the catalog has expanded, the theme has been patched many times, product pages load slowly on mobile data, and customers drop off between the cart and payment.",
      solution:
        "Start with an assessment of performance, mobile usability and the checkout journey. Then rebuild the storefront on a modern component system: faster product pages, clearer search and filtering, and a shorter checkout.",
      body: "This is a concept project. It shows how Keep Track approaches e-commerce modernization; it is not work for a real client, and it shows no results because nothing was measured.\n\nThe work would follow our three stages. Discover: measure what slows the store down and where shoppers leave. Modernize: rebuild the storefront and checkout with performance and mobile shopping first. Optimize: keep measuring after launch and improve in small, regular steps.",
    },
    ar: {
      slug: "ecommerce-modernization",
      title: "تحديث واجهة متجر إلكتروني",
      projectType: "المتاجر الإلكترونية",
      summary: "كيف نحدّث متجراً إلكترونياً أصبح بطيئاً وصعب الاستخدام على الجوال.",
      challenge:
        "متجر إلكتروني نامٍ نموذجي: توسّع الكتالوج، وعُدّل القالب مرات كثيرة، وأصبحت صفحات المنتجات بطيئة على بيانات الجوال، ويتوقف العملاء بين سلة المشتريات والدفع.",
      solution:
        "نبدأ بفحص الأداء وسهولة الاستخدام على الجوال ومسار إتمام الشراء. ثم نعيد بناء واجهة المتجر على نظام مكوّنات حديث: صفحات منتجات أسرع، وبحث وتصفية أوضح، وخطوات دفع أقل.",
      body: "هذا مشروع تجريبي. يوضّح طريقة Keep Track في تحديث المتاجر الإلكترونية، وليس عملاً لعميل حقيقي، ولا يعرض نتائج لأنه لم يُقَس شيء.\n\nيمرّ العمل بمراحلنا الثلاث. الاكتشاف: نقيس ما يبطئ المتجر وأين يغادر المتسوقون. التحديث: نعيد بناء الواجهة وخطوات الدفع مع إعطاء الأولوية للأداء والتسوق عبر الجوال. التحسين: نواصل القياس بعد الإطلاق ونحسّن بخطوات صغيرة ومنتظمة.",
    },
  },
  {
    id: "01939a2c-0000-7000-8000-000000000002",
    sortOrder: 2,
    en: {
      slug: "service-business-website",
      title: "Service business website",
      projectType: "Service businesses",
      summary: "A website for a service company that explains its services clearly and turns visits into enquiries.",
      challenge:
        "A service business whose website lists everything it does on one long page. Visitors cannot tell which service fits them, the contact form is hard to find, and the site is difficult to use on a phone.",
      solution:
        "Organize the website around the customer's questions: one clear page per service, a visible way to get in touch on every page, and a mobile layout designed first rather than adapted later.",
      body: "This is a concept project. It shows how Keep Track would approach a website for a service business; it is not work for a real client and shows no results.\n\nThe focus is the lead-generation journey: a visitor should understand what the business offers, see whether it fits them, and know how to take the next step, on any device and in their language.",
    },
    ar: {
      slug: "service-business-website",
      title: "موقع لشركة خدمية",
      projectType: "الشركات الخدمية",
      summary: "موقع لشركة خدمات يشرح خدماتها بوضوح ويحوّل الزيارات إلى طلبات تواصل.",
      challenge:
        "شركة خدمية يعرض موقعها كل ما تقدمه في صفحة واحدة طويلة. لا يعرف الزائر أي خدمة تناسبه، ونموذج التواصل صعب الوصول، والموقع غير مريح على الجوال.",
      solution:
        "ننظّم الموقع حول أسئلة العميل: صفحة واضحة لكل خدمة، وطريقة تواصل ظاهرة في كل صفحة، وتصميم للجوال يُبنى أولاً بدل أن يُكيَّف لاحقاً.",
      body: "هذا مشروع تجريبي. يوضّح طريقة Keep Track في بناء موقع لشركة خدمية، وليس عملاً لعميل حقيقي، ولا يعرض نتائج.\n\nالتركيز على رحلة جذب العملاء: أن يفهم الزائر ما تقدمه الشركة، ويعرف إن كان مناسباً له، ويعرف خطوته التالية، على أي جهاز وبلغته.",
    },
  },
  {
    id: "01939a2c-0000-7000-8000-000000000003",
    sortOrder: 3,
    en: {
      slug: "corporate-website-redesign",
      title: "Corporate website redesign",
      projectType: "Corporate website",
      summary: "Redesigning an outdated corporate website into a fast, bilingual and easy-to-maintain platform.",
      challenge:
        "An established company with a website built years ago: the design no longer reflects the brand, content is hard to update, the Arabic and English versions differ, and the technology is no longer maintained.",
      solution:
        "A new design system that reflects the brand, one structure for both languages with correct right-to-left layouts, content the team can update themselves, and a modern technical base that can be maintained.",
      body: "This is a concept project. It shows how Keep Track approaches a corporate redesign; it is not work for a real client and shows no results.\n\nA redesign is more than a new look: we keep what works, fix what holds the company back, and leave a website that stays current after launch.",
    },
    ar: {
      slug: "corporate-website-redesign",
      title: "إعادة تصميم موقع مؤسسي",
      projectType: "المواقع المؤسسية",
      summary: "إعادة تصميم موقع مؤسسي قديم ليصبح سريعاً وثنائي اللغة وسهل الإدارة.",
      challenge:
        "شركة راسخة موقعها مبني منذ سنوات: التصميم لم يعد يعبّر عن هويتها، وتحديث المحتوى صعب، والنسختان العربية والإنجليزية مختلفتان، والتقنية المستخدمة لم تعد تُصان.",
      solution:
        "نظام تصميم جديد يعبّر عن الهوية، وبنية واحدة للغتين مع اتجاه صحيح من اليمين إلى اليسار، ومحتوى يستطيع الفريق تحديثه بنفسه، وأساس تقني حديث قابل للصيانة.",
      body: "هذا مشروع تجريبي. يوضّح طريقة Keep Track في إعادة تصميم المواقع المؤسسية، وليس عملاً لعميل حقيقي، ولا يعرض نتائج.\n\nإعادة التصميم أكثر من شكل جديد: نحافظ على ما ينجح، ونصلح ما يعيق الشركة، ونترك موقعاً يبقى حديثاً بعد الإطلاق.",
    },
  },
];

/** A fixed date keeps the seed reproducible. */
const publishedAt = new Date("2026-12-12T00:00:00Z");

async function seedConceptProjects() {
  for (const project of conceptProjects) {
    await db.caseStudy.upsert({
      where: { id: project.id },
      create: { id: project.id, kind: "CONCEPT", status: "PUBLISHED", publishedAt, sortOrder: project.sortOrder },
      update: { kind: "CONCEPT", sortOrder: project.sortOrder },
    });
    for (const locale of ["en", "ar"] as const) {
      const translation = project[locale];
      await db.caseStudyTranslation.upsert({
        where: { caseStudyId_locale: { caseStudyId: project.id, locale } },
        create: { caseStudyId: project.id, locale, ...translation },
        update: translation,
      });
    }
  }
  console.log(`Seeded ${conceptProjects.length} concept projects.`);
}

async function seedServices() {
  let created = 0;
  for (const locale of ["en", "ar"] as const) {
    const messages = JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), "utf8")) as {
      services: Record<string, string>;
      serviceContent: Record<string, unknown>;
    };
    for (const key of serviceKeys) {
      const copy = serviceCopyFromCatalog(key, messages.services[key] ?? key, messages.serviceContent[key]);
      if (!copy) throw new Error(`The ${locale} catalog has no complete copy for the service ${key}.`);
      const service = await db.service.upsert({ where: { key }, create: { key }, update: {}, select: { id: true } });
      const existing = await db.serviceTranslation.findUnique({ where: { serviceId_locale: { serviceId: service.id, locale } }, select: { id: true } });
      if (existing) continue;
      await db.serviceTranslation.create({ data: { serviceId: service.id, locale, ...copy } });
      created += 1;
    }
  }
  console.log(created > 0 ? `Seeded ${created} service translations from the catalogs.` : "Service translations already exist; left unchanged.");
}

async function seedSuperAdmin() {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL?.trim();
  const name = process.env.SEED_SUPER_ADMIN_NAME?.trim();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  if (!email || !name || !password) {
    console.log("No SUPER_ADMIN seeded (SEED_SUPER_ADMIN_EMAIL, _NAME and _PASSWORD are not all set).");
    return;
  }
  const result = await ensurePasswordUser(db, { email, name, password, platformRole: "SUPER_ADMIN" });
  console.log(result === "created" ? "Created the first SUPER_ADMIN." : "The SUPER_ADMIN already exists; left unchanged.");
}

try {
  await seedConceptProjects();
  await seedServices();
  await seedSuperAdmin();
} finally {
  await db.$disconnect();
}
