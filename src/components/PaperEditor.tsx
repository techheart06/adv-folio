import { useEffect, useRef, useState } from 'react';
import {
  BellPlus,
  Check,
  CheckSquare,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { getLocalBlob } from '../lib/localBlobs.ts';
import {
  addDaysIso,
  formatBytes,
  formatReminderTime,
  formatShortDate,
  isOverdue,
  toLocalDatetimeInput,
} from '../lib/format.ts';
import { makeSafeId } from '../lib/dataService.ts';
import { TEXTURE_MAP } from '../lib/themes.ts';
import type {
  Attachment,
  ChecklistItem,
  Folder,
  Note,
  Reminder,
  ReminderPriority,
  ThemeDefinition,
} from '../types.ts';

interface PaperEditorProps {
  note: Note;
  folders: Folder[];
  attachments: Attachment[];
  noteReminders: Reminder[];
  theme: ThemeDefinition;
  timezone: string;
  onUpdateNote: (patch: Partial<Note>) => void;
  onAttachFiles: (files: FileList | File[]) => void;
  onDeleteAttachment: (attachment: Attachment) => void;
  onCreateReminder: (input: {
    title: string;
    noteId: string;
    noteTitle: string;
    dueAt: string;
    priority: ReminderPriority;
    recurrence: 'none';
    channel: 'in_app';
  }) => void;
  onCompleteReminder: (reminder: Reminder) => void;
  onDeleteReminder: (id: string) => void;
  showQuickReminder: boolean;
  onCloseQuickReminder: () => void;
}

export function PaperEditor({
  note,
  folders,
  attachments,
  noteReminders,
  theme,
  timezone,
  onUpdateNote,
  onAttachFiles,
  onDeleteAttachment,
  onCreateReminder,
  onCompleteReminder,
  onDeleteReminder,
  showQuickReminder,
  onCloseQuickReminder,
}: PaperEditorProps) {
  const [newTask, setNewTask] = useState('');
  const [newTag, setNewTag] = useState('');
  const [remTitle, setRemTitle] = useState('');
  const [remDue, setRemDue] = useState(toLocalDatetimeInput(addDaysIso(1, 9)));
  const [isDragging, setIsDragging] = useState(false);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [previewUrl, setPreviewUrl] = useState<{ url: string; name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const textureAsset = TEXTURE_MAP.get(theme.textureKey);

  // Load local image attachment object URLs
  useEffect(() => {
    let active = true;
    const created: string[] = [];
    const loadImages = async () => {
      const nextMap: Record<string, string> = {};
      for (const att of attachments) {
        if (att.mimeType.startsWith('image/') && att.hasLocalBlob) {
          try {
            const blob = await getLocalBlob(att.id);
            if (blob && active) {
              const url = URL.createObjectURL(blob);
              created.push(url);
              nextMap[att.id] = url;
            }
          } catch {
            // Skip unreadable blob
          }
        }
      }
      if (active) setImageUrls(nextMap);
    };
    loadImages();
    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [attachments]);

  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    const next: ChecklistItem[] = [
      ...note.checklist,
      { id: makeSafeId('chk'), text: newTask.trim().slice(0, 240), done: false },
    ];
    onUpdateNote({ checklist: next });
    setNewTask('');
  };

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const clean = newTag.trim().toLowerCase().replace(/^#/, '').slice(0, 40);
      if (clean && !note.tags.includes(clean) && note.tags.length < 10) {
        onUpdateNote({ tags: [...note.tags, clean] });
      }
      setNewTag('');
    }
  };

  const handleSaveQuickReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const label = remTitle.trim() || `Follow up: ${note.title || 'Untitled Note'}`;
    const parsed = new Date(remDue);
    const dueAt = Number.isNaN(parsed.getTime()) ? addDaysIso(1, 9) : parsed.toISOString();
    onCreateReminder({
      title: label,
      noteId: note.id,
      noteTitle: note.title,
      dueAt,
      priority: 'medium',
      recurrence: 'none',
      channel: 'in_app',
    });
    setRemTitle('');
    onCloseQuickReminder();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length > 0) {
      onAttachFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:px-12"
      style={{ backgroundColor: 'var(--desk-bg)' }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Tactile Paper Sheet */}
      <article
        className="relative max-w-[820px] mx-auto min-h-[calc(100vh-140px)] rounded-md overflow-hidden paper-sheet-transition"
        style={{
          backgroundColor: 'var(--paper-bg)',
          boxShadow: isDragging
            ? '0 0 0 2px var(--accent), var(--paper-shadow)'
            : 'var(--paper-shadow)',
          color: 'var(--ink)',
        }}
      >
        {/* Scaled Generated Paper Texture Layer (crops out scan edges cleanly) */}
        {textureAsset?.url && (
          <img
            src={textureAsset.url}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            style={{
              opacity: theme.textureOpacity,
              transform: `scale(${theme.paperScale})`,
            }}
          />
        )}

        {/* Vintage Crinkle / Edge Aging Vignette */}
        <div className="paper-vignette absolute inset-0 pointer-events-none" />

        {/* Subtle Rule Pattern Layer */}
        <div
          className={`relative z-10 min-h-[calc(100vh-140px)] flex flex-col paper-rule-${theme.rulePattern} px-7 py-8 sm:px-14 sm:py-12`}
          style={{
            paddingLeft: theme.rulePattern === 'legal' ? '4.5rem' : undefined,
          }}
        >
          {/* Quiet Metadata Strip (Zero Pills!) */}
          <div
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs mb-5 pb-3 border-b"
            style={{ borderColor: 'var(--border-col)', color: 'var(--ink-muted)' }}
          >
            <select
              value={note.folderId}
              onChange={(e) => onUpdateNote({ folderId: e.target.value })}
              aria-label="Folder"
              className="bg-transparent text-xs font-medium cursor-pointer focus:outline-none"
              style={{ color: 'var(--ink)' }}
            >
              <option value="" style={{ backgroundColor: 'var(--surface-bg)', color: 'var(--ink)' }}>
                Unfiled
              </option>
              {folders.map((f) => (
                <option
                  key={f.id}
                  value={f.id}
                  style={{ backgroundColor: 'var(--surface-bg)', color: 'var(--ink)' }}
                >
                  {f.name}
                </option>
              ))}
            </select>
            <span aria-hidden="true">·</span>
            <input
              type="text"
              value={note.category}
              maxLength={60}
              placeholder="Add category"
              onChange={(e) => onUpdateNote({ category: e.target.value })}
              className="bg-transparent text-xs w-28 focus:outline-none placeholder:opacity-60"
              style={{ color: 'var(--ink)' }}
            />
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Updated {formatShortDate(note.updatedAtMs)}</span>
          </div>

          {/* Note Title */}
          <input
            type="text"
            value={note.title}
            maxLength={200}
            placeholder="Untitled page…"
            onChange={(e) => onUpdateNote({ title: e.target.value })}
            className="w-full bg-transparent text-3xl sm:text-4xl font-semibold tracking-tight leading-tight mb-3 focus:outline-none placeholder:opacity-45"
            style={{ fontFamily: 'var(--active-font-heading)', color: 'var(--ink)' }}
          />

          {/* Tags inline (unboxed text, clean separators) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mb-6" style={{ color: 'var(--ink-muted)' }}>
            {note.tags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1">
                <span>#{tag}</span>
                <button
                  type="button"
                  onClick={() => onUpdateNote({ tags: note.tags.filter((t) => t !== tag) })}
                  className="opacity-50 hover:opacity-100 cursor-pointer"
                  aria-label={`Remove tag ${tag}`}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={handleAddTag}
              placeholder="+ tag"
              className="bg-transparent text-xs w-20 focus:outline-none placeholder:opacity-60"
              style={{ color: 'var(--ink-muted)' }}
            />
          </div>

          {/* Inline Quick Reminder Form */}
          {showQuickReminder && (
            <form
              onSubmit={handleSaveQuickReminder}
              className="mb-6 p-4 rounded-lg border space-y-3"
              style={{
                backgroundColor: 'var(--surface-bg)',
                borderColor: 'var(--border-col)',
              }}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <BellPlus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  Schedule Reminder for This Page
                </span>
                <button
                  type="button"
                  onClick={onCloseQuickReminder}
                  className="cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder={`Follow up: ${note.title || 'this note'}`}
                  className="px-3 py-2 text-xs rounded-lg border"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                    color: 'var(--ink)',
                  }}
                />
                <input
                  type="datetime-local"
                  value={remDue}
                  onChange={(e) => setRemDue(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border tabular-nums"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  Save Reminder
                </button>
              </div>
            </form>
          )}

          {/* Active Note Writing Body */}
          <textarea
            value={note.content}
            onChange={(e) => onUpdateNote({ content: e.target.value })}
            placeholder="Start writing your thoughts, drafts, or work notes here…"
            rows={12}
            className="w-full bg-transparent text-[15.5px] leading-[32px] resize-none focus:outline-none placeholder:opacity-45 flex-1 min-h-[260px]"
            style={{
              fontFamily: 'var(--active-font-body)',
              color: 'var(--ink)',
            }}
          />

          {/* Interactive Checklist */}
          <section className="mt-8 pt-5 border-t space-y-3" style={{ borderColor: 'var(--border-col)' }}>
            <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
              <span>
                Action Checklist{' '}
                {note.checklist.length > 0 && (
                  <span className="tabular-nums">
                    · {note.checklist.filter((c) => c.done).length}/{note.checklist.length}
                  </span>
                )}
              </span>
            </div>
            {note.checklist.length > 0 && (
              <ul className="space-y-2">
                {note.checklist.map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5 group">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNote({
                          checklist: note.checklist.map((c) =>
                            c.id === item.id ? { ...c, done: !c.done } : c
                          ),
                        })
                      }
                      className="mt-0.5 cursor-pointer shrink-0"
                      style={{ color: item.done ? 'var(--accent)' : 'var(--ink-muted)' }}
                      aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                    >
                      {item.done ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    </button>
                    <span
                      className={`flex-1 text-sm leading-snug ${item.done ? 'line-through opacity-55' : ''}`}
                      style={{ fontFamily: 'var(--active-font-body)' }}
                    >
                      {item.text}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onCreateReminder({
                          title: item.text,
                          noteId: note.id,
                          noteTitle: note.title,
                          dueAt: item.dueAt || addDaysIso(1, 9),
                          priority: 'medium',
                          recurrence: 'none',
                          channel: 'in_app',
                        })
                      }
                      className="opacity-0 group-hover:opacity-100 p-1 cursor-pointer transition-opacity"
                      style={{ color: 'var(--ink-muted)' }}
                      title="Remind me about this task"
                    >
                      <BellPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNote({
                          checklist: note.checklist.filter((c) => c.id !== item.id),
                        })
                      }
                      className="opacity-0 group-hover:opacity-100 p-1 cursor-pointer transition-opacity"
                      style={{ color: 'var(--ink-muted)' }}
                      title="Remove task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={handleAddChecklistItem} className="flex items-center gap-2 pt-1">
              <Plus className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
              <input
                type="text"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add a checklist item and press Enter…"
                className="flex-1 bg-transparent text-sm focus:outline-none placeholder:opacity-55"
                style={{ color: 'var(--ink)' }}
              />
            </form>
          </section>

          {/* Linked Reminders Strip */}
          {noteReminders.length > 0 && (
            <section className="mt-6 pt-5 border-t space-y-2" style={{ borderColor: 'var(--border-col)' }}>
              <h3 className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                Page Reminders ({noteReminders.length})
              </h3>
              <ul className="space-y-1.5">
                {noteReminders.map((rem) => {
                  const late = isOverdue(rem.dueAt, rem.status);
                  return (
                    <li
                      key={rem.id}
                      className="flex items-center justify-between gap-3 text-xs py-1"
                    >
                      <div className="min-w-0 flex items-center gap-2 flex-wrap">
                        <span className={rem.status === 'completed' ? 'line-through opacity-55' : 'font-medium'}>
                          {rem.title}
                        </span>
                        <span
                          className="tabular-nums"
                          style={{ color: late ? '#b43028' : 'var(--ink-muted)' }}
                        >
                          · {formatReminderTime(rem.dueAt, timezone)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rem.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => onCompleteReminder(rem)}
                            className="p-1 cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                            title="Complete reminder"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteReminder(rem.id)}
                          className="p-1 cursor-pointer"
                          style={{ color: 'var(--ink-muted)' }}
                          title="Delete reminder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* File Attachments Tray */}
          <section className="mt-6 pt-5 border-t space-y-3" style={{ borderColor: 'var(--border-col)' }}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                <Paperclip className="w-3.5 h-3.5" />
                Attachments ({attachments.length})
              </h3>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onAttachFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Attach File
              </button>
            </div>

            {attachments.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                Drop text files, Markdown, JSON, or images onto this page. Text and images are also
                shared with AI Planner when you generate a roadmap.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {attachments.map((att) => {
                  const imgUrl = imageUrls[att.id];
                  const isImage = att.mimeType.startsWith('image/');
                  return (
                    <div
                      key={att.id}
                      className="flex items-center gap-3 p-2.5 rounded-lg border"
                      style={{
                        backgroundColor: 'var(--surface-bg)',
                        borderColor: 'var(--border-col)',
                      }}
                    >
                      {isImage && imgUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl({ url: imgUrl, name: att.name })}
                          className="w-10 h-10 rounded overflow-hidden shrink-0 cursor-pointer"
                        >
                          <img
                            src={imgUrl}
                            alt={att.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <div
                          className="w-10 h-10 rounded flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--paper-bg)', color: 'var(--ink-muted)' }}
                        >
                          {isImage ? <ImageIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{att.name}</div>
                        <div className="text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                          {formatBytes(att.sizeBytes)}
                          {att.extractedText ? ' · AI readable' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAttachment(att)}
                        className="p-1.5 rounded cursor-pointer shrink-0"
                        style={{ color: 'var(--ink-muted)' }}
                        aria-label={`Delete ${att.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </article>

      {/* Lightbox for image attachment preview */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(10, 8, 6, 0.8)' }}
          onClick={() => setPreviewUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <img
              src={previewUrl.url}
              alt={previewUrl.name}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[80vh] rounded-lg object-contain"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-white/90">
              <span>{previewUrl.name}</span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="px-3 py-1 rounded bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
