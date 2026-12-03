import { useApp } from "../../context/AppContext";
import { useEffect, useRef, useState } from "react";

// Anima um número de 0 (ou do valor anterior) até ao valor-alvo, tipo "odometer".
// Uso: const displayed = useCountUp(1774); depois usar `fmtFn(displayed)` para formatar.
// Exporta o SVG dentro de um contentor (ex: gráfico Recharts) como PNG.
// containerEl: elemento DOM que contém um <svg> (obtido via ref.current).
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
    const scale = 2; // resolução mais nítida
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
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setDisplay(from + (to - from) * eased);
      if (progress < 1) frameRef.current = requestAnimationFrame(animate);
    };
    frameRef.current = requestAnimationFrame(animate);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, [target, duration]);

  return display;
}
export function Card({ children, style = {}, onClick }) {
  const { T } = useApp();
  const [hover, setHover] = require("react").useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => onClick && setHover(true)}
      onMouseLeave={() => onClick && setHover(false)}
      style={{
        background: T.bgCard, border: `1px solid ${hover ? T.textSub : T.border}`, borderRadius: T.radius, padding: "24px",
        cursor: onClick ? "pointer" : "default",
        transform: hover ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hover ? "0 8px 20px rgba(0,0,0,0.35)" : "none",
        transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
        ...style,
      }}
    >{children}</div>
  );
}
// Envolve qualquer card e permite expandi-lo para um overlay full-screen ao clicar no ícone ⛶.
// O mesmo `children` é renderizado dentro e fora do overlay (React trata-os como árvores separadas).
export function FocusableCard({ children, style = {}, title }) {
  const { T } = useApp();
  const React = require("react");
  const [focused, setFocused] = React.useState(false);
  const [hover, setHover] = React.useState(false);

  return (
    <>
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{ position: "relative", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radius, padding: "24px", ...style }}
      >
        {hover && (
          <button
            onClick={() => setFocused(true)}
            title="Expandir"
            style={{
              position: "absolute", top: 16, right: 16, background: T.bgHover, border: `1px solid ${T.border}`,
              color: T.textMuted, borderRadius: 6, width: 26, height: 26, cursor: "pointer", fontSize: 13,
              display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2,
            }}
          >⛶</button>
        )}
        {children}
      </div>
      {focused && (
        <div
          onClick={() => setFocused(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 4000, display: "flex", alignItems: "center", justifyContent: "center", padding: 40, backdropFilter: "blur(6px)" }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ background: T.bgCard, border: `1px solid ${T.borderHover}`, borderRadius: 24, padding: 40, width: "min(1000px, 92vw)", maxHeight: "88vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.6)" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              {title && <div className="font-syne" style={{ fontSize: 18, fontWeight: 800, color: T.text }}>{title}</div>}
              <button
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

export function SurfaceCard({ children, style = {} }) { const { T } = useApp(); return <div style={{ background: T.bgHover, borderRadius: 12, padding: "16px", ...style }}>{children}</div>; }
export function KpiCard({ label, value, sub, color, trend, onClick }) {
  const { T } = useApp();
  const [hover, setHover] = require("react").useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => onClick && setHover(true)}
      onMouseLeave={() => onClick && setHover(false)}
      style={{
        background: T.bgCard, border: `1px solid ${hover ? T.textSub : T.border}`, borderRadius: 16, padding: "20px",
        cursor: onClick ? "pointer" : "default",
        transform: hover ? "translateY(-2px)" : "translateY(0)",
        boxShadow: hover ? "0 8px 20px rgba(0,0,0,0.35)" : "none",
        transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
      }}
    >
      <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>{label}</div>
      <div className="font-syne" style={{ fontSize: 24, fontWeight: 700, color: color || T.text }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}
export function Ring({ pct, color, size = 64, stroke = 3 }) {
  const r = (size - stroke * 2) / 2, circ = 2 * Math.PI * r, offset = circ * (1 - Math.min(Math.max(pct, 0), 1));
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#111" strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 8px ${color}80)` }} />
      </svg>
      <div className="font-syne" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, color }}>{Math.round(pct * 100)}%</div>
    </div>
  );
}
export function ProgressBar({ pct, color, height = 2 }) { return <div style={{ height, background: "#111", overflow: "visible", width: "100%", borderRadius: 2 }}><div style={{ height: "100%", width: `${Math.min(Math.max(pct * 100, 0), 100)}%`, background: color, boxShadow: `0 0 10px ${color}`, borderRadius: 2 }} /></div>; }
export function Badge({ children, color, filled = false, size = "md" }) {
  const { T } = useApp();
  const c = color || T.textSub;
  const sizes = {
    sm: { padding: "1px 5px", fontSize: 7, borderRadius: 3 },
    md: { padding: "4px 10px", fontSize: 9, borderRadius: 6 },
  };
  return (
    <span style={{
      fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
      color: c, border: `1px solid ${c}${filled ? "30" : "40"}`,
      background: filled ? `${c}15` : "transparent",
      ...sizes[size],
    }}>{children}</span>
  );
}
export function Slider({ label, value, min, max, step = 1, onChange, fmtFn, color }) {
  const { T } = useApp();
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}><span style={{ fontSize: 11, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</span><span className="font-syne" style={{ fontSize: 12, fontWeight: 700, color: color || T.text }}>{fmtFn ? fmtFn(value) : value}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ width: "100%", accentColor: color || T.text }} />
    </div>
  );
}
export function Btn({ children, onClick, variant = "default", disabled = false, style = {} }) {
  const { T } = useApp();
  const variants = {
    primary: { border: `1px solid ${T.text}`, background: T.text, color: T.bg },
    danger:  { border: `1px solid ${T.status.danger}`, background: "transparent", color: T.status.danger },
    default: { border: `1px solid ${T.border}`, background: "transparent", color: T.text },
  };
  const v = variants[variant] || variants.default;
  return (
    <button
      onClick={disabled ? undefined : onClick}
      style={{
        borderRadius: 8, fontSize: 11, fontWeight: 600, textTransform: "uppercase",
        letterSpacing: "0.05em", padding: "10px 20px",
        cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.3 : 1,
        transition: "all 0.2s", ...v, ...style,
      }}
      onMouseEnter={e => { if (!disabled && variant === "danger") { e.currentTarget.style.background = `${T.status.danger}15`; } }}
      onMouseLeave={e => { if (!disabled && variant === "danger") { e.currentTarget.style.background = "transparent"; } }}
    >{children}</button>
  );
}
export function StatRow({ label, value, color }) {
  const { T } = useApp();
  return <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: `1px solid ${T.border}` }}><span style={{ fontSize: 11, color: T.textSub }}>{label}</span><span className="font-syne" style={{ fontSize: 13, fontWeight: 700, color: color || T.text }}>{value}</span></div>;
}

export function InfoTip({ text, color }) {
  const { T } = useApp();
  const c = color || T.cyan;
  const R = require("react");
  const { createPortal } = require("react-dom");
  const [open, setOpen] = R.useState(false);
  const [pos, setPos] = R.useState({ left: 0, top: 0 });
  const ref = R.useRef(null);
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
  R.useEffect(() => {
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
          fontSize: 9, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", lineHeight: 1, userSelect: "none",
        }}
      >?</span>
      {open && createPortal(
        <div style={{
          position: "fixed", ...pos,
          width: 240, background: "#0a0a0a", border: `1px solid ${c}40`, borderRadius: 10,
          padding: "10px 12px", fontSize: 11, color: T.text, lineHeight: 1.5, zIndex: 2147483000,
          boxShadow: "0 8px 24px rgba(0,0,0,0.7)", textTransform: "none", letterSpacing: "normal", fontWeight: 400,
          whiteSpace: "normal", pointerEvents: "none",
        }}>
          {text}
        </div>,
        document.body
      )}
    </span>
  );
}

export function PageHeader({ eyebrow, title, size = 64, style = {} }) {
  const { T } = useApp();
  const gradStart = T.isDark ? "#ffffff" : "#14161a";
  const gradEnd = T.isDark ? "#888888" : "#6b6d72";
  return (
    <div style={style}>
      <div style={{ fontSize: 11, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 8 }}>{eyebrow}</div>
      <div
        className="font-syne"
        style={{
          fontSize: size, fontWeight: 800, lineHeight: size > 56 ? 0.9 : 1, letterSpacing: "-0.04em",
          background: `linear-gradient(180deg, ${gradStart} 0%, ${gradEnd} 100%)`,
          WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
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
        <div key={i} style={{
          flex: 1, height: `${h * 100}%`, background: T.bgHover, borderRadius: 4,
          animation: "chart-skel-pulse 1.4s ease-in-out infinite",
          animationDelay: `${i * 0.05}s`,
        }} />
      ))}
      <style>{`
        @keyframes chart-skel-pulse { 0%, 100% { opacity: 0.35; } 50% { opacity: 0.75; } }
      `}</style>
    </div>
  );
}

export function TableHeader({ columns, gridTemplateColumns, style = {} }) {
  const { T } = useApp();
  return (
    <div style={{ display: "grid", gridTemplateColumns, gap: 8, padding: "8px 16px", marginBottom: 8, ...style }}>
      {columns.map(h => (
        <div key={h} style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em" }}>{h}</div>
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
          onClick={action.onClick}
          style={{
            marginTop: 10, border: `1px solid ${T.border}`, background: "transparent", color: T.text,
            borderRadius: 8, fontSize: 10, fontWeight: 600, textTransform: "uppercase",
            letterSpacing: "0.05em", padding: "8px 16px", cursor: "pointer", transition: "all 0.15s",
          }}
          onMouseEnter={e => { e.currentTarget.style.background = T.bgHover; e.currentTarget.style.borderColor = T.textSub; }}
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
        display: "grid", gridTemplateColumns, gap: 8, padding: "14px 16px",
        background: baseBg, border: "1px solid transparent", borderRadius: 10,
        transition: "all 0.15s", cursor: onClick ? "pointer" : "default",
        ...style,
      }}
      onMouseEnter={e => { e.currentTarget.style.background = T.bgHover; e.currentTarget.style.borderColor = T.border; }}
      onMouseLeave={e => { e.currentTarget.style.background = baseBg; e.currentTarget.style.borderColor = "transparent"; }}
    >
      {children}
    </div>
  );
}
