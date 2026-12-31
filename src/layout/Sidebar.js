import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";

const SvgIcon = ({ d, d2, circle }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
    <path d={d} />
    {d2 && <path d={d2} />}
    {circle && <circle cx={circle.cx} cy={circle.cy} r={circle.r} />}
  </svg>
);

const NAV = [
  { path: "/", icon: <SvgIcon d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />, label: "Visão Geral", shortcut: "⌘1" },
  { path: "/movimentos", icon: <SvgIcon d="M7 16V4m0 0L3 8m4-4l4 4" d2="M17 8v12m0 0l4-4m-4 4l-4-4" />, label: "Movimentos", shortcut: "⌘2" },
  { path: "/tracker", icon: <SvgIcon d="M9 11l3 3L22 4" d2="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />, label: "Auditoria Mensal", shortcut: "⌘3" },
  { path: "/portfolio", icon: <SvgIcon d="M3 3v18h18" d2="M7 15l4-4 4 3 5-6" />, label: "Portfólio", shortcut: "⌘4" },
  { path: "/plano", icon: <SvgIcon d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z" d2="M12 8v4l3 3" />, label: "O Meu Plano", shortcut: "⌘5" },
  { path: "/pensoes", icon: <SvgIcon d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />, label: "Reforma & FIRE", shortcut: "⌘6" },
];

const BELL_ICON = <SvgIcon d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" d2="M13.73 21a2 2 0 0 1-3.46 0" />;
const EYE_OPEN_ICON = <SvgIcon d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" circle={{ cx: 12, cy: 12, r: 3 }} />;
const EYE_OFF_ICON = <SvgIcon d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" d2="M1 1l22 22" />;
const SETTINGS_ICON = <SvgIcon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" d2="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />;

function NavBtn({ T, expanded, onClick, active, icon, label, title, shortcut }) {
  const [hovered, setHovered] = useState(false);
  const [tipPos, setTipPos] = useState(null);
  const btnRef = useRef(null);

  const showTip = () => {
    if (expanded || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    setTipPos({ left: r.right + 12, top: r.top + r.height / 2 });
    setHovered(true);
  };

  return (
    <div style={{ position: "relative", width: expanded ? "100%" : "auto", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <span
        aria-hidden="true"
        className="veltro-nav-indicator"
        style={{
          position: "absolute",
          left: expanded ? -10 : -18,
          width: 3,
          height: 22,
          borderRadius: 999,
          background: T.accent || T.cyan,
          boxShadow: active ? `0 0 10px ${(T.accent || T.cyan)}90` : "none",
          opacity: active ? 1 : 0,
          transform: active ? "scaleY(1)" : "scaleY(0.35)",
          pointerEvents: "none",
        }}
      />
      <button
        ref={btnRef}
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        style={{
          width: expanded ? "100%" : 44,
          height: 44,
          borderRadius: T.radiusSm || 12,
          border: `1px solid ${active ? T.accentBorder : "transparent"}`,
          cursor: "pointer",
          transition: "background 0.16s ease, color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease",
          background: active ? T.bgElevated : "transparent",
          boxShadow: active ? T.shadowSm : "none",
          color: active ? T.accent : T.textSub,
          display: "flex",
          alignItems: "center",
          justifyContent: expanded ? "space-between" : "center",
          gap: 12,
          padding: expanded ? "0 14px" : 0,
          flexShrink: 0,
        }}
        onMouseEnter={e => {
          showTip();
          if (!active) {
            e.currentTarget.style.color = T.text;
            e.currentTarget.style.background = T.bgHover;
          }
        }}
        onMouseLeave={e => {
          setHovered(false);
          if (!active) {
            e.currentTarget.style.color = T.textSub;
            e.currentTarget.style.background = "transparent";
          }
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 20, flexShrink: 0 }}>{icon}</span>
          {expanded && (
            <span style={{ fontSize: 13, fontWeight: active ? 700 : 500, color: active ? T.text : "inherit", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {label}
            </span>
          )}
        </span>
        {expanded && shortcut && (
          <span style={{ fontSize: 10, color: T.textFaint, fontWeight: 600, flexShrink: 0 }}>{shortcut}</span>
        )}
      </button>
      {hovered && !expanded && tipPos && createPortal(
        <div
          style={{
            position: "fixed",
            left: tipPos.left,
            top: tipPos.top,
            transform: "translateY(-50%)",
            zIndex: 9999,
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 10px",
            borderRadius: Math.max(8, (T.radiusSm || 12) - 4),
            background: T.glassBg || T.bgElevated,
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            border: `1px solid ${T.borderHover || T.border}`,
            boxShadow: T.shadowHover || "0 8px 20px rgba(0,0,0,0.35)",
            fontSize: 12,
            fontWeight: 600,
            color: T.text,
            whiteSpace: "nowrap",
          }}
        >
          <span>{label || title}</span>
          {shortcut && (
            <span style={{ fontSize: 10, color: T.textSub, background: T.semantic?.neutralBadgeBg || "rgba(255,255,255,0.08)", padding: "2px 5px", borderRadius: 4 }}>
              {shortcut}
            </span>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}

export default function Sidebar() {
  const { T, valoresEscondidos, toggleValoresEscondidos, alerts } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [expanded, setExpanded] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifPos, setNotifPos] = useState({ left: 88, top: 24 });
  const sidebarRef = useRef(null);
  const bellRef = useRef(null);
  const panelRef = useRef(null);
  const todayKey = `veltro_dismissed_notifs_${new Date().toISOString().slice(0, 10)}`;
  const [dismissed, setDismissed] = useState(() => {
    try { return JSON.parse(localStorage.getItem(todayKey) || "[]"); } catch { return []; }
  });
  const dismissAlert = (msg) => {
    setDismissed(prev => {
      const next = Array.from(new Set([...prev, msg]));
      try { localStorage.setItem(todayKey, JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const clearAllAlerts = () => {
    const allMsgs = (alerts || []).map(a => a.msg);
    setDismissed(allMsgs);
    try { localStorage.setItem(todayKey, JSON.stringify(allMsgs)); } catch {}
  };
  const alertList = (alerts || []).filter(a => !dismissed.includes(a.msg));
  const activeCount = alertList.filter(a => a.type === "warn" || a.type === "danger").length;

  const width = expanded ? 236 : 80;

  const toggleNotif = () => {
    if (notifOpen) { setNotifOpen(false); return; }
    const sb = sidebarRef.current, bell = bellRef.current;
    if (sb && bell) {
      const s = sb.getBoundingClientRect(), b = bell.getBoundingClientRect();
      setNotifPos({ left: s.right + 10, top: Math.max(8, Math.min(b.top, window.innerHeight - 376)) });
    }
    setNotifOpen(true);
  };

  useEffect(() => {
    if (!notifOpen) return undefined;
    const fora = e => {
      if (panelRef.current && panelRef.current.contains(e.target)) return;
      if (bellRef.current && bellRef.current.contains(e.target)) return;
      setNotifOpen(false);
    };
    const tecla = e => { if (e.key === "Escape") setNotifOpen(false); };
    const fechar = () => setNotifOpen(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    window.addEventListener("resize", fechar);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("resize", fechar);
    };
  }, [notifOpen]);

  return (
    <div
      ref={sidebarRef}
      style={{
        width,
        height: "100vh",
        padding: "52px 0 24px",
        display: "flex",
        flexDirection: "column",
        alignItems: expanded ? "stretch" : "center",
        borderRight: `1px solid ${T.border}`,
        background: T.bgCardAlt || T.bg,
        zIndex: 50,
        transition: "width 0.2s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease",
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={expanded ? "Colapsar barra lateral" : "Expandir barra lateral"}
        onClick={() => setExpanded(e => !e)}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setExpanded(v => !v); } }}
        title={expanded ? "Colapsar barra lateral" : "Expandir barra lateral"}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 32,
          cursor: "pointer",
          padding: expanded ? "0 18px" : 0,
          justifyContent: expanded ? "flex-start" : "center",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            minWidth: 40,
            borderRadius: T.radiusSm || 12,
            overflow: "hidden",
            border: `1px solid ${T.borderHover || T.border}`,
            boxShadow: T.shadowSm,
          }}
        >
          <img
            src="./icon.png"
            alt="Veltro Pro"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        </div>
        {expanded && (
          <div style={{ minWidth: 0 }}>
            <div className="font-syne" style={{ fontSize: 14, fontWeight: 800, color: T.text, letterSpacing: "-0.02em", lineHeight: 1.1 }}>Veltro Pro</div>
            <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>Gestão Patrimonial</div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, padding: expanded ? "0 14px" : 0, alignItems: expanded ? "stretch" : "center" }}>
        {NAV.map(item => {
          const active = loc.pathname === item.path || (item.path === "/" && loc.pathname === "");
          return <NavBtn key={item.path} T={T} expanded={expanded} onClick={() => nav(item.path)} active={active} icon={item.icon} label={item.label} title={item.label} shortcut={item.shortcut} />;
        })}

        <div style={{ width: expanded ? "100%" : 28, height: 1, background: T.borderSubtle || T.border, margin: "8px 0" }} />

        <div style={{ position: "relative", width: expanded ? "100%" : "auto" }}>
          <div ref={bellRef} style={{ position: "relative", width: expanded ? "100%" : "auto" }}>
            <NavBtn T={T} expanded={expanded} onClick={toggleNotif} active={notifOpen} icon={BELL_ICON} label="Notificações" title="Notificações" />
            {activeCount > 0 && (
              <span style={{
                position: "absolute", top: expanded ? 12 : 4, left: expanded ? 26 : 26,
                background: T.rose, color: T.isDark ? T.text : T.bgCard, fontSize: 10, fontWeight: 800, borderRadius: 10,
                minWidth: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px",
                pointerEvents: "none", boxShadow: `0 0 8px ${T.rose}80`,
              }}>{activeCount}</span>
            )}
          </div>
          {notifOpen && createPortal(
            <div
              ref={panelRef}
              style={{
                position: "fixed",
                left: notifPos.left,
                top: notifPos.top,
                width: 312,
                background: T.glassBg || T.bgCard,
                backdropFilter: "blur(14px)",
                WebkitBackdropFilter: "blur(14px)",
                border: `1px solid ${T.borderHover}`,
                borderRadius: T.radiusSm + 4,
                padding: 12,
                boxShadow: T.shadowHover || "0 12px 32px rgba(0,0,0,0.5)",
                zIndex: 2147483000,
                maxHeight: 380,
                overflowY: "auto",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 8px 10px", borderBottom: `1px solid ${T.borderSubtle || T.border}` }}>
                <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>Notificações</span>
                {alertList.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllAlerts}
                    style={{ background: "transparent", border: "none", color: T.accent || T.cyan, fontSize: 10, fontWeight: 700, cursor: "pointer", padding: 0 }}
                  >
                    Marcar lidas
                  </button>
                )}
              </div>
              {alertList.length === 0 ? (
                <div style={{ padding: "18px 8px", fontSize: 12, color: T.textFaint, fontStyle: "italic" }}>Tudo em dia — sem alertas pendentes.</div>
              ) : alertList.map((a, i) => {
                const color = a.type === "danger" ? T.rose : a.type === "warn" ? T.amber : a.type === "fire" ? T.orange : T.green;
                return (
                  <div
                    key={i}
                    onClick={() => { if (a.route) { nav(a.route); setNotifOpen(false); } }}
                    style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 8px", borderRadius: 8, cursor: a.route ? "pointer" : "default", borderBottom: i < alertList.length - 1 ? `1px solid ${T.borderSubtle || T.border}` : "none" }}
                  >
                    <span style={{ fontSize: 14 }}>{a.icon}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: T.text, lineHeight: 1.4 }}>{a.msg}</div>
                      {a.route && <div style={{ fontSize: 10, color: T.accent || T.cyan, marginTop: 3, fontWeight: 600 }}>Abrir secção →</div>}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: color, marginTop: 4 }} />
                      <button
                        type="button"
                        title="Dispensar"
                        aria-label="Dispensar alerta"
                        onClick={(e) => { e.stopPropagation(); dismissAlert(a.msg); }}
                        style={{ background: "transparent", border: "none", color: T.textFaint, fontSize: 10, cursor: "pointer", padding: 0 }}
                      >✕</button>
                    </div>
                  </div>
                );
              })}
            </div>,
            document.body
          )}
        </div>
      </div>

      <div style={{ padding: expanded ? "14px 14px 0" : "14px 0 0", borderTop: `1px solid ${T.borderSubtle || T.border}`, display: "flex", flexDirection: "column", gap: 8, alignItems: expanded ? "stretch" : "center" }}>
        <NavBtn T={T} expanded={expanded} onClick={toggleValoresEscondidos} active={valoresEscondidos} icon={valoresEscondidos ? EYE_OFF_ICON : EYE_OPEN_ICON} label={valoresEscondidos ? "Mostrar valores" : "Esconder valores"} title={valoresEscondidos ? "Mostrar valores" : "Esconder valores"} shortcut="⌘H" />
        <NavBtn T={T} expanded={expanded} onClick={() => nav("/configuracoes")} active={loc.pathname === "/configuracoes"} icon={SETTINGS_ICON} label="Configurações" title="Configurações" shortcut="⌘7" />
      </div>
    </div>
  );
}
