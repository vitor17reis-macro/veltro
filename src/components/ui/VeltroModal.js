import { useApp } from "../../context/AppContext";
import useModalA11y from "../../hooks/useModalA11y";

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
      className="veltro-modal-backdrop"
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
        className="veltro-modal-panel"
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
