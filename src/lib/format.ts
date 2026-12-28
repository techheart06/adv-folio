export function getLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatShortDate(ms: number): string {
  const date = new Date(ms);
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}

export function formatReminderTime(iso: string, timezone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone || getLocalTimezone(),
    }).format(d);
  } catch {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  }
}

export function isOverdue(iso: string, status: string): boolean {
  if (status === 'completed') return false;
  const t = new Date(iso).getTime();
  return !Number.isNaN(t) && t < Date.now();
}

export function isDueToday(iso: string, timezone?: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const tz = timezone || getLocalTimezone();
  const fmt = (val: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: tz,
    }).format(val);
  try {
    return fmt(d) === fmt(new Date());
  } catch {
    return d.toDateString() === new Date().toDateString();
  }
}

export function toLocalDatetimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function addMinutesIso(baseIso: string, minutes: number): string {
  const base = new Date(baseIso).getTime();
  const start = Number.isNaN(base) || base < Date.now() ? Date.now() : base;
  return new Date(start + minutes * 60_000).toISOString();
}

export function addDaysIso(days: number, hour = 9): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(0, days));
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() < Date.now()) {
    d.setTime(Date.now() + 3600_000);
  }
  return d.toISOString();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function computeNextRecurrence(iso: string, recurrence: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  if (recurrence === 'daily') d.setDate(d.getDate() + 1);
  else if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
  else if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
  else return null;
  return d.toISOString();
}
