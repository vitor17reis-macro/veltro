import React from "react";
import { withAlpha } from "../theme";
import { useApp } from "../context/AppContext";

/**
 * Estado vazio reutilizável com ícone, descrição e ação direta opcional.
 */
export default function VeltroEmptyState({
  icon = "◌",
  title = "Sem dados para apresentar",
  description,
  actionLabel,
  onAction,
}) {
  const { T } = useApp();
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "36px 24px",
        borderRadius: T.radius || 16,
        background: T.bgCardAlt,
        border: `1px dashed ${T.borderSubtle || T.border}`,
        gap: 8,
      }}
    >
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          background: T.semantic?.neutralBadgeBg || "rgba(255,255,255,0.06)",
          color: T.textSub,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 18,
          marginBottom: 4,
        }}
      >
        {icon}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{title}</div>
      {description && (
        <div style={{ fontSize: 12, color: T.textSub, maxWidth: 360, lineHeight: 1.5 }}>
          {description}
        </div>
      )}
      {actionLabel && onAction && (
        <button type="button"
          onClick={onAction}
          style={{
            marginTop: 8,
            padding: "8px 16px",
            borderRadius: 10,
            border: `1px solid ${withAlpha(T.cyan, 33)}`,
            background: withAlpha(T.cyan, 10),
            color: T.cyan,
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
