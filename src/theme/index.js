// ─── CashBoard Design System ───────────────────────────────────────────────
// Fonte única de verdade para cor, espaçamento e raio em toda a app.
// Import: import { T } from "../theme"  (ou via useApp() -> T, já exposto no contexto)
// makeTheme(dark) aceita um boolean; default true (escuro, tema original).

const SURFACE_DARK = {
  bg: "#0a0b0d",
  bgCard: "#131417",
  bgCardAlt: "#0f1012",
  bgElevated: "#18191d",
  bgHover: "#1c1d21",
  bgInput: "#15161a",
  border: "#2a2c30",
  borderSubtle: "rgba(255,255,255,0.06)",
  borderHover: "#454850",
};

const TEXT_DARK = {
  text: "#ffffff",
  textSub: "#9ca3af",
  textMuted: "#71717a",
  textFaint: "#4b5563",
};

const SURFACE_LIGHT = {
  bg: "#f4f6f9",
  bgCard: "#ffffff",
  bgCardAlt: "#f8fafc",
  bgElevated: "#ffffff",
  bgHover: "#eef2f6",
  bgInput: "#f1f5f9",
  border: "#e2e8f0",
  borderSubtle: "rgba(15,23,42,0.06)",
  borderHover: "#cbd5e1",
};

const TEXT_LIGHT = {
  text: "#0f172a",
  textSub: "#475569",
  textMuted: "#64748b",
  textFaint: "#94a3b8",
};

const ACCENT = {
  cyan: "#0e7d92",
  violet: "#6d28d9",
  green: "#0a8f68",
  rose: "#c22a5f",
  amber: "#a8660a",
  orange: "#c2410c",
  teal: "#0d7d6e",
};

const ACCENT_DARK = {
  cyan: "#22d3ee",
  violet: "#8b5cf6",
  green: "#34d399",
  rose: "#fb7185",
  amber: "#fbbf24",
  orange: "#f97316",
  teal: "#2dd4bf",
};

const RADIUS = {
  radius: 20,
  radiusSm: 12,
  radiusLg: 28,
  radiusXl: 32,
};

// ── Tokens de espaçamento ────────────────────────────────────────────────────
// Escala "normal" (default) vs "compacta" (~60% dos valores), usada pelo modo
// de densidade ajustável (#34). Todos os componentes que quiserem suportar o
// modo compacto devem ler destes tokens em vez de usar px hardcoded.
const SPACE_NORMAL = {
  xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 40,
};
const SPACE_COMPACT = {
  xs: 2, sm: 5, md: 10, lg: 14, xl: 18, xxl: 24,
};

export function makeTheme(dark = true, compact = false) {
  const SURFACE = dark ? SURFACE_DARK : SURFACE_LIGHT;
  const TEXT = dark ? TEXT_DARK : TEXT_LIGHT;
  const ACC = dark ? ACCENT_DARK : ACCENT;
  const SPACE = compact ? SPACE_COMPACT : SPACE_NORMAL;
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
    primary: ACC.cyan,
    neutralBadgeBg: dark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.05)",
  };
  return {
    ...SURFACE,
    ...TEXT,
    ...ACC,
    ...RADIUS,
    space: SPACE,
    sp: (n) => compact ? Math.round(n * 0.5) : n,
    status: STATUS,
    semantic: SEMANTIC,
    gridStroke: dark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.04)",
    shadow: "none",
    shadowSm: "none",
    isDark: dark,
    isCompact: compact,
    sidebar: { ...SURFACE, ...TEXT, bgSidebar: "transparent", border: "transparent" },
  };
}

export const T = makeTheme();
export default makeTheme;
