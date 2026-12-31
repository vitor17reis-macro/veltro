// ─── Veltro Pro Design System v3 ────────────────────────────────────────────
// Fonte única de verdade para cor, tipografia, geometria concêntrica, cards e presets.
// Import: import { T, makeTheme, THEME_PRESETS, ACCENT_PRESETS, RADIUS_PRESETS, FONT_PRESETS, CARD_STYLE_PRESETS, applyThemeCssVars, withAlpha } from "../theme"
import { withAlpha } from "../utils/colorUtils";
export { withAlpha };

export const THEME_PRESETS = {
  obsidian: {
    id: "obsidian",
    label: "Obsidian",
    desc: "Escuro puro original, contraste nítido",
    dark: true,
    defaultAccent: "cyan",
    surface: {
      bg: "#0a0b0d",
      bgCard: "#131417",
      bgCardAlt: "#0f1012",
      bgElevated: "#181a1f",
      bgHover: "#1c1e24",
      bgInput: "#15161b",
      border: "#26282e",
      borderSubtle: "rgba(255,255,255,0.06)",
      borderHover: "#3e424c",
    },
    text: {
      text: "#ffffff",
      textSub: "#a1a8b3",
      textMuted: "#868d99",
      textFaint: "#6b7280",
    },
  },
  midnight: {
    id: "midnight",
    label: "Midnight Slate",
    desc: "Azul-ardósia profundo estilo fintech",
    dark: true,
    defaultAccent: "cyan",
    surface: {
      bg: "#080c14",
      bgCard: "#101726",
      bgCardAlt: "#0c121e",
      bgElevated: "#162033",
      bgHover: "#1b273e",
      bgInput: "#121a2b",
      border: "#23304a",
      borderSubtle: "rgba(148,163,184,0.09)",
      borderHover: "#384b6e",
    },
    text: {
      text: "#f8fafc",
      textSub: "#9fb0c7",
      textMuted: "#8395ae",
      textFaint: "#64748b",
    },
  },
  emerald: {
    id: "emerald",
    label: "Emerald Private",
    desc: "Grafite neutro com toque private banking",
    dark: true,
    defaultAccent: "green",
    surface: {
      bg: "#090c0b",
      bgCard: "#111614",
      bgCardAlt: "#0d1110",
      bgElevated: "#171f1c",
      bgHover: "#1c2622",
      bgInput: "#131917",
      border: "#22302b",
      borderSubtle: "rgba(167,243,208,0.07)",
      borderHover: "#344941",
    },
    text: {
      text: "#f4faf7",
      textSub: "#a4b8af",
      textMuted: "#829d92",
      textFaint: "#627870",
    },
  },
  nordic: {
    id: "nordic",
    label: "Nordic Light",
    desc: "Claro limpo com elevação suave",
    dark: false,
    defaultAccent: "cyan",
    surface: {
      bg: "#f4f6f9",
      bgCard: "#ffffff",
      bgCardAlt: "#f8fafc",
      bgElevated: "#ffffff",
      bgHover: "#eef2f6",
      bgInput: "#f1f5f9",
      border: "#e2e8f0",
      borderSubtle: "rgba(15,23,42,0.06)",
      borderHover: "#cbd5e1",
    },
    text: {
      text: "#0f172a",
      textSub: "#475569",
      textMuted: "#526075",
      textFaint: "#64748b",
    },
  },
};

const ACCENT_LIGHT = {
  cyan: "#0b6e80",
  violet: "#6d28d9",
  green: "#047857",
  rose: "#be123c",
  amber: "#92400e",
  orange: "#b4390a",
  teal: "#0f766e",
};

const ACCENT_DARK = {
  cyan: "#22d3ee",
  violet: "#a78bfa",
  green: "#34d399",
  rose: "#fb7185",
  amber: "#fbbf24",
  orange: "#f97316",
  teal: "#2dd4bf",
};

export const ACCENT_PRESETS = [
  { id: "cyan",   label: "Ciano",     dark: ACCENT_DARK.cyan,   light: ACCENT_LIGHT.cyan },
  { id: "violet", label: "Violeta",   dark: ACCENT_DARK.violet, light: ACCENT_LIGHT.violet },
  { id: "green",  label: "Esmeralda", dark: ACCENT_DARK.green,  light: ACCENT_LIGHT.green },
  { id: "amber",  label: "Âmbar",     dark: ACCENT_DARK.amber,  light: ACCENT_LIGHT.amber },
  { id: "rose",   label: "Carmim",    dark: ACCENT_DARK.rose,   light: ACCENT_LIGHT.rose },
];

export const RADIUS_PRESETS = {
  soft: {
    id: "soft",
    label: "Suave",
    radius: 20,
    radiusTile: 12,
    radiusSm: 10,
    radiusLg: 26,
    radiusXl: 32,
  },
  sharp: {
    id: "sharp",
    label: "Preciso",
    radius: 12,
    radiusTile: 8,
    radiusSm: 6,
    radiusLg: 16,
    radiusXl: 20,
  },
};

export const FONT_FAMILIES = {
  inter:   { id: "inter",   ui: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif", display: "'Syne', 'Inter', sans-serif" },
  system:  { id: "system",  ui: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif", display: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif" },
  mono:    { id: "mono",    ui: "ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace", display: "ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace" },
  syne:    { id: "syne",    ui: "'Syne', 'Inter', sans-serif", display: "'Syne', 'Inter', sans-serif" },
  serif:       { id: "serif",       ui: "Georgia, 'Times New Roman', serif", display: "Georgia, 'Times New Roman', serif" },
  rounded:     { id: "rounded",     ui: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', sans-serif", display: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', sans-serif" },
  avenir:      { id: "avenir",      ui: "'Avenir Next', 'Avenir', 'Inter', sans-serif", display: "'Avenir Next', 'Avenir', 'Inter', sans-serif" },
  futura:      { id: "futura",      ui: "'Avenir Next', 'Inter', sans-serif", display: "'Futura', 'Century Gothic', 'Avenir Next', sans-serif" },
  didot:       { id: "didot",       ui: "'Inter', -apple-system, sans-serif", display: "'Didot', 'Bodoni MT', Georgia, serif" },
  baskerville: { id: "baskerville", ui: "'Inter', -apple-system, sans-serif", display: "'Baskerville', 'Hoefler Text', Georgia, serif" },
  optima:      { id: "optima",      ui: "'Optima', 'Candara', 'Inter', sans-serif", display: "'Optima', 'Candara', 'Inter', sans-serif" },
  fintech:     { id: "fintech",     ui: "ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace", display: "'Syne', 'Inter', sans-serif" },
};

export const FONT_PRESETS = {
  editorial: {
    id: "editorial",
    label: "Editorial Pro",
    desc: "Inter nos números e UI · Syne nos títulos",
    display: "'Syne', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    ui: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    num: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    numTracking: "-0.025em",
  },
  clean: {
    id: "clean",
    label: "Institucional Clean",
    desc: "Inter geométrica uniforme em toda a app",
    display: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    ui: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    num: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    numTracking: "-0.025em",
  },
  mono: {
    id: "mono",
    label: "Técnico Mono",
    desc: "Inter na UI · valores financeiros monoespaçados",
    display: "'Syne', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    ui: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    num: "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Monaco, Consolas, monospace",
    numTracking: "-0.03em",
  },
};

export const CARD_STYLE_PRESETS = {
  elevated: {
    id: "elevated",
    label: "Elevado",
    desc: "Profundidade subtil com brilho superior",
  },
  flat: {
    id: "flat",
    label: "Plano",
    desc: "Superfície limpa sem sombra, borda nítida",
  },
  glass: {
    id: "glass",
    label: "Vidro",
    desc: "Translucidez subtil com desfoque de fundo",
  },
};

const SPACE_NORMAL = {
  xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 40,
};
const SPACE_COMPACT = {
  xs: 4, sm: 6, md: 12, lg: 16, xl: 22, xxl: 28,
};

export function makeTheme(dark = true, compact = false, options = {}) {
  const requestedPreset = options?.preset && THEME_PRESETS[options.preset] ? options.preset : null;
  let presetObj;
  if (requestedPreset) {
    presetObj = THEME_PRESETS[requestedPreset];
    if (!dark && presetObj.dark) presetObj = THEME_PRESETS.nordic;
    if (dark && !presetObj.dark) presetObj = THEME_PRESETS.obsidian;
  } else {
    presetObj = dark ? THEME_PRESETS.obsidian : THEME_PRESETS.nordic;
  }

  const isDark = presetObj.dark;
  const SURFACE = presetObj.surface;
  const TEXT = presetObj.text;
  const ACC = isDark ? ACCENT_DARK : ACCENT_LIGHT;
  const SPACE = compact ? SPACE_COMPACT : SPACE_NORMAL;

  const accentKey = options?.accent && ACC[options.accent] ? options.accent : presetObj.defaultAccent;
  const accent = ACC[accentKey] || ACC.cyan;

  const radiusStyle = options?.radiusStyle === "sharp" ? "sharp" : "soft";
  const slicerStyle = ["pill", "underline", "glass"].includes(options?.slicerStyle) ? options.slicerStyle : "pill";
  const fontPreset = FONT_PRESETS[options?.fontPreset] ? options.fontPreset : "editorial";
  const fonteKey = FONT_FAMILIES[options?.fonte] ? options.fonte : "inter";
  const cardStyle = CARD_STYLE_PRESETS[options?.cardStyle] ? options.cardStyle : "elevated";

  const RAD = RADIUS_PRESETS[radiusStyle];
  const fam = FONT_FAMILIES[fonteKey];
  const basePreset = FONT_PRESETS[fontPreset];
  const FONTS = {
    ui: fam.ui,
    display: fontPreset === "clean" ? fam.ui : (fonteKey === "inter" ? basePreset.display : fam.display),
    num: fontPreset === "mono"
      ? "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Monaco, Consolas, monospace"
      : (fonteKey === "syne" ? "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" : fam.ui),
    numTracking: fontPreset === "mono" ? "-0.03em" : "-0.025em",
  };

  const STATUS = {
    success: ACC.green,
    danger: ACC.rose,
    warning: ACC.amber,
    info: ACC.cyan,
    neutral: TEXT.textSub,
  };
  const SEMANTIC = {
    positive: ACC.green,
    negative: ACC.rose,
    primary: accent,
    neutralBadgeBg: isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.05)",
  };

  const baseShadow = isDark
    ? "inset 0 1px 0 rgba(255,255,255,0.045), 0 4px 18px rgba(0,0,0,0.22)"
    : "0 1px 3px rgba(15,23,42,0.05), 0 4px 12px rgba(15,23,42,0.03)";
  const hoverShadow = isDark
    ? "inset 0 1px 0 rgba(255,255,255,0.08), 0 12px 28px rgba(0,0,0,0.38)"
    : "0 8px 24px rgba(15,23,42,0.09)";

  // Superfície centralizada para todos os Cards da app
  const cardSurface = cardStyle === "flat"
    ? {
        background: SURFACE.bgCard,
        borderColor: SURFACE.border,
        boxShadow: "none",
        hoverBoxShadow: isDark ? "0 4px 14px rgba(0,0,0,0.22)" : "0 4px 12px rgba(15,23,42,0.06)",
        backdropFilter: "none",
      }
    : cardStyle === "glass"
      ? {
          background: isDark ? "rgba(18, 20, 26, 0.72)" : "rgba(255, 255, 255, 0.78)",
          borderColor: isDark ? "rgba(255, 255, 255, 0.10)" : "rgba(15, 23, 42, 0.10)",
          boxShadow: isDark
            ? "inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 28px rgba(0,0,0,0.28)"
            : "inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 18px rgba(15,23,42,0.06)",
          hoverBoxShadow: hoverShadow,
          backdropFilter: "none",
        }
      : {
          background: SURFACE.bgCard,
          borderColor: SURFACE.border,
          boxShadow: baseShadow,
          hoverBoxShadow: hoverShadow,
          backdropFilter: "none",
        };

  return {
    ...SURFACE,
    ...TEXT,
    ...ACC,
    radius: RAD.radius,
    radiusCard: RAD.radius,
    radiusTile: RAD.radiusTile,
    radiusSm: RAD.radiusSm,
    radiusLg: RAD.radiusLg,
    radiusXl: RAD.radiusXl,
    accent,
    accentKey,
    accentSoft: withAlpha(accent, 10),
    accentBorder: withAlpha(accent, 27),
    preset: presetObj.id,
    radiusStyle,
    slicerStyle,
    fontPreset,
    fonts: FONTS,
    cardStyle,
    cardSurface,
    space: SPACE,
    sp: (n) => (compact ? Math.round(n * 0.65) : n),
    status: STATUS,
    semantic: SEMANTIC,
    gridStroke: isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.06)",
    trackBg: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)",
    glassBg: isDark ? "rgba(14,16,22,0.88)" : "rgba(255,255,255,0.92)",
    shadow: cardSurface.boxShadow,
    shadowSm: isDark
      ? "inset 0 1px 0 rgba(255,255,255,0.04), 0 2px 8px rgba(0,0,0,0.18)"
      : "0 1px 2px rgba(15,23,42,0.05)",
    shadowHover: cardSurface.hoverBoxShadow,
    backdrop: isDark ? "rgba(0,0,0,0.82)" : "rgba(15,23,42,0.45)",
    onAccent: isDark ? "#05070a" : "#ffffff",
    z: { dropdown: 1200, sticky: 1500, modal: 3000, nestedModal: 3200, command: 5000, drawer: 6000, toast: 9000, lock: 9999 },
    isDark,
    isCompact: compact,
    sidebar: { ...SURFACE, ...TEXT, bgSidebar: "transparent", border: "transparent" },
  };
}

/**
 * Sincroniza todos os tokens do tema ativo como variáveis CSS em :root,
 * permitindo que tipografia, geometria, cards, scrollbars e micro-interações
 * mudem instantaneamente em toda a app a partir de uma única fonte.
 */
export function applyThemeCssVars(theme) {
  if (typeof document === "undefined" || !theme) return;
  const root = document.documentElement.style;
  root.colorScheme = theme.isDark ? "dark" : "light";
  root.setProperty("--v-backdrop", theme.backdrop || (theme.isDark ? "rgba(0,0,0,0.82)" : "rgba(15,23,42,0.45)"));
  root.setProperty("--v-bg", theme.bg);
  root.setProperty("--v-bg-card", theme.bgCard);
  root.setProperty("--v-bg-card-alt", theme.bgCardAlt);
  root.setProperty("--v-bg-elevated", theme.bgElevated);
  root.setProperty("--v-bg-hover", theme.bgHover);
  root.setProperty("--v-bg-input", theme.bgInput);
  root.setProperty("--v-border", theme.border);
  root.setProperty("--v-border-subtle", theme.borderSubtle);
  root.setProperty("--v-border-hover", theme.borderHover);
  root.setProperty("--v-text", theme.text);
  root.setProperty("--v-text-sub", theme.textSub);
  root.setProperty("--v-text-muted", theme.textMuted);
  root.setProperty("--v-accent", theme.accent);
  root.setProperty("--v-rose", theme.rose);
  root.setProperty("--v-on-accent", theme.isDark ? "#001014" : "#ffffff");
  root.setProperty("--v-accent-soft", theme.accentSoft);
  root.setProperty("--v-accent-border", theme.accentBorder);
  root.setProperty("--v-radius", `${theme.radius}px`);
  root.setProperty("--v-radius-lg", `${theme.radiusLg || 26}px`);
  root.setProperty("--v-radius-tile", `${theme.radiusTile || 12}px`);
  root.setProperty("--v-radius-sm", `${theme.radiusSm}px`);
  root.setProperty("--v-shadow", theme.shadow);
  root.setProperty("--v-shadow-hover", theme.shadowHover);
  root.setProperty("--v-focus-ring", `0 0 0 3px ${withAlpha(theme.accent, theme.isDark ? 26 : 22)}`);
  root.setProperty("--v-glass-bg", theme.glassBg);
  root.setProperty("--v-card-bg", theme.cardSurface?.background || theme.bgCard);
  root.setProperty("--v-card-border", theme.cardSurface?.borderColor || theme.border);
  root.setProperty("--v-card-shadow", theme.cardSurface?.boxShadow || "none");
  root.setProperty("--v-card-blur", theme.cardSurface?.backdropFilter || "none");
  root.setProperty("--v-font-display", theme.fonts?.display || "'Syne', sans-serif");
  root.setProperty("--v-font-ui", theme.fonts?.ui || "'Inter', sans-serif");
  root.setProperty("--v-font-num", theme.fonts?.num || "'Inter', sans-serif");
  root.setProperty("--v-num-tracking", theme.fonts?.numTracking || "-0.025em");
  root.setProperty("--app-font", theme.fonts?.ui || "'Inter', sans-serif");
  root.setProperty("--app-font-heading", theme.fonts?.display || "'Syne', sans-serif");
  root.setProperty("--grad-start", theme.text);
  root.setProperty("--grad-end", theme.textSub);
  root.setProperty("--scrollbar-thumb", theme.isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.16)");
  root.setProperty("--scrollbar-thumb-hover", theme.isDark ? "rgba(255,255,255,0.26)" : "rgba(15,23,42,0.30)");
}

export const T = makeTheme(true);

export default makeTheme;
