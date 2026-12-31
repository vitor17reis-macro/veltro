import React from "react";
import { useApp } from "../../context/AppContext";
import { ff, mLabel } from "../../engine";
import useModalA11y from "../../hooks/useModalA11y";

export const DESP_CATS = [
  { k: "d_renda", l: "Renda / Habitação", icon: "🏠" },
  { k: "d_alimentacao", l: "Alimentação", icon: "🛒" },
  { k: "d_transporte", l: "Transporte", icon: "🚗" },
  { k: "d_saude", l: "Saúde / Seguros", icon: "🩺" },
  { k: "d_lazer", l: "Lazer", icon: "🎉" },
  { k: "d_outros", l: "Outras Despesas (Ginásio, Café, etc.)", icon: "📦" },
];

export const INV_CATS_STATIC = [
  { k: "fm", l: "Fundo de Maneio" },
  { k: "sp", l: "S&P 500" },
  { k: "car", l: "Meta Veículo" },
  { k: "cas", l: "Meta Imóvel" },
  { k: "crypto", l: "Criptoativos" },
];

export const getInvCats = (T) => [
  { k: "fm", l: "Fundo de Maneio", p: "fm", c: T.cyan, icon: "🛡️" },
  { k: "sp", l: "S&P 500 (ETF)", p: "sp", c: "var(--v-purple)", icon: "📈" },
  { k: "crypto", l: "Criptoativos", p: "crypto", c: "var(--v-orange)", icon: "₿" },
  { k: "car", l: "Poupança Veículo", p: "car", c: T.amber, icon: "🚘" },
  { k: "cas", l: "Poupança Imóvel", p: "cas", c: T.green, icon: "🏡" },
];

export function CompactLedgerRow({ icon, label, value, planValue, onChange, disabled, color, isReadOnly, isOutflow = false, compact = false }) {
  const { T } = useApp();
  const numVal = Number(value || 0);
  const hasPlan = planValue !== undefined && planValue !== null && planValue > 0;
  const diff = hasPlan ? numVal - planValue : null;
  const pctOfPlan = hasPlan ? Math.min(140, (numVal / planValue) * 100) : null;
  const isGood = diff === null ? true : isOutflow ? diff <= 0 : diff >= 0;
  const diffCol = diff === 0 ? T.textMuted : isGood ? T.green : T.rose;

  return (
    <div style={{
      padding: compact ? "9px 11px" : "11px 14px",
      background: T.bgInput,
      border: `1px solid ${T.border}`,
      borderRadius: 10,
      display: "flex",
      flexDirection: "column",
      gap: 6,
      minWidth: 0,
      overflow: "hidden",
      transition: "border-color 0.15s",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: compact ? 8 : 12, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0, flex: 1, overflow: "hidden" }}>
          {icon && <span style={{ fontSize: 13 }}>{icon}</span>}
          <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {label}
            </span>
            {hasPlan && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
                <span style={{ fontSize: 10, color: T.textMuted }}>
                  Plano: <span className="money-blur" style={{ color: T.textSub, fontWeight: 600 }}>{ff(planValue)}</span>
                </span>
                {diff !== null && (
                  <span className="money-blur v-num" style={{ fontSize: 10, fontWeight: 800, color: diffCol }}>
                    (<span className="money-blur">{diff > 0 ? "+" : ""}{ff(diff)}</span>)
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <input
          className="ledger-num-input v-num money-blur"
          aria-label={label}
          type={disabled || isReadOnly ? "text" : "number"}
          step="0.01"
          inputMode="decimal"
          disabled={disabled || isReadOnly}
          value={
            disabled || isReadOnly
              ? (value !== "" && value != null && Number.isFinite(Number(value))
                  ? Number(value).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                  : "")
              : (value ?? "")
          }
          onChange={(e) => onChange && onChange(e.target.value)}
          placeholder="0.00"
          style={{
            width: compact ? 86 : 112,
            flexShrink: 0,
            background: disabled || isReadOnly ? "transparent" : (T.bgCardAlt || T.bgCard),
            border: disabled || isReadOnly ? "none" : `1px solid ${T.border}`,
            borderRadius: 7,
            padding: compact ? "5px 6px" : "6px 10px",
            color: disabled || isReadOnly ? T.textSub : color,
            fontSize: compact ? 13 : 14,
            fontWeight: 800,
            fontFamily: "var(--v-font-num)",
            textAlign: "right",
            outline: "none",
          }}
        />
      </div>

      {hasPlan && (
        <div style={{ height: 3, background: T.trackBg, borderRadius: 2, overflow: "hidden" }}>
          <div style={{
            height: "100%",
            width: `${Math.min(100, pctOfPlan)}%`,
            background: isGood ? color : T.rose,
            borderRadius: 2,
            transition: "width 0.25s ease",
          }} />
        </div>
      )}
    </div>
  );
}

export function ModalCompararMeses({ mesesA, mesesB, realData, T, onClose }) {
  const { dialogProps } = useModalA11y(true, onClose);
  const rvA = realData?.[mesesA] || {};
  const rvB = realData?.[mesesB] || {};

  const totalA = Number(rvA.sp || 0) + Number(rvA.fm || 0) + Number(rvA.car || 0) + Number(rvA.cas || 0) + Number(rvA.crypto || 0);
  const totalB = Number(rvB.sp || 0) + Number(rvB.fm || 0) + Number(rvB.car || 0) + Number(rvB.cas || 0) + Number(rvB.crypto || 0);

  const Linha = ({ label, a, b, isMoney = true }) => {
    const diff = (Number(b) || 0) - (Number(a) || 0);
    const diffColor = diff > 0 ? T.green : diff < 0 ? T.rose : T.textMuted;
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr 1fr", gap: 12, padding: "9px 0", borderBottom: `1px solid ${T.border}`, alignItems: "center" }}>
        <span style={{ fontSize: 11, color: T.textSub }}>{label}</span>
        <span className={`v-num${isMoney ? " money-blur" : ""}`} style={{ fontSize: 12, fontWeight: 700, color: T.text, textAlign: "right" }}>{isMoney ? ff(a || 0) : (a || 0)}</span>
        <span className={`v-num${isMoney ? " money-blur" : ""}`} style={{ fontSize: 12, fontWeight: 700, color: T.text, textAlign: "right" }}>{isMoney ? ff(b || 0) : (b || 0)}</span>
        <span className={`v-num${isMoney ? " money-blur" : ""}`} style={{ fontSize: 11, fontWeight: 700, color: diffColor, textAlign: "right" }}>{diff === 0 ? "—" : `${diff > 0 ? "+" : ""}${isMoney ? ff(diff) : diff}`}</span>
      </div>
    );
  };

  return (
    <div className="veltro-modal-backdrop" style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000 }} onClick={onClose}>
      <div {...dialogProps} aria-label="Comparar Meses Auditados" style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 18, padding: 28, width: "min(620px, 92vw)", maxHeight: "88vh", overflowY: "auto", outline: "none" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div className="v-num" style={{ fontSize: 18, fontWeight: 800, color: T.text }}>Comparar Meses Auditados</div>
          <button type="button" aria-label="Fechar comparação" onClick={onClose} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, width: 32, height: 32, cursor: "pointer" }}>✕</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr 1fr", gap: 12, marginBottom: 8, paddingBottom: 8, borderBottom: `2px solid ${T.border}` }}>
          <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Rubrica</span>
          <span className="v-num" style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textAlign: "right" }}>{mLabel(mesesA)}</span>
          <span className="v-num" style={{ fontSize: 11, fontWeight: 800, color: T.violet, textAlign: "right" }}>{mLabel(mesesB)}</span>
          <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", textAlign: "right" }}>Diferença</span>
        </div>

        <Linha label="Salário Real" a={rvA.sal_real} b={rvB.sal_real} />
        {DESP_CATS.map(c => <Linha key={c.k} label={c.l} a={rvA[c.k]} b={rvB[c.k]} />)}
        {INV_CATS_STATIC.map(c => <Linha key={c.k} label={c.l} a={rvA[c.k]} b={rvB[c.k]} />)}
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `2px solid ${T.border}` }}>
          <Linha label="Total Investido no Mês" a={totalA} b={totalB} />
        </div>
      </div>
    </div>
  );
}
