import { useState } from "react";
import { withAlpha } from "../../theme";
import { useApp } from "../../context/AppContext";

export function ChartSkeleton({ height = 160 }) {
  const { T } = useApp();
  return (
    <div style={{ height, display: "flex", alignItems: "flex-end", gap: 6, padding: "0 4px" }}>
      {[0.4, 0.7, 0.5, 0.85, 0.6, 0.9, 0.45, 0.75, 0.55, 0.8, 0.5, 0.65].map((h, i) => (
        <div key={i} className="veltro-skeleton" style={{
          flex: 1, height: `${h * 100}%`, borderRadius: 4,
          animationDelay: `${i * 0.05}s`,
        }} />
      ))}
    </div>
  );
}

export function TableHeader({ columns, gridTemplateColumns, style = {} }) {
  const { T } = useApp();
  return (
    <div style={{ display: "grid", gridTemplateColumns, alignItems: "center", gap: 8, padding: "9px 16px", marginBottom: 6, borderBottom: `1px solid ${T.borderSubtle || T.border}`, minWidth: 0, ...style }}>
      {columns.map(h => (
        <div key={h} style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>{h}</div>
      ))}
    </div>
  );
}

export function EmptyState({ icon = "◇", title, text, action, style = {} }) {
  const { T } = useApp();
  return (
    <div style={{
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      textAlign: "center", padding: "36px 20px", gap: 6, ...style,
    }}>
      <div style={{ fontSize: 22, color: T.textMuted, marginBottom: 4 }}>{icon}</div>
      {title && <div className="font-syne" style={{ fontSize: 13, fontWeight: 700, color: T.textSub }}>{title}</div>}
      {text && <div style={{ fontSize: 11, color: T.textMuted, maxWidth: 320, lineHeight: 1.5 }}>{text}</div>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          style={{
            marginTop: 10, border: `1px solid ${T.border}`, background: "transparent", color: T.text,
            borderRadius: Math.max(8, (T.radiusSm || 12) - 2), fontSize: 10, fontWeight: 600, textTransform: "uppercase",
            letterSpacing: "0.05em", padding: "8px 16px", cursor: "pointer", transition: "all 0.15s",
          }}
          onMouseEnter={e => { e.currentTarget.style.background = T.bgHover; e.currentTarget.style.borderColor = T.borderHover; }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.borderColor = T.border; }}
        >{action.label}</button>
      )}
    </div>
  );
}

export function TableRow({ gridTemplateColumns, index = 0, onClick, children, style = {} }) {
  const { T } = useApp();
  const baseBg = index % 2 === 0 ? T.bgInput : "transparent";
  return (
    <div
      onClick={onClick}
      style={{
        display: "grid",
        gridTemplateColumns,
        alignItems: "center",
        minWidth: 0,
        gap: 8,
        padding: "12px 16px",
        background: baseBg,
        border: "1px solid transparent",
        borderRadius: Math.max(8, (T.radiusSm || 12) - 2),
        transition: "background 0.14s ease, border-color 0.14s ease",
        cursor: onClick ? "pointer" : "default",
        ...style,
      }}
      onMouseEnter={e => { e.currentTarget.style.background = T.bgHover; e.currentTarget.style.borderColor = T.border; }}
      onMouseLeave={e => { e.currentTarget.style.background = baseBg; e.currentTarget.style.borderColor = "transparent"; }}
    >
      {children}
    </div>
  );
}

/**
 * Slicer centralizado Veltro — obedece automaticamente a T.slicerStyle ("pill" | "underline" | "glass"),
 * T.accent e T.radiusSm em todas as páginas da app.
 */
export function Slicer({ options = [], value, onChange, size = "sm", style = {} }) {
  const { T } = useApp();
  const [hoveredVal, setHoveredVal] = useState(null);
  const mode = T.slicerStyle || "pill";
  const isSm = size === "sm";
  const pad = isSm ? "5px 11px" : "8px 15px";
  const fontSize = isSm ? 10 : 11;
  const rOuter = T.radiusSm || 10;
  const rInner = Math.max(6, rOuter - 3);

  const containerStyle = mode === "underline"
    ? {
        display: "inline-flex",
        alignItems: "center",
        gap: isSm ? 2 : 4,
        borderBottom: `1px solid ${T.border}`,
        paddingBottom: 2,
        flexWrap: "nowrap", flexShrink: 0, maxWidth: "100%", overflowX: "auto",
        ...style,
      }
    : mode === "glass"
    ? {
        display: "inline-flex",
        alignItems: "center",
        gap: isSm ? 5 : 6,
        flexWrap: "nowrap", flexShrink: 0, maxWidth: "100%", overflowX: "auto",
        ...style,
      }
    : {
        display: "inline-flex",
        alignItems: "center",
        gap: 3,
        padding: 3,
        background: T.bgCardAlt || T.bgCard,
        border: `1px solid ${T.border}`,
        borderRadius: rOuter,
        boxShadow: T.shadowSm,
        flexWrap: "nowrap", flexShrink: 0, maxWidth: "100%", overflowX: "auto",
        ...style,
      };

  return (
    <div role="radiogroup" style={containerStyle}>
      {options.map((opt) => {
        const val = opt.value ?? opt.id;
        const isActive = val === value;
        const isHovered = hoveredVal === val && !isActive;
        const accentCol = opt.color || T.accent;

        let btnStyle;
        if (mode === "underline") {
          btnStyle = {
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: isSm ? "0.04em" : "0.01em",
            background: isHovered ? T.bgHover : "transparent",
            color: isActive ? T.text : isHovered ? T.text : T.textSub,
            border: "none",
            borderBottom: `2px solid ${isActive ? accentCol : "transparent"}`,
            marginBottom: -3,
            borderRadius: "6px 6px 0 0",
            cursor: "pointer",
            transition: "all 0.15s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          };
        } else if (mode === "glass") {
          btnStyle = {
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: isSm ? "0.04em" : "0.01em",
            background: isActive ? `${withAlpha(accentCol, 10)}` : isHovered ? T.bgHover : T.bgCard,
            color: isActive ? accentCol : isHovered ? T.text : T.textSub,
            border: `1px solid ${isActive ? `${withAlpha(accentCol, 33)}` : T.border}`,
            borderRadius: rInner,
            boxShadow: isActive ? `0 0 12px ${withAlpha(accentCol, 13)}` : "none",
            cursor: "pointer",
            transition: "all 0.15s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          };
        } else {
          btnStyle = {
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: isSm ? "0.04em" : "0.01em",
            background: isActive ? T.bgElevated : isHovered ? T.bgHover : "transparent",
            color: isActive ? T.text : isHovered ? T.text : T.textSub,
            border: `1px solid ${isActive ? `${withAlpha(accentCol, 33)}` : "transparent"}`,
            borderRadius: rInner,
            boxShadow: isActive ? T.shadowSm : "none",
            cursor: "pointer",
            transition: "all 0.15s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          };
        }

        return (
          <button
            key={String(val)}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(val)}
            onMouseEnter={() => setHoveredVal(val)}
            onMouseLeave={() => setHoveredVal(null)}
            style={btnStyle}
          >
            {isActive && mode === "pill" && (
              <span
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: "50%",
                  background: accentCol,
                  boxShadow: `0 0 7px ${accentCol}`,
                  flexShrink: 0,
                }}
              />
            )}
            <span>{opt.label}</span>
            {opt.badge != null && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "1px 5px",
                  borderRadius: 999,
                  background: isActive ? `${withAlpha(accentCol, 13)}` : T.semantic?.neutralBadgeBg,
                  color: isActive ? accentCol : T.textMuted,
                }}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
