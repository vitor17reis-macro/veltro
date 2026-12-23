import React, { useState } from "react";
import { useApp } from "../context/AppContext";

/**
 * Barra de abas centralizada Veltro — adapta-se automaticamente ao estilo global
 * T.slicerStyle ("pill" | "underline" | "glass"), T.accent e T.radiusSm.
 */
export default function VeltroTabs({ tabs = [], active, onChange, size = "md", style = {} }) {
  const { T } = useApp();
  const [hoveredId, setHoveredId] = useState(null);
  const mode = T.slicerStyle || "pill";
  const isSm = size === "sm";
  const pad = isSm ? "6px 12px" : "8px 15px";
  const fontSize = isSm ? 10.5 : 11.5;
  const rOuter = T.radiusSm || 12;
  const rInner = Math.max(7, rOuter - 3);

  const containerStyle = mode === "underline"
    ? {
        display: "inline-flex",
        alignSelf: "flex-start",
        alignItems: "center",
        gap: 4,
        borderBottom: `1px solid ${T.border}`,
        paddingBottom: 2,
        flexWrap: "wrap",
        ...style,
      }
    : mode === "glass"
    ? {
        display: "inline-flex",
        alignSelf: "flex-start",
        alignItems: "center",
        gap: 6,
        flexWrap: "wrap",
        ...style,
      }
    : {
        display: "inline-flex",
        alignSelf: "flex-start",
        gap: 4,
        padding: 4,
        background: T.bgCardAlt || T.bgCard,
        border: `1px solid ${T.border}`,
        borderRadius: rOuter,
        boxShadow: T.shadowSm,
        flexWrap: "wrap",
        ...style,
      };

  return (
    <div role="tablist" style={containerStyle}>
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        const isHovered = hoveredId === tab.id && !isActive;

        let btnStyle;
        if (mode === "underline") {
          btnStyle = {
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: "0.01em",
            background: isHovered ? T.bgHover : "transparent",
            color: isActive ? T.text : isHovered ? T.text : T.textSub,
            border: "none",
            borderBottom: `2px solid ${isActive ? T.accent : "transparent"}`,
            marginBottom: -3,
            borderRadius: "8px 8px 0 0",
            cursor: "pointer",
            transition: "all 0.16s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          };
        } else if (mode === "glass") {
          btnStyle = {
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: "0.01em",
            background: isActive ? T.accentSoft : isHovered ? T.bgHover : T.bgCard,
            color: isActive ? T.accent : isHovered ? T.text : T.textSub,
            border: `1px solid ${isActive ? T.accentBorder : T.border}`,
            borderRadius: rInner,
            boxShadow: isActive ? `0 0 14px ${T.accentSoft}` : "none",
            cursor: "pointer",
            transition: "all 0.16s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          };
        } else {
          btnStyle = {
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: "0.01em",
            background: isActive ? T.bgElevated : isHovered ? T.bgHover : "transparent",
            color: isActive ? T.text : isHovered ? T.text : T.textSub,
            border: `1px solid ${isActive ? T.accentBorder : "transparent"}`,
            borderRadius: rInner,
            boxShadow: isActive ? T.shadowSm : "none",
            cursor: "pointer",
            transition: "background 0.16s ease, color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          };
        }

        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            type="button"
            onClick={() => onChange(tab.id)}
            onMouseEnter={() => setHoveredId(tab.id)}
            onMouseLeave={() => setHoveredId(null)}
            style={btnStyle}
          >
            {isActive && mode === "pill" && (
              <span
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: "50%",
                  background: T.accent,
                  boxShadow: `0 0 8px ${T.accent}`,
                  flexShrink: 0,
                }}
              />
            )}
            <span>{tab.label}</span>
            {tab.badge != null && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "1px 6px",
                  borderRadius: 999,
                  background: isActive ? T.accentSoft : T.semantic?.neutralBadgeBg,
                  color: isActive ? T.accent : T.textMuted,
                }}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
