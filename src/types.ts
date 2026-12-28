export type RulePattern = 'none' | 'lined' | 'dot-grid' | 'graph' | 'legal';
export type FontStyle = 'editorial' | 'clean' | 'typewriter';
export type ThemeMode = 'light' | 'dark';
export type PhoneChannel = 'none' | 'whatsapp' | 'sms' | 'both';
export type ReminderChannel = 'in_app' | 'browser' | 'whatsapp' | 'sms';
export type ReminderRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type ReminderPriority = 'low' | 'medium' | 'high';
export type ReminderStatus = 'pending' | 'snoozed' | 'completed';
export type WorkspaceView = 'all' | 'pinned' | 'reminders' | 'folder' | 'category';

export interface TextureAsset {
  key: string;
  label: string;
  url: string | null;
  defaultScale: number;
}

export interface ThemeDefinition {
  id: string;
  name: string;
  description: string;
  isBuiltIn?: boolean;
  mode: ThemeMode;
  deskBg: string;
  paperBg: string;
  surfaceBg: string;
  surfaceHover: string;
  borderCol: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentInk: string;
  rulePattern: RulePattern;
  ruleColor: string;
  fontStyle: FontStyle;
  textureKey: string;
  textureOpacity: number;
  crinkleIntensity: number;
  paperScale: number;
}

export interface Folder {
  id: string;
  ownerId: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  dueAt?: string;
}

export interface RoadmapStep {
  id: string;
  phase: string;
  title: string;
  detail: string;
  suggestedDays: number;
  priority: ReminderPriority;
}

export interface Note {
  id: string;
  ownerId: string;
  folderId: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  isPinned: boolean;
  checklist: ChecklistItem[];
  roadmap: RoadmapStep[];
  summary: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Attachment {
  id: string;
  ownerId: string;
  noteId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  hasLocalBlob: boolean;
  createdAtMs: number;
}

export interface Reminder {
  id: string;
  ownerId: string;
  noteId: string;
  noteTitle: string;
  title: string;
  dueAt: string; // ISO UTC string
  timezone: string;
  recurrence: ReminderRecurrence;
  priority: ReminderPriority;
  channel: ReminderChannel;
  status: ReminderStatus;
  notifiedAt: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserPreferences {
  ownerId: string;
  activeThemeId: string;
  timezone: string;
  phoneChannel: PhoneChannel;
  phoneNumber: string;
  browserPushEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface AiRoadmapResponse {
  summary: string;
  suggestedCategory: string;
  suggestedTags: string[];
  milestones: Array<{
    phase: string;
    title: string;
    detail: string;
    suggestedDays: number;
    priority: ReminderPriority;
  }>;
  quickTasks: Array<{
    text: string;
    dueInDays: number;
  }>;
}

export interface AiCategorizeResponse {
  category: string;
  tags: string[];
  summary: string;
}

export interface AiExtractTasksResponse {
  tasks: Array<{
    title: string;
    dueAtIso: string;
    priority: ReminderPriority;
    recurrence: ReminderRecurrence;
  }>;
}

export interface AiSummarizeResponse {
  summary: string;
  keyTakeaways: string[];
  nextQuestion: string;
}
