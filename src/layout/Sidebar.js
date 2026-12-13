import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";

const SvgIcon = ({ d, d2 }) => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
    {d2 && <path d={d2} />}
  </svg>
);

const NAV = [
  { path: "/", icon: <SvgIcon d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />, label: "Visão Geral", shortcut: "⌘1" },
  { path: "/movimentos", icon: <SvgIcon d="M7 16V4m0 0L3 8m4-4l4 4" d2="M17 8v12m0 0l4-4m-4 4l-4-4" />, label: "Operações", shortcut: "⌘2" },
  { path: "/tracker", icon: <SvgIcon d="M9 11l3 3L22 4" d2="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />, label: "Auditoria Mensal", shortcut: "⌘3" },
  { path: "/portfolio", icon: <SvgIcon d="M3 3v18h18" d2="M7 15l4-4 4 3 5-6" />, label: "Portfólio", shortcut: "⌘4" },
  { path: "/plano", icon: <SvgIcon d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z" d2="M12 8v4l3 3" />, label: "O Meu Plano", shortcut: "⌘5" },
  { path: "/pensoes", icon: <SvgIcon d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />, label: "Reforma & FIRE", shortcut: "⌘6" },
];

// Fora do componente Sidebar: se fosse definido lá dentro, o React criaria um tipo novo
// a cada render e voltava a montar todos os botões (perde hover, estado e foco).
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
      {active && (
        <span
          style={{
            position: "absolute",
            left: expanded ? -8 : -18,
            width: 3,
            height: 20,
            borderRadius: 999,
            background: T.cyan,
            pointerEvents: "none",
          }}
        />
      )}
      <button
        ref={btnRef}
        onClick={onClick}
        style={{
          width: expanded ? "100%" : 44, height: 44, borderRadius: 12, border: "none", cursor: "pointer",
          transition: "background 0.2s, color 0.2s", background: active ? T.text : "transparent",
          color: active ? T.bg : T.textSub, display: "flex", alignItems: "center",
          justifyContent: expanded ? "flex-start" : "center", gap: 14,
          padding: expanded ? "0 15px" : 0, flexShrink: 0,
        }}
        onMouseEnter={e => {
          showTip();
          if (!active) { e.currentTarget.style.color = T.text; e.currentTarget.style.background = T.bgHover; }
        }}
        onMouseLeave={e => {
          setHovered(false);
          if (!active) { e.currentTarget.style.color = T.textSub; e.currentTarget.style.background = "transparent"; }
        }}
      >
        <span style={{ fontSize: 20, width: 20, textAlign: "center", flexShrink: 0 }}>{icon}</span>
        {expanded && <span style={{ fontSize: 13, fontWeight: active ? 700 : 500, whiteSpace: "nowrap" }}>{label}</span>}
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
            borderRadius: 8,
            background: T.isDark ? "rgba(24,25,29,0.96)" : "#ffffff",
            border: `1px solid ${T.border}`,
            boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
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

  const width = expanded ? 232 : 80;

  // O painel é desenhado no document.body (portal) com position fixed: dentro da barra lateral
  // o overflow:hidden cortava-o por completo, porque abre à direita dos 80px da barra.
  const toggleNotif = () => {
    if (notifOpen) { setNotifOpen(false); return; }
    const sb = sidebarRef.current, bell = bellRef.current;
    if (sb && bell) {
      const s = sb.getBoundingClientRect(), b = bell.getBoundingClientRect();
      setNotifPos({ left: s.right + 8, top: Math.max(8, Math.min(b.top, window.innerHeight - 376)) });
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
        width, height: "100vh", padding: "36px 0 24px", display: "flex", flexDirection: "column",
        alignItems: expanded ? "stretch" : "center", borderRight: `1px solid ${T.border}`,
        background: T.bg, zIndex: 50, transition: "width 0.2s ease", flexShrink: 0, overflow: "hidden",
      }}
    >
      <div
        onClick={() => setExpanded(e => !e)}
        title={expanded ? "Colapsar" : "Expandir"}
        style={{
          width: 40, height: 40, minWidth: 40, borderRadius: 12,
          overflow: "hidden", marginBottom: 40, cursor: "pointer",
          marginLeft: expanded ? 20 : 0,
          border: `1px solid ${T.borderSubtle || T.border}`,
        }}
      >
        <img
          src="./icon.png"
          alt="Veltro Pro"
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, padding: expanded ? "0 16px" : 0, alignItems: expanded ? "stretch" : "center" }}>
        {NAV.map(item => {
          const active = loc.pathname === item.path || (item.path === "/" && loc.pathname === "");
          return <NavBtn key={item.path} T={T} expanded={expanded} onClick={() => nav(item.path)} active={active} icon={item.icon} label={item.label} title={item.label} shortcut={item.shortcut} />;
        })}

        <div style={{ position: "relative" }}>
          <div ref={bellRef} style={{ position: "relative", width: expanded ? "100%" : "auto" }}>
            <NavBtn T={T} expanded={expanded} onClick={toggleNotif} active={notifOpen} icon="🔔" label="Notificações" title="Notificações" />
            {activeCount > 0 && (
              <span style={{
                position: "absolute", top: expanded ? 8 : 2, left: expanded ? 30 : 26,
                background: T.rose, color: "#fff", fontSize: 9, fontWeight: 800, borderRadius: 10,
                minWidth: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px",
                pointerEvents: "none",
              }}>{activeCount}</span>
            )}
          </div>
          {notifOpen && createPortal(
            <div
              ref={panelRef}
              style={{
                position: "fixed", left: notifPos.left, top: notifPos.top, width: 300,
                background: T.bgCard, border: `1px solid ${T.borderHover}`, borderRadius: 14, padding: 10,
                boxShadow: "0 12px 32px rgba(0,0,0,0.5)", zIndex: 2147483000, maxHeight: 360, overflowY: "auto",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 8px" }}>
                <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>Notificações</span>
                {alertList.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllAlerts}
                    style={{ background: "transparent", border: "none", color: T.cyan, fontSize: 10, fontWeight: 700, cursor: "pointer", padding: 0 }}
                  >
                    Marcar lidas
                  </button>
                )}
              </div>
              {alertList.length === 0 ? (
                <div style={{ padding: "16px 8px", fontSize: 12, color: T.textFaint, fontStyle: "italic" }}>Tudo em dia — sem alertas pendentes.</div>
              ) : alertList.map((a, i) => {
                const color = a.type === "danger" ? T.rose : a.type === "warn" ? T.amber : a.type === "fire" ? T.orange : T.green;
                return (
                  <div
                    key={i}
                    onClick={() => { if (a.route) { nav(a.route); setNotifOpen(false); } }}
                    style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 8px", borderRadius: 8, cursor: a.route ? "pointer" : "default", borderBottom: i < alertList.length - 1 ? `1px solid ${T.border}` : "none" }}
                  >
                    <span style={{ fontSize: 14 }}>{a.icon}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: T.text, lineHeight: 1.4 }}>{a.msg}</div>
                      {a.route && <div style={{ fontSize: 9, color: T.cyan, marginTop: 2 }}>Abrir secção →</div>}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: color, marginTop: 4 }} />
                      <button
                        type="button"
                        title="Dispensar"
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

      <div style={{ padding: expanded ? "0 16px" : 0, display: "flex", flexDirection: "column", gap: 8, alignItems: expanded ? "stretch" : "center" }}>
        <NavBtn T={T} expanded={expanded} onClick={toggleValoresEscondidos} active={valoresEscondidos} icon={valoresEscondidos ? "◉" : "◎"} label={valoresEscondidos ? "Mostrar valores" : "Esconder valores"} title={valoresEscondidos ? "Mostrar valores" : "Esconder valores"} shortcut="⌘P" />
        <NavBtn T={T} expanded={expanded} onClick={() => nav("/configuracoes")} active={loc.pathname === "/configuracoes"} icon="⚙" label="Configurações" title="Configurações" shortcut="⌘7" />
      </div>
    </div>
  );
}
