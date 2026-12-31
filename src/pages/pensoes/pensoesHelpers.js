export const safeNum = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);
import { withAlpha } from "../../theme";
export const clamp = (v, min, max) => Math.max(min, Math.min(max, safeNum(v, min)));

export const IRS_HOLDING_OPTS = [
  { id: "lt2",   label: "≤ 2 anos",   taxa: 0.28,  desc: "Taxa liberatória padrão (28%)" },
  { id: "2a5",   label: "> 2–5 anos", taxa: 0.252, desc: "Exclusão 10% · Lei 31/2024 (25,2%)" },
  { id: "5a8",   label: "5–8 anos",   taxa: 0.224, desc: "Exclusão 20% · Lei 31/2024 (22,4%)" },
  { id: "gt8",   label: "≥ 8 anos",   taxa: 0.196, desc: "Exclusão 30% · Lei 31/2024 (19,6%)" },
];

export const FUTURE_SCENARIOS = [
  { id: "conservador", label: "Conservador", deltaRet: -1.5, deltaCresc: -0.5, desc: "Retorno real -1,5 p.p. e crescimento salarial mais prudente." },
  { id: "base",        label: "Base (Plano)", deltaRet: 0,    deltaCresc: 0,    desc: "Segue exatamente os pressupostos ativos em O Meu Plano." },
  { id: "otimista",    label: "Otimista",     deltaRet: 1.5,  deltaCresc: 0.5,  desc: "Retorno real +1,5 p.p. e progressão salarial mais favorável." },
];

export const SWR_STRATEGIES = [
  { id: "bengen", label: "Regra Fixa (4%)", desc: "Retirada constante ajustada à inflação." },
  { id: "guyton", label: "Guyton-Klinger",  desc: "Guardrails dinâmicos ±10% em mercados extremos." },
  { id: "vpw",    label: "VPW Dinâmico",    desc: "Percentagem variável que acompanha horizonte e saldo." },
];

export function calcAutoFireAge({
  idadeAtual,
  capitalAtual,
  aporteMensal,
  retornoRealAnual,
  crescSalRealAnual,
  despesaMensalAlvo,
  baseDespesa,
  baseIdadeFire,
  isBaseScenario,
}) {
  const alvo = Math.max(50000, safeNum(despesaMensalAlvo, 1200) * 12 * 25);
  if (
    isBaseScenario &&
    Math.abs(safeNum(despesaMensalAlvo, 0) - safeNum(baseDespesa, 0)) < 25 &&
    Number.isFinite(baseIdadeFire) &&
    baseIdadeFire <= 75
  ) {
    return {
      idadeFire: clamp(Math.round(baseIdadeFire), idadeAtual + 1, 75),
      capitalAlvo: alvo,
      atingido: true,
      capitalProjetado: alvo,
    };
  }
  let cap = Math.max(0, safeNum(capitalAtual, 0));
  let aporte = Math.max(0, safeNum(aporteMensal, 0));
  const rMes = Math.pow(1 + Math.max(0.005, safeNum(retornoRealAnual, 0.045)), 1 / 12) - 1;
  const gMes = Math.pow(1 + Math.max(0, safeNum(crescSalRealAnual, 0.015)), 1 / 12) - 1;
  const maxMeses = Math.max(12, (75 - idadeAtual) * 12);
  let meses = 0;
  while (cap < alvo && meses < maxMeses) {
    cap = cap * (1 + rMes) + aporte;
    aporte = aporte * (1 + gMes);
    meses += 1;
  }
  const atingido = cap >= alvo;
  return {
    idadeFire: clamp(Math.round(idadeAtual + meses / 12), idadeAtual + 1, 75),
    capitalAlvo: alvo,
    atingido,
    capitalProjetado: Math.round(cap),
  };
}

export function PillGroup({ options, active, onChange, T }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {options.map((opt) => {
        const on = active === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.desc}
            onClick={() => onChange(opt.id)}
            style={{
              padding: "6px 11px",
              borderRadius: T.radiusSm || 8,
              border: `1px solid ${on ? T.accent : T.border}`,
              background: on ? `${withAlpha(T.accent, 10)}` : T.bgInput,
              color: on ? T.accent : T.textSub,
              fontSize: 11,
              fontWeight: on ? 800 : 600,
              cursor: "pointer",
              transition: "all 0.14s ease",
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function SectionTitle({ title, subtitle, action, T }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
      <div>
        <div className="sec-title" style={{ marginBottom: subtitle ? 4 : 0 }}>{title}</div>
        {subtitle && <div style={{ fontSize: 11, color: T.textSub, lineHeight: 1.5 }}>{subtitle}</div>}
      </div>
      {action}
    </div>
  );
}
