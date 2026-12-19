import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { HashRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { AppProvider, useApp } from "./context/AppContext";
import { ToastProvider } from "./context/ToastContext";
import Sidebar from "./layout/Sidebar";
import Home from "./pages/Home";
const Movimentos = lazy(() => import("./pages/Movimentos"));
const Tracker = lazy(() => import("./pages/Tracker"));
const Portfolio = lazy(() => import("./pages/Portfolio"));
const Planning = lazy(() => import("./pages/Planning"));
const PensoesPT = lazy(() => import("./pages/PensoesPT"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));
const Relatorio = lazy(() => import("./pages/Relatorio"));
import CommandPalette from "./layout/CommandPalette";
import OnboardingTour from "./layout/OnboardingTour";
import LockScreen from "./layout/LockScreen";
import CopilotDrawer from "./components/CopilotDrawer";
import ErrorBoundary from "./components/ErrorBoundary";
import VeltroSkeleton from "./components/VeltroSkeleton";

function AppLayout() {
  const { T, valoresEscondidos, toggleValoresEscondidos, preferencias } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [copilotOpen, setCopilotOpen] = useState(false);

  // Navegação disparada a partir do processo principal (ex: clique num item
  // do menu da tray, como "Abrir Ledger Operacional").
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  useEffect(() => {
    if (!window.electronAPI?.onNavigateTo) return undefined;
    const handler = (_event, payload) => {
      if (payload?.path) navigateRef.current(payload.path, { state: payload.tab ? { tab: payload.tab } : undefined });
    };
    const off = window.electronAPI.onNavigateTo(handler);
    return () => { if (typeof off === "function") off(); };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("theme-light", preferencias?.tema === "light");
  }, [preferencias?.tema]);

  useEffect(() => {
    const f = preferencias?.fonte || "inter";
    const MAP = {
      inter: { body: "'Inter', sans-serif", heading: "'Syne', sans-serif" },
      system: { body: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif", heading: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif" },
      mono: { body: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", heading: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" },
      syne: { body: "'Syne', sans-serif", heading: "'Syne', sans-serif" },
      serif: { body: "Georgia, 'Times New Roman', serif", heading: "Georgia, 'Times New Roman', serif" },
      rounded: { body: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', sans-serif", heading: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', sans-serif" },
    };
    const sel = MAP[f] || MAP.inter;
    document.documentElement.style.setProperty("--app-font", sel.body);
    document.documentElement.style.setProperty("--app-font-heading", sel.heading);
  }, [preferencias?.fonte]);

  useEffect(() => {
    document.body.classList.toggle("hide-values", !!valoresEscondidos);
  }, [valoresEscondidos]);

  // Atalhos Globais:
  // - Cmd+H / Ctrl+H: Alternar modo privacidade (ocultar/mostrar montantes)
  // - Alt+1..7: Navegação rápida entre ecrãs
  useEffect(() => {
    const ROUTES = ["/", "/movimentos", "/tracker", "/portfolio", "/plano", "/pensoes", "/configuracoes"];
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "j" || e.key === "J")) {
        e.preventDefault();
        setCopilotOpen(o => !o);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === "h" || e.key === "H" || e.key === "p" || e.key === "P")) {
        e.preventDefault();
        toggleValoresEscondidos?.();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        navigateRef.current("/movimentos");
        return;
      }
      if (!e.altKey && !e.metaKey && !e.ctrlKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < ROUTES.length) {
        e.preventDefault();
        navigateRef.current(ROUTES[idx]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleValoresEscondidos]);

  return (
    <div style={{ display: "flex", height: "100vh", width: "100vw", overflow: "hidden", background: T.bg }}>
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, height: 24, WebkitAppRegion: "drag", zIndex: 40, pointerEvents: "none" }} />
      <Sidebar />
      <div
        style={{
          flex: 1, height: "100vh", overflowY: "auto", overflowX: "hidden", scrollBehavior: "smooth",
        }}
      >
        <div key={location.pathname} className="page-transition">
          <ErrorBoundary key={location.pathname} onReset={() => navigate("/")}>
            <Suspense fallback={
              <div style={{ padding: 36, display: "flex", flexDirection: "column", gap: 16 }}>
                <VeltroSkeleton height={28} width={220} radius={10} />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
                  <VeltroSkeleton height={96} radius={16} />
                  <VeltroSkeleton height={96} radius={16} />
                  <VeltroSkeleton height={96} radius={16} />
                </div>
                <VeltroSkeleton height={240} radius={16} />
              </div>
            }>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/movimentos" element={<Movimentos />} />
                <Route path="/tracker" element={<Tracker />} />
                <Route path="/portfolio" element={<Portfolio />} />
                <Route path="/plano" element={<Planning />} />
                <Route path="/pensoes" element={<PensoesPT />} />
                <Route path="/configuracoes" element={<Configuracoes />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
      <CommandPalette />
      <OnboardingTour />
      <button
        onClick={() => setCopilotOpen(true)}
        title="Abrir Copiloto Local (⌘+J)"
        style={{
          position: "fixed",
          right: 22,
          bottom: 22,
          zIndex: 900,
          padding: "10px 16px",
          borderRadius: 999,
          border: `1px solid ${T.cyan}55`,
          background: T.bgCard,
          color: T.cyan,
          fontWeight: 800,
          fontSize: 12,
          cursor: "pointer",
          boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span>⚡</span> Copiloto <span style={{ fontSize: 10, opacity: 0.7 }}>⌘J</span>
      </button>
      <CopilotDrawer open={copilotOpen} onClose={() => setCopilotOpen(false)} />
    </div>
  );
}

export default function App() {
  const [secStatus, setSecStatus] = useState(null); // null=a carregar, {enabled,canTouchID}
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    if (!window.electronAPI?.securityStatus) { setSecStatus({ enabled: false }); setUnlocked(true); return; }
    window.electronAPI.securityStatus()
      .then(s => { setSecStatus(s); if (!s?.enabled) setUnlocked(true); })
      .catch(() => { setSecStatus({ enabled: false }); setUnlocked(true); });
  }, []);

  // Bloqueio imediato quando o processo principal bloqueia a sessão (suspend / lock-screen)
  useEffect(() => {
    if (!window.electronAPI?.onAuthLocked) return undefined;
    const off = window.electronAPI.onAuthLocked(() => {
      setUnlocked(false);
    });
    return () => { if (typeof off === "function") off(); };
  }, []);

  // Auto-Lock por inatividade (minutos guardados em localStorage; 0 = desativado)
  useEffect(() => {
    if (!unlocked || !secStatus?.enabled) return undefined;
    const min = Number(localStorage.getItem("veltro_autolock_min") ?? 15);
    if (!min || min <= 0) return undefined;
    let timer;
    let lastReset = 0;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        window.electronAPI?.securityLock?.().catch(() => {});
        setUnlocked(false);
      }, min * 60 * 1000);
    };
    const reset = () => {
      const now = Date.now();
      if (now - lastReset < 1000) return;
      lastReset = now;
      schedule();
    };
    const evs = ["mousemove", "keydown", "click", "scroll", "wheel"];
    evs.forEach(ev => window.addEventListener(ev, reset, { passive: true }));
    schedule();
    return () => {
      clearTimeout(timer);
      evs.forEach(ev => window.removeEventListener(ev, reset));
    };
  }, [unlocked, secStatus]);

  if (secStatus === null) return null;
  if (!unlocked) return <LockScreen canTouchID={secStatus.canTouchID} onUnlock={() => setUnlocked(true)} />;

  return (
    <HashRouter>
      <AppProvider>
        <ToastProvider>
          <Routes>
            {/* Rota isolada, sem sidebar/layout normal — usada só para exportar o PDF */}
            <Route path="/relatorio" element={<Suspense fallback={null}><Relatorio /></Suspense>} />
            <Route path="/*" element={<AppLayout />} />
          </Routes>
        </ToastProvider>
      </AppProvider>
    </HashRouter>
  );
}
