import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import { useApp } from "./AppContext";
import { withAlpha } from "../utils/colorUtils";

const ToastContext = createContext();

let idCounter = 0;

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});

  useEffect(() => {
    const map = timers.current;
    return () => {
      Object.values(map).forEach(clearTimeout);
    };
  }, []);

  const dismiss = useCallback((id) => {
    setToasts(t => t.filter(x => x.id !== id));
    if (timers.current[id]) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
  }, []);

  const showToast = useCallback((message, type = "success", duration = 3500, action = null) => {
    const id = ++idCounter;
    setToasts(t => [...t, { id, message, type, action }]);
    timers.current[id] = setTimeout(() => dismiss(id), duration);
    return id;
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
};

function ToastContainer({ toasts, onDismiss }) {
  const { T } = useApp();
  const COLORS = {
    success: T.green || "var(--v-emerald)",
    error: T.rose || "var(--v-rose)",
    danger: T.rose || "var(--v-rose)",
    warning: T.amber || "var(--v-amber)",
    info: T.cyan || "var(--v-cyan)",
  };
  const ICONS = { success: "✓", error: "✕", danger: "✕", warning: "⚠", info: "ℹ" };

  if (toasts.length === 0) return null;

  return (
    <div style={{
      position: "fixed", top: 44, right: 24, zIndex: 9000,
      display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end",
      pointerEvents: "none",
    }}>
      {toasts.map(t => {
        const c = COLORS[t.type] || COLORS.success;
        return (
          <div
            key={t.id}
            onClick={() => onDismiss(t.id)}
            style={{
              pointerEvents: "auto", cursor: "pointer",
              display: "flex", alignItems: "center", gap: 10,
              background: T.bgCard || "var(--v-bg-card)", border: `1px solid ${withAlpha(c, 28)}`,
              borderRadius: 10, padding: "12px 16px", minWidth: 220, maxWidth: 360,
              boxShadow: T.shadowHover || "var(--v-shadow-hover)",
              animation: "toast-in 0.2s ease-out",
            }}
          >
            <span style={{
              width: 18, height: 18, borderRadius: "50%", flexShrink: 0,
              background: withAlpha(c, 13), color: c, fontSize: 10, fontWeight: 800,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>{ICONS[t.type] || ICONS.success}</span>
            <span style={{ fontSize: 12, color: T.text || "var(--v-text)", lineHeight: 1.4, flex: 1 }}>{t.message}</span>
            {t.action?.label && typeof t.action?.onClick === "function" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  t.action.onClick();
                  onDismiss(t.id);
                }}
                style={{
                  background: "transparent",
                  border: `1px solid ${withAlpha(c, 34)}`,
                  color: c,
                  borderRadius: 6,
                  padding: "3px 8px",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        );
      })}
      <style>{`
        @keyframes toast-in {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

export const useToast = () => useContext(ToastContext);
