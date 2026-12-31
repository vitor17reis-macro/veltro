import { useApp } from "../../context/AppContext";
import useModalA11y from "../../hooks/useModalA11y";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export { fireConfetti, exportChartAsPng, useCountUp } from "./uiEffects";
export { VeltroModal } from "./VeltroModal";
export { ChartSkeleton, TableHeader, EmptyState, TableRow, Slicer } from "./DataTable";

export function Card({ children, style = {}, onClick, variant = "default" }) {
  const { T } = useApp();
  const [hover, setHover] = useState(false);
  const [pressed, setPressed] = useState(false);
  const surf = T.cardSurface || {
    background: T.bgCard,
    borderColor: T.border,
    boxShadow: T.shadow,
    hoverBoxShadow: T.shadowHover,
    backdropFilter: "none",
  };
  const isSubtle = variant === "subtle";
  const isHero = variant === "hero";
  const bg = isSubtle ? (T.bgCardAlt || T.bgHover) : surf.background;
  const borderCol = hover ? T.borderHover : (isSubtle ? (T.borderSubtle || T.border) : surf.borderColor);
  const radius = isSubtle ? (T.radiusTile || 12) : (T.radiusCard || T.radius);
  const pad = isHero ? `${T.sp(24)}px ${T.sp(28)}px` : `${T.sp(24)}px`;
  const blur = !isSubtle && surf.backdropFilter && surf.backdropFilter !== "none" ? surf.backdropFilter : undefined;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => onClick && setHover(true)}
      onMouseLeave={() => { if (onClick) { setHover(false); setPressed(false); } }}
      onMouseDown={() => onClick && setPressed(true)}
      onMouseUp={() => onClick && setPressed(false)}
      style={{
        background: bg,
        border: `1px solid ${borderCol}`,
        borderRadius: radius,
        padding: pad,
        minWidth: 0,
        cursor: onClick ? "pointer" : "default",
        transform: pressed ? "translateY(0)" : hover ? "translateY(-2px)" : "translateY(0)",
        boxShadow: isSubtle ? "none" : (hover ? surf.hoverBoxShadow : surf.boxShadow),
        backdropFilter: blur,
        WebkitBackdropFilter: blur,
        transition: "transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background 0.16s ease",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function FocusableCard({ children, style = {}, title }) {
  const { T } = useApp();
  const [focused, setFocused] = useState(false);
  const { dialogProps: expandDialogProps } = useModalA11y(focused, () => setFocused(false), { autoFocus: false });
  const [hover, setHover] = useState(false);
  const surf = T.cardSurface || { background: T.bgCard, borderColor: T.border, boxShadow: T.shadow, backdropFilter: "none" };
  const blur = surf.backdropFilter && surf.backdropFilter !== "none" ? surf.backdropFilter : undefined;

  return (
    <>
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          position: "relative",
          background: surf.background,
          border: `1px solid ${hover ? T.borderHover : surf.borderColor}`,
          borderRadius: T.radiusCard || T.radius,
          padding: `${T.sp(24)}px`,
          boxShadow: surf.boxShadow,
          backdropFilter: blur,
          WebkitBackdropFilter: blur,
          transition: "border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease",
          ...style,
        }}
      >
        {hover && (
          <button
            type="button"
            onClick={() => setFocused(true)}
            title="Expandir"
            style={{
              position: "absolute", top: 16, right: 16, background: T.bgElevated || T.bgHover, border: `1px solid ${T.border}`,
              color: T.textSub, borderRadius: Math.max(6, (T.radiusSm || 10) - 2), width: 28, height: 28, cursor: "pointer", fontSize: 13,
              display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2,
              boxShadow: T.shadowSm,
            }}
          >⛶</button>
        )}
        {children}
      </div>
      {focused && (
        <div
          className="veltro-modal-backdrop"
          onClick={() => setFocused(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", zIndex: 4000, display: "flex", alignItems: "center", justifyContent: "center", padding: 40 }}
        >
          <div
            {...expandDialogProps}
            className="veltro-modal-panel"
            onClick={e => e.stopPropagation()}
            style={{ background: T.bgCard, border: `1px solid ${T.borderHover}`, borderRadius: T.radiusLg || 24, padding: 36, width: "min(1040px, 92vw)", maxHeight: "88vh", overflowY: "auto", boxShadow: T.shadowHover }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              {title && <div className="v-display" style={{ fontSize: 18, fontWeight: 700, color: T.text }}>{title}</div>}
              <button
                type="button"
                onClick={() => setFocused(false)}
                style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, width: 32, height: 32, cursor: "pointer", fontSize: 14, marginLeft: "auto" }}
              >✕</button>
            </div>
            {children}
          </div>
        </div>
      )}
    </>
  );
}

export function SurfaceCard({ children, style = {} }) {
  const { T } = useApp();
  return (
    <div style={{ background: T.bgCardAlt || T.bgHover, border: `1px solid ${T.borderSubtle || T.border}`, borderRadius: T.radiusTile || 12, padding: "16px", ...style }}>
      {children}
    </div>
  );
}

/**
 * MetricTile — Sub-card concêntrico com geometria estrita (3 linhas alinhadas)
 * Garante que etiquetas de 1 ou 2 linhas nunca desalinharem os valores financeiros.
 */
export function MetricTile({ label, value, sub, color, accentDot = false, badge, onClick, style = {} }) {
  const { T } = useApp();
  const [hover, setHover] = useState(false);
  const accentCol = color || T.accent || T.cyan;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => onClick && setHover(true)}
      onMouseLeave={() => onClick && setHover(false)}
      style={{
        display: "grid",
        gridTemplateRows: "minmax(26px, auto) 1fr auto",
        rowGap: 6,
        background: T.bgCardAlt || T.bgHover,
        border: `1px solid ${hover ? T.borderHover : (T.borderSubtle || T.border)}`,
        borderRadius: T.radiusTile || 12,
        padding: `${T.sp(14)}px ${T.sp(16)}px`,
        cursor: onClick ? "pointer" : "default",
        transform: hover ? "translateY(-1px)" : "translateY(0)",
        transition: "border-color 0.15s ease, transform 0.15s ease, background 0.15s ease",
        minWidth: 0,
        ...style,
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 6, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          {accentDot && (
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: accentCol, boxShadow: `0 0 8px ${accentCol}70`, flexShrink: 0, marginTop: 1 }} />
          )}
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: T.textSub,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              lineHeight: 1.3,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {label}
          </span>
        </div>
        {badge && <div style={{ flexShrink: 0 }}>{badge}</div>}
      </div>

      <div
        className="v-num money-blur"
        style={{
          fontSize: 22,
          fontWeight: 700,
          color: color || T.text,
          lineHeight: 1.12,
          alignSelf: "center",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {value}
      </div>

      <div style={{ fontSize: 11, color: T.textMuted, lineHeight: 1.35, minHeight: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {sub || ""}
      </div>
    </div>
  );
}

/**
 * HeroCard — Card institucional de topo com hierarquia estrita e geometria concêntrica.
 */
export function HeroCard({ eyebrow, badge, rightTop, value, valueBadge, meta, rightContent, children, accentColor, style = {} }) {
  const { T } = useApp();
  const surf = T.cardSurface || { background: T.bgCard, borderColor: T.border, boxShadow: T.shadow, backdropFilter: "none" };
  const blur = surf.backdropFilter && surf.backdropFilter !== "none" ? surf.backdropFilter : undefined;
  const glow = accentColor || T.accent || T.cyan;

  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        background: surf.background,
        border: `1px solid ${surf.borderColor}`,
        borderRadius: T.radiusCard || T.radius,
        padding: `${T.sp(24)}px ${T.sp(28)}px`,
        boxShadow: surf.boxShadow,
        backdropFilter: blur,
        WebkitBackdropFilter: blur,
        transition: "border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease",
        ...style,
      }}
    >
      {/* Brilho ambiental subtil no canto superior direito */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: -60,
          right: -40,
          width: 240,
          height: 160,
          background: `radial-gradient(ellipse at center, ${glow}${T.isDark ? "14" : "10"} 0%, transparent 72%)`,
          pointerEvents: "none",
        }}
      />

      <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 320px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            {eyebrow && (
              <span style={{ fontSize: 10, fontWeight: 700, color: T.textSub, letterSpacing: "0.14em", textTransform: "uppercase" }}>
                {eyebrow}
              </span>
            )}
            {badge}
          </div>

          <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <div
              className="v-num money-blur"
              style={{
                fontSize: "clamp(32px, 3.8vw, 46px)",
                fontWeight: 700,
                color: T.text,
                lineHeight: 1.04,
                letterSpacing: "-0.035em",
              }}
            >
              {value}
            </div>
            {valueBadge}
          </div>

          {meta && (
            <div style={{ marginTop: 10, fontSize: 12, color: T.textSub, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              {meta}
            </div>
          )}
        </div>

        {(rightTop || rightContent) && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10, flexShrink: 0 }}>
            {rightTop}
            {rightContent}
          </div>
        )}
      </div>

      {children && (
        <div style={{ position: "relative", marginTop: T.sp(20), paddingTop: T.sp(18), borderTop: `1px solid ${T.borderSubtle || T.border}` }}>
          {children}
        </div>
      )}
    </div>
  );
}

export function KpiCard({ label, value, sub, color, trend, onClick }) {
  const { T } = useApp();
  const [hover, setHover] = useState(false);
  const accentCol = color || T.accent || T.cyan;
  const surf = T.cardSurface || { background: T.bgCard, borderColor: T.border, boxShadow: T.shadow, hoverBoxShadow: T.shadowHover, backdropFilter: "none" };
  const blur = surf.backdropFilter && surf.backdropFilter !== "none" ? surf.backdropFilter : undefined;
  const trendPositive = typeof trend === "number" ? trend >= 0 : typeof trend === "string" ? !trend.trim().startsWith("-") : null;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => onClick && setHover(true)}
      onMouseLeave={() => onClick && setHover(false)}
      style={{
        position: "relative",
        overflow: "hidden",
        minWidth: 0,
        display: "grid",
        gridTemplateRows: "minmax(22px, auto) 1fr auto",
        rowGap: 8,
        background: surf.background,
        border: `1px solid ${hover ? T.borderHover : surf.borderColor}`,
        borderRadius: T.radiusCard || T.radius,
        padding: `${T.sp(18)}px ${T.sp(20)}px`,
        cursor: onClick ? "pointer" : "default",
        transform: hover ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hover ? surf.hoverBoxShadow : surf.boxShadow,
        backdropFilter: blur,
        WebkitBackdropFilter: blur,
        transition: "transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background 0.16s ease",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          {color && (
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: accentCol, boxShadow: `0 0 8px ${accentCol}80`, flexShrink: 0 }} />
          )}
          <span style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {label}
          </span>
        </div>
        {trend != null && trend !== "" && (
          <span
            className="v-num"
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: "2px 7px",
              borderRadius: 999,
              background: trendPositive === null ? T.semantic?.neutralBadgeBg : trendPositive ? `${T.green}18` : `${T.rose}18`,
              color: trendPositive === null ? T.textSub : trendPositive ? T.green : T.rose,
              flexShrink: 0,
            }}
          >
            {typeof trend === "number" ? `${trend >= 0 ? "+" : ""}${trend.toFixed(1)}%` : trend}
          </span>
        )}
      </div>
      <div className="v-num v-kpi-value money-blur" style={{ fontSize: 24, fontWeight: 700, color: color || T.text, lineHeight: 1.12, alignSelf: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: T.textMuted, lineHeight: 1.35, minHeight: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub || ""}</div>
    </div>
  );
}

export function Ring({ pct, color, size = 64, stroke = 3 }) {
  const { T } = useApp();
  const r = (size - stroke * 2) / 2, circ = 2 * Math.PI * r, offset = circ * (1 - Math.min(Math.max(pct, 0), 1));
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={T.trackBg || "rgba(255,255,255,0.08)"} strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 8px ${color}80)`, transition: "stroke-dashoffset 0.35s ease" }} />
      </svg>
      <div className="font-syne tabular-nums" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, color }}>{Math.round(pct * 100)}%</div>
    </div>
  );
}

export function ProgressBar({ pct, color, height = 3 }) {
  const { T } = useApp();
  return (
    <div style={{ height, background: T.trackBg || "rgba(255,255,255,0.08)", overflow: "hidden", width: "100%", borderRadius: 999 }}>
      <div style={{ height: "100%", width: `${Math.min(Math.max(pct * 100, 0), 100)}%`, background: color, boxShadow: `0 0 10px ${color}80`, borderRadius: 999, transition: "width 0.35s ease" }} />
    </div>
  );
}

export function Badge({ children, color, filled = false, size = "md" }) {
  const { T } = useApp();
  const c = color || T.textSub;
  const sizes = {
    sm: { padding: "2px 6px", fontSize: 10, borderRadius: 4 },
    md: { padding: "4px 10px", fontSize: 10, borderRadius: 6 },
  };
  return (
    <span className="v-badge-num" style={{
      fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
      lineHeight: 1.2, whiteSpace: "nowrap",
      color: c,
      border: `1px solid ${String(c).startsWith("var(") ? `color-mix(in srgb, ${c} ${filled ? "22%" : "28%"}, transparent)` : `${c}${filled ? "35" : "45"}`}`,
      background: filled ? (String(c).startsWith("var(") ? `color-mix(in srgb, ${c} 10%, transparent)` : `${c}18`) : "transparent",
      display: "inline-flex", alignItems: "center", gap: 4,
      ...sizes[size],
    }}>{children}</span>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, fmtFn, color }) {
  const { T } = useApp();
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <span style={{ fontSize: 11, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</span>
        <span className="font-syne tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: color || T.text }}>{fmtFn ? fmtFn(value) : value}</span>
      </div>
      <input type="range" aria-label={label} aria-valuetext={fmtFn ? fmtFn(value) : String(value)} min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ width: "100%", accentColor: color || T.accent || T.text }} />
    </div>
  );
}

export function Btn({ children, onClick, variant = "default", disabled = false, style = {}, ...rest }) {
  const { T } = useApp();
  const [hover, setHover] = useState(false);
  const [pressed, setPressed] = useState(false);
  const variants = {
    primary: { border: `1px solid ${T.text}`, background: T.text, color: T.bg, hoverBg: T.text, hoverBorder: T.text },
    accent:  { border: `1px solid ${T.accent}`, background: T.accent, color: T.onAccent || "var(--v-on-accent)", hoverBg: T.accent, hoverBorder: T.accent },
    danger:  { border: `1px solid ${T.status.danger}`, background: "transparent", color: T.status.danger, hoverBg: `${T.status.danger}18`, hoverBorder: T.status.danger },
    ghost:   { border: "1px solid transparent", background: "transparent", color: T.textSub, hoverBg: T.bgHover, hoverBorder: T.borderSubtle || T.border },
    default: { border: `1px solid ${T.border}`, background: "transparent", color: T.text, hoverBg: T.bgHover, hoverBorder: T.borderHover },
  };
  const v = variants[variant] || variants.default;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      onMouseEnter={() => !disabled && setHover(true)}
      onMouseLeave={() => { setHover(false); setPressed(false); }}
      onMouseDown={() => !disabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      {...rest}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        whiteSpace: "nowrap",
        borderRadius: Math.max(8, (T.radiusSm || 12) - 2),
        fontSize: 11,
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        padding: "10px 20px",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.38 : hover && (variant === "primary" || variant === "accent") ? 0.9 : 1,
        transform: pressed && !disabled ? "scale(0.985)" : "scale(1)",
        border: hover ? `1px solid ${v.hoverBorder}` : v.border,
        background: hover ? v.hoverBg : v.background,
        color: v.color,
        transition: "background 0.16s ease, border-color 0.16s ease, color 0.16s ease, opacity 0.16s ease, transform 0.1s ease",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function StatRow({ label, value, color }) {
  const { T } = useApp();
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: `1px solid ${T.borderSubtle || T.border}` }}>
      <span style={{ fontSize: 11, color: T.textSub }}>{label}</span>
      <span className="font-syne tabular-nums money-blur" style={{ fontSize: 13, fontWeight: 700, color: color || T.text }}>{value}</span>
    </div>
  );
}

export function InfoTip({ text, color }) {
  const { T } = useApp();
  const c = color || T.accent || T.cyan;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const ref = useRef(null);
  const abrir = () => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const W = 240, M = 8;
      const estH = Math.ceil(String(text).length / 32) * 17 + 24;
      const left = Math.min(Math.max(M, r.left), Math.max(M, window.innerWidth - W - M));
      const abaixo = r.bottom + 6 + estH <= window.innerHeight - M;
      setPos(abaixo ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 });
    }
    setOpen(true);
  };
  useEffect(() => {
    if (!open) return undefined;
    const fechar = () => setOpen(false);
    window.addEventListener("scroll", fechar, true);
    return () => window.removeEventListener("scroll", fechar, true);
  }, [open]);
  return (
    <span style={{ position: "relative", display: "inline-flex", verticalAlign: "middle", marginLeft: 6 }}>
      <span
        ref={ref}
        onMouseEnter={abrir}
        onMouseLeave={() => setOpen(false)}
        onClick={() => (open ? setOpen(false) : abrir())}
        style={{
          width: 14, height: 14, borderRadius: "50%", border: `1px solid ${c}80`, color: c,
          fontSize: 10, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", lineHeight: 1, userSelect: "none",
        }}
      >?</span>
      {open && createPortal(
        <div style={{
          position: "fixed", ...pos,
          width: 248,
          background: T.glassBg || T.bgElevated,
          backdropFilter: "blur(10px)",
          WebkitBackdropFilter: "blur(10px)",
          border: `1px solid ${c}44`,
          borderRadius: T.radiusSm || 10,
          padding: "10px 12px",
          fontSize: 11,
          color: T.text,
          lineHeight: 1.5,
          zIndex: 2147483000,
          boxShadow: T.shadowHover || "0 8px 24px rgba(0,0,0,0.45)",
          textTransform: "none",
          letterSpacing: "normal",
          fontWeight: 400,
          whiteSpace: "normal",
          pointerEvents: "none",
        }}>
          {text}
        </div>,
        document.body
      )}
    </span>
  );
}

export function PageShell({ children, maxWidth = 1440, gap = 20, style = {} }) {
  const { T } = useApp();
  return (
    <div
      style={{
        maxWidth,
        margin: "0 auto",
        padding: `${T.sp(24)}px ${T.sp(32)}px ${T.sp(40)}px`,
        display: "flex",
        flexDirection: "column",
        gap: T.sp(gap),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions, size = 34, style = {} }) {
  const { T } = useApp();
  const resolvedSize = Math.min(size, 36);
  const gradStart = T.text;
  const gradEnd = T.isDark ? T.textSub : T.text;
  const content = (
    <div style={{ minWidth: 0 }}>
      {eyebrow && (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 7, marginBottom: 5 }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.accent || T.cyan, boxShadow: `0 0 8px ${(T.accent || T.cyan)}80`, flexShrink: 0 }} />
          <span style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.16em", fontWeight: 600, lineHeight: 1.2 }}>{eyebrow}</span>
        </div>
      )}
      <div
        className="font-syne"
        style={{
          fontSize: resolvedSize,
          fontWeight: 800,
          lineHeight: 1.08,
          letterSpacing: "-0.03em",
          background: `linear-gradient(180deg, ${gradStart} 0%, ${gradEnd} 100%)`,
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
      >{title}</div>
      {subtitle && (
        <div style={{ fontSize: 12, color: T.textSub, marginTop: 6, lineHeight: 1.45 }}>{subtitle}</div>
      )}
    </div>
  );
  if (actions) {
    return (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16, ...style }}>
        {content}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>{actions}</div>
      </div>
    );
  }
  return <div style={style}>{content}</div>;
}
