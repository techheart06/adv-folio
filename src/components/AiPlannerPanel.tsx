import { useState } from 'react';
import {
  CalendarPlus,
  Compass,
  FileText,
  ListChecks,
  Loader2,
  Tags,
  X,
} from 'lucide-react';
import {
  categorizeWithAi,
  extractTasksWithAi,
  generateAiRoadmap,
  summarizeWithAi,
} from '../lib/aiClient.ts';
import { blobToBase64, getLocalBlob } from '../lib/localBlobs.ts';
import { addDaysIso, formatReminderTime } from '../lib/format.ts';
import { makeSafeId } from '../lib/dataService.ts';
import type {
  AiExtractTasksResponse,
  AiSummarizeResponse,
  Attachment,
  ChecklistItem,
  Note,
  ReminderChannel,
  ReminderPriority,
  ReminderRecurrence,
  RoadmapStep,
} from '../types.ts';

interface AiPlannerPanelProps {
  note: Note;
  attachments: Attachment[];
  existingCategories: string[];
  timezone: string;
  onClose: () => void;
  onApplyRoadmap: (patch: {
    roadmap: RoadmapStep[];
    summary: string;
    category: string;
    tags: string[];
    newChecklistItems?: ChecklistItem[];
  }) => void;
  onApplyCategorize: (patch: { category: string; tags: string[]; summary: string }) => void;
  onScheduleReminders: (
    items: Array<{
      title: string;
      dueAt: string;
      priority: ReminderPriority;
      recurrence: ReminderRecurrence;
      channel: ReminderChannel;
    }>
  ) => void;
}

export function AiPlannerPanel({
  note,
  attachments,
  existingCategories,
  timezone,
  onClose,
  onApplyRoadmap,
  onApplyCategorize,
  onScheduleReminders,
}: AiPlannerPanelProps) {
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [pendingQuickTasks, setPendingQuickTasks] = useState<
    Array<{ text: string; dueInDays: number }>
  >([]);
  const [extractedTasks, setExtractedTasks] = useState<AiExtractTasksResponse['tasks']>([]);
  const [summaryDetail, setSummaryDetail] = useState<AiSummarizeResponse | null>(null);

  const buildAttachmentContext = async () => {
    const texts = attachments
      .filter((a) => a.extractedText.trim().length > 0)
      .map((a) => `[File: ${a.name}]\n${a.extractedText.slice(0, 6000)}`)
      .join('\n\n');

    let imageAttachment: { mimeType: string; data: string } | undefined;
    const firstImage = attachments.find((a) => a.mimeType.startsWith('image/') && a.hasLocalBlob);
    if (firstImage) {
      try {
        const blob = await getLocalBlob(firstImage.id);
        if (blob && blob.size <= 3_500_000) {
          const data = await blobToBase64(blob);
          imageAttachment = { mimeType: firstImage.mimeType, data };
        }
      } catch {
        // Skip unreadable local image
      }
    }
    return { attachmentsText: texts, imageAttachment };
  };

  const handleGenerateRoadmap = async () => {
    setLoadingAction('roadmap');
    setError(null);
    setStatusNote(null);
    try {
      const { attachmentsText, imageAttachment } = await buildAttachmentContext();
      const result = await generateAiRoadmap({
        title: note.title,
        content: note.content,
        checklist: note.checklist,
        attachmentsText,
        imageAttachment,
        timezone,
      });

      const steps: RoadmapStep[] = result.milestones.slice(0, 12).map((m) => ({
        id: makeSafeId('rm'),
        phase: m.phase,
        title: m.title,
        detail: m.detail,
        suggestedDays: m.suggestedDays,
        priority: m.priority,
      }));

      onApplyRoadmap({
        roadmap: steps,
        summary: result.summary,
        category: note.category || result.suggestedCategory,
        tags: note.tags.length > 0 ? note.tags : result.suggestedTags,
      });
      setPendingQuickTasks(result.quickTasks || []);
      setStatusNote(`Created ${steps.length}-step roadmap.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Roadmap generation failed.');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleCategorize = async () => {
    setLoadingAction('categorize');
    setError(null);
    setStatusNote(null);
    try {
      const { attachmentsText } = await buildAttachmentContext();
      const result = await categorizeWithAi({
        title: note.title,
        content: note.content,
        attachmentsText,
        existingCategories,
      });
      onApplyCategorize({
        category: result.category,
        tags: result.tags,
        summary: result.summary,
      });
      setStatusNote(`Categorized under "${result.category}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auto-categorize failed.');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleExtractTasks = async () => {
    setLoadingAction('extract');
    setError(null);
    setStatusNote(null);
    try {
      const { attachmentsText } = await buildAttachmentContext();
      const result = await extractTasksWithAi({
        title: note.title,
        content: note.content,
        attachmentsText,
        timezone,
      });
      setExtractedTasks(result.tasks || []);
      setStatusNote(
        result.tasks?.length
          ? `Found ${result.tasks.length} suggested reminders. Review before saving.`
          : 'No time-sensitive reminders found in this note.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract reminders.');
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSummarize = async () => {
    setLoadingAction('summarize');
    setError(null);
    setStatusNote(null);
    try {
      const { attachmentsText } = await buildAttachmentContext();
      const result = await summarizeWithAi({
        title: note.title,
        content: note.content,
        attachmentsText,
      });
      setSummaryDetail(result);
      onApplyCategorize({
        category: note.category,
        tags: note.tags,
        summary: result.summary,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not summarize note.');
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <aside
      className="w-full lg:w-[340px] shrink-0 h-full flex flex-col border-l overflow-hidden"
      style={{
        backgroundColor: 'var(--surface-bg)',
        borderColor: 'var(--border-col)',
        color: 'var(--ink)',
      }}
    >
      <div
        className="flex items-center justify-between gap-2 px-5 py-3.5 border-b shrink-0"
        style={{ borderColor: 'var(--border-col)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <h2 className="text-sm font-semibold truncate">AI Planner</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg cursor-pointer"
          style={{ color: 'var(--ink-muted)' }}
          aria-label="Close AI Planner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={handleGenerateRoadmap}
            className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {loadingAction === 'roadmap' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Compass className="w-3.5 h-3.5" />
            )}
            Build Roadmap
          </button>

          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={handleExtractTasks}
            className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
          >
            {loadingAction === 'extract' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CalendarPlus className="w-3.5 h-3.5" />
            )}
            Find Reminders
          </button>

          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={handleCategorize}
            className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
          >
            {loadingAction === 'categorize' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Tags className="w-3.5 h-3.5" />
            )}
            Auto-Categorize
          </button>

          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={handleSummarize}
            className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-60 whitespace-nowrap"
            style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
          >
            {loadingAction === 'summarize' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            Summarize
          </button>
        </div>

        {attachments.length > 0 && (
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Includes {attachments.length} attached {attachments.length === 1 ? 'file' : 'files'} as context.
          </p>
        )}

        {error && (
          <div
            className="px-3.5 py-2.5 text-xs rounded-lg border"
            style={{
              backgroundColor: 'var(--paper-bg)',
              borderColor: 'rgba(180, 48, 40, 0.35)',
              color: 'var(--ink)',
            }}
          >
            {error}
          </div>
        )}

        {statusNote && !error && (
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {statusNote}
          </div>
        )}

        {/* Extracted Reminder Review Queue */}
        {extractedTasks.length > 0 && (
          <section
            className="space-y-3 pt-3 border-t"
            style={{ borderColor: 'var(--border-col)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold">Suggested Reminders</h3>
              <button
                type="button"
                onClick={() => {
                  onScheduleReminders(
                    extractedTasks.map((t) => ({
                      title: t.title,
                      dueAt: t.dueAtIso,
                      priority: t.priority,
                      recurrence: t.recurrence,
                      channel: 'in_app',
                    }))
                  );
                  setExtractedTasks([]);
                  setStatusNote('Scheduled suggested reminders.');
                }}
                className="text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Schedule All
              </button>
            </div>
            <div className="space-y-2">
              {extractedTasks.map((task, idx) => (
                <div
                  key={`${task.title}-${idx}`}
                  className="p-3 rounded-lg border space-y-1.5"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                  }}
                >
                  <div className="text-xs font-medium">{task.title}</div>
                  <div className="text-[11px] flex items-center justify-between gap-2" style={{ color: 'var(--ink-muted)' }}>
                    <span className="tabular-nums">{formatReminderTime(task.dueAtIso, timezone)}</span>
                    <span>{task.priority}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onScheduleReminders([
                        {
                          title: task.title,
                          dueAt: task.dueAtIso,
                          priority: task.priority,
                          recurrence: task.recurrence,
                          channel: 'in_app',
                        },
                      ]);
                      setExtractedTasks((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    className="text-[11px] font-medium cursor-pointer hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    Add Reminder
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Quick Checklist Tasks from Roadmap */}
        {pendingQuickTasks.length > 0 && (
          <section
            className="space-y-2.5 pt-3 border-t"
            style={{ borderColor: 'var(--border-col)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                Suggested Checklist
              </h3>
              <button
                type="button"
                onClick={() => {
                  onApplyRoadmap({
                    roadmap: note.roadmap,
                    summary: note.summary,
                    category: note.category,
                    tags: note.tags,
                    newChecklistItems: pendingQuickTasks.map((t) => ({
                      id: makeSafeId('chk'),
                      text: t.text,
                      done: false,
                      dueAt: addDaysIso(t.dueInDays, 9),
                    })),
                  });
                  setPendingQuickTasks([]);
                  setStatusNote('Added tasks to note checklist.');
                }}
                className="text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Add All
              </button>
            </div>
            <ul className="space-y-1.5">
              {pendingQuickTasks.map((task, idx) => (
                <li
                  key={`${task.text}-${idx}`}
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  • <span style={{ color: 'var(--ink)' }}>{task.text}</span>{' '}
                  <span className="tabular-nums">(+{task.dueInDays}d)</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Summary Output */}
        {(summaryDetail || note.summary) && (
          <section
            className="space-y-2 pt-3 border-t"
            style={{ borderColor: 'var(--border-col)' }}
          >
            <h3 className="text-xs font-semibold">Note Summary</h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {summaryDetail?.summary || note.summary}
            </p>
            {summaryDetail?.keyTakeaways && summaryDetail.keyTakeaways.length > 0 && (
              <ul className="space-y-1 pt-1">
                {summaryDetail.keyTakeaways.map((pt, i) => (
                  <li key={i} className="text-xs leading-relaxed" style={{ color: 'var(--ink)' }}>
                    — {pt}
                  </li>
                ))}
              </ul>
            )}
            {summaryDetail?.nextQuestion && (
              <p className="text-xs italic pt-1" style={{ color: 'var(--accent)' }}>
                Next question: {summaryDetail.nextQuestion}
              </p>
            )}
          </section>
        )}

        {/* Saved Roadmap */}
        <section
          className="space-y-3 pt-3 border-t"
          style={{ borderColor: 'var(--border-col)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold">
              Roadmap {note.roadmap.length > 0 ? `(${note.roadmap.length})` : ''}
            </h3>
            {note.roadmap.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onScheduleReminders(
                    note.roadmap.map((step) => ({
                      title: step.title,
                      dueAt: addDaysIso(step.suggestedDays, 9),
                      priority: step.priority,
                      recurrence: 'none',
                      channel: 'in_app',
                    }))
                  );
                  setStatusNote('Scheduled all roadmap milestones as reminders.');
                }}
                className="text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Remind All
              </button>
            )}
          </div>

          {note.roadmap.length === 0 ? (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Generate a roadmap to break this note and its attached files into ordered milestones
              you can turn into reminders.
            </p>
          ) : (
            <ol className="space-y-3">
              {note.roadmap.map((step) => (
                <li
                  key={step.id}
                  className="p-3 rounded-lg border space-y-1.5"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                  }}
                >
                  <div
                    className="flex items-center justify-between gap-2 text-[11px]"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <span className="font-medium" style={{ color: 'var(--accent)' }}>
                      {step.phase}
                    </span>
                    <span className="tabular-nums">
                      Day {step.suggestedDays} · {step.priority}
                    </span>
                  </div>
                  <div className="text-xs font-semibold leading-snug">{step.title}</div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                    {step.detail}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onScheduleReminders([
                        {
                          title: step.title,
                          dueAt: addDaysIso(step.suggestedDays, 9),
                          priority: step.priority,
                          recurrence: 'none',
                          channel: 'in_app',
                        },
                      ]);
                      setStatusNote(`Reminder scheduled for "${step.title}".`);
                    }}
                    className="text-[11px] font-medium cursor-pointer hover:underline pt-0.5"
                    style={{ color: 'var(--accent)' }}
                  >
                    Schedule Reminder
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </aside>
  );
}
