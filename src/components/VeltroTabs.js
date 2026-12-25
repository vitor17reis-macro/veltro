import React, { useState, useRef, useLayoutEffect, useEffect } from "react";
import { useApp } from "../context/AppContext";

/**
 * Barra de abas centralizada Veltro — adapta-se automaticamente ao estilo global
 * T.slicerStyle ("pill" | "underline" | "glass"), T.accent e T.radiusSm,
 * com indicador ativo deslizante acelerado por GPU (respeita prefers-reduced-motion).
 */
export default function VeltroTabs({ tabs = [], active, onChange, size = "md", style = {} }) {
  const { T } = useApp();
  const [hoveredId, setHoveredId] = useState(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, top: 0, height: 0, ready: false });
  const listRef = useRef(null);
  const btnRefs = useRef({});
  const mode = T.slicerStyle || "pill";
  const isSm = size === "sm";
  const pad = isSm ? "6px 12px" : "8px 15px";
  const fontSize = isSm ? 10.5 : 11.5;
  const rOuter = T.radiusSm || 12;
  const rInner = Math.max(7, rOuter - 3);

  const tabsSignature = tabs.map((t) => `${t.id}:${t.label}:${t.badge ?? ""}`).join("|");

  const measureIndicator = () => {
    const el = btnRefs.current[active];
    if (!el) return;
    const next = {
      left: el.offsetLeft,
      top: el.offsetTop,
      width: el.offsetWidth,
      height: el.offsetHeight,
      ready: true,
    };
    setIndicator((prev) =>
      prev.ready && prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height
        ? prev
        : next
    );
  };

  useLayoutEffect(() => {
    measureIndicator();
    const raf = requestAnimationFrame(measureIndicator);
    return () => cancelAnimationFrame(raf);
  }, [active, tabsSignature, mode, size]);

  useEffect(() => {
    const el = btnRefs.current[active];
    let ro = null;
    if (el && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => measureIndicator());
      ro.observe(el);
    }
    const onResize = () => measureIndicator();
    window.addEventListener("resize", onResize);
    if (document?.fonts?.ready) {
      document.fonts.ready.then(measureIndicator).catch(() => {});
    }
    return () => {
      window.removeEventListener("resize", onResize);
      if (ro) ro.disconnect();
    };
  }, [active, tabsSignature, mode, size]);

  const containerStyle = mode === "underline"
    ? {
        position: "relative",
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
        position: "relative",
        display: "inline-flex",
        alignSelf: "flex-start",
        alignItems: "center",
        gap: 6,
        flexWrap: "wrap",
        ...style,
      }
    : {
        position: "relative",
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
    <div ref={listRef} role="tablist" style={containerStyle}>
      {/* Indicador ativo deslizante (GPU transform) */}
      {indicator.ready && mode === "pill" && (
        <span
          aria-hidden="true"
          className="veltro-tab-indicator"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: indicator.width,
            height: indicator.height,
            transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
            borderRadius: rInner,
            background: T.bgElevated,
            border: `1px solid ${T.accentBorder}`,
            boxShadow: T.shadowSm,
            pointerEvents: "none",
            zIndex: 0,
          }}
        />
      )}
      {indicator.ready && mode === "underline" && (
        <span
          aria-hidden="true"
          className="veltro-tab-indicator"
          style={{
            position: "absolute",
            left: 0,
            bottom: -1,
            width: indicator.width,
            height: 2,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            background: T.accent,
            borderRadius: 999,
            pointerEvents: "none",
            zIndex: 1,
          }}
        />
      )}

      {tabs.map((tab) => {
        const isActive = tab.id === active;
        const isHovered = hoveredId === tab.id && !isActive;

        let btnStyle;
        if (mode === "underline") {
          btnStyle = {
            position: "relative",
            zIndex: 1,
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: "0.01em",
            background: isHovered ? T.bgHover : "transparent",
            color: isActive ? T.text : isHovered ? T.text : T.textSub,
            border: "none",
            borderRadius: "8px 8px 0 0",
            cursor: "pointer",
            transition: "color 0.14s ease, background 0.14s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          };
        } else if (mode === "glass") {
          btnStyle = {
            position: "relative",
            zIndex: 1,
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
            transition: "background 0.14s ease, color 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          };
        } else {
          btnStyle = {
            position: "relative",
            zIndex: 1,
            padding: pad,
            fontSize,
            fontWeight: isActive ? 700 : 600,
            letterSpacing: "0.01em",
            background: isHovered ? T.bgHover : "transparent",
            color: isActive ? T.text : isHovered ? T.text : T.textSub,
            border: "1px solid transparent",
            borderRadius: rInner,
            cursor: "pointer",
            transition: "color 0.14s ease, background 0.14s ease",
            whiteSpace: "nowrap",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          };
        }

        return (
          <button
            key={tab.id}
            ref={(el) => { if (el) btnRefs.current[tab.id] = el; }}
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
