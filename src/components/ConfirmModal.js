import { useId } from "react";
import { withAlpha } from "../theme";
import { useApp } from "../context/AppContext";
import useModalA11y from "../hooks/useModalA11y";

/**
 * Modal de confirmação partilhado para ações destrutivas ou irreversíveis.
 * Garante teclado (Escape), gestão de foco, contraste WCAG AA e consistência de tema.
 */
export default function ConfirmModal({
  open,
  title = "Confirmar ação",
  message = "Tem a certeza de que pretende continuar?",
  detail = "",
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  tone = "danger", // "danger" | "warning" | "primary"
  busy = false,
  onConfirm,
  onCancel,
}) {
  const { T } = useApp();
  const titleId = useId();
  const descId = useId();
  const { dialogProps } = useModalA11y(open, () => {
    if (!busy) onCancel?.();
  }, { disabled: busy });

  if (!open) return null;

  const accentColor =
    tone === "danger" ? T.rose :
    tone === "warning" ? T.amber :
    T.accent;

  return (
    <div
      className="veltro-modal-backdrop"
      onClick={() => { if (!busy) onCancel?.(); }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 4500,
        background: T.backdrop || "var(--v-backdrop)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        {...dialogProps}
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="veltro-modal-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 420,
          background: T.bgCard,
          border: `1px solid ${T.border}`,
          borderRadius: T.radius,
          padding: 24,
          boxShadow: T.shadowHover,
          outline: "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
          <div
            aria-hidden="true"
            style={{
              width: 36,
              height: 36,
              borderRadius: T.radiusSm,
              background: withAlpha(accentColor, 10),
              border: `1px solid ${withAlpha(accentColor, 27)}`,
              color: accentColor,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            {tone === "danger" ? "!" : tone === "warning" ? "⚠" : "?"}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3
              id={titleId}
              className="v-display"
              style={{ fontSize: 16, fontWeight: 800, color: T.text, marginBottom: 6, lineHeight: 1.3 }}
            >
              {title}
            </h3>
            <p
              id={descId}
              style={{ fontSize: 13, color: T.textSub, lineHeight: 1.5 }}
            >
              {message}
            </p>
            {detail && (
              <p style={{ fontSize: 12, color: T.textMuted, marginTop: 8, lineHeight: 1.45 }}>
                {detail}
              </p>
            )}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel?.()}
            style={{
              padding: "9px 16px",
              borderRadius: T.radiusSm,
              border: `1px solid ${T.border}`,
              background: T.bgElevated,
              color: T.text,
              fontSize: 12,
              fontWeight: 600,
              cursor: busy ? "not-allowed" : "pointer",
              opacity: busy ? 0.6 : 1,
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            data-testid="confirm-modal-submit"
            onClick={() => onConfirm?.()}
            style={{
              padding: "9px 18px",
              borderRadius: T.radiusSm,
              border: `1px solid ${accentColor}`,
              background: accentColor,
              color: tone === "warning" ? (T.onAccent || "var(--v-on-accent)") : (T.isDark ? T.text : T.bgCard),
              fontSize: 12,
              fontWeight: 700,
              cursor: busy ? "not-allowed" : "pointer",
              opacity: busy ? 0.7 : 1,
            }}
          >
            {busy ? "A processar…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
