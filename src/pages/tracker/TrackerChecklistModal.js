import React from "react";
import { withAlpha } from "../../theme";
import { ff, mLabel } from "../../engine";
import useModalA11y from "../../hooks/useModalA11y";

function TrackerChecklistModal({
  T,
  viewM,
  dialogProps,
  pendingSync,
  isConfirmed,
  rv,
  onClose,
  onSync,
  onOpenPortfolio,
  onToggleConfirm,
}) {
  const { dialogProps: localDialogProps } = useModalA11y(!dialogProps, onClose);
  const modalDialogProps = dialogProps || localDialogProps;
  return (
    <div className="veltro-modal-backdrop" style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000 }} onClick={onClose}>
      <div {...modalDialogProps} aria-label={`Checklist de Fim de Mês (${mLabel(viewM)})`} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 18, padding: 24, width: "min(480px, 92vw)", outline: "none" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div>
            <div className="v-num" style={{ fontSize: 16, fontWeight: 800, color: T.text }}>Checklist de Fim de Mês ({mLabel(viewM)})</div>
            <div style={{ fontSize: 11, color: T.textMuted }}>Fluxo recomendado em 3 passos</div>
          </div>
          <button type="button" aria-label="Fechar checklist" onClick={onClose} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, width: 30, height: 30, cursor: "pointer" }}>✕</button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ padding: 12, borderRadius: 10, background: T.bgElevated, border: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.text }}>1. Sincronizar Movimentos SQLite</div>
              <div style={{ fontSize: 11, color: T.textMuted }}>{pendingSync ? `${pendingSync.txCount} movimento(s) por sincronizar` : "Sincronizado ou pronto a puxar"}</div>
            </div>
            <button type="button" aria-label="Sincronizar movimentos SQLite deste mês" disabled={isConfirmed} onClick={onSync} style={{ background: T.cyan, color: T.isDark ? T.bg : T.bgCard, border: "none", borderRadius: 8, padding: "6px 12px", fontSize: 11, fontWeight: 800, cursor: isConfirmed ? "not-allowed" : "pointer", opacity: isConfirmed ? 0.5 : 1 }}>
              ⚡ Sincronizar
            </button>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: T.bgElevated, border: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.text }}>2. Confirmar aportes no Portfólio</div>
              <div style={{ fontSize: 11, color: T.textMuted }}>ETFs: <span className="money-blur">{ff(rv.sp || 0)}</span> · Cripto: <span className="money-blur">{ff(rv.crypto || 0)}</span></div>
            </div>
            <button type="button" aria-label="Abrir Portfólio para confirmar aportes" onClick={onOpenPortfolio} style={{ background: T.bgElevated, color: T.cyan, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 12px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}>
              Abrir Portfólio →
            </button>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: T.bgElevated, border: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.text }}>3. Bloquear mês (LOCKED)</div>
              <div style={{ fontSize: 11, color: T.textMuted }}>{isConfirmed ? "Este mês já está fechado e protegido" : "Protege os valores reais contra alterações"}</div>
            </div>
            <button type="button" aria-label={isConfirmed ? "Reabrir auditoria do mês" : "Fechar e bloquear auditoria do mês"} onClick={onToggleConfirm} style={{ background: isConfirmed ? `${withAlpha(T.green, 13)}` : T.green, color: isConfirmed ? T.green : (T.isDark ? T.bg : T.bgCard), border: "none", borderRadius: 8, padding: "6px 12px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}>
              {isConfirmed ? "Reabrir" : "🔒 Fechar Mês"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default React.memo(TrackerChecklistModal);
