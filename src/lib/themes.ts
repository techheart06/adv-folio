import type { FontStyle, RulePattern, TextureAsset, ThemeDefinition } from '../types.ts';

/**
 * Central Texture Registry.
 * Add new scanned paper images here so any built-in or custom theme can reference them by key.
 */
export const TEXTURE_REGISTRY: TextureAsset[] = [
  {
    key: 'crinkly-yellow',
    label: 'Aged Crinkly Parchment',
    url: '/src/assets/images/paper_crinkly_yellow_1798451163222.jpg',
    defaultScale: 1.12,
  },
  {
    key: 'legal-pad',
    label: 'Canary Legal Grain',
    url: '/src/assets/images/paper_legal_pad_1798451164983.jpg',
    defaultScale: 1.04,
  },
  {
    key: 'cotton-cream',
    label: 'Cotton Rag Fiber',
    url: '/src/assets/images/paper_cotton_cream_1798451167488.jpg',
    defaultScale: 1.48,
  },
  {
    key: 'blueprint-slate',
    label: 'Drafting Vellum',
    url: '/src/assets/images/paper_blueprint_slate_1798451163951.jpg',
    defaultScale: 1.04,
  },
  {
    key: 'obsidian-matte',
    label: 'Archival Charcoal',
    url: '/src/assets/images/paper_obsidian_matte_1798451166252.jpg',
    defaultScale: 1.08,
  },
  {
    key: 'none',
    label: 'Solid Color (No Texture)',
    url: null,
    defaultScale: 1.0,
  },
];

export const TEXTURE_MAP = new Map<string, TextureAsset>(
  TEXTURE_REGISTRY.map((item) => [item.key, item])
);

export const FONT_PAIRINGS: Record<FontStyle, { label: string; heading: string; body: string }> = {
  editorial: {
    label: 'Editorial Serif',
    heading: "'Fraunces', Georgia, serif",
    body: "'DM Sans', system-ui, sans-serif",
  },
  clean: {
    label: 'Clean Modern',
    heading: "'DM Sans', system-ui, sans-serif",
    body: "'DM Sans', system-ui, sans-serif",
  },
  typewriter: {
    label: 'Field Typewriter',
    heading: "'Fraunces', Georgia, serif",
    body: "'IBM Plex Mono', ui-monospace, monospace",
  },
};

export const RULE_PATTERN_LABELS: Record<RulePattern, string> = {
  none: 'Blank',
  lined: 'Ruled Lines',
  legal: 'Legal Margin',
  'dot-grid': 'Dot Grid',
  graph: 'Graph Grid',
};

/**
 * Built-in Theme Registry.
 * Extending the notepad with a new theme only requires appending a ThemeDefinition object here
 * (or creating / importing one at runtime via the Theme Studio).
 */
export const BUILT_IN_THEMES: ThemeDefinition[] = [
  {
    id: 'vintage-crinkly',
    name: 'Vintage Crinkly',
    description: 'Aged yellowish folded paper with subtle fibers and warm sepia ink.',
    isBuiltIn: true,
    mode: 'light',
    deskBg: '#d8cfa8',
    paperBg: '#f2e4bd',
    surfaceBg: '#ece0b8',
    surfaceHover: '#e2d2a2',
    borderCol: 'rgba(66, 48, 22, 0.16)',
    ink: '#2a2015',
    inkMuted: '#635139',
    accent: '#824d14',
    accentInk: '#fdf9f0',
    rulePattern: 'lined',
    ruleColor: 'rgba(112, 84, 48, 0.16)',
    fontStyle: 'editorial',
    textureKey: 'crinkly-yellow',
    textureOpacity: 0.72,
    crinkleIntensity: 0.55,
    paperScale: 1.12,
  },
  {
    id: 'canary-legal',
    name: 'Canary Legal Pad',
    description: 'Crisp pale yellow legal pad with horizontal blue rules and margin line.',
    isBuiltIn: true,
    mode: 'light',
    deskBg: '#ddd6bc',
    paperBg: '#fbf1c1',
    surfaceBg: '#f2eac2',
    surfaceHover: '#e7dda8',
    borderCol: 'rgba(54, 62, 74, 0.16)',
    ink: '#1f2933',
    inkMuted: '#53606d',
    accent: '#1d4f8a',
    accentInk: '#ffffff',
    rulePattern: 'legal',
    ruleColor: 'rgba(56, 118, 178, 0.22)',
    fontStyle: 'clean',
    textureKey: 'legal-pad',
    textureOpacity: 0.55,
    crinkleIntensity: 0.2,
    paperScale: 1.04,
  },
  {
    id: 'cotton-cream',
    name: 'Cotton Rag',
    description: 'Warm alabaster stationery sheet with delicate dot grid and deep ink.',
    isBuiltIn: true,
    mode: 'light',
    deskBg: '#e4dfd5',
    paperBg: '#f8f5ee',
    surfaceBg: '#f1ede4',
    surfaceHover: '#e7e1d5',
    borderCol: 'rgba(34, 32, 28, 0.11)',
    ink: '#1e1c19',
    inkMuted: '#5f5b53',
    accent: '#2c4a3e',
    accentInk: '#faf9f5',
    rulePattern: 'dot-grid',
    ruleColor: 'rgba(72, 68, 60, 0.24)',
    fontStyle: 'editorial',
    textureKey: 'cotton-cream',
    textureOpacity: 0.6,
    crinkleIntensity: 0.15,
    paperScale: 1.48,
  },
  {
    id: 'drafting-blueprint',
    name: 'Blueprint Vellum',
    description: 'Deep slate drafting sheet with fine graph grid and chalk-ivory type.',
    isBuiltIn: true,
    mode: 'dark',
    deskBg: '#122030',
    paperBg: '#1d3247',
    surfaceBg: '#17283a',
    surfaceHover: '#223a52',
    borderCol: 'rgba(186, 212, 238, 0.16)',
    ink: '#eef4fa',
    inkMuted: '#9db4cb',
    accent: '#e0a94f',
    accentInk: '#13202e',
    rulePattern: 'graph',
    ruleColor: 'rgba(164, 204, 240, 0.11)',
    fontStyle: 'typewriter',
    textureKey: 'blueprint-slate',
    textureOpacity: 0.55,
    crinkleIntensity: 0.35,
    paperScale: 1.04,
  },
  {
    id: 'obsidian-archive',
    name: 'Obsidian Archive',
    description: 'Matte espresso-charcoal archival paper paired with soft warm ivory ink.',
    isBuiltIn: true,
    mode: 'dark',
    deskBg: '#121110',
    paperBg: '#1d1b18',
    surfaceBg: '#171513',
    surfaceHover: '#26231f',
    borderCol: 'rgba(232, 224, 210, 0.12)',
    ink: '#eee9df',
    inkMuted: '#a69d8f',
    accent: '#d49d56',
    accentInk: '#181410',
    rulePattern: 'none',
    ruleColor: 'rgba(220, 210, 192, 0.12)',
    fontStyle: 'editorial',
    textureKey: 'obsidian-matte',
    textureOpacity: 0.58,
    crinkleIntensity: 0.3,
    paperScale: 1.08,
  },
];

export const DEFAULT_THEME_ID = 'vintage-crinkly';

export function resolveTheme(themeId: string, customThemes: ThemeDefinition[]): ThemeDefinition {
  return (
    BUILT_IN_THEMES.find((t) => t.id === themeId) ||
    customThemes.find((t) => t.id === themeId) ||
    BUILT_IN_THEMES[0]
  );
}

/**
 * Applies all theme CSS tokens immediately to `:root` and toggles `.dark` cleanly
 * so Tailwind `dark:*` utilities stay synchronized with the active paper theme.
 */
export function applyThemeToDocument(theme: ThemeDefinition) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme.mode === 'dark');

  const pairing = FONT_PAIRINGS[theme.fontStyle] || FONT_PAIRINGS.editorial;
  root.style.setProperty('--desk-bg', theme.deskBg);
  root.style.setProperty('--paper-bg', theme.paperBg);
  root.style.setProperty('--surface-bg', theme.surfaceBg);
  root.style.setProperty('--surface-hover', theme.surfaceHover);
  root.style.setProperty('--border-col', theme.borderCol);
  root.style.setProperty('--ink', theme.ink);
  root.style.setProperty('--ink-muted', theme.inkMuted);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--accent-ink', theme.accentInk);
  root.style.setProperty('--rule-color', theme.ruleColor);
  root.style.setProperty('--active-font-heading', pairing.heading);
  root.style.setProperty('--active-font-body', pairing.body);
  root.style.setProperty('--crinkle-intensity', String(theme.crinkleIntensity));
}

export function createCustomThemeDraft(base?: ThemeDefinition): ThemeDefinition {
  const seed = base || BUILT_IN_THEMES[0];
  return {
    ...seed,
    id: `theme-${Date.now().toString(36)}`,
    name: base ? `${base.name} Copy` : 'Custom Paper',
    description: base ? `Customized from ${base.name}.` : 'My custom tactile notepad theme.',
    isBuiltIn: false,
  };
}

export function sanitizeImportedTheme(raw: unknown): ThemeDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const str = (key: string, fallback: string, maxLen = 40) =>
    typeof obj[key] === 'string' && obj[key].trim().length > 0
      ? obj[key].trim().slice(0, maxLen)
      : fallback;
  const num = (key: string, fallback: number, min: number, max: number) => {
    const val = Number(obj[key]);
    if (!Number.isFinite(val)) return fallback;
    return Math.min(max, Math.max(min, val));
  };

  const validMode = obj.mode === 'dark' ? 'dark' : 'light';
  const ruleOptions: RulePattern[] = ['none', 'lined', 'dot-grid', 'graph', 'legal'];
  const validRule = ruleOptions.includes(obj.rulePattern as RulePattern)
    ? (obj.rulePattern as RulePattern)
    : 'lined';
  const fontOptions: FontStyle[] = ['editorial', 'clean', 'typewriter'];
  const validFont = fontOptions.includes(obj.fontStyle as FontStyle)
    ? (obj.fontStyle as FontStyle)
    : 'editorial';
  const rawTex = str('textureKey', 'crinkly-yellow', 40);
  const validTex = TEXTURE_MAP.has(rawTex) ? rawTex : 'none';

  return {
    id: `theme-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: str('name', 'Imported Theme', 60),
    description: str('description', 'Imported custom paper theme.', 160),
    isBuiltIn: false,
    mode: validMode,
    deskBg: str('deskBg', '#d8cfa8', 20),
    paperBg: str('paperBg', '#f2e4bd', 20),
    surfaceBg: str('surfaceBg', '#ece0b8', 20),
    surfaceHover: str('surfaceHover', '#e2d2a2', 20),
    borderCol: str('borderCol', 'rgba(66, 48, 22, 0.16)', 30),
    ink: str('ink', '#2a2015', 20),
    inkMuted: str('inkMuted', '#635139', 20),
    accent: str('accent', '#824d14', 20),
    accentInk: str('accentInk', '#fdf9f0', 20),
    rulePattern: validRule,
    ruleColor: str('ruleColor', 'rgba(112, 84, 48, 0.16)', 40),
    fontStyle: validFont,
    textureKey: validTex,
    textureOpacity: num('textureOpacity', 0.65, 0, 1),
    crinkleIntensity: num('crinkleIntensity', 0.45, 0, 1),
    paperScale: num('paperScale', TEXTURE_MAP.get(validTex)?.defaultScale ?? 1.08, 1, 1.8),
  };
}
