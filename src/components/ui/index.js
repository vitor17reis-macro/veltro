import { useApp } from "../../context/AppContext";
import useModalA11y from "../../hooks/useModalA11y";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Explosão de confetti em canvas puro, sem dependências externas.
export function fireConfetti() {
  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100vw";
  canvas.style.height = "100vh";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "9999";
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const COLORS = ["#22d3ee", "#8b5cf6", "#34d399", "#fb7185", "#fbbf24", "#f97316"];
  const N = 140;
  const particles = Array.from({ length: N }, () => ({
    x: canvas.width / 2 + (Math.random() - 0.5) * 200,
    y: canvas.height * 0.35,
    vx: (Math.random() - 0.5) * 12,
    vy: Math.random() * -12 - 4,
    size: Math.random() * 6 + 4,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    rotation: Math.random() * 360,
    vr: (Math.random() - 0.5) * 12,
    gravity: 0.35,
  }));

  const start = performance.now();
  const duration = 2600;

  function frame(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - elapsed / duration);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (elapsed < duration) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  }
  requestAnimationFrame(frame);
}

export function exportChartAsPng(containerEl, filename = "grafico", bgColor = "#0a0b0d") {
  if (!containerEl) return;
  const svgEl = containerEl.querySelector("svg");
  if (!svgEl) return;

  const clone = svgEl.cloneNode(true);
  const bbox = svgEl.getBoundingClientRect();
  const width = bbox.width || 800;
  const height = bbox.height || 400;
  clone.setAttribute("width", width);
  clone.setAttribute("height", height);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

  const svgString = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);

    canvas.toBlob((blob) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${filename}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  };
  img.src = url;
}

export function useCountUp(target, duration = 800) {
  const [display, setDisplay] = useState(0);
  const prevTarget = useRef(0);
  const frameRef = useRef(null);

  useEffect(() => {
    const from = prevTarget.current;
    const to = target;
    prevTarget.current = target;
    if (from === to || !isFinite(from) || !isFinite(to)) { setDisplay(to); return; }

    const start = performance.now();
    const animate = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (to - from) * eased);
      if (progress < 1) frameRef.current = requestAnimationFrame(animate);
    };
    frameRef.current = requestAnimationFrame(animate);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, [target, duration]);

  return display;
}

export function Card({ children, style = {}, onClick, variant = "default" }) {
  const { T } = useApp();
  const [hover, setHover] = useState(false);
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
      onMouseLeave={() => onClick && setHover(false)}
      style={{
        background: bg,
        border: `1px solid ${borderCol}`,
        borderRadius: radius,
        padding: pad,
        cursor: onClick ? "pointer" : "default",
        transform: hover ? "translateY(-2px)" : "translateY(0)",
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
      <div className="v-num money-blur" style={{ fontSize: 24, fontWeight: 700, color: color || T.text, lineHeight: 1.12, alignSelf: "center" }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: T.textMuted, lineHeight: 1.35, minHeight: 15 }}>{sub || ""}</div>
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
    <span style={{
      fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
      color: c, border: `1px solid ${c}${filled ? "35" : "45"}`,
      background: filled ? `${c}18` : "transparent",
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

export function Btn({ children, onClick, variant = "default", disabled = false, style = {} }) {
  const { T } = useApp();
  const [hover, setHover] = useState(false);
  const variants = {
    primary: { border: `1px solid ${T.text}`, background: T.text, color: T.bg, hoverBg: T.text, hoverBorder: T.text },
    accent:  { border: `1px solid ${T.accent}`, background: T.accent, color: T.isDark ? "#05070a" : "#ffffff", hoverBg: T.accent, hoverBorder: T.accent },
    danger:  { border: `1px solid ${T.status.danger}`, background: "transparent", color: T.status.danger, hoverBg: `${T.status.danger}18`, hoverBorder: T.status.danger },
    default: { border: `1px solid ${T.border}`, background: "transparent", color: T.text, hoverBg: T.bgHover, hoverBorder: T.borderHover },
  };
  const v = variants[variant] || variants.default;
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      onMouseEnter={() => !disabled && setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        borderRadius: Math.max(8, (T.radiusSm || 12) - 2),
        fontSize: 11,
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        padding: "10px 20px",
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.35 : hover && (variant === "primary" || variant === "accent") ? 0.9 : 1,
        border: hover ? `1px solid ${v.hoverBorder}` : v.border,
        background: hover ? v.hoverBg : v.background,
        color: v.color,
        transition: "all 0.16s ease",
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

export function VeltroModal({
  open = true,
  onClose,
  title,
  eyebrow,
  maxWidth = 540,
  zIndex,
  disabled = false,
  children,
  footer,
}) {
  const { T } = useApp();
  const { dialogProps } = useModalA11y(open, onClose, { disabled });
  if (!open) return null;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: T.backdrop || (T.isDark ? "rgba(0,0,0,0.82)" : "rgba(15,23,42,0.45)"),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: zIndex || T.z?.modal || 3000,
        backdropFilter: "blur(6px)",
        padding: 16,
      }}
      onClick={() => !disabled && onClose?.()}
    >
      <div
        {...dialogProps}
        aria-label={title || eyebrow || "Diálogo"}
        style={{
          background: T.bgCard,
          border: `1px solid ${T.border}`,
          borderRadius: T.radius,
          padding: `${T.sp(28)}px`,
          width: `min(${maxWidth}px, 94vw)`,
          maxHeight: "90vh",
          overflowY: "auto",
          boxSizing: "border-box",
          boxShadow: T.shadow,
          outline: "none",
        }}
        onClick={e => e.stopPropagation()}
      >
        {(title || eyebrow) && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 20 }}>
            <div>
              {eyebrow && (
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.14em", fontWeight: 700, marginBottom: 4 }}>
                  {eyebrow}
                </div>
              )}
              {title && (
                <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: T.text, lineHeight: 1.15 }}>
                  {title}
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label="Fechar janela"
              disabled={disabled}
              onClick={onClose}
              style={{
                background: "transparent",
                border: `1px solid ${T.border}`,
                color: T.textMuted,
                borderRadius: T.radiusSm || 8,
                width: 32,
                height: 32,
                cursor: disabled ? "not-allowed" : "pointer",
                fontSize: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          </div>
        )}
        {children}
        {footer && <div style={{ marginTop: 22 }}>{footer}</div>}
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, size = 34, style = {} }) {
  const { T } = useApp();
  const resolvedSize = Math.min(size, 36);
  const gradStart = T.text;
  const gradEnd = T.textSub;
  return (
    <div style={style}>
      <div style={{ display: "inline-flex", alignItems: "center", gap: 7, marginBottom: 5 }}>
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.accent || T.cyan, boxShadow: `0 0 8px ${(T.accent || T.cyan)}80` }} />
        <span style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.16em", fontWeight: 600 }}>{eyebrow}</span>
      </div>
      <div
        className="font-syne"
        style={{
          fontSize: resolvedSize,
          fontWeight: 800,
          lineHeight: 1.06,
          letterSpacing: "-0.03em",
          background: `linear-gradient(180deg, ${gradStart} 0%, ${gradEnd} 100%)`,
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
      >{title}</div>
    </div>
  );
}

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
    <div style={{ display: "grid", gridTemplateColumns, gap: 8, padding: "8px 16px", marginBottom: 6, borderBottom: `1px solid ${T.borderSubtle || T.border}`, ...style }}>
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
        gap: 8,
        padding: "13px 16px",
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
        flexWrap: "nowrap", flexShrink: 0,
        ...style,
      }
    : mode === "glass"
    ? {
        display: "inline-flex",
        alignItems: "center",
        gap: isSm ? 5 : 6,
        flexWrap: "nowrap", flexShrink: 0,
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
        flexWrap: "nowrap", flexShrink: 0,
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
            background: isActive ? `${accentCol}1a` : isHovered ? T.bgHover : T.bgCard,
            color: isActive ? accentCol : isHovered ? T.text : T.textSub,
            border: `1px solid ${isActive ? `${accentCol}55` : T.border}`,
            borderRadius: rInner,
            boxShadow: isActive ? `0 0 12px ${accentCol}22` : "none",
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
            border: `1px solid ${isActive ? `${accentCol}55` : "transparent"}`,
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
                  background: isActive ? `${accentCol}22` : T.semantic?.neutralBadgeBg,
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
