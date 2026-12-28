import { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addDaysIso,
  addMinutesIso,
  formatReminderTime,
  isDueToday,
  isOverdue,
  toLocalDatetimeInput,
} from '../lib/format.ts';
import type {
  Note,
  Reminder,
  ReminderChannel,
  ReminderPriority,
  ReminderRecurrence,
} from '../types.ts';

interface RemindersViewProps {
  reminders: Reminder[];
  notes: Note[];
  timezone: string;
  onCreateReminder: (input: {
    title: string;
    noteId: string;
    noteTitle: string;
    dueAt: string;
    priority: ReminderPriority;
    recurrence: ReminderRecurrence;
    channel: ReminderChannel;
  }) => void;
  onCompleteReminder: (reminder: Reminder) => void;
  onSnoozeReminder: (reminder: Reminder, nextIso: string) => void;
  onDeleteReminder: (id: string) => void;
  onOpenNote: (noteId: string) => void;
}

export function RemindersView({
  reminders,
  notes,
  timezone,
  onCreateReminder,
  onCompleteReminder,
  onSnoozeReminder,
  onDeleteReminder,
  onOpenNote,
}: RemindersViewProps) {
  const [title, setTitle] = useState('');
  const [noteId, setNoteId] = useState('');
  const [dueLocal, setDueLocal] = useState(toLocalDatetimeInput(addDaysIso(0, new Date().getHours() + 2)));
  const [priority, setPriority] = useState<ReminderPriority>('medium');
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>('none');
  const [channel, setChannel] = useState<ReminderChannel>('in_app');
  const [filter, setFilter] = useState<'active' | 'completed'>('active');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const linked = notes.find((n) => n.id === noteId);
    const parsed = new Date(dueLocal);
    const dueIso = Number.isNaN(parsed.getTime()) ? addDaysIso(0, 12) : parsed.toISOString();
    onCreateReminder({
      title: title.trim(),
      noteId: linked?.id || '',
      noteTitle: linked?.title || '',
      dueAt: dueIso,
      priority,
      recurrence,
      channel,
    });
    setTitle('');
  };

  const sorted = [...reminders].sort(
    (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
  );

  const activeItems = sorted.filter((r) => r.status !== 'completed');
  const completedItems = sorted.filter((r) => r.status === 'completed');

  const overdue = activeItems.filter((r) => isOverdue(r.dueAt, r.status));
  const today = activeItems.filter((r) => !isOverdue(r.dueAt, r.status) && isDueToday(r.dueAt, timezone));
  const upcoming = activeItems.filter((r) => !isOverdue(r.dueAt, r.status) && !isDueToday(r.dueAt, timezone));

  const renderGroup = (label: string, items: Reminder[]) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold flex items-center gap-2" style={{ color: 'var(--ink-muted)' }}>
          <span>{label}</span>
          <span className="tabular-nums">· {items.length}</span>
        </h3>
        <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-col)', backgroundColor: 'var(--paper-bg)' }}>
          {items.map((rem) => {
            const late = isOverdue(rem.dueAt, rem.status);
            return (
              <div
                key={rem.id}
                className="flex items-start justify-between gap-4 px-4 py-3.5"
                style={{ borderColor: 'var(--border-col)' }}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-sm font-medium ${rem.status === 'completed' ? 'line-through opacity-60' : ''}`}
                    >
                      {rem.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap text-xs" style={{ color: late ? '#b43028' : 'var(--ink-muted)' }}>
                    <span className="tabular-nums flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatReminderTime(rem.dueAt, timezone)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{rem.priority}</span>
                    {rem.recurrence !== 'none' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{rem.recurrence}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{rem.channel.replace('_', ' ')}</span>
                    {rem.noteId && rem.noteTitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenNote(rem.noteId)}
                          className="inline-flex items-center gap-1 cursor-pointer hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          {rem.noteTitle}
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {rem.status !== 'completed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onSnoozeReminder(rem, addMinutesIso(rem.dueAt, 60))}
                        className="px-2.5 py-1 text-xs rounded border cursor-pointer whitespace-nowrap"
                        style={{ borderColor: 'var(--border-col)', color: 'var(--ink-muted)' }}
                        title="Snooze 1 hour"
                      >
                        +1h
                      </button>
                      <button
                        type="button"
                        onClick={() => onCompleteReminder(rem)}
                        className="p-1.5 rounded cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                        title="Mark complete"
                        aria-label={`Complete ${rem.title}`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(rem.id)}
                    className="p-1.5 rounded cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                    title="Delete reminder"
                    aria-label={`Delete ${rem.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 py-7 sm:px-10" style={{ backgroundColor: 'var(--desk-bg)' }}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1
              className="text-3xl font-semibold tracking-tight"
              style={{ fontFamily: 'var(--active-font-heading)' }}
            >
              Reminders
            </h1>
            <p className="text-sm mt-1" style={{ color: 'var(--ink-muted)' }}>
              Timezone: {timezone} · {activeItems.length} active
            </p>
          </div>
          <div
            className="flex items-center gap-1 p-1 rounded-lg border"
            style={{ borderColor: 'var(--border-col)', backgroundColor: 'var(--surface-bg)' }}
          >
            {(['active', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className="px-3 py-1 text-xs font-medium rounded-md cursor-pointer capitalize whitespace-nowrap"
                style={{
                  backgroundColor: filter === tab ? 'var(--accent)' : 'transparent',
                  color: filter === tab ? 'var(--accent-ink)' : 'var(--ink-muted)',
                }}
              >
                {tab} ({tab === 'active' ? activeItems.length : completedItems.length})
              </button>
            ))}
          </div>
        </div>

        {/* Create Reminder Form */}
        <form
          onSubmit={handleAdd}
          className="p-4 sm:p-5 rounded-xl border space-y-3"
          style={{
            backgroundColor: 'var(--paper-bg)',
            borderColor: 'var(--border-col)',
            boxShadow: 'var(--paper-shadow)',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
            <Bell className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            New Work Reminder
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="What should I remind you to do?"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 w-full px-3 py-2 text-sm rounded-lg border"
              style={{
                backgroundColor: 'var(--surface-bg)',
                borderColor: 'var(--border-col)',
                color: 'var(--ink)',
              }}
            />
            <input
              type="datetime-local"
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border tabular-nums"
              style={{
                backgroundColor: 'var(--surface-bg)',
                borderColor: 'var(--border-col)',
                color: 'var(--ink)',
              }}
            />
            <select
              value={noteId}
              onChange={(e) => setNoteId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border"
              style={{
                backgroundColor: 'var(--surface-bg)',
                borderColor: 'var(--border-col)',
                color: 'var(--ink)',
              }}
            >
              <option value="">No linked note</option>
              {notes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title || 'Untitled Note'}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ReminderPriority)}
                className="px-2.5 py-2 text-xs rounded-lg border"
                style={{
                  backgroundColor: 'var(--surface-bg)',
                  borderColor: 'var(--border-col)',
                  color: 'var(--ink)',
                }}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as ReminderRecurrence)}
                className="px-2.5 py-2 text-xs rounded-lg border"
                style={{
                  backgroundColor: 'var(--surface-bg)',
                  borderColor: 'var(--border-col)',
                  color: 'var(--ink)',
                }}
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as ReminderChannel)}
                className="px-2.5 py-2 text-xs rounded-lg border"
                style={{
                  backgroundColor: 'var(--surface-bg)',
                  borderColor: 'var(--border-col)',
                  color: 'var(--ink)',
                }}
              >
                <option value="in_app">In-app</option>
                <option value="browser">Browser</option>
                <option value="whatsapp">WhatsApp (later)</option>
                <option value="sms">SMS (later)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Reminder
            </button>
          </div>
        </form>

        {filter === 'active' ? (
          activeItems.length === 0 ? (
            <div className="py-12 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
              No upcoming reminders scheduled yet. Add one above or extract tasks from any note with AI Planner.
            </div>
          ) : (
            <div className="space-y-6">
              {renderGroup('Overdue', overdue)}
              {renderGroup('Today', today)}
              {renderGroup('Upcoming', upcoming)}
            </div>
          )
        ) : completedItems.length === 0 ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
            Completed reminders will appear here.
          </div>
        ) : (
          renderGroup('Completed', completedItems)
        )}
      </div>
    </div>
  );
}
