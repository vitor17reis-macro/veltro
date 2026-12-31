import React from "react";
import { withAlpha } from "../../theme";
function MovimentosDbErrorBanner({ T, dbError, onRetry, onOpenSecurity }) {
  if (!dbError) return null;

  const accent = dbError.locked ? T.amber : (T.rose || T.red);
  return (
    <div
      role="alert"
      aria-live="assertive"
      tabIndex={-1}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 14,
        flexWrap: "wrap",
        padding: "14px 18px",
        marginBottom: T.sp(18),
        borderRadius: 12,
        border: `1px solid ${accent}`,
        background: `${withAlpha(accent, 8)}`,
        outline: "none",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 220, flex: 1 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: accent, letterSpacing: "0.04em", textTransform: "uppercase" }}>
          {dbError.locked ? "🔒 Base de Dados Bloqueada" : "⚠ Erro ao Aceder à Base de Dados SQLite"}
        </div>
        <div style={{ fontSize: 12, color: T.text, lineHeight: 1.45 }}>
          {dbError.message}
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={onRetry}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 700,
            border: `1px solid ${accent}`,
            background: `${withAlpha(accent, 13)}`,
            color: accent,
          }}
        >
          Tentar novamente
        </button>
        <button
          type="button"
          onClick={onOpenSecurity}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 700,
            border: `1px solid ${T.border}`,
            background: T.bgCard,
            color: T.text,
          }}
        >
          Configurações → Segurança
        </button>
      </div>
    </div>
  );
}

export default React.memo(MovimentosDbErrorBanner);
