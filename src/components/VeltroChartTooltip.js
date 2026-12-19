import React from "react";
import { useApp } from "../context/AppContext";

/**
 * Tooltip institucional unificado para gráficos Recharts:
 * vidro fosco, cantos concêntricos, tipografia tabular (.v-num) e modo privacidade.
 */
export default function VeltroChartTooltip({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
}) {
  const { T } = useApp();
  if (!active || !payload || payload.length === 0) return null;

  const formattedLabel = labelFormatter ? labelFormatter(label) : label;

  return (
    <div
      style={{
        background: T.isDark ? "rgba(15, 17, 22, 0.92)" : "rgba(255, 255, 255, 0.96)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        border: `1px solid ${T.isDark ? "rgba(255,255,255,0.12)" : T.border}`,
        borderRadius: T.radiusTile || 12,
        padding: "10px 14px",
        boxShadow: T.isDark
          ? "inset 0 1px 0 rgba(255,255,255,0.06), 0 14px 32px rgba(0,0,0,0.45)"
          : "0 10px 26px rgba(15,23,42,0.12)",
        minWidth: 168,
      }}
    >
      {formattedLabel !== undefined && formattedLabel !== null && formattedLabel !== "" && (
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            color: T.textSub,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            marginBottom: 8,
            paddingBottom: 6,
            borderBottom: `1px solid ${T.borderSubtle || T.border}`,
          }}
        >
          {formattedLabel}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {payload.map((entry, idx) => {
          const val = valueFormatter
            ? valueFormatter(entry.value, entry.name, entry)
            : typeof entry.value === "number"
              ? `€${entry.value.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : entry.value;
          const dotColor = entry.color || entry.stroke || T.accent || T.cyan;
          return (
            <div
              key={`${entry.dataKey || entry.name || idx}`}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
                fontSize: 12,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 7, color: T.textSub, fontWeight: 500 }}>
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: dotColor,
                    boxShadow: `0 0 8px ${dotColor}80`,
                    flexShrink: 0,
                  }}
                />
                {entry.name}
              </span>
              <span
                className="v-num money-blur"
                style={{ fontWeight: 700, color: T.text, fontSize: 12 }}
              >
                {val}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
