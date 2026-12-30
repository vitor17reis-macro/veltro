import React from "react";
import { T as THEME } from "../../theme";

export const fM = (n) => n >= 1e6 ? `€${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `€${Math.round(n / 1000)}k` : `€${Math.round(n)}`;

export const STATUS_COLOR = {
  "on-track": THEME.teal,
  "watch":    THEME.amber,
  "lagging":  THEME.rose,
};
export const STATUS_LABEL = {
  "on-track": "▲ Acima",
  "watch":    "● Alinhado",
  "lagging":  "▼ Abaixo",
};

export function Tip({ active, payload, label, T }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: T.bgElevated || T.bgCard,
      border: `1px solid ${T.borderStrong || T.border}`,
      borderRadius: T.radiusMd || 12,
      padding: `${T.sp(12)}px ${T.sp(16)}px`,
      boxShadow: T.shadowLg || "0 10px 25px rgba(0,0,0,0.4)",
      backdropFilter: "blur(14px)",
    }}>
      <div style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 8 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: T.sp(8), marginBottom: 4 }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: p.color, boxShadow: `0 0 8px ${p.color}` }} />
          <span style={{ color: T.textSub, fontSize: 12 }}>
            {p.name}: <strong className="money-blur" style={{ color: T.text, fontFamily: "var(--v-font-num)" }}>{typeof p.value === "number" ? fM(p.value) : p.value}</strong>
          </span>
        </div>
      ))}
    </div>
  );
}
