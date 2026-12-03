// Domain types mirroring the SQL schema in supabase/migrations.
export type WorkspaceRole = "owner" | "admin" | "member";
export type ProjectStatus = "planning" | "active" | "submitted" | "completed" | "archived";
export type MilestoneStatus = "pending" | "in_progress" | "completed";
export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "low" | "medium" | "high";
export type ColorKey = "violet" | "blue" | "mint" | "peach" | "pink" | "amber" | "slate";
export type ThemePreference = "light" | "dark" | "system";
export interface NotificationPreferences {
  taskAssignments: boolean; taskMentions: boolean; messageMentions: boolean; taskComments: boolean;
  projectActivity: boolean; deadlineReminders: boolean; milestoneReminders: boolean;
}
export interface AiPreferences {
  language: "auto" | "id" | "en";
  style: "auto" | "simple" | "step" | "detailed";
  level: "auto" | "beginner" | "intermediate" | "advanced";
  interests: string;
  goals: string;
}
export interface AccountPreferences { theme: ThemePreference; notifications: NotificationPreferences; ai?: AiPreferences }

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  created_at: string;
  preferences?: AccountPreferences;
}

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: ColorKey;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceWithRole extends Workspace {
  role: WorkspaceRole;
}

export interface Member {
  user_id: string;
  role: WorkspaceRole;
  joined_at: string;
  profile: Pick<Profile, "id" | "email" | "full_name" | "avatar_url">;
}

export interface Invite {
  id: string;
  workspace_id: string;
  email: string | null;
  role: WorkspaceRole;
  max_uses: number | null;
  use_count: number;
  expires_at: string;
  revoked_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Project {
  id: string;
  workspace_id: string;
  name: string;
  competition_name: string | null;
  category: string | null;
  organizer: string | null;
  description: string | null;
  competition_info: string | null;
  icon: string;
  color: ColorKey;
  registration_deadline: string | null;
  submission_deadline: string | null;
  status: ProjectStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: MilestoneStatus;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  project_id: string;
  workspace_id: string;
  title: string;
  description: string | null;
  assignee_id: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
  position: number;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  source_message_id?: string | null;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string | null;
  body: string;
  mentioned_user_ids?: string[];
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  workspace_id: string;
  project_id: string | null;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface InvitePreview {
  workspace_id: string | null;
  workspace_name: string | null;
  workspace_icon: string | null;
  workspace_color: ColorKey | null;
  role: WorkspaceRole | null;
  inviter_name: string | null;
  expires_at: string | null;
  member_count: number | null;
  email_restricted: boolean | null;
  status: "valid" | "expired" | "revoked" | "used" | "invalid";
  already_member: boolean;
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

// ─── P02: communication ────────────────────────────────────────────────────
export interface Channel {
  id: string;
  workspace_id: string;
  project_id: string | null;
  name: string;
  description: string | null;
  is_default: boolean;
  created_by: string | null;
  last_message_at: string | null;
  created_at: string;
}

export interface MessageRow {
  id: string;
  channel_id: string;
  workspace_id: string;
  sender_id: string | null;
  body: string;
  reply_to_id: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface ChatMessage extends MessageRow {
  mentions: string[];
  reply: { id: string; sender_id: string | null; body: string; deleted: boolean } | null;
  tasks: { id: string; title: string; project_id: string; status: TaskStatus }[];
  /** Client-only state for optimistic sends. */
  pending?: boolean;
  failed?: boolean;
}

export interface MessageSearchResult {
  id: string;
  channel_id: string;
  channel_name: string;
  sender_id: string | null;
  body: string;
  created_at: string;
}

// ─── P03: notifications ────────────────────────────────────────────────────
export type NotificationType =
  | "TASK_ASSIGNED"
  | "TASK_MENTIONED"
  | "TASK_STATUS_UPDATED"
  | "TASK_COMMENTED"
  | "MESSAGE_MENTIONED"
  | "PROJECT_DEADLINE_APPROACHING"
  | "MILESTONE_DEADLINE_APPROACHING"
  | "WORKSPACE_INVITATION"
  | "TASK_DEADLINE_APPROACHING";

export interface AppNotification {
  id: string;
  recipient_id: string;
  workspace_id: string | null;
  actor_id: string | null;
  type: NotificationType;
  title: string;
  body: string | null;
  entity_type: string;
  entity_id: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

// ─── P05: resources & deliverables ─────────────────────────────────────────
export type ResourceKind = "file" | "link";
export type ResourceCategory = "research" | "documents" | "proposal" | "design" | "prototype" | "presentation" | "submission" | "other";
export type DeliverableStatus = "not_started" | "in_progress" | "in_review" | "approved" | "submitted";

export interface Resource {
  id: string;
  workspace_id: string;
  project_id: string;
  task_id: string | null;
  deliverable_id: string | null;
  kind: ResourceKind;
  category: ResourceCategory;
  title: string;
  description: string | null;
  file_name: string | null;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  external_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Deliverable {
  id: string;
  workspace_id: string;
  project_id: string;
  title: string;
  description: string | null;
  assignee_id: string | null;
  status: DeliverableStatus;
  due_at: string | null;
  position: number;
  reviewer_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}
