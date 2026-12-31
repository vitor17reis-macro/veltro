import React from "react";
import { withAlpha } from "../../theme";
import { Card, KpiCard, Badge, ProgressBar } from "../../components/ui";
import { ff2 as ff } from "../../engine";

function MovimentosKpiBar({
  T,
  subTab,
  monthStats,
  isAmortizedMode,
  stressTest,
  activeYm,
  dbState,
  getAmortizedSliceForYm,
  setSubTab,
  cfg,
  selectedYm,
  totalAccountsBalance,
}) {
  return (
    <>
      {(subTab === "transacoes" || subTab === "analise") && (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: T.sp(14), marginBottom: T.sp(14) }}>
        <KpiCard
          label="Património Contas SQLite"
          value={<span className="money-blur">{ff(totalAccountsBalance)}</span>}
          sub={`${dbState.accounts?.length || 0} contas · ${dbState.goals?.length || 0} metas`}
          color={T.text}
        />
        <KpiCard
          label="Receitas no Período"
          value={<span className="money-blur">{ff(monthStats.inc)}</span>}
          sub={
            selectedYm === "all" ? "Total histórico"
            : selectedYm === "last3" ? "Últimos 3 meses"
            : selectedYm === "last6" ? "Últimos 6 meses"
            : selectedYm.startsWith("year:") ? `Ano ${selectedYm.slice(5)}`
            : `Mês ${selectedYm}`
          }
          color={T.green}
        />
        <KpiCard
          label={isAmortizedMode ? "Despesas (Amortizadas)" : "Despesas (Brutas)"}
          value={<span className="money-blur">{ff(monthStats.exp)}</span>}
          sub={isAmortizedMode ? <span>Bruto: <span className="money-blur">{ff(monthStats.expRaw)}</span></span> : <span>Amortizado: <span className="money-blur">{ff(monthStats.expAmort)}</span></span>}
          color={T.rose}
        />
        <KpiCard
          label="Poupança + Investido"
          value={<span className="money-blur">{ff(monthStats.sav + monthStats.inv)}</span>}
          sub={<span>Poup: <span className="money-blur">{ff(monthStats.sav)}</span> · Inv: <span className="money-blur">{ff(monthStats.inv)}</span></span>}
          color={T.violet}
        />
        <KpiCard
          label="Fluxo Livre"
          value={<span className="money-blur">{ff(monthStats.net)}</span>}
          sub="Receitas − Despesas − Aportes"
          color={monthStats.net >= 0 ? T.cyan : T.rose}
        />
      </div>
      )}

      {/* ── ALERTA DE RITMO DE GASTOS & SUBSCRIÇÕES (CONTEXTUAL) ────────────── */}
      {(subTab === "transacoes" || subTab === "orcamentos") && (() => {
        const hoje = new Date();
        const diaDoMes = hoje.getDate();
        const totalDiasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
        const diasRestantes = Math.max(1, totalDiasNoMes - diaDoMes + 1);

        // Subscrições identificadas no SQLite
        const subscricoesRecorrentes = (dbState.transactions || []).filter(t => t.type === "expense" && (t.is_recurring || (t.description || "").toLowerCase().match(/(spotify|netflix|gym|ginásio|icloud|youtube|prime|disney|vodafone|nos|meo)/i)));
        const totalSubs = Array.from(new Set(subscricoesRecorrentes.map(s => (s.description || "").trim().toLowerCase()))).map(desc => {
          return subscricoesRecorrentes.find(s => (s.description || "").trim().toLowerCase() === desc);
        });
        const custoSubsMes = totalSubs.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        const custoSubsAnual = custoSubsMes * 12;
        const impactoFIRE = custoSubsMes * 300; // Regra dos 25x

        const curYmKey = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
        const isCurrentMonthSelected = selectedYm === curYmKey;
        const expMes = isCurrentMonthSelected
          ? monthStats.exp
          : (dbState.transactions || [])
              .reduce((s, t) => {
                if (t.type !== "expense") return s;
                if (isAmortizedMode && t.is_amortized) {
                  return s + getAmortizedSliceForYm(t, curYmKey);
                }
                return (t.date || "").startsWith(curYmKey) ? s + (Number(t.amount) || 0) : s;
              }, 0);
        const tetoMensalPlano = Number(cfg?.desp ?? 500);
        const ritmoDiarioRestante = Math.max(0, (tetoMensalPlano - expMes) / diasRestantes);

        return (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: 14, marginBottom: T.sp(20) }}>
            <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 12, padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", color: T.cyan, letterSpacing: "0.08em" }}>
                  ⏱ Ritmo de Gastos Diário ({curYmKey})
                </div>
                <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
                  Passaram <strong>{diaDoMes} de {totalDiasNoMes} dias</strong>. Orçamento discricionário restante disponível:
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="v-num" style={{ fontSize: 18, fontWeight: 800, color: ritmoDiarioRestante > 10 ? T.green : T.amber }}>
                  <span className="money-blur">{ff(ritmoDiarioRestante)}</span><span style={{ fontSize: 11, fontWeight: 500, color: T.textSub }}>/dia</span>
                </div>
                <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>para manter o plano no verde</div>
              </div>
            </div>

            <div style={{ background: `${withAlpha(T.rose, 4)}`, border: `1px solid ${withAlpha(T.rose, 19)}`, borderRadius: 12, padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", color: T.rose, letterSpacing: "0.08em" }}>
                  🔎 Subscrições & Custos Fixos Detetados ({totalSubs.length})
                </div>
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 4 }}>
                  Custo anual: <strong className="money-blur">{ff(custoSubsAnual)}/ano</strong> · Impacto FIRE: <strong style={{ color: T.rose }} className="money-blur">-{ff(impactoFIRE)}</strong>
                </div>
              </div>
              <div className="v-num" style={{ fontSize: 18, fontWeight: 800, color: T.rose }}>
                <span className="money-blur">{ff(custoSubsMes)}</span><span style={{ fontSize: 11, fontWeight: 500, color: T.textSub }}>/mês</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 1: TRANSAÇÕES & REGISTO (COM AMORTIZAÇÃO, CUSTO OPORTUNIDADE, EDIÇÃO)
         ══════════════════════════════════════════════════════════════════════ */}
    </>
  );
}

export default React.memo(MovimentosKpiBar);
