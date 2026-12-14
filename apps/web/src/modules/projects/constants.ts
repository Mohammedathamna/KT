/** Project value lists, shared by validation and forms. No dependencies, so forms stay small. */

export const projectStatuses = ["PLANNED", "IN_PROGRESS", "ON_HOLD", "IN_REVIEW", "COMPLETED", "CANCELLED"] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

export const milestoneStatuses = ["PLANNED", "IN_PROGRESS", "DONE"] as const;
export type MilestoneStatus = (typeof milestoneStatuses)[number];

export const taskStatuses = ["TODO", "IN_PROGRESS", "DONE"] as const;
export type TaskStatus = (typeof taskStatuses)[number];

export const PROJECTS_PAGE_SIZE = 25;
