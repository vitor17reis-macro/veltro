import { useApp } from "../../context/AppContext";
import { ff } from "../../engine";

/* ─── ChartTip ──────────────────────────────────────────────────── */
export function ChartTip({ active, payload, label }) {
  const { T } = useApp();
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: T.bgCard, border: `1px solid ${T.border}`,
      borderRadius: 12, padding: "10px 14px",
      boxShadow: T.shadow, minWidth: 120,
    }}>
      <div style={{ color: T.textMuted, fontSize: 10, marginBottom: 7,
        fontWeight: 500, letterSpacing: "-0.01em" }}>
        {label}
      </div>
      {payload.map((p, i) => (
        <div key={i} style={{
          display: "flex", alignItems: "center", gap: 7,
          marginBottom: i < payload.length - 1 ? 4 : 0,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%",
            background: p.color, display: "inline-block", flexShrink: 0 }} />
          <span style={{ color: T.textSub, fontSize: 11, letterSpacing: "-0.01em" }}>
            {p.name}:{" "}
            <strong style={{ color: T.text, fontVariantNumeric: "tabular-nums" }}>
              {typeof p.value === "number" ? ff(p.value) : p.value}
            </strong>
          </span>
        </div>
      ))}
    </div>
  );
}
