import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { DEFAULT_THEME_ID } from './themes.ts';
import { addDaysIso, getLocalTimezone } from './format.ts';
import type {
  Attachment,
  ChecklistItem,
  Folder,
  Note,
  Reminder,
  RoadmapStep,
  ThemeDefinition,
  UserPreferences,
} from '../types.ts';

const GUEST_STORAGE_KEY = 'folio_guest_workspace_v1';

export function makeSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'id';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${cleanPrefix}-${Date.now().toString(36)}-${rand}`.slice(0, 64);
}

export function tsToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

function clampStr(val: string, max: number): string {
  return String(val ?? '').slice(0, max);
}

function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return items.slice(0, 60).map((item) => ({
    id: makeSafeId('chk').length > 0 ? clampStr(item.id || makeSafeId('chk'), 64) : makeSafeId('chk'),
    text: clampStr(item.text, 240),
    done: Boolean(item.done),
    ...(item.dueAt ? { dueAt: clampStr(item.dueAt, 40) } : {}),
  }));
}

function sanitizeRoadmap(items: RoadmapStep[]): RoadmapStep[] {
  return items.slice(0, 20).map((step) => ({
    id: clampStr(step.id || makeSafeId('rm'), 64),
    phase: clampStr(step.phase || 'Step', 40),
    title: clampStr(step.title || 'Untitled milestone', 160),
    detail: clampStr(step.detail || '', 600),
    suggestedDays: Math.max(0, Math.min(365, Math.round(Number(step.suggestedDays) || 0))),
    priority: step.priority === 'high' || step.priority === 'low' ? step.priority : 'medium',
  }));
}

function sanitizeTags(tags: string[]): string[] {
  return tags
    .map((t) => clampStr(t.trim().toLowerCase().replace(/^#/, ''), 40))
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .slice(0, 10);
}

// --- Firestore Writes ---

export async function savePreferencesDoc(uid: string, prefs: Omit<UserPreferences, 'ownerId'>) {
  const path = `users/${uid}/private/preferences`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'preferences'), {
      ownerId: uid,
      activeThemeId: clampStr(prefs.activeThemeId || DEFAULT_THEME_ID, 128),
      timezone: clampStr(prefs.timezone || getLocalTimezone(), 64),
      phoneChannel: prefs.phoneChannel,
      phoneNumber: clampStr(prefs.phoneNumber || '', 32),
      browserPushEnabled: Boolean(prefs.browserPushEnabled),
      quietHoursStart: clampStr(prefs.quietHoursStart || '22:00', 8),
      quietHoursEnd: clampStr(prefs.quietHoursEnd || '07:00', 8),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createFolderDoc(uid: string, folder: Folder) {
  const path = `users/${uid}/folders/${folder.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'folders', folder.id), {
      ownerId: uid,
      name: clampStr(folder.name.trim() || 'Untitled Folder', 80),
      color: clampStr(folder.color || '#824d14', 16),
      sortOrder: Number.isFinite(folder.sortOrder) ? folder.sortOrder : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFolderDoc(uid: string, folderId: string, patch: { name?: string; color?: string; sortOrder?: number }) {
  const path = `users/${uid}/folders/${folderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'folders', folderId), {
      ...(patch.name !== undefined ? { name: clampStr(patch.name.trim() || 'Untitled Folder', 80) } : {}),
      ...(patch.color !== undefined ? { color: clampStr(patch.color, 16) } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteFolderDoc(uid: string, folderId: string) {
  const path = `users/${uid}/folders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'folders', folderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createNoteDoc(uid: string, note: Note) {
  const path = `users/${uid}/notes/${note.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notes', note.id), {
      ownerId: uid,
      folderId: clampStr(note.folderId || '', 128),
      title: clampStr(note.title || '', 200),
      content: clampStr(note.content || '', 100000),
      category: clampStr(note.category || '', 60),
      tags: sanitizeTags(note.tags || []),
      isPinned: Boolean(note.isPinned),
      checklist: sanitizeChecklist(note.checklist || []),
      roadmap: sanitizeRoadmap(note.roadmap || []),
      summary: clampStr(note.summary || '', 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateNoteDoc(
  uid: string,
  noteId: string,
  patch: Partial<Pick<Note, 'title' | 'content' | 'folderId' | 'category' | 'tags' | 'isPinned' | 'checklist' | 'roadmap' | 'summary'>>
) {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) payload.title = clampStr(patch.title, 200);
    if (patch.content !== undefined) payload.content = clampStr(patch.content, 100000);
    if (patch.folderId !== undefined) payload.folderId = clampStr(patch.folderId, 128);
    if (patch.category !== undefined) payload.category = clampStr(patch.category, 60);
    if (patch.tags !== undefined) payload.tags = sanitizeTags(patch.tags);
    if (patch.isPinned !== undefined) payload.isPinned = Boolean(patch.isPinned);
    if (patch.checklist !== undefined) payload.checklist = sanitizeChecklist(patch.checklist);
    if (patch.roadmap !== undefined) payload.roadmap = sanitizeRoadmap(patch.roadmap);
    if (patch.summary !== undefined) payload.summary = clampStr(patch.summary, 2000);
    await updateDoc(doc(db, 'users', uid, 'notes', noteId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteNoteDoc(uid: string, noteId: string) {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createAttachmentDoc(uid: string, attachment: Attachment) {
  const path = `users/${uid}/notes/${attachment.noteId}/attachments/${attachment.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notes', attachment.noteId, 'attachments', attachment.id), {
      ownerId: uid,
      noteId: attachment.noteId,
      name: clampStr(attachment.name || 'file', 200),
      mimeType: clampStr(attachment.mimeType || 'application/octet-stream', 100),
      sizeBytes: Math.max(0, Math.min(25_000_000, Math.round(attachment.sizeBytes || 0))),
      extractedText: clampStr(attachment.extractedText || '', 40000),
      hasLocalBlob: Boolean(attachment.hasLocalBlob),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteAttachmentDoc(uid: string, noteId: string, attachmentId: string) {
  const path = `users/${uid}/notes/${noteId}/attachments/${attachmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId, 'attachments', attachmentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createReminderDoc(uid: string, reminder: Reminder) {
  const path = `users/${uid}/reminders/${reminder.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reminders', reminder.id), {
      ownerId: uid,
      noteId: clampStr(reminder.noteId || '', 128),
      noteTitle: clampStr(reminder.noteTitle || '', 200),
      title: clampStr(reminder.title.trim() || 'Reminder', 200),
      dueAt: clampStr(reminder.dueAt, 40),
      timezone: clampStr(reminder.timezone || getLocalTimezone(), 64),
      recurrence: reminder.recurrence,
      priority: reminder.priority,
      channel: reminder.channel,
      status: reminder.status,
      notifiedAt: clampStr(reminder.notifiedAt || '', 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateReminderDoc(
  uid: string,
  reminderId: string,
  patch: Partial<Pick<Reminder, 'status' | 'dueAt' | 'notifiedAt' | 'title' | 'timezone' | 'recurrence' | 'priority' | 'channel' | 'noteId' | 'noteTitle'>>
) {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.dueAt !== undefined) payload.dueAt = clampStr(patch.dueAt, 40);
    if (patch.notifiedAt !== undefined) payload.notifiedAt = clampStr(patch.notifiedAt, 40);
    if (patch.title !== undefined) payload.title = clampStr(patch.title.trim() || 'Reminder', 200);
    if (patch.timezone !== undefined) payload.timezone = clampStr(patch.timezone, 64);
    if (patch.recurrence !== undefined) payload.recurrence = patch.recurrence;
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if (patch.channel !== undefined) payload.channel = patch.channel;
    if (patch.noteId !== undefined) payload.noteId = clampStr(patch.noteId, 128);
    if (patch.noteTitle !== undefined) payload.noteTitle = clampStr(patch.noteTitle, 200);
    await updateDoc(doc(db, 'users', uid, 'reminders', reminderId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteReminderDoc(uid: string, reminderId: string) {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', reminderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCustomThemeDoc(uid: string, theme: ThemeDefinition) {
  const path = `users/${uid}/themes/${theme.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'themes', theme.id), {
      ownerId: uid,
      name: clampStr(theme.name.trim() || 'Custom Theme', 60),
      description: clampStr(theme.description || '', 160),
      mode: theme.mode === 'dark' ? 'dark' : 'light',
      deskBg: clampStr(theme.deskBg, 20),
      paperBg: clampStr(theme.paperBg, 20),
      surfaceBg: clampStr(theme.surfaceBg, 20),
      surfaceHover: clampStr(theme.surfaceHover, 20),
      borderCol: clampStr(theme.borderCol, 30),
      ink: clampStr(theme.ink, 20),
      inkMuted: clampStr(theme.inkMuted, 20),
      accent: clampStr(theme.accent, 20),
      accentInk: clampStr(theme.accentInk, 20),
      rulePattern: theme.rulePattern,
      ruleColor: clampStr(theme.ruleColor, 40),
      fontStyle: theme.fontStyle,
      textureKey: clampStr(theme.textureKey, 40),
      textureOpacity: Math.min(1, Math.max(0, Number(theme.textureOpacity) || 0)),
      crinkleIntensity: Math.min(1, Math.max(0, Number(theme.crinkleIntensity) || 0)),
      paperScale: Math.min(1.8, Math.max(1, Number(theme.paperScale) || 1.08)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCustomThemeDoc(uid: string, themeId: string) {
  const path = `users/${uid}/themes/${themeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'themes', themeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Local Guest Workspace ---

export interface GuestWorkspaceState {
  folders: Folder[];
  notes: Note[];
  reminders: Reminder[];
  attachments: Attachment[];
  customThemes: ThemeDefinition[];
  preferences: UserPreferences;
}

export function createStarterWorkspace(ownerId = 'guest'): GuestWorkspaceState {
  const now = Date.now();
  const tz = getLocalTimezone();
  const folderProjectsId = makeSafeId('fld');
  const folderIdeasId = makeSafeId('fld');
  const noteId = makeSafeId('note');

  const folders: Folder[] = [
    {
      id: folderProjectsId,
      ownerId,
      name: 'Projects',
      color: '#824d14',
      sortOrder: 0,
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: folderIdeasId,
      ownerId,
      name: 'Reading & Notes',
      color: '#2c4a3e',
      sortOrder: 1,
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];

  const notes: Note[] = [
    {
      id: noteId,
      ownerId,
      folderId: folderProjectsId,
      title: 'Interactive Notepad Launch Plan',
      content:
        'Building a calm, tactile notepad that actually helps finish work instead of becoming another forgotten list.\n\nGoals for this month:\n- Polish the vintage crinkly yellow paper look and make sure every theme swaps instantaneously.\n- Keep notes organized inside folders and clear categories so searching takes seconds.\n- Turn rough notes into step-by-step roadmaps with AI before scheduling reminders.\n- Prepare notification preferences so WhatsApp or SMS delivery can plug in once phone verification is ready.\n\nTry clicking Theme Studio in the toolbar to switch paper textures or design your own theme, or open AI Planner to generate a custom roadmap straight from this note.',
      category: 'Product',
      tags: ['roadmap', 'themes', 'launch'],
      isPinned: true,
      checklist: [
        { id: makeSafeId('chk'), text: 'Test switching between Vintage Crinkly and Blueprint Vellum', done: false },
        { id: makeSafeId('chk'), text: 'Create a custom paper theme in Theme Studio', done: false },
        { id: makeSafeId('chk'), text: 'Generate an AI roadmap from this note', done: false },
      ],
      roadmap: [
        {
          id: makeSafeId('rm'),
          phase: 'Phase 1',
          title: 'Organize notes & folders',
          detail: 'Group ongoing work into dedicated folders and tag notes for instant recall.',
          suggestedDays: 1,
          priority: 'high',
        },
        {
          id: makeSafeId('rm'),
          phase: 'Phase 2',
          title: 'Schedule timezone-aware reminders',
          detail: 'Enable browser alerts and set concrete due times on high-priority checklist items.',
          suggestedDays: 3,
          priority: 'medium',
        },
        {
          id: makeSafeId('rm'),
          phase: 'Phase 3',
          title: 'Connect phone notifications later',
          detail: 'Review WhatsApp/SMS template rules and save preferred delivery hours.',
          suggestedDays: 10,
          priority: 'low',
        },
      ],
      summary: 'A tactile workspace combining customizable paper themes, structured reminders, file context, and AI-generated roadmaps.',
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];

  const reminders: Reminder[] = [
    {
      id: makeSafeId('rem'),
      ownerId,
      noteId,
      noteTitle: 'Interactive Notepad Launch Plan',
      title: 'Review paper themes and pick default look',
      dueAt: addDaysIso(1, 10),
      timezone: tz,
      recurrence: 'none',
      priority: 'medium',
      channel: 'in_app',
      status: 'pending',
      notifiedAt: '',
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];

  return {
    folders,
    notes,
    reminders,
    attachments: [],
    customThemes: [],
    preferences: {
      ownerId,
      activeThemeId: DEFAULT_THEME_ID,
      timezone: tz,
      phoneChannel: 'none',
      phoneNumber: '',
      browserPushEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
    },
  };
}

export function loadGuestState(): GuestWorkspaceState {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return createStarterWorkspace('guest');
    const parsed = JSON.parse(raw) as Partial<GuestWorkspaceState>;
    return {
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
      customThemes: Array.isArray(parsed.customThemes) ? parsed.customThemes : [],
      preferences: parsed.preferences || createStarterWorkspace('guest').preferences,
    };
  } catch {
    return createStarterWorkspace('guest');
  }
}

export function saveGuestState(state: GuestWorkspaceState) {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in guest mode
  }
}
