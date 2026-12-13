import React from "react";
import { useApp } from "../context/AppContext";

/**
 * Tooltip unificado para gráficos Recharts com vidro fosco,
 * alinhamento tabular e suporte automático ao modo privacidade.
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
        background: T.isDark ? "rgba(15, 16, 19, 0.92)" : "rgba(255, 255, 255, 0.95)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        border: `1px solid ${T.isDark ? "rgba(255,255,255,0.1)" : T.border}`,
        borderRadius: 12,
        padding: "10px 14px",
        boxShadow: "0 12px 28px rgba(0,0,0,0.35)",
        minWidth: 160,
      }}
    >
      {formattedLabel !== undefined && formattedLabel !== null && (
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: T.textSub,
            marginBottom: 6,
            letterSpacing: "0.02em",
          }}
        >
          {formattedLabel}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {payload.map((entry, idx) => {
          const val = valueFormatter
            ? valueFormatter(entry.value, entry.name, entry)
            : typeof entry.value === "number"
              ? `€${entry.value.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : entry.value;
          return (
            <div
              key={`${entry.dataKey || entry.name || idx}`}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
                fontSize: 12,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6, color: T.textSub }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: entry.color || T.cyan,
                    flexShrink: 0,
                  }}
                />
                {entry.name}
              </span>
              <span
                className="tabular-nums money-blur"
                style={{ fontWeight: 700, color: T.text }}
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
