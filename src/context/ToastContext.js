import React, { createContext, useContext, useState, useCallback, useRef } from "react";
import { useApp } from "./AppContext";

const ToastContext = createContext();

let idCounter = 0;

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});

  const dismiss = useCallback((id) => {
    setToasts(t => t.filter(x => x.id !== id));
    if (timers.current[id]) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
  }, []);

  const showToast = useCallback((message, type = "success", duration = 3500) => {
    const id = ++idCounter;
    setToasts(t => [...t, { id, message, type }]);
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
    success: T.green || "#34d399",
    error: T.rose || "#fb7185",
    info: T.cyan || "#22d3ee",
  };
  const ICONS = { success: "✓", error: "✕", info: "ℹ" };

  if (toasts.length === 0) return null;

  return (
    <div style={{
      position: "fixed", bottom: 24, right: 24, zIndex: 9999,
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
              background: T.bgCard || "#131417", border: `1px solid ${c}40`,
              borderRadius: 10, padding: "12px 16px", minWidth: 220, maxWidth: 360,
              boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
              animation: "toast-in 0.2s ease-out",
            }}
          >
            <span style={{
              width: 18, height: 18, borderRadius: "50%", flexShrink: 0,
              background: `${c}20`, color: c, fontSize: 10, fontWeight: 800,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>{ICONS[t.type] || ICONS.success}</span>
            <span style={{ fontSize: 12, color: T.text || "#fff", lineHeight: 1.4 }}>{t.message}</span>
          </div>
        );
      })}
      <style>{`
        @keyframes toast-in {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

export const useToast = () => useContext(ToastContext);
