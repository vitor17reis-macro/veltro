import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AppProvider, useApp } from "./context/AppContext";
import { applyThemeCssVars, withAlpha } from "./theme";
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
  const { T, valoresEscondidos, toggleValoresEscondidos } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [copilotOpen, setCopilotOpen] = useState(false);
  const mainScrollRef = useRef(null);

  useEffect(() => {
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
  }, [location.pathname]);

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
    document.body.classList.toggle("theme-light", !T.isDark);
    applyThemeCssVars(T);
  }, [T]);

  // Tipografia gerida de forma unificada por applyThemeCssVars(T) (fonte + fontPreset)

  useEffect(() => {
    document.body.classList.toggle("hide-values", !!valoresEscondidos);
  }, [valoresEscondidos]);

  // Atalhos Globais:
  // - Cmd+J / Ctrl+J: Abrir/fechar Copiloto
  // - Cmd+H / Ctrl+H: Alternar modo privacidade (ocultar/mostrar montantes)
  // - Cmd+N / Ctrl+N: Novo movimento (fora de campos de texto)
  // - Cmd+1..7 / Alt+1..7: Navegação rápida entre ecrãs
  useEffect(() => {
    const ROUTES = ["/", "/movimentos", "/tracker", "/portfolio", "/plano", "/pensoes", "/configuracoes"];
    const onKeyDown = (e) => {
      const active = document.activeElement;
      const tag = active?.tagName;
      const isEditing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && (e.key === "j" || e.key === "J")) {
        e.preventDefault();
        setCopilotOpen(o => !o);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === "h" || e.key === "H")) {
        if (isEditing) return;
        e.preventDefault();
        toggleValoresEscondidos?.();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === "n" || e.key === "N")) {
        if (isEditing) return;
        e.preventDefault();
        navigateRef.current("/movimentos");
        return;
      }
      if (!e.altKey && !e.metaKey && !e.ctrlKey) return;
      if (isEditing) return;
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
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, height: 28, WebkitAppRegion: "drag", zIndex: 40, pointerEvents: "none" }} />
      <Sidebar />
      <div
        ref={mainScrollRef}
        style={{
          flex: 1, height: "100vh", overflowY: "auto", overflowX: "hidden",
        }}
      >
        <div key={location.pathname} className="page-transition">
          <ErrorBoundary key={location.pathname} onReset={() => navigate("/")}>
            <Suspense fallback={
              <div style={{ padding: 36, display: "flex", flexDirection: "column", gap: 16 }}>
                <VeltroSkeleton height={28} width={220} radius={T.radiusSm} />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 16 }}>
                  <VeltroSkeleton height={96} radius={T.radius} />
                  <VeltroSkeleton height={96} radius={T.radius} />
                  <VeltroSkeleton height={96} radius={T.radius} />
                </div>
                <VeltroSkeleton height={240} radius={T.radius} />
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
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
      <CommandPalette />
      <OnboardingTour />
      <button
        type="button"
        onClick={() => setCopilotOpen(true)}
        aria-label="Abrir Copiloto Local (⌘J)"
        title="Abrir Copiloto Local (⌘+J)"
        style={{
          position: "fixed",
          right: 22,
          bottom: 22,
          zIndex: 900,
          padding: "10px 16px",
          borderRadius: 999,
          border: `1px solid ${withAlpha(T.cyan, 33)}`,
          background: T.bgCard,
          color: T.cyan,
          fontWeight: 800,
          fontSize: 12,
          cursor: "pointer",
          boxShadow: T.shadowHover,
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span aria-hidden="true">⚡</span> Copiloto <span style={{ fontSize: 10, opacity: 0.78 }}>⌘J</span>
      </button>
      <CopilotDrawer open={copilotOpen} onClose={() => setCopilotOpen(false)} />
    </div>
  );
}

export default function App() {
  const [secStatus, setSecStatus] = useState(null); // null=a carregar, {enabled,canTouchID}
  const [unlocked, setUnlocked] = useState(false);
  const [autoLockTick, setAutoLockTick] = useState(0);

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

  // Reage dinamicamente a alterações de veltro_autolock_min feitas nas Configurações
  useEffect(() => {
    const onAutoLockChange = () => setAutoLockTick(t => t + 1);
    const onStorage = (e) => {
      if (!e.key || e.key === "veltro_autolock_min") setAutoLockTick(t => t + 1);
    };
    window.addEventListener("veltro:autolock-changed", onAutoLockChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("veltro:autolock-changed", onAutoLockChange);
      window.removeEventListener("storage", onStorage);
    };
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
  }, [unlocked, secStatus, autoLockTick]);

  if (secStatus === null) {
    return <div style={{ width: "100vw", height: "100vh", background: "var(--v-bg)" }} />;
  }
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
