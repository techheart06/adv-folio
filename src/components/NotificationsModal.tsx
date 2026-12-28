import { useEffect, useState } from 'react';
import { Bell, Check, Copy, MessageSquare, Smartphone, X } from 'lucide-react';
import { getLocalTimezone } from '../lib/format.ts';
import type { PhoneChannel, UserPreferences } from '../types.ts';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onSavePreferences: (next: UserPreferences) => Promise<void>;
  onSendTestAlert: () => void;
}

export function NotificationsModal({
  isOpen,
  onClose,
  preferences,
  onSavePreferences,
  onSendTestAlert,
}: NotificationsModalProps) {
  const [draft, setDraft] = useState<UserPreferences>(preferences);
  const [permission, setPermission] = useState<string>('default');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  useEffect(() => {
    setDraft(preferences);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    } else {
      setPermission('unsupported');
    }
  }, [preferences, isOpen]);

  if (!isOpen) return null;

  const requestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setMessage('Browser notifications are not supported in this browser.');
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === 'granted') {
      setDraft((prev) => ({ ...prev, browserPushEnabled: true }));
      setMessage('Browser alerts enabled. Click Save Preferences to keep this setting.');
    } else {
      setMessage('Browser permission was not granted.');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await onSavePreferences({
        ...draft,
        phoneNumber: draft.phoneNumber.trim().slice(0, 32),
        timezone: draft.timezone.trim() || getLocalTimezone(),
      });
      setMessage('Notification preferences saved.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const webhookPayload = JSON.stringify(
    {
      channel: draft.phoneChannel === 'none' ? 'whatsapp' : draft.phoneChannel,
      to: draft.phoneNumber || '+15550123456',
      timezone: draft.timezone,
      quietHours: { start: draft.quietHoursStart, end: draft.quietHoursEnd },
      template: 'folio_work_reminder',
      variables: {
        title: 'Review paper themes',
        dueAt: 'Tomorrow, 10:00 AM',
      },
    },
    null,
    2
  );

  const copyPayload = async () => {
    try {
      await navigator.clipboard.writeText(webhookPayload);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 1800);
    } catch {
      setMessage('Could not copy payload.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 12, 8, 0.38)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--surface-bg)',
          borderColor: 'var(--border-col)',
          color: 'var(--ink)',
          boxShadow: 'var(--paper-shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-4 px-6 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--border-col)' }}
        >
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h2
              className="text-lg font-semibold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Reminder Channels
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close Notification Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {message && (
            <div
              className="px-3.5 py-2 text-xs rounded-lg border"
              style={{
                backgroundColor: 'var(--paper-bg)',
                borderColor: 'var(--border-col)',
                color: 'var(--ink)',
              }}
            >
              {message}
            </div>
          )}

          {/* Browser Alerts */}
          <section className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold">Browser &amp; In-App Alerts</h3>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  Works right now whenever Folio is open. Permission:{' '}
                  <span className="font-medium" style={{ color: 'var(--ink)' }}>
                    {permission}
                  </span>
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.browserPushEnabled}
                onChange={(e) => setDraft({ ...draft, browserPushEnabled: e.target.checked })}
                className="w-4 h-4 mt-1 accent-[var(--accent)] cursor-pointer"
                aria-label="Enable browser alerts"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {permission !== 'granted' && permission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={requestBrowserPermission}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer"
                  style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
                >
                  Allow Browser Notifications
                </button>
              )}
              <button
                type="button"
                onClick={onSendTestAlert}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
              >
                Preview In-App Alert
              </button>
            </div>
          </section>

          <hr style={{ borderColor: 'var(--border-col)' }} />

          {/* Phone Channels (WhatsApp / SMS) */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-sm font-semibold">Phone Delivery Preferences (WhatsApp &amp; SMS)</h3>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Save your target number and delivery window now. Live outbound dispatch requires
              connecting a backend scheduler plus OTP number verification (Meta WhatsApp Business
              API templates or Twilio SMS with 10DLC/DLT registration).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Preferred Channel
                </span>
                <select
                  value={draft.phoneChannel}
                  onChange={(e) => setDraft({ ...draft, phoneChannel: e.target.value as PhoneChannel })}
                  className="w-full px-3 py-2 text-sm rounded-lg border"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                    color: 'var(--ink)',
                  }}
                >
                  <option value="none">Browser / In-app only</option>
                  <option value="whatsapp">WhatsApp (when connected)</option>
                  <option value="sms">SMS (when connected)</option>
                  <option value="both">WhatsApp + SMS fallback</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Phone Number (E.164)
                </span>
                <input
                  type="tel"
                  placeholder="+15551234567"
                  maxLength={32}
                  value={draft.phoneNumber}
                  onChange={(e) => setDraft({ ...draft, phoneNumber: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border tabular-nums"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                    color: 'var(--ink)',
                  }}
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Timezone (used for due times &amp; quiet hours)
                </span>
                <input
                  type="text"
                  value={draft.timezone}
                  maxLength={64}
                  onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                    color: 'var(--ink)',
                  }}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Quiet Hours Start
                </span>
                <input
                  type="time"
                  value={draft.quietHoursStart}
                  onChange={(e) => setDraft({ ...draft, quietHoursStart: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border tabular-nums"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                    color: 'var(--ink)',
                  }}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                  Quiet Hours End
                </span>
                <input
                  type="time"
                  value={draft.quietHoursEnd}
                  onChange={(e) => setDraft({ ...draft, quietHoursEnd: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border tabular-nums"
                  style={{
                    backgroundColor: 'var(--paper-bg)',
                    borderColor: 'var(--border-col)',
                    color: 'var(--ink)',
                  }}
                />
              </label>
            </div>
          </section>

          <hr style={{ borderColor: 'var(--border-col)' }} />

          {/* Webhook Contract Preview */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4" style={{ color: 'var(--ink-muted)' }} />
                <h3 className="text-xs font-semibold">Outbound Adapter Payload</h3>
              </div>
              <button
                type="button"
                onClick={copyPayload}
                className="flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {copiedPayload ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedPayload ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre
              className="p-3.5 rounded-lg border text-xs overflow-x-auto leading-relaxed"
              style={{
                backgroundColor: 'var(--paper-bg)',
                borderColor: 'var(--border-col)',
                fontFamily: 'var(--font-mono)',
                color: 'var(--ink)',
              }}
            >
              {webhookPayload}
            </pre>
          </section>
        </div>

        <div
          className="flex items-center justify-end gap-3 px-6 py-4 border-t shrink-0"
          style={{ borderColor: 'var(--border-col)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            Close
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 text-sm font-medium rounded-lg cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {saving ? 'Saving…' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  );
}
