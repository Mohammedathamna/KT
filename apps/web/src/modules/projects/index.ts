/**
 * Projects module: work for customer organizations, with milestones, tasks, link
 * deliverables and internal notes (docs/DATABASE.md 4.5, decision 0015).
 */
export { milestoneStatuses, PROJECTS_PAGE_SIZE, type ProjectStatus, projectStatuses, taskStatuses } from "./constants";
export { isActiveProject, type ProjectListQuery, projectListQuerySchema } from "./rules";
export { getActiveProjects, getOrganizationProjects, getProject, listProjects } from "./service";
export {
  AddDeliverableForm,
  AddMilestoneForm,
  AddTaskForm,
  MilestoneStatusForm,
  type ProjectDetails,
  ProjectDetailsForm,
  ProjectNoteForm,
  RemoveDeliverableForm,
  StartProjectForm,
  TaskStatusForm,
} from "./components/project-forms";
