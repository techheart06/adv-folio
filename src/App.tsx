import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  BellPlus,
  Compass,
  Folder as FolderIcon,
  FolderPlus,
  LogIn,
  LogOut,
  Maximize2,
  Menu,
  Minimize2,
  Palette,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AiPlannerPanel } from './components/AiPlannerPanel.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { NotificationsModal } from './components/NotificationsModal.tsx';
import { PaperEditor } from './components/PaperEditor.tsx';
import { RemindersView } from './components/RemindersView.tsx';
import { ThemeStudioModal } from './components/ThemeStudioModal.tsx';
import {
  createAttachmentDoc,
  createFolderDoc,
  createNoteDoc,
  createReminderDoc,
  createStarterWorkspace,
  deleteAttachmentDoc,
  deleteCustomThemeDoc,
  deleteFolderDoc,
  deleteNoteDoc,
  deleteReminderDoc,
  loadGuestState,
  makeSafeId,
  saveCustomThemeDoc,
  saveGuestState,
  savePreferencesDoc,
  tsToMs,
  updateFolderDoc,
  updateNoteDoc,
  updateReminderDoc,
} from './lib/dataService.ts';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase.ts';
import {
  addMinutesIso,
  computeNextRecurrence,
  formatReminderTime,
  formatShortDate,
  getLocalTimezone,
  isOverdue,
} from './lib/format.ts';
import { deleteLocalBlob, isReadableTextFile, saveLocalBlob } from './lib/localBlobs.ts';
import {
  applyThemeToDocument,
  BUILT_IN_THEMES,
  DEFAULT_THEME_ID,
  resolveTheme,
  TEXTURE_MAP,
} from './lib/themes.ts';
import type {
  Attachment,
  ChecklistItem,
  Folder,
  Note,
  Reminder,
  ReminderChannel,
  ReminderPriority,
  ReminderRecurrence,
  RoadmapStep,
  ThemeDefinition,
  UserPreferences,
  WorkspaceView,
} from './types.ts';

function FolioWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [folders, setFolders] = useState<Folder[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [customThemes, setCustomThemes] = useState<ThemeDefinition[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ownerId: 'guest',
    activeThemeId: DEFAULT_THEME_ID,
    timezone: getLocalTimezone(),
    phoneChannel: 'none',
    phoneNumber: '',
    browserPushEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
  }));

  const [previewTheme, setPreviewTheme] = useState<ThemeDefinition | null>(null);
  const [view, setView] = useState<WorkspaceView>('all');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [showThemeStudio, setShowThemeStudio] = useState(false);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [showQuickReminder, setShowQuickReminder] = useState(false);
  const [showQuickThemeMenu, setShowQuickThemeMenu] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [alertBanner, setAlertBanner] = useState<{
    id: string;
    title: string;
    subtitle: string;
    reminder?: Reminder;
  } | null>(null);

  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const guestLoadedRef = useRef(false);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const uid = user?.uid || null;
  const effectiveTheme = useMemo(
    () => previewTheme || resolveTheme(preferences.activeThemeId, customThemes),
    [previewTheme, preferences.activeThemeId, customThemes]
  );

  // Sync CSS tokens + .dark class whenever active or preview theme changes
  useEffect(() => {
    applyThemeToDocument(effectiveTheme);
  }, [effectiveTheme]);

  // Support ?theme=<id> query param and iframe postMessage dynamic switching
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramTheme = params.get('theme');
    if (paramTheme) {
      setPreferences((prev) => ({ ...prev, activeThemeId: paramTheme }));
    }

    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; themeId?: string } | null;
      if (data?.type === 'folio:set-theme' && typeof data.themeId === 'string') {
        setPreferences((prev) => ({ ...prev, activeThemeId: data.themeId! }));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load Guest workspace or subscribe to Firestore
  useEffect(() => {
    if (!authReady) return;

    if (!uid) {
      const guest = loadGuestState();
      setFolders(guest.folders);
      setNotes(guest.notes);
      setReminders(guest.reminders);
      setAttachments(guest.attachments);
      setCustomThemes(guest.customThemes);
      setPreferences((prev) => {
        const paramTheme = new URLSearchParams(window.location.search).get('theme');
        return {
          ...guest.preferences,
          activeThemeId: paramTheme || guest.preferences.activeThemeId || prev.activeThemeId,
        };
      });
      setActiveNoteId((prev) => prev || guest.notes[0]?.id || null);
      guestLoadedRef.current = true;
      return;
    }

    guestLoadedRef.current = false;

    const unsubPrefs = onSnapshot(
      doc(db, 'users', uid, 'private', 'preferences'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setPreferences({
            ownerId: uid,
            activeThemeId: String(d.activeThemeId || DEFAULT_THEME_ID),
            timezone: String(d.timezone || getLocalTimezone()),
            phoneChannel: d.phoneChannel || 'none',
            phoneNumber: String(d.phoneNumber || ''),
            browserPushEnabled: Boolean(d.browserPushEnabled),
            quietHoursStart: String(d.quietHoursStart || '22:00'),
            quietHoursEnd: String(d.quietHoursEnd || '07:00'),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/preferences`)
    );

    const unsubFolders = onSnapshot(
      query(collection(db, 'users', uid, 'folders'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const next: Folder[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            name: String(data.name || 'Untitled'),
            color: String(data.color || '#824d14'),
            sortOrder: Number(data.sortOrder) || 0,
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        });
        next.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
        setFolders(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/folders`)
    );

    const unsubNotes = onSnapshot(
      query(collection(db, 'users', uid, 'notes'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const next: Note[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            folderId: String(data.folderId || ''),
            title: String(data.title || ''),
            content: String(data.content || ''),
            category: String(data.category || ''),
            tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
            isPinned: Boolean(data.isPinned),
            checklist: Array.isArray(data.checklist) ? data.checklist : [],
            roadmap: Array.isArray(data.roadmap) ? data.roadmap : [],
            summary: String(data.summary || ''),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        });
        next.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.updatedAtMs - a.updatedAtMs);
        setNotes(next);
        setActiveNoteId((prev) => (prev && next.some((n) => n.id === prev) ? prev : next[0]?.id || null));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/notes`)
    );

    const unsubReminders = onSnapshot(
      query(collection(db, 'users', uid, 'reminders'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const next: Reminder[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            noteId: String(data.noteId || ''),
            noteTitle: String(data.noteTitle || ''),
            title: String(data.title || ''),
            dueAt: String(data.dueAt || ''),
            timezone: String(data.timezone || getLocalTimezone()),
            recurrence: data.recurrence || 'none',
            priority: data.priority || 'medium',
            channel: data.channel || 'in_app',
            status: data.status || 'pending',
            notifiedAt: String(data.notifiedAt || ''),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        });
        setReminders(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/reminders`)
    );

    const unsubThemes = onSnapshot(
      query(collection(db, 'users', uid, 'themes'), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const next: ThemeDefinition[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || 'Custom Theme'),
            description: String(data.description || ''),
            isBuiltIn: false,
            mode: data.mode === 'dark' ? 'dark' : 'light',
            deskBg: String(data.deskBg || '#d8cfa8'),
            paperBg: String(data.paperBg || '#f2e4bd'),
            surfaceBg: String(data.surfaceBg || '#ece0b8'),
            surfaceHover: String(data.surfaceHover || '#e2d2a2'),
            borderCol: String(data.borderCol || 'rgba(66, 48, 22, 0.16)'),
            ink: String(data.ink || '#2a2015'),
            inkMuted: String(data.inkMuted || '#635139'),
            accent: String(data.accent || '#824d14'),
            accentInk: String(data.accentInk || '#fdf9f0'),
            rulePattern: data.rulePattern || 'lined',
            ruleColor: String(data.ruleColor || 'rgba(112, 84, 48, 0.16)'),
            fontStyle: data.fontStyle || 'editorial',
            textureKey: String(data.textureKey || 'crinkly-yellow'),
            textureOpacity: Number(data.textureOpacity ?? 0.6),
            crinkleIntensity: Number(data.crinkleIntensity ?? 0.4),
            paperScale: Number(data.paperScale ?? 1.08),
          };
        });
        setCustomThemes(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/themes`)
    );

    return () => {
      unsubPrefs();
      unsubFolders();
      unsubNotes();
      unsubReminders();
      unsubThemes();
    };
  }, [authReady, uid]);

  // Subscribe to active note's attachments in Firestore when signed in
  useEffect(() => {
    if (!uid || !activeNoteId) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'users', uid, 'notes', activeNoteId, 'attachments'),
        where('ownerId', '==', uid),
        limit(50)
      ),
      (snap) => {
        const fetched: Attachment[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            noteId: activeNoteId,
            name: String(data.name || 'file'),
            mimeType: String(data.mimeType || 'application/octet-stream'),
            sizeBytes: Number(data.sizeBytes) || 0,
            extractedText: String(data.extractedText || ''),
            hasLocalBlob: Boolean(data.hasLocalBlob),
            createdAtMs: tsToMs(data.createdAt),
          };
        });
        setAttachments((prev) => [
          ...prev.filter((a) => a.noteId !== activeNoteId),
          ...fetched,
        ]);
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/notes/${activeNoteId}/attachments`)
    );
    return unsub;
  }, [uid, activeNoteId]);

  // Persist guest state to localStorage cleanly
  useEffect(() => {
    if (!authReady || uid || !guestLoadedRef.current) return;
    saveGuestState({ folders, notes, reminders, attachments, customThemes, preferences });
  }, [authReady, uid, folders, notes, reminders, attachments, customThemes, preferences]);

  // Active due-reminder watcher (in-app alert + browser Notification API)
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      for (const rem of reminders) {
        if (rem.status === 'completed') continue;
        if (notifiedIdsRef.current.has(rem.id) || rem.notifiedAt) continue;
        const dueMs = new Date(rem.dueAt).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= now) {
          notifiedIdsRef.current.add(rem.id);
          setAlertBanner({
            id: rem.id,
            title: rem.title,
            subtitle: `Due ${formatReminderTime(rem.dueAt, preferences.timezone)}`,
            reminder: rem,
          });
          if (
            preferences.browserPushEnabled &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification('Folio Reminder', { body: rem.title });
            } catch {
              // Ignore notification error
            }
          }
          if (uid) {
            updateReminderDoc(uid, rem.id, { notifiedAt: new Date().toISOString() }).catch(() => {});
          } else {
            setReminders((prev) =>
              prev.map((r) => (r.id === rem.id ? { ...r, notifiedAt: new Date().toISOString() } : r))
            );
          }
          break;
        }
      }
    };
    const interval = setInterval(checkDue, 15_000);
    return () => clearInterval(interval);
  }, [reminders, preferences.browserPushEnabled, preferences.timezone, uid]);

  // Derived collections
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      const c = n.category.trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [notes]);

  const activeRemindersCount = useMemo(
    () => reminders.filter((r) => r.status !== 'completed').length,
    [reminders]
  );

  const overdueRemindersCount = useMemo(
    () => reminders.filter((r) => isOverdue(r.dueAt, r.status)).length,
    [reminders]
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (view === 'pinned' && !n.isPinned) return false;
      if (view === 'folder' && activeFolderId !== null && n.folderId !== activeFolderId) return false;
      if (view === 'category' && activeCategory && n.category.toLowerCase() !== activeCategory.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, view, activeFolderId, activeCategory, searchQuery]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || null,
    [notes, activeNoteId]
  );

  const activeNoteAttachments = useMemo(
    () => attachments.filter((a) => a.noteId === activeNoteId),
    [attachments, activeNoteId]
  );

  const activeNoteReminders = useMemo(
    () =>
      reminders
        .filter((r) => r.noteId === activeNoteId)
        .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()),
    [reminders, activeNoteId]
  );

  const allThemes = useMemo(() => [...BUILT_IN_THEMES, ...customThemes], [customThemes]);

  // --- Handlers ---

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSelectTheme = async (themeId: string) => {
    const nextPrefs = { ...preferences, activeThemeId: themeId };
    setPreferences(nextPrefs);
    setShowQuickThemeMenu(false);
    if (uid) {
      await savePreferencesDoc(uid, nextPrefs);
    }
  };

  const handleSaveCustomTheme = async (theme: ThemeDefinition) => {
    if (uid) {
      await saveCustomThemeDoc(uid, theme);
    } else {
      setCustomThemes((prev) => {
        const exists = prev.some((t) => t.id === theme.id);
        return exists ? prev.map((t) => (t.id === theme.id ? theme : t)) : [...prev, theme];
      });
    }
  };

  const handleDeleteCustomTheme = async (themeId: string) => {
    if (uid) {
      await deleteCustomThemeDoc(uid, themeId);
    } else {
      setCustomThemes((prev) => prev.filter((t) => t.id !== themeId));
    }
    if (preferences.activeThemeId === themeId) {
      await handleSelectTheme(DEFAULT_THEME_ID);
    }
  };

  const handleSavePreferences = async (next: UserPreferences) => {
    setPreferences(next);
    if (uid) {
      await savePreferencesDoc(uid, next);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const now = Date.now();
    const folder: Folder = {
      id: makeSafeId('fld'),
      ownerId: uid || 'guest',
      name: newFolderName.trim().slice(0, 80),
      color: effectiveTheme.accent,
      sortOrder: folders.length,
      createdAtMs: now,
      updatedAtMs: now,
    };
    setNewFolderName('');
    setShowNewFolderInput(false);
    if (uid) {
      await createFolderDoc(uid, folder);
    } else {
      setFolders((prev) => [...prev, folder]);
    }
  };

  const handleRenameFolder = async (folder: Folder, name: string) => {
    if (!name.trim()) return;
    if (uid) {
      await updateFolderDoc(uid, folder.id, { name: name.trim() });
    } else {
      setFolders((prev) => prev.map((f) => (f.id === folder.id ? { ...f, name: name.trim() } : f)));
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    if (uid) {
      await deleteFolderDoc(uid, folderId);
    } else {
      setFolders((prev) => prev.filter((f) => f.id !== folderId));
      setNotes((prev) => prev.map((n) => (n.folderId === folderId ? { ...n, folderId: '' } : n)));
    }
    if (activeFolderId === folderId) {
      setView('all');
      setActiveFolderId(null);
    }
  };

  const handleCreateNote = async () => {
    const now = Date.now();
    const targetFolder = view === 'folder' && activeFolderId ? activeFolderId : '';
    const note: Note = {
      id: makeSafeId('note'),
      ownerId: uid || 'guest',
      folderId: targetFolder,
      title: '',
      content: '',
      category: view === 'category' && activeCategory ? activeCategory : '',
      tags: [],
      isPinned: view === 'pinned',
      checklist: [],
      roadmap: [],
      summary: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
    setActiveNoteId(note.id);
    if (view === 'reminders') setView('all');
    if (uid) {
      await createNoteDoc(uid, note);
    } else {
      setNotes((prev) => [note, ...prev]);
    }
  };

  const handleLoadStarterNote = async () => {
    const starter = createStarterWorkspace(uid || 'guest');
    if (uid) {
      for (const f of starter.folders) await createFolderDoc(uid, f);
      for (const n of starter.notes) await createNoteDoc(uid, n);
      for (const r of starter.reminders) await createReminderDoc(uid, r);
    } else {
      setFolders((prev) => [...prev, ...starter.folders]);
      setNotes((prev) => [...starter.notes, ...prev]);
      setReminders((prev) => [...starter.reminders, ...prev]);
    }
    setActiveNoteId(starter.notes[0]?.id || null);
    setView('all');
  };

  const handleUpdateNote = useCallback(
    (patch: Partial<Note>) => {
      if (!activeNoteId) return;
      const now = Date.now();
      setNotes((prev) =>
        prev.map((n) => (n.id === activeNoteId ? { ...n, ...patch, updatedAtMs: now } : n))
      );

      if (!uid) return;
      const noteId = activeNoteId;
      if (saveTimersRef.current[noteId]) {
        clearTimeout(saveTimersRef.current[noteId]);
      }
      saveTimersRef.current[noteId] = setTimeout(() => {
        updateNoteDoc(uid, noteId, patch).catch(() => {});
      }, 900);
    },
    [activeNoteId, uid]
  );

  const handleDeleteNote = async (noteId: string) => {
    if (saveTimersRef.current[noteId]) {
      clearTimeout(saveTimersRef.current[noteId]);
    }
    const relatedAtts = attachments.filter((a) => a.noteId === noteId);
    for (const att of relatedAtts) {
      await deleteLocalBlob(att.id).catch(() => {});
    }
    if (uid) {
      await deleteNoteDoc(uid, noteId);
    } else {
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      setAttachments((prev) => prev.filter((a) => a.noteId !== noteId));
    }
    if (activeNoteId === noteId) {
      const remaining = notes.filter((n) => n.id !== noteId);
      setActiveNoteId(remaining[0]?.id || null);
    }
  };

  const handleAttachFiles = async (fileList: FileList | File[]) => {
    if (!activeNote) return;
    const files = Array.from(fileList).slice(0, 8);
    for (const file of files) {
      if (file.size > 20_000_000) continue;
      const attId = makeSafeId('att');
      let extractedText = '';
      if (isReadableTextFile(file) && file.size <= 400_000) {
        try {
          extractedText = (await file.text()).slice(0, 35_000);
        } catch {
          extractedText = '';
        }
      }
      let hasLocalBlob = false;
      try {
        await saveLocalBlob(attId, file);
        hasLocalBlob = true;
      } catch {
        hasLocalBlob = false;
      }
      const attachment: Attachment = {
        id: attId,
        ownerId: uid || 'guest',
        noteId: activeNote.id,
        name: file.name.slice(0, 200),
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        extractedText,
        hasLocalBlob,
        createdAtMs: Date.now(),
      };
      if (uid) {
        await createAttachmentDoc(uid, attachment);
      } else {
        setAttachments((prev) => [...prev, attachment]);
      }
    }
  };

  const handleDeleteAttachment = async (attachment: Attachment) => {
    await deleteLocalBlob(attachment.id).catch(() => {});
    if (uid) {
      await deleteAttachmentDoc(uid, attachment.noteId, attachment.id);
    } else {
      setAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
    }
  };

  const handleCreateReminder = async (input: {
    title: string;
    noteId: string;
    noteTitle: string;
    dueAt: string;
    priority: ReminderPriority;
    recurrence: ReminderRecurrence;
    channel: ReminderChannel;
  }) => {
    const now = Date.now();
    const reminder: Reminder = {
      id: makeSafeId('rem'),
      ownerId: uid || 'guest',
      noteId: input.noteId,
      noteTitle: input.noteTitle,
      title: input.title.slice(0, 200),
      dueAt: input.dueAt,
      timezone: preferences.timezone || getLocalTimezone(),
      recurrence: input.recurrence,
      priority: input.priority,
      channel: input.channel,
      status: 'pending',
      notifiedAt: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
    if (uid) {
      await createReminderDoc(uid, reminder);
    } else {
      setReminders((prev) => [...prev, reminder]);
    }
  };

  const handleCompleteReminder = async (reminder: Reminder) => {
    if (uid) {
      await updateReminderDoc(uid, reminder.id, { status: 'completed' });
    } else {
      setReminders((prev) =>
        prev.map((r) => (r.id === reminder.id ? { ...r, status: 'completed' } : r))
      );
    }
    if (alertBanner?.id === reminder.id) setAlertBanner(null);

    const nextDue = computeNextRecurrence(reminder.dueAt, reminder.recurrence);
    if (nextDue) {
      await handleCreateReminder({
        title: reminder.title,
        noteId: reminder.noteId,
        noteTitle: reminder.noteTitle,
        dueAt: nextDue,
        priority: reminder.priority,
        recurrence: reminder.recurrence,
        channel: reminder.channel,
      });
    }
  };

  const handleSnoozeReminder = async (reminder: Reminder, nextIso: string) => {
    notifiedIdsRef.current.delete(reminder.id);
    if (uid) {
      await updateReminderDoc(uid, reminder.id, {
        status: 'snoozed',
        dueAt: nextIso,
        notifiedAt: '',
      });
    } else {
      setReminders((prev) =>
        prev.map((r) =>
          r.id === reminder.id ? { ...r, status: 'snoozed', dueAt: nextIso, notifiedAt: '' } : r
        )
      );
    }
    if (alertBanner?.id === reminder.id) setAlertBanner(null);
  };

  const handleDeleteReminder = async (id: string) => {
    if (uid) {
      await deleteReminderDoc(uid, id);
    } else {
      setReminders((prev) => prev.filter((r) => r.id !== id));
    }
    if (alertBanner?.id === id) setAlertBanner(null);
  };

  const handleApplyRoadmap = (patch: {
    roadmap: RoadmapStep[];
    summary: string;
    category: string;
    tags: string[];
    newChecklistItems?: ChecklistItem[];
  }) => {
    if (!activeNote) return;
    handleUpdateNote({
      roadmap: patch.roadmap,
      summary: patch.summary,
      category: patch.category,
      tags: patch.tags,
      ...(patch.newChecklistItems
        ? { checklist: [...activeNote.checklist, ...patch.newChecklistItems].slice(0, 60) }
        : {}),
    });
  };

  const handleScheduleAiReminders = (
    items: Array<{
      title: string;
      dueAt: string;
      priority: ReminderPriority;
      recurrence: ReminderRecurrence;
      channel: ReminderChannel;
    }>
  ) => {
    if (!activeNote) return;
    items.forEach((item) => {
      handleCreateReminder({
        ...item,
        noteId: activeNote.id,
        noteTitle: activeNote.title,
      });
    });
  };

  const activeListTitle =
    view === 'pinned'
      ? 'Pinned'
      : view === 'folder'
        ? folders.find((f) => f.id === activeFolderId)?.name || 'Folder'
        : view === 'category'
          ? activeCategory || 'Category'
          : 'All Notes';

  return (
    <div
      className="h-screen w-full flex overflow-hidden"
      style={{ backgroundColor: 'var(--desk-bg)', color: 'var(--ink)' }}
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/35 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      {!focusMode && (
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-40 w-[250px] shrink-0 h-full flex flex-col border-r transition-transform duration-200 lg:translate-x-0 ${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          style={{
            backgroundColor: 'var(--surface-bg)',
            borderColor: 'var(--border-col)',
          }}
        >
          {/* Brand Wordmark */}
          <div className="flex items-center justify-between px-5 pt-5 pb-4">
            <span
              className="text-2xl font-semibold tracking-tight whitespace-nowrap shrink-0"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}
            >
              Folio
            </span>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="p-1.5 rounded lg:hidden cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search */}
          <div className="px-4 pb-4">
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-lg border"
              style={{
                backgroundColor: 'var(--paper-bg)',
                borderColor: 'var(--border-col)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ink-muted)' }} />
              <input
                type="text"
                placeholder="Search notes…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs focus:outline-none placeholder:opacity-60"
                style={{ color: 'var(--ink)' }}
              />
            </div>
          </div>

          {/* Primary Views */}
          <div className="flex-1 overflow-y-auto px-3 space-y-6">
            <nav className="space-y-0.5">
              {(
                [
                  { id: 'all', label: 'All Notes', count: notes.length },
                  { id: 'pinned', label: 'Pinned', count: notes.filter((n) => n.isPinned).length },
                  {
                    id: 'reminders',
                    label: overdueRemindersCount > 0 ? `Reminders (${overdueRemindersCount} late)` : 'Reminders',
                    count: activeRemindersCount,
                  },
                ] as const
              ).map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setView(item.id);
                      setActiveFolderId(null);
                      setActiveCategory(null);
                      setMobileSidebarOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--surface-hover)' : 'transparent',
                      color: active ? 'var(--ink)' : 'var(--ink-muted)',
                      fontWeight: active ? 600 : 400,
                    }}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="text-xs tabular-nums opacity-75">{item.count}</span>
                  </button>
                );
              })}
            </nav>

            {/* Folders */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-3">
                <span className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  Folders
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewFolderInput((v) => !v)}
                  className="p-1 rounded cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                  title="New folder"
                  aria-label="New folder"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
              {showNewFolderInput && (
                <form onSubmit={handleCreateFolder} className="px-2 pb-1">
                  <input
                    type="text"
                    autoFocus
                    placeholder="Folder name…"
                    value={newFolderName}
                    maxLength={80}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onBlur={() => {
                      if (!newFolderName.trim()) setShowNewFolderInput(false);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded border"
                    style={{
                      backgroundColor: 'var(--paper-bg)',
                      borderColor: 'var(--border-col)',
                      color: 'var(--ink)',
                    }}
                  />
                </form>
              )}
              {folders.map((folder) => {
                const active = view === 'folder' && activeFolderId === folder.id;
                const count = notes.filter((n) => n.folderId === folder.id).length;
                return (
                  <div
                    key={folder.id}
                    className="group flex items-center justify-between gap-1 px-3 py-1.5 rounded-lg transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--surface-hover)' : 'transparent',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setView('folder');
                        setActiveFolderId(folder.id);
                        setActiveCategory(null);
                        setMobileSidebarOpen(false);
                      }}
                      onDoubleClick={() => {
                        const nextName = window.prompt('Rename folder:', folder.name);
                        if (nextName) handleRenameFolder(folder, nextName);
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left text-xs cursor-pointer"
                      style={{
                        color: active ? 'var(--ink)' : 'var(--ink-muted)',
                        fontWeight: active ? 600 : 400,
                      }}
                    >
                      <FolderIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{folder.name}</span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] tabular-nums opacity-65 group-hover:hidden">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(folder.id)}
                        className="hidden group-hover:block p-0.5 cursor-pointer"
                        style={{ color: 'var(--ink-muted)' }}
                        aria-label={`Delete folder ${folder.name}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Categories */}
            {categories.length > 0 && (
              <div className="space-y-1.5">
                <div className="px-3 text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  Categories
                </div>
                {categories.map(([cat, count]) => {
                  const active = view === 'category' && activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setView('category');
                        setActiveCategory(cat);
                        setActiveFolderId(null);
                        setMobileSidebarOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--surface-hover)' : 'transparent',
                        color: active ? 'var(--ink)' : 'var(--ink-muted)',
                        fontWeight: active ? 600 : 400,
                      }}
                    >
                      <span className="truncate">{cat}</span>
                      <span className="tabular-nums opacity-65">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Controls */}
          <div
            className="p-3 border-t space-y-1.5 shrink-0"
            style={{ borderColor: 'var(--border-col)' }}
          >
            <button
              type="button"
              onClick={() => setShowThemeStudio(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg cursor-pointer transition-colors hover:opacity-90"
              style={{
                backgroundColor: 'var(--paper-bg)',
                color: 'var(--ink)',
              }}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate flex-1 text-left">Theme: {effectiveTheme.name}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotificationsModal(true)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1 text-left">Reminder Channels</span>
            </button>

            {authError && (
              <p className="px-3 text-[11px]" style={{ color: '#b43028' }}>
                {authError}
              </p>
            )}

            {user ? (
              <div className="flex items-center justify-between gap-2 px-3 pt-1.5">
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">
                    {user.displayName || user.email}
                  </div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--ink-muted)' }}>
                    Cloud synced
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-1.5 rounded cursor-pointer shrink-0"
                  style={{ color: 'var(--ink-muted)' }}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg cursor-pointer mt-1"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In to Sync
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Note List Column */}
      {!focusMode && view !== 'reminders' && (
        <section
          className="hidden md:flex w-[268px] shrink-0 h-full flex-col border-r"
          style={{
            backgroundColor: 'var(--surface-bg)',
            borderColor: 'var(--border-col)',
          }}
        >
          <div
            className="flex items-center justify-between gap-2 px-4 py-3.5 border-b shrink-0"
            style={{ borderColor: 'var(--border-col)' }}
          >
            <h2 className="text-sm font-semibold truncate">{activeListTitle}</h2>
            <button
              type="button"
              onClick={handleCreateNote}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-col)' }}>
            {filteredNotes.length === 0 ? (
              <div className="p-5 space-y-3 text-center">
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  No pages here yet. Start a blank sheet or load an example workspace.
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleCreateNote}
                    className="px-3 py-2 text-xs font-medium rounded-lg cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    Create First Note
                  </button>
                  {notes.length === 0 && (
                    <button
                      type="button"
                      onClick={handleLoadStarterNote}
                      className="px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer"
                      style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
                    >
                      Load Example Note
                    </button>
                  )}
                </div>
              </div>
            ) : (
              filteredNotes.map((n) => {
                const isSelected = n.id === activeNoteId;
                const dueCount = reminders.filter(
                  (r) => r.noteId === n.id && r.status !== 'completed'
                ).length;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setActiveNoteId(n.id)}
                    className="w-full text-left px-4 py-3.5 cursor-pointer transition-colors block"
                    style={{
                      backgroundColor: isSelected ? 'var(--paper-bg)' : 'transparent',
                      borderColor: 'var(--border-col)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="text-sm font-semibold truncate">
                        {n.title || 'Untitled page'}
                      </span>
                      {n.isPinned && (
                        <Pin
                          className="w-3 h-3 shrink-0 mt-0.5"
                          style={{ color: 'var(--accent)' }}
                        />
                      )}
                    </div>
                    <p
                      className="text-xs line-clamp-2 leading-relaxed mb-1.5"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {n.content.trim() || 'Empty note'}
                    </p>
                    <div
                      className="text-[11px] flex items-center gap-1.5 truncate"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {n.category && (
                        <>
                          <span>{n.category}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="tabular-nums">{formatShortDate(n.updatedAtMs)}</span>
                      {dueCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums" style={{ color: 'var(--accent)' }}>
                            {dueCount} due
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Main Column */}
      <main className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* Clean Single-Row Workspace Toolbar */}
        <header
          className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4 border-b shrink-0"
          style={{
            backgroundColor: 'var(--surface-bg)',
            borderColor: 'var(--border-col)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="p-2 rounded-lg lg:hidden cursor-pointer shrink-0"
              style={{ color: 'var(--ink)' }}
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleCreateNote}
              className="md:hidden flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>
            {view === 'reminders' ? (
              <span className="text-sm font-medium truncate">Reminders &amp; Schedule</span>
            ) : (
              <span className="text-xs truncate hidden sm:inline" style={{ color: 'var(--ink-muted)' }}>
                {activeNote
                  ? `${folders.find((f) => f.id === activeNote.folderId)?.name || 'Unfiled'} / ${
                      activeNote.title || 'Untitled page'
                    }`
                  : 'Select or create a page'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Quick Theme Switcher Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowQuickThemeMenu((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  borderColor: 'var(--border-col)',
                  backgroundColor: 'var(--paper-bg)',
                  color: 'var(--ink)',
                }}
              >
                <span
                  className="w-3 h-3 rounded-full border shrink-0"
                  style={{
                    backgroundColor: effectiveTheme.paperBg,
                    borderColor: 'var(--border-col)',
                  }}
                />
                <span className="hidden sm:inline">{effectiveTheme.name}</span>
              </button>

              {showQuickThemeMenu && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setShowQuickThemeMenu(false)}
                  />
                  <div
                    className="absolute right-0 mt-2 w-60 rounded-xl border py-1.5 z-40"
                    style={{
                      backgroundColor: 'var(--surface-bg)',
                      borderColor: 'var(--border-col)',
                      boxShadow: 'var(--paper-shadow)',
                    }}
                  >
                    {allThemes.map((t) => {
                      const tex = TEXTURE_MAP.get(t.textureKey);
                      const isActive = t.id === effectiveTheme.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectTheme(t.id)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs cursor-pointer transition-colors"
                          style={{
                            backgroundColor: isActive ? 'var(--surface-hover)' : 'transparent',
                            color: 'var(--ink)',
                          }}
                        >
                          <span
                            className="relative w-6 h-5 rounded border overflow-hidden shrink-0"
                            style={{ backgroundColor: t.paperBg, borderColor: 'var(--border-col)' }}
                          >
                            {tex?.url && (
                              <img
                                src={tex.url}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="absolute inset-0 w-full h-full object-cover"
                                style={{ opacity: t.textureOpacity, transform: `scale(${t.paperScale})` }}
                              />
                            )}
                          </span>
                          <span className="flex-1 truncate font-medium">{t.name}</span>
                          {isActive && (
                            <span className="text-[11px]" style={{ color: 'var(--accent)' }}>
                              Active
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <div
                      className="mt-1 pt-1 border-t px-2"
                      style={{ borderColor: 'var(--border-col)' }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setShowQuickThemeMenu(false);
                          setShowThemeStudio(true);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        <Palette className="w-3.5 h-3.5" />
                        Customize / Add Theme…
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {view !== 'reminders' && activeNote && (
              <>
                <button
                  type="button"
                  onClick={() => setShowQuickReminder((v) => !v)}
                  className="p-2 rounded-lg cursor-pointer shrink-0"
                  style={{
                    color: showQuickReminder ? 'var(--accent)' : 'var(--ink-muted)',
                  }}
                  title="Schedule reminder"
                  aria-label="Schedule reminder"
                >
                  <BellPlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAiPanel((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: showAiPanel ? 'var(--accent)' : 'transparent',
                    color: showAiPanel ? 'var(--accent-ink)' : 'var(--ink)',
                    border: showAiPanel ? '1px solid transparent' : '1px solid var(--border-col)',
                  }}
                >
                  <Compass className="w-3.5 h-3.5" />
                  AI Planner
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateNote({ isPinned: !activeNote.isPinned })}
                  className="p-2 rounded-lg cursor-pointer shrink-0 hidden sm:inline-flex"
                  style={{ color: activeNote.isPinned ? 'var(--accent)' : 'var(--ink-muted)' }}
                  title={activeNote.isPinned ? 'Unpin note' : 'Pin note'}
                  aria-label={activeNote.isPinned ? 'Unpin note' : 'Pin note'}
                >
                  <Pin className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFocusMode((v) => !v)}
                  className="p-2 rounded-lg cursor-pointer shrink-0 hidden md:inline-flex"
                  style={{ color: 'var(--ink-muted)' }}
                  title={focusMode ? 'Exit focus mode' : 'Focus mode'}
                  aria-label={focusMode ? 'Exit focus mode' : 'Focus mode'}
                >
                  {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteNote(activeNote.id)}
                  className="p-2 rounded-lg cursor-pointer shrink-0"
                  style={{ color: 'var(--ink-muted)' }}
                  title="Delete note"
                  aria-label="Delete note"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Workspace Content */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {view === 'reminders' ? (
            <RemindersView
              reminders={reminders}
              notes={notes}
              timezone={preferences.timezone}
              onCreateReminder={handleCreateReminder}
              onCompleteReminder={handleCompleteReminder}
              onSnoozeReminder={handleSnoozeReminder}
              onDeleteReminder={handleDeleteReminder}
              onOpenNote={(nid) => {
                setActiveNoteId(nid);
                setView('all');
              }}
            />
          ) : activeNote ? (
            <>
              <PaperEditor
                note={activeNote}
                folders={folders}
                attachments={activeNoteAttachments}
                noteReminders={activeNoteReminders}
                theme={effectiveTheme}
                timezone={preferences.timezone}
                onUpdateNote={handleUpdateNote}
                onAttachFiles={handleAttachFiles}
                onDeleteAttachment={handleDeleteAttachment}
                onCreateReminder={handleCreateReminder}
                onCompleteReminder={handleCompleteReminder}
                onDeleteReminder={handleDeleteReminder}
                showQuickReminder={showQuickReminder}
                onCloseQuickReminder={() => setShowQuickReminder(false)}
              />
              {showAiPanel && (
                <div className="fixed inset-y-0 right-0 z-40 w-full max-w-[360px] lg:static lg:max-w-none lg:w-auto">
                  <AiPlannerPanel
                    note={activeNote}
                    attachments={activeNoteAttachments}
                    existingCategories={categories.map(([c]) => c)}
                    timezone={preferences.timezone}
                    onClose={() => setShowAiPanel(false)}
                    onApplyRoadmap={handleApplyRoadmap}
                    onApplyCategorize={({ category, tags, summary }) =>
                      handleUpdateNote({ category, tags, summary })
                    }
                    onScheduleReminders={handleScheduleAiReminders}
                  />
                </div>
              )}
            </>
          ) : (
            <div
              className="flex-1 flex flex-col items-center justify-center p-8 text-center"
              style={{ backgroundColor: 'var(--desk-bg)' }}
            >
              <div
                className="max-w-sm p-8 rounded-xl border space-y-4"
                style={{
                  backgroundColor: 'var(--paper-bg)',
                  borderColor: 'var(--border-col)',
                  boxShadow: 'var(--paper-shadow)',
                }}
              >
                <h2
                  className="text-2xl font-semibold"
                  style={{ fontFamily: 'var(--active-font-heading)' }}
                >
                  Ready for a fresh page
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  Create a note to start writing on your {effectiveTheme.name} sheet, organize with
                  folders, or switch themes anytime.
                </p>
                <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={handleCreateNote}
                    className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    New Page
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadStarterNote}
                    className="px-4 py-2 text-xs font-medium rounded-lg border cursor-pointer"
                    style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
                  >
                    Load Example Note
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Interactive Reminder Toast / Alert */}
      {alertBanner && (
        <div
          className="fixed bottom-5 right-5 z-50 w-full max-w-sm p-4 rounded-xl border space-y-2.5"
          style={{
            backgroundColor: 'var(--paper-bg)',
            borderColor: 'var(--accent)',
            boxShadow: 'var(--paper-shadow)',
            color: 'var(--ink)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Bell className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{alertBanner.title}</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                  {alertBanner.subtitle}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAlertBanner(null)}
              className="p-1 cursor-pointer shrink-0"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="Dismiss reminder alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {alertBanner.reminder && (
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  handleSnoozeReminder(
                    alertBanner.reminder!,
                    addMinutesIso(alertBanner.reminder!.dueAt, 60)
                  )
                }
                className="px-3 py-1 text-xs font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
              >
                Snooze 1h
              </button>
              <button
                type="button"
                onClick={() => handleCompleteReminder(alertBanner.reminder!)}
                className="px-3 py-1 text-xs font-medium rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                Mark Done
              </button>
            </div>
          )}
        </div>
      )}

      {/* Theme Studio Drawer */}
      <ThemeStudioModal
        isOpen={showThemeStudio}
        onClose={() => setShowThemeStudio(false)}
        activeThemeId={preferences.activeThemeId}
        customThemes={customThemes}
        onSelectTheme={handleSelectTheme}
        onSaveCustomTheme={handleSaveCustomTheme}
        onDeleteCustomTheme={handleDeleteCustomTheme}
        onPreviewTheme={setPreviewTheme}
      />

      {/* Reminder Channels Modal */}
      <NotificationsModal
        isOpen={showNotificationsModal}
        onClose={() => setShowNotificationsModal(false)}
        preferences={preferences}
        onSavePreferences={handleSavePreferences}
        onSendTestAlert={() =>
          setAlertBanner({
            id: 'preview',
            title: 'Sample work reminder',
            subtitle: `Triggered inside Folio (${preferences.timezone})`,
          })
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FolioWorkspace />
    </ErrorBoundary>
  );
}
