import { randomUUID } from "node:crypto";
import { Queue } from "bullmq";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { createRedisConnection } from "@/lib/redis";
import type { AdminActor } from "@/modules/identity";
import { approveAndSendReport, regenerateReport, retryReport } from "@/modules/reports/admin";
import { takeLease } from "@/modules/reports/repository";
import { LEASE_MS, MAX_WORK_ATTEMPTS, REQUEUE_AFTER_MS, workState } from "@/modules/reports/rules";
import { generateReport, getSharedReport, sendReport, sweepReports } from "@/modules/reports/service";

/**
 * Report work must survive a lost queue and never run twice (decision 0018). PostgreSQL is
 * real; the queue and the mail server are replaced so that they can fail on demand.
 */

const world = vi.hoisted(() => ({
  redisDown: false,
  jobs: [] as { kind: string; assessmentId: string }[],
  emails: [] as { to: string; text: string }[],
  sendEmail: null as null | (() => Promise<void>),
}));

vi.mock("@/modules/identity", () => ({ assertPermission: () => undefined }));
vi.mock("@/lib/report-jobs", async (original) => ({
  ...(await original<object>()),
  enqueueReportJob: async (kind: string, assessmentId: string) => {
    if (world.redisDown) return false;
    world.jobs.push({ kind, assessmentId });
    return true;
  },
}));
vi.mock("@/modules/notifications", async () => ({
  reportReadyEmail: (await import("@/modules/notifications/templates")).reportReadyEmail,
  sendEmail: async (to: string, content: { text: string }) => {
    if (world.sendEmail) await world.sendEmail();
    world.emails.push({ to, text: content.text });
  },
}));

const db = getDb();
const context = { ip: null, userAgent: null } as never;
const later = (ms: number) => new Date(Date.now() + ms);
let actor: AdminActor;

beforeEach(async () => {
  Object.assign(world, { redisDown: false, jobs: [], emails: [], sendEmail: null });
  await db.lead.deleteMany();
  await db.user.deleteMany();
  const user = await db.user.create({ data: { email: `${randomUUID()}@example.test`, name: "Reviewer" } });
  actor = { userId: user.id } as AdminActor;
});
afterAll(() => db.$disconnect());

/** A scored assessment whose visitor asked for the report. */
async function scored(options: { contact?: boolean } = {}): Promise<string> {
  const lead = await db.lead.create({
    data: {
      source: "ASSESSMENT_FORM",
      consentAt: new Date(),
      ...(options.contact === false ? {} : { contacts: { create: { name: "Sara", email: "sara@example.test", isPrimary: true } } }),
    },
  });
  const website = await db.website.create({ data: { leadId: lead.id, inputUrl: "example.test", normalizedUrl: "https://example.test/", host: "example.test" } });
  const assessment = await db.assessment.create({
    data: {
      websiteId: website.id,
      leadId: lead.id,
      status: "SCORED",
      locale: "en",
      overallScore: 80,
      measuredAt: new Date(),
      accessTokenHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
      categories: { create: (["PERFORMANCE", "SEO", "ACCESSIBILITY", "MOBILE", "TECHNICAL_QUALITY"] as const).map((category) => ({ category, score: 80, weight: 20, status: "MEASURED" as const })) },
    },
  });
  return assessment.id;
}

const reportOf = (assessmentId: string) => db.aIReport.findUniqueOrThrow({ where: { assessmentId }, include: { shareLinks: true } });

async function draft(options: { contact?: boolean } = {}) {
  const assessmentId = await scored(options);
  expect(await generateReport(assessmentId)).toBe("draft");
  world.jobs = [];
  return { assessmentId, reportId: (await reportOf(assessmentId)).id };
}
async function approved(options: { contact?: boolean } = {}) {
  const made = await draft(options);
  expect(await approveAndSendReport(actor, made.reportId, "", context)).toBe("queued");
  return made;
}
const audits = (reportId: string, action: string) => db.auditLog.count({ where: { targetId: reportId, action } });
const activeLinks = async (assessmentId: string) => (await reportOf(assessmentId)).shareLinks.filter((link) => !link.revokedAt).length;

describe("approval while the queue is unavailable", () => {
  it("says so, keeps the approval, and the sweep sends it when the queue is back", async () => {
    const { assessmentId, reportId } = await draft();
    world.redisDown = true;
    expect(await approveAndSendReport(actor, reportId, "", context)).toBe("delayed");
    let report = await reportOf(assessmentId);
    expect(report.status).toBe("APPROVED");
    expect(workState(report, new Date())).toBe("waiting");

    expect(await sweepReports()).toEqual({ queued: 0, stopped: 0 });
    world.redisDown = false;
    expect(await sweepReports()).toEqual({ queued: 1, stopped: 0 });
    expect(world.jobs).toEqual([{ kind: "send", assessmentId }]);
    expect(await sendReport(assessmentId)).toBe("sent");
    report = await reportOf(assessmentId);
    expect(report.status).toBe("SENT");
    expect(await sweepReports(later(24 * 3600_000))).toEqual({ queued: 0, stopped: 0 });
    expect(world.emails).toHaveLength(1);
  });

  it("queues work again when Redis lost a job that had been accepted", async () => {
    await approved();
    expect((await sweepReports()).queued).toBe(0);
    expect((await sweepReports(later(REQUEUE_AFTER_MS + 1000))).queued).toBe(1);
  });
});

describe("repeated requests", () => {
  it("approves once for simultaneous clicks", async () => {
    const { assessmentId, reportId } = await draft();
    const results = await Promise.all(Array.from({ length: 5 }, () => approveAndSendReport(actor, reportId, "", context)));
    expect(results).not.toContain("refused");
    expect(world.jobs).toHaveLength(1);
    expect(await audits(reportId, "report.approved")).toBe(1);
    await Promise.all([sendReport(assessmentId), sendReport(assessmentId), sendReport(assessmentId)]);
    expect(world.emails).toHaveLength(1);
    expect(await activeLinks(assessmentId)).toBe(1);
  });

  it("does not send again from a page opened before the report was sent", async () => {
    const { assessmentId, reportId } = await approved();
    await sendReport(assessmentId);
    expect(await approveAndSendReport(actor, reportId, "", context)).toBe("refused");
    const { sentAt } = await reportOf(assessmentId);
    expect(await approveAndSendReport(actor, reportId, sentAt!.toISOString(), context)).toBe("queued");
    await sendReport(assessmentId);
    expect(await approveAndSendReport(actor, reportId, sentAt!.toISOString(), context)).toBe("refused");
    expect(world.emails).toHaveLength(2);
    expect(await activeLinks(assessmentId)).toBe(1);
  });

  it("asks for one rewrite, keeps the history, and says when it was not queued", async () => {
    const { assessmentId, reportId } = await draft();
    world.redisDown = true;
    expect(await regenerateReport(actor, reportId)).toBe("delayed");
    expect(await regenerateReport(actor, reportId)).toBe("delayed");
    world.redisDown = false;
    await sweepReports();
    await Promise.all([generateReport(assessmentId), generateReport(assessmentId)]);
    const report = await reportOf(assessmentId);
    expect(report.status).toBe("DRAFT");
    expect(report.usage).toMatchObject({ attempts: 1 });
    expect(await audits(reportId, "report.generated")).toBe(1);
    expect(await audits(reportId, "report.regenerated")).toBe(1);
  });
});

describe("writing", () => {
  it("writes one report for concurrent jobs and leaves finished reports alone", async () => {
    const assessmentId = await scored();
    const results = await Promise.all([1, 2, 3].map(() => generateReport(assessmentId)));
    expect(results.filter((result) => result === "draft")).toHaveLength(1);
    const { id } = await reportOf(assessmentId);
    expect(await audits(id, "report.generated")).toBe(1);
    await approveAndSendReport(actor, id, "", context);
    expect(await generateReport(assessmentId)).toBe("skipped");
    expect((await reportOf(assessmentId)).status).toBe("APPROVED");
  });

  it("finds a requested report whose first job never reached the queue", async () => {
    const assessmentId = await scored();
    expect(await sweepReports()).toEqual({ queued: 1, stopped: 0 });
    expect(world.jobs).toEqual([{ kind: "generate", assessmentId }]);
    expect(await generateReport(assessmentId)).toBe("draft");
  });

  it("is taken over after a worker died, and given up after too many deaths", async () => {
    const assessmentId = await scored();
    await sweepReports();
    expect(await takeLease(assessmentId, "GENERATING", new Date(), LEASE_MS)).not.toBeNull();
    expect(await generateReport(assessmentId)).toBe("skipped"); // Still held.
    const past = REQUEUE_AFTER_MS + LEASE_MS + 1000;
    expect((await sweepReports(later(past))).queued).toBe(1);
    await db.aIReport.update({ where: { assessmentId }, data: { workAttempts: MAX_WORK_ATTEMPTS, workQueuedAt: null, leaseUntil: null } });
    expect((await sweepReports()).stopped).toBe(1);
    expect((await reportOf(assessmentId)).status).toBe("FAILED");
  });
});

describe("sending", () => {
  it("tries again after a refused email, with one active link", async () => {
    const { assessmentId } = await approved();
    world.sendEmail = async () => Promise.reject(Object.assign(new Error("refused"), { code: "EENVELOPE", command: "RCPT TO", responseCode: 451 }));
    await expect(sendReport(assessmentId)).rejects.toThrow();
    world.sendEmail = null;
    expect(await sendReport(assessmentId)).toBe("sent");
    expect(world.emails).toHaveLength(1);
    expect(await activeLinks(assessmentId)).toBe(1);
  });

  it("never sends again by itself when the email may have gone out; the team decides", async () => {
    const { assessmentId, reportId } = await approved();
    world.sendEmail = async () => Promise.reject(Object.assign(new Error("lost"), { code: "ECONNECTION", command: "DATA" }));
    expect(await sendReport(assessmentId)).toBe("stopped");
    world.sendEmail = null;
    expect(await sendReport(assessmentId)).toBe("skipped");
    expect((await sweepReports(later(24 * 3600_000))).queued).toBe(0);
    const report = await reportOf(assessmentId);
    expect(report.failureReason).toBe("email_uncertain");
    expect(workState(report, new Date())).toBe("stopped");

    expect(await retryReport(actor, reportId, context)).toBe("queued");
    expect(await sendReport(assessmentId)).toBe("sent");
    expect(await activeLinks(assessmentId)).toBe(1);
    expect(await audits(reportId, "report.retried")).toBe(1);
  });

  it("does not send twice when the worker died during delivery", async () => {
    const { assessmentId } = await approved();
    await db.aIReport.update({
      where: { assessmentId },
      data: { leaseToken: randomUUID(), leaseUntil: later(-1000), deliveryStartedAt: later(-LEASE_MS) },
    });
    expect(await sendReport(assessmentId)).toBe("skipped");
    expect(await sweepReports()).toEqual({ queued: 0, stopped: 1 });
    expect(world.emails).toHaveLength(0);
    expect((await reportOf(assessmentId)).failureReason).toBe("email_uncertain");
  });

  it("emails a link that already works, and shows a missing contact to the team", async () => {
    const { assessmentId } = await approved();
    let openedDuringSend = false;
    world.sendEmail = async () => {
      openedDuringSend = (await activeLinks(assessmentId)) === 1;
    };
    await sendReport(assessmentId);
    expect(openedDuringSend).toBe(true);
    const token = /reports\/([A-Za-z0-9_-]{43})/.exec(world.emails[0]!.text)![1]!;
    expect(await getSharedReport(token)).not.toBeNull();
    await db.aIReport.update({ where: { assessmentId }, data: { status: "APPROVED" } });
    expect(await getSharedReport(token)).not.toBeNull();

    const other = await approved({ contact: false });
    expect(await sendReport(other.assessmentId)).toBe("stopped");
    expect((await reportOf(other.assessmentId)).failureReason).toBe("no_contact");
  });
});

describe("enqueueReportJob with BullMQ", () => {
  it("adds one job for one request, and answers false when Redis fails or hangs", async () => {
    const { enqueueReportJob } = await vi.importActual<typeof import("@/lib/report-jobs")>("@/lib/report-jobs");
    const connection = createRedisConnection();
    const queue = new Queue("reports-integration-test", { connection, prefix: `kt-test-${randomUUID()}` });
    try {
      const requestedAt = new Date();
      const results = await Promise.all([1, 2, 3].map(() => enqueueReportJob("send", "a", requestedAt, () => queue)));
      expect(results).toEqual([true, true, true]);
      expect(await queue.getWaitingCount()).toBe(1);
      await enqueueReportJob("send", "a", new Date(requestedAt.getTime() + 1), () => queue);
      expect(await queue.getWaitingCount()).toBe(2);
    } finally {
      await queue.obliterate({ force: true });
      await queue.close();
      await connection.quit();
    }
    expect(await enqueueReportJob("send", "a", null, () => ({ add: async () => Promise.reject(new Error("down")) }))).toBe(false);
    expect(await enqueueReportJob("send", "a", null, () => ({ add: () => new Promise(() => undefined) }) as never)).toBe(false);
  });
});
