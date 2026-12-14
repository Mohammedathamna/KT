import { describe, expect, it } from "vitest";
import {
  completedAtFor,
  isActiveProject,
  isAllowedDeliverableUrl,
  readDeliverableForm,
  readMilestoneForm,
  readProjectForm,
  readProposalChoice,
  readTaskForm,
} from "./rules";

const id = "0193b6c2-6f0a-7cc0-9d2e-7f3c2a1b4d5e";

describe("readProjectForm", () => {
  it("starts a new project as planned and reads optional values", () => {
    expect(readProjectForm({ name: " Website ", ownerId: id, startDate: "2027-01-05", targetDate: "2027-03-01" })).toEqual({
      ok: true,
      data: {
        name: "Website",
        status: "PLANNED",
        ownerId: id,
        startDate: new Date("2027-01-05T00:00:00Z"),
        targetDate: new Date("2027-03-01T00:00:00Z"),
      },
    });
  });

  it("treats an empty or unknown owner as nobody", () => {
    expect(readProjectForm({ name: "A", ownerId: "" })).toMatchObject({ ok: true, data: { ownerId: null } });
    expect(readProjectForm({ name: "A", ownerId: "not-an-id" })).toMatchObject({ ok: true, data: { ownerId: null } });
  });

  it("rejects a missing name, a bad date, a target before the start and an unknown status", () => {
    expect(readProjectForm({ name: "", startDate: "2027-02-30" })).toEqual({ ok: false, errors: { name: "required", startDate: "date" } });
    expect(readProjectForm({ name: "A", startDate: "2027-03-01", targetDate: "2027-01-01" })).toEqual({ ok: false, errors: { targetDate: "dateOrder" } });
    expect(readProjectForm({ name: "A", status: "DONE" })).toEqual({ ok: false, errors: { status: "required" } });
  });

  it("reads the chosen proposal", () => {
    expect(readProposalChoice({ proposalId: id })).toBe(id);
    expect(readProposalChoice({ proposalId: "" })).toBeNull();
  });
});

describe("project status", () => {
  const before = new Date("2026-12-01T00:00:00Z");
  const now = new Date("2026-12-14T00:00:00Z");

  it("sets, keeps and clears the completion time", () => {
    expect(completedAtFor("COMPLETED", null, now)).toEqual(now);
    expect(completedAtFor("COMPLETED", before, now)).toEqual(before);
    expect(completedAtFor("IN_PROGRESS", before, now)).toBeNull();
  });

  it("counts everything but completed and cancelled as active", () => {
    expect(isActiveProject("ON_HOLD")).toBe(true);
    expect(isActiveProject("COMPLETED")).toBe(false);
    expect(isActiveProject("CANCELLED")).toBe(false);
  });
});

describe("milestones and tasks", () => {
  it("reads a milestone", () => {
    expect(readMilestoneForm({ title: "Design", dueDate: "" })).toEqual({ ok: true, data: { title: "Design", dueDate: null } });
    expect(readMilestoneForm({ title: "x".repeat(201) })).toEqual({ ok: false, errors: { title: "tooLong" } });
  });

  it("reads a task; internal only when ticked", () => {
    expect(readTaskForm({ title: "Wireframes", milestoneId: id, isInternal: "on" })).toEqual({
      ok: true,
      data: { title: "Wireframes", milestoneId: id, assigneeId: null, dueDate: null, isInternal: true },
    });
    expect(readTaskForm({ title: "Review" })).toMatchObject({ ok: true, data: { isInternal: false } });
  });
});

describe("deliverables", () => {
  it("accepts only https links without credentials", () => {
    expect(isAllowedDeliverableUrl("https://drive.example.com/folder/1")).toBe(true);
    expect(isAllowedDeliverableUrl("http://example.com")).toBe(false);
    expect(isAllowedDeliverableUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedDeliverableUrl("https://user:secret@example.com")).toBe(false);
    expect(isAllowedDeliverableUrl("not a url")).toBe(false);
    expect(isAllowedDeliverableUrl(`https://example.com/${"a".repeat(2000)}`)).toBe(false);
  });

  it("reads the form; hidden from the customer unless ticked", () => {
    expect(readDeliverableForm({ title: "Designs", url: "https://figma.example.com/f/1" })).toEqual({
      ok: true,
      data: { title: "Designs", url: "https://figma.example.com/f/1", visibleToCustomer: false },
    });
    expect(readDeliverableForm({ title: "", url: "ftp://x" })).toEqual({ ok: false, errors: { title: "required", url: "url" } });
  });
});
