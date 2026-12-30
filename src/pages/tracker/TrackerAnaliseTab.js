import React from "react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell, ReferenceLine } from "recharts";
import { ff, ff2, pp, mLabel } from "../../engine";
import { Card } from "../../components/ui";
import VeltroChartTooltip from "../../components/VeltroChartTooltip";
import { DESP_CATS } from "./TrackerComponents";

export default function TrackerAnaliseTab({
  T,
  viewM,
  realKeys,
  realData,
  audit,
  getP,
  waterfallSteps,
  thisMonthDespesas,
  savingsEff,
}) {
  const histMonths = realKeys.filter(k => {
    const r = realData?.[k];
    return r && Number(r.sal_real || 0) > 0;
  });
  const calcSr = (r) => {
    const s = Number(r?.sal_real || 0);
    if (s <= 0) return 0;
    const d = DESP_CATS.reduce((a, c) => a + Number(r?.[c.k] || 0), 0) || Number(r?.desp_real || 0);
    return ((s - d) / s) * 100;
  };
  const avgSrHist = histMonths.length > 0
    ? histMonths.reduce((acc, k) => acc + calcSr(realData[k]), 0) / histMonths.length
    : null;
  const prevMData = realData?.[viewM - 1];
  const prevSr = prevMData && Number(prevMData.sal_real || 0) > 0 ? calcSr(prevMData) : null;
  const curNetSr = audit.sal > 0 ? ((audit.sal - audit.despFinal) / audit.sal) * 100 : 0;
  const deltaVsAvg = avgSrHist != null ? curNetSr - avgSrHist : null;
  const budgetPct = getP("desp") > 0 ? (audit.despFinal / getP("desp")) * 100 : 0;
  const signedFlowData = waterfallSteps.map((s) => ({
    ...s,
    signedVal: Number(s.rawValue || 0),
  }));
  const topDespesas = [...thisMonthDespesas].sort((a, b) => b.thisVal - a.thisVal).slice(0, 6);
  const totalDespMes = Math.max(1, audit.despFinal);

  return (
    <div key="tracker-analise" className="veltro-tab-panel" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Faixa de Eficiência: leitura imediata sem redundância */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
        <Card style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Taxa de Poupança Líquida</div>
          <div className="v-num" style={{ fontSize: 22, fontWeight: 800, color: curNetSr >= (avgSrHist ?? 20) ? T.green : T.amber, marginTop: 4 }}>
            {curNetSr.toFixed(1)}%
          </div>
          <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
            {deltaVsAvg != null
              ? `${deltaVsAvg >= 0 ? "+" : ""}${deltaVsAvg.toFixed(1)} p.p. vs. média (${avgSrHist.toFixed(1)}%)`
              : "Sem média histórica suficiente"}
            {prevSr != null ? ` · Mês ant.: ${prevSr.toFixed(1)}%` : ""}
          </div>
        </Card>

        <Card style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Fluxo Líquido (Salário − Despesas)</div>
          <div className="v-num money-blur" style={{ fontSize: 22, fontWeight: 800, color: (audit.sal - audit.despFinal) >= 0 ? T.cyan : T.rose, marginTop: 4 }}>
            {ff2(audit.sal - audit.despFinal)}
          </div>
          <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
            Investido: <span className="money-blur">{ff2(audit.inv)}</span> · Livre: <span className="money-blur" style={{ color: audit.livre >= 0 ? T.green : T.rose }}>{ff2(audit.livre)}</span>
          </div>
        </Card>

        <Card style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Execução do Orçamento</div>
          <div className="v-num" style={{ fontSize: 22, fontWeight: 800, color: budgetPct <= 100 ? T.green : T.rose, marginTop: 4 }}>
            {budgetPct.toFixed(0)}%
          </div>
          <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
            {budgetPct <= 100
              ? <>Abaixo do teto em <span className="money-blur" style={{ color: T.green }}>{ff2(getP("desp") - audit.despFinal)}</span></>
              : <>Acima do teto em <span className="money-blur" style={{ color: T.rose }}>{ff2(audit.despFinal - getP("desp"))}</span></>}
          </div>
        </Card>

        {savingsEff && (
          <Card style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Margem vs. Alvo do Plano</div>
            <div className="v-num money-blur" style={{ fontSize: 22, fontWeight: 800, color: savingsEff.margin >= 0 ? T.green : T.rose, marginTop: 4 }}>
              {savingsEff.margin >= 0 ? "+" : ""}{ff2(savingsEff.margin)}
            </div>
            <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
              Alvo do plano: <strong>{pp(savingsEff.neededRate)}</strong> de poupança
            </div>
          </Card>
        )}
      </div>

      {/* Gráfico de Fluxo com eixo assinado + Top Rubricas com barras proporcionais */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        <Card style={{ padding: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Fluxo de Caixa do Mês ({mLabel(viewM)})
              </div>
              <div style={{ fontSize: 11, color: T.textMuted }}>Barras com sinal real (valores negativos abaixo da linha €0)</div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={signedFlowData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={ff} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={60} />
              <ReferenceLine y={0} stroke={T.borderHover || T.border} strokeDasharray="3 3" />
              <Tooltip
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
                content={<VeltroChartTooltip valueFormatter={(v) => ff2(v)} />}
              />
              <Bar dataKey="signedVal" name="Montante" radius={[6, 6, 0, 0]} maxBarSize={56} isAnimationActive={false}>
                {signedFlowData.map((s, i) => <Cell key={i} fill={s.color} opacity={0.92} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Eficiência de Poupança & Impacto FIRE
            </div>
            <div style={{ fontSize: 11, color: T.textMuted }}>Peso de cada rubrica no orçamento e custo equivalente em dias FIRE</div>
          </div>
          {topDespesas.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {topDespesas.map((c, i) => {
                const pct = Math.min(100, (c.thisVal / totalDespMes) * 100);
                return (
                  <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
                      <span style={{ color: T.text, fontWeight: 600 }}>{c.l}</span>
                      <span className="v-num" style={{ fontWeight: 700, color: T.text }}>
                        <span className="money-blur">{ff2(c.thisVal)}</span>
                        <span style={{ color: T.textMuted, fontSize: 10, marginLeft: 6 }}>{pct.toFixed(0)}%</span>
                        <span style={{ color: T.amber, fontSize: 10, marginLeft: 6 }}>({c.fireDaysThisMonth}d FIRE)</span>
                      </span>
                    </div>
                    <div style={{ height: 5, borderRadius: 999, background: T.bgInput, overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 999, background: i === 0 ? T.rose : T.amber }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: T.textMuted, padding: "12px 0" }}>Sem despesas registadas neste mês.</div>
          )}
        </Card>
      </div>
    </div>
  );
}
