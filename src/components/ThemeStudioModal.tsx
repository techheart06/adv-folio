import { useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Palette,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUILT_IN_THEMES,
  createCustomThemeDraft,
  FONT_PAIRINGS,
  RULE_PATTERN_LABELS,
  sanitizeImportedTheme,
  TEXTURE_MAP,
  TEXTURE_REGISTRY,
} from '../lib/themes.ts';
import type { FontStyle, RulePattern, ThemeDefinition } from '../types.ts';

interface ThemeStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeThemeId: string;
  customThemes: ThemeDefinition[];
  onSelectTheme: (themeId: string) => void;
  onSaveCustomTheme: (theme: ThemeDefinition) => Promise<void>;
  onDeleteCustomTheme: (themeId: string) => Promise<void>;
  onPreviewTheme: (theme: ThemeDefinition | null) => void;
}

export function ThemeStudioModal({
  isOpen,
  onClose,
  activeThemeId,
  customThemes,
  onSelectTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onPreviewTheme,
}: ThemeStudioModalProps) {
  const [tab, setTab] = useState<'gallery' | 'editor' | 'embed'>('gallery');
  const [draft, setDraft] = useState<ThemeDefinition | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const allThemes = [...BUILT_IN_THEMES, ...customThemes];

  const closeModal = () => {
    onPreviewTheme(null);
    setDraft(null);
    setFeedback(null);
    onClose();
  };

  const startEditing = (base?: ThemeDefinition, asNew = false) => {
    const next = asNew || !base || base.isBuiltIn ? createCustomThemeDraft(base) : { ...base };
    setDraft(next);
    onPreviewTheme(next);
    setFeedback(null);
    setTab('editor');
  };

  const updateDraft = (patch: Partial<ThemeDefinition>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch };
      onPreviewTheme(updated);
      return updated;
    });
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveCustomTheme({
        ...draft,
        name: draft.name.trim() || 'Custom Paper',
        isBuiltIn: false,
      });
      onSelectTheme(draft.id);
      onPreviewTheme(null);
      setFeedback(`Saved "${draft.name.trim() || 'Custom Paper'}".`);
      setTab('gallery');
      setDraft(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not save theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportTheme = (theme: ThemeDefinition) => {
    const { isBuiltIn: _unused, ...exportable } = theme;
    const blob = new Blob([JSON.stringify(exportable, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'folio-theme'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const clean = sanitizeImportedTheme(parsed);
      if (!clean) {
        setFeedback('That JSON file does not contain a valid Folio theme.');
        return;
      }
      await onSaveCustomTheme(clean);
      onSelectTheme(clean.id);
      setFeedback(`Imported "${clean.name}".`);
    } catch {
      setFeedback('Could not read JSON theme file.');
    }
  };

  const embedUrl = `${window.location.origin}/?theme=${encodeURIComponent(activeThemeId)}`;
  const embedSnippet = `<iframe\n  src="${embedUrl}"\n  width="100%"\n  height="720"\n  style="border: 0; border-radius: 12px;"\n  title="Folio Notepad"\n></iframe>\n\n<script>\n  // Switch theme dynamically from your host website:\n  const frame = document.querySelector('iframe[title="Folio Notepad"]');\n  frame?.contentWindow?.postMessage(\n    { type: 'folio:set-theme', themeId: 'vintage-crinkly' },\n    '${window.location.origin}'\n  );\n</script>`;

  const copyEmbedCode = async () => {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 1800);
    } catch {
      setFeedback('Copy failed. Select the snippet manually.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end"
      style={{ backgroundColor: 'rgba(15, 12, 8, 0.34)' }}
      onClick={closeModal}
    >
      <div
        className="w-full max-w-xl h-full flex flex-col border-l overflow-hidden"
        style={{
          backgroundColor: 'var(--surface-bg)',
          borderColor: 'var(--border-col)',
          color: 'var(--ink)',
          boxShadow: '-16px 0 48px rgba(0, 0, 0, 0.18)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-4 px-6 py-4 border-b shrink-0"
          style={{ borderColor: 'var(--border-col)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Palette className="w-5 h-5 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2
              className="text-lg font-semibold truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Theme Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="p-2 rounded-lg cursor-pointer transition-colors"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close Theme Studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Segmented Tabs */}
        <div
          className="flex items-center gap-1 px-6 py-3 border-b shrink-0"
          style={{ borderColor: 'var(--border-col)' }}
        >
          {(
            [
              { id: 'gallery', label: 'Themes' },
              { id: 'editor', label: draft ? 'Editing Theme' : 'Create Custom' },
              { id: 'embed', label: 'Embed' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'editor' && !draft) {
                    const current = allThemes.find((t) => t.id === activeThemeId) || BUILT_IN_THEMES[0];
                    startEditing(current, true);
                  } else {
                    setTab(item.id);
                    if (item.id !== 'editor') onPreviewTheme(null);
                  }
                }}
                className="px-3.5 py-1.5 text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-ink)' : 'var(--ink-muted)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className="mx-6 mt-3 px-3.5 py-2 text-xs rounded-lg border"
            style={{
              backgroundColor: 'var(--paper-bg)',
              borderColor: 'var(--border-col)',
              color: 'var(--ink)',
            }}
          >
            {feedback}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === 'gallery' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>
                  Choose a tactile paper theme or customize your own look.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap"
                    style={{ borderColor: 'var(--border-col)', color: 'var(--ink)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      startEditing(
                        allThemes.find((t) => t.id === activeThemeId) || BUILT_IN_THEMES[0],
                        true
                      )
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Theme
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {allThemes.map((theme) => {
                  const isActive = theme.id === activeThemeId;
                  const tex = TEXTURE_MAP.get(theme.textureKey);
                  return (
                    <div
                      key={theme.id}
                      className="rounded-xl border overflow-hidden flex flex-col transition-transform duration-150"
                      style={{
                        borderColor: isActive ? 'var(--accent)' : 'var(--border-col)',
                        backgroundColor: 'var(--paper-bg)',
                        boxShadow: isActive ? '0 0 0 1px var(--accent)' : undefined,
                      }}
                    >
                      {/* Tactile Swatch Preview */}
                      <button
                        type="button"
                        onClick={() => {
                          onPreviewTheme(null);
                          onSelectTheme(theme.id);
                        }}
                        className="relative h-28 w-full text-left overflow-hidden cursor-pointer p-4 flex flex-col justify-between"
                        style={{ backgroundColor: theme.paperBg, color: theme.ink }}
                      >
                        {tex?.url && (
                          <img
                            src={tex.url}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                            style={{
                              opacity: theme.textureOpacity,
                              transform: `scale(${theme.paperScale})`,
                            }}
                          />
                        )}
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            boxShadow: `inset 0 0 ${Math.round(theme.crinkleIntensity * 42)}px rgba(64,44,18,${theme.crinkleIntensity * 0.45})`,
                          }}
                        />
                        <div className="relative z-10 flex items-start justify-between gap-2">
                          <span
                            className="text-base font-semibold leading-tight"
                            style={{ fontFamily: FONT_PAIRINGS[theme.fontStyle].heading }}
                          >
                            {theme.name}
                          </span>
                          {isActive && (
                            <Check className="w-4 h-4 shrink-0" style={{ color: theme.accent }} />
                          )}
                        </div>
                        <div
                          className="relative z-10 text-xs flex items-center gap-1.5"
                          style={{ color: theme.inkMuted }}
                        >
                          <span>{RULE_PATTERN_LABELS[theme.rulePattern]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{theme.mode === 'dark' ? 'Dark' : 'Light'}</span>
                        </div>
                      </button>

                      {/* Metadata & Actions */}
                      <div
                        className="px-3.5 py-2.5 border-t flex items-center justify-between gap-2"
                        style={{
                          borderColor: 'var(--border-col)',
                          backgroundColor: 'var(--surface-bg)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => startEditing(theme, Boolean(theme.isBuiltIn))}
                          className="text-xs font-medium cursor-pointer hover:underline whitespace-nowrap"
                          style={{ color: 'var(--ink)' }}
                        >
                          {theme.isBuiltIn ? 'Duplicate & Edit' : 'Edit'}
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleExportTheme(theme)}
                            className="p-1.5 rounded cursor-pointer"
                            style={{ color: 'var(--ink-muted)' }}
                            title="Export theme JSON"
                            aria-label={`Export ${theme.name}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {!theme.isBuiltIn && (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteCustomTheme(theme.id);
                                setFeedback(`Removed "${theme.name}".`);
                              }}
                              className="p-1.5 rounded cursor-pointer"
                              style={{ color: 'var(--ink-muted)' }}
                              title="Delete custom theme"
                              aria-label={`Delete ${theme.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'editor' && draft && (
            <div className="space-y-5">
              {/* Live Mini Sheet Preview */}
              <div
                className="relative rounded-xl overflow-hidden border p-5"
                style={{
                  backgroundColor: draft.paperBg,
                  borderColor: draft.borderCol,
                  color: draft.ink,
                }}
              >
                {TEXTURE_MAP.get(draft.textureKey)?.url && (
                  <img
                    src={TEXTURE_MAP.get(draft.textureKey)!.url!}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    style={{
                      opacity: draft.textureOpacity,
                      transform: `scale(${draft.paperScale})`,
                    }}
                  />
                )}
                <div
                  className={`relative z-10 paper-rule-${draft.rulePattern} rounded p-3`}
                  style={{ ['--rule-color' as string]: draft.ruleColor }}
                >
                  <div
                    className="text-xl font-semibold mb-1"
                    style={{ fontFamily: FONT_PAIRINGS[draft.fontStyle].heading }}
                  >
                    {draft.name || 'Untitled Paper'}
                  </div>
                  <p
                    className="text-sm leading-relaxed"
                    style={{
                      fontFamily: FONT_PAIRINGS[draft.fontStyle].body,
                      color: draft.inkMuted,
                    }}
                  >
                    Previewing typography, paper grain, and ruled line rhythm live on your desk.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                    Theme Name
                  </span>
                  <input
                    type="text"
                    value={draft.name}
                    maxLength={60}
                    onChange={(e) => updateDraft({ name: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border"
                    style={{
                      backgroundColor: 'var(--paper-bg)',
                      borderColor: 'var(--border-col)',
                      color: 'var(--ink)',
                    }}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                    Surface Polarity
                  </span>
                  <select
                    value={draft.mode}
                    onChange={(e) => updateDraft({ mode: e.target.value as 'light' | 'dark' })}
                    className="w-full px-3 py-2 text-sm rounded-lg border"
                    style={{
                      backgroundColor: 'var(--paper-bg)',
                      borderColor: 'var(--border-col)',
                      color: 'var(--ink)',
                    }}
                  >
                    <option value="light">Light Paper</option>
                    <option value="dark">Dark Paper</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                    Page Ruling
                  </span>
                  <select
                    value={draft.rulePattern}
                    onChange={(e) => updateDraft({ rulePattern: e.target.value as RulePattern })}
                    className="w-full px-3 py-2 text-sm rounded-lg border"
                    style={{
                      backgroundColor: 'var(--paper-bg)',
                      borderColor: 'var(--border-col)',
                      color: 'var(--ink)',
                    }}
                  >
                    {(Object.keys(RULE_PATTERN_LABELS) as RulePattern[]).map((key) => (
                      <option key={key} value={key}>
                        {RULE_PATTERN_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                    Paper Texture
                  </span>
                  <select
                    value={draft.textureKey}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      const asset = TEXTURE_MAP.get(nextKey);
                      updateDraft({
                        textureKey: nextKey,
                        paperScale: asset?.defaultScale ?? 1.08,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border"
                    style={{
                      backgroundColor: 'var(--paper-bg)',
                      borderColor: 'var(--border-col)',
                      color: 'var(--ink)',
                    }}
                  >
                    {TEXTURE_REGISTRY.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                    Font Pairing
                  </span>
                  <select
                    value={draft.fontStyle}
                    onChange={(e) => updateDraft({ fontStyle: e.target.value as FontStyle })}
                    className="w-full px-3 py-2 text-sm rounded-lg border"
                    style={{
                      backgroundColor: 'var(--paper-bg)',
                      borderColor: 'var(--border-col)',
                      color: 'var(--ink)',
                    }}
                  >
                    {(Object.keys(FONT_PAIRINGS) as FontStyle[]).map((key) => (
                      <option key={key} value={key}>
                        {FONT_PAIRINGS[key].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Color Swatch Pickers */}
              <div className="space-y-2.5">
                <span className="text-xs font-medium block" style={{ color: 'var(--ink-muted)' }}>
                  Palette Colors
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { key: 'paperBg', label: 'Paper' },
                      { key: 'deskBg', label: 'Desk Mat' },
                      { key: 'surfaceBg', label: 'Sidebar' },
                      { key: 'ink', label: 'Ink Text' },
                      { key: 'inkMuted', label: 'Muted Ink' },
                      { key: 'accent', label: 'Accent' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg border cursor-pointer"
                      style={{
                        borderColor: 'var(--border-col)',
                        backgroundColor: 'var(--paper-bg)',
                      }}
                    >
                      <input
                        type="color"
                        value={draft[item.key].startsWith('#') ? draft[item.key] : '#824d14'}
                        onChange={(e) => {
                          const patch: Partial<ThemeDefinition> = { [item.key]: e.target.value };
                          if (item.key === 'surfaceBg') {
                            patch.surfaceHover = e.target.value;
                          }
                          updateDraft(patch);
                        }}
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <span className="text-xs font-medium truncate">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Sliders */}
              <div className="space-y-4">
                <label className="block">
                  <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--ink-muted)' }}>
                    <span>Texture Opacity</span>
                    <span className="tabular-nums">{Math.round(draft.textureOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={draft.textureOpacity}
                    onChange={(e) => updateDraft({ textureOpacity: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--ink-muted)' }}>
                    <span>Crinkle &amp; Edge Aging</span>
                    <span className="tabular-nums">{Math.round(draft.crinkleIntensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={draft.crinkleIntensity}
                    onChange={(e) => updateDraft({ crinkleIntensity: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--ink-muted)' }}>
                    <span>Texture Crop Scale</span>
                    <span className="tabular-nums">{draft.paperScale.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={1.8}
                    step={0.02}
                    value={draft.paperScale}
                    onChange={(e) => updateDraft({ paperScale: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-col)' }}>
                <button
                  type="button"
                  onClick={() => {
                    onPreviewTheme(null);
                    setDraft(null);
                    setTab('gallery');
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-lg cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveDraft}
                  className="px-4 py-2 text-sm font-medium rounded-lg cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  {saving ? 'Saving…' : 'Save Theme'}
                </button>
              </div>
            </div>
          )}

          {tab === 'embed' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h3 className="text-sm font-semibold">Embed Folio on Another Website</h3>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                Drop this snippet into any site to load Folio in an isolated frame. Pass a theme
                query parameter or send a <span className="font-mono text-xs">postMessage</span>{' '}
                event from your host page to switch themes dynamically.
              </p>
              <pre
                className="p-4 rounded-xl border text-xs overflow-x-auto leading-relaxed"
                style={{
                  backgroundColor: 'var(--paper-bg)',
                  borderColor: 'var(--border-col)',
                  fontFamily: 'var(--font-mono)',
                  color: 'var(--ink)',
                }}
              >
                {embedSnippet}
              </pre>
              <button
                type="button"
                onClick={copyEmbedCode}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                {copiedEmbed ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedEmbed ? 'Copied Snippet' : 'Copy Embed Code'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
