/**
 * Aplica transparência segura a qualquer token de cor (hex `#rgb`, `#rrggbb`, `#rrggbbaa`,
 * variável CSS `var(--v-*)`, `rgb(...)`/`rgba(...)` ou cor nomeada).
 *
 * Evita CSS inválido do tipo `var(--v-cyan)55` que o browser descarta silenciosamente.
 */
export function withAlpha(color: string | null | undefined, alphaPct: number): string {
  if (typeof color !== "string") return "transparent";
  const raw = color.trim();
  if (!raw) return "transparent";

  const clamped = Number.isFinite(alphaPct) ? Math.min(100, Math.max(0, alphaPct)) : 100;
  const pct = Math.round(clamped * 100) / 100;

  if (raw.startsWith("var(")) {
    return `color-mix(in srgb, ${raw} ${pct}%, transparent)`;
  }

  const hex3 = /^#([0-9a-fA-F]{3})$/.exec(raw);
  if (hex3) {
    const [r, g, b] = hex3[1].split("");
    const hexAlpha = Math.round((pct / 100) * 255).toString(16).padStart(2, "0");
    return `#${r}${r}${g}${g}${b}${b}${hexAlpha}`;
  }

  const hex6 = /^#([0-9a-fA-F]{6})$/.exec(raw);
  if (hex6) {
    const hexAlpha = Math.round((pct / 100) * 255).toString(16).padStart(2, "0");
    return `#${hex6[1]}${hexAlpha}`;
  }

  const hex8 = /^#([0-9a-fA-F]{6})[0-9a-fA-F]{2}$/.exec(raw);
  if (hex8) {
    const hexAlpha = Math.round((pct / 100) * 255).toString(16).padStart(2, "0");
    return `#${hex8[1]}${hexAlpha}`;
  }

  return `color-mix(in srgb, ${raw} ${pct}%, transparent)`;
}
