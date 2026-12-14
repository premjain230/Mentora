export type CollabSection =
  | "overview"
  | "dashboard"
  | "chat"
  | "research"
  | "planning"
  | "library"
  | "projects"
  | "activity"
  | "members"
  | "settings";

export interface MemberPermissions {
  viewDashboard: boolean;
  viewProjects: boolean;
  editProjects: boolean;
  accessResearch: boolean;
  accessResources: boolean;
  inviteMembers: boolean;
  manageSettings: boolean;
}

export interface MemberPrivacySettings {
  dashboardVisibility: "everyone" | "selected" | "private";
  selectedViewerUids: string[];
  allowViewDashboard: boolean;
  allowViewActivity: boolean;
  allowViewProjects: boolean;
  allowViewContributions: boolean;
  allowViewProfile: boolean;
  allowMentions: boolean;
  allowCollabRequests: boolean;
}

export interface CollabMember {
  uid: string;
  role: "owner" | "admin" | "member";
  displayName: string;
  username?: string | null;
  photoURL?: string | null;
  joinedAt?: string | null;
  permissions: MemberPermissions;
  canViewDashboard?: boolean;
  allowViewProfile?: boolean;
}

export interface CollabWorkspaceData {
  id: string;
  name: string;
  description: string;
  topic: string;
  ownerId: string;
  memberIds: string[];
  members: Record<string, CollabMember>;
  defaultPermissions: MemberPermissions;
  sharedGoals: Array<{
    id: string;
    title: string;
    done: boolean;
    createdByName?: string;
    completedByName?: string | null;
  }>;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CollabProject {
  id: string;
  title: string;
  description: string;
  deadline: string;
  status: string;
  progressPct: number;
  assigneeUids: string[];
  tasks: Array<{
    id: string;
    title: string;
    done: boolean;
    assigneeName?: string;
    deadline?: string;
  }>;
  createdBy: string;
  createdByName: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CollabResearch {
  id: string;
  title: string;
  query: string;
  summary: string;
  findings: Array<{
    id: string;
    title: string;
    content: string;
    sourceUrl?: string | null;
    addedByName: string;
    createdAt: string;
  }>;
  createdBy: string;
  createdByName: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CollabPlan {
  id: string;
  title: string;
  goal: string;
  milestones: Array<{
    id: string;
    title: string;
    description: string;
    done: boolean;
    completedByName?: string | null;
  }>;
  progressPct: number;
  createdBy: string;
  createdByName: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CollabLibraryItem {
  id: string;
  title: string;
  kind: "note" | "link" | "snippet";
  url?: string | null;
  content: string;
  tags: string[];
  addedByUid: string;
  addedByName: string;
  createdAt: string | null;
}

export interface CollabActivityItem {
  id: string;
  actorUid: string;
  actorName: string;
  type: string;
  summary: string;
  targetType: string;
  targetId: string;
  createdAt: string | null;
}

export interface CollabOverviewPayload {
  workspace: CollabWorkspaceData;
  myRole: "owner" | "admin" | "member";
  myPermissions: MemberPermissions;
  myPrivacy: MemberPrivacySettings;
  members: CollabMember[];
  projects: CollabProject[];
  research: CollabResearch[];
  plans: CollabPlan[];
  library: CollabLibraryItem[];
  activity: CollabActivityItem[];
  pendingInvites: Array<{ id: string; inviteeId: string; inviteeName: string; createdAt: string | null }>;
}
