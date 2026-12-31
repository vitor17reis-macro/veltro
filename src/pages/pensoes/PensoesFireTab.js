import { withAlpha } from "../../theme";
import {
  Card, Slider, InfoTip, Badge,
} from "../../components/ui";
import VeltroCheckbox from "../../components/VeltroCheckbox";
import VeltroChartTooltip from "../../components/VeltroChartTooltip";
import { ff, fmt } from "../../engine";
import {
  ResponsiveContainer, ComposedChart, Bar, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from "recharts";
import {
  getXAxisProps, getYAxisProps, getChartGridProps, getCursorProps,
} from "../../components/charts/chartTheme";
import { safeNum, clamp, PillGroup, SectionTitle } from "./pensoesHelpers";

export default function PensoesFireTab({
  T,
  cfg,
  activePlan,
  ssot,
  baseValores,
  patrimonioInvestidoAtual,
  fireTargetSemCasa,
  fireTargetComCasa,
  progressoFirePct,
  coastFire,
  crossover,
  inflationAdjusted,
  inflacaoAnual,
  mcVol,
  setMcVol,
  mcComInflacao,
  setMcComInflacao,
  mcModoRetorno,
  setMcModoRetorno,
  mcResultado,
  mcRunning,
  mcVerdict,
  probMC,
  mcLastRun,
  solverRes,
  runMonteCarlo,
  unifiedSequenceRisk,
}) {
  return (
    <div key="tab-fire" className="veltro-tab-panel" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <Card style={{ padding: 20 }}>
          <SectionTitle
            title="Rota para Independência Financeira"
            subtitle="Ligado ao teu Plano, carteira real e metas de despesa FIRE."
            T={T}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 6 }}>
                <span style={{ color: T.textSub }}>FIRE s/ Casa ({ff(safeNum(cfg?.fire_desp, 1500))}/mês · 25x)</span>
                <strong className="v-num money-blur" style={{ color: T.cyan }}>{ff(fireTargetSemCasa)}</strong>
              </div>
              <div style={{ height: 8, borderRadius: 999, background: T.bgInput, overflow: "hidden" }}>
                <div style={{ width: `${progressoFirePct}%`, height: "100%", background: T.cyan, borderRadius: 999 }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: T.textMuted, marginTop: 4 }}>
                <span className="money-blur">Atual: {ff(patrimonioInvestidoAtual)}</span>
                <span>Previsão: {activePlan?.ms?.fnc?.date || "—"} {activePlan?.ms?.fnc?.age ? `(${activePlan.ms.fnc.age}a)` : ""}</span>
              </div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 6 }}>
                <span style={{ color: T.textSub }}>FIRE c/ Casa paga ({ff(safeNum(cfg?.fire_desp2, 1200))}/mês · 25x)</span>
                <strong className="v-num money-blur" style={{ color: T.green }}>{ff(fireTargetComCasa)}</strong>
              </div>
              <div style={{ height: 8, borderRadius: 999, background: T.bgInput, overflow: "hidden" }}>
                <div style={{ width: `${clamp((patrimonioInvestidoAtual / fireTargetComCasa) * 100, 0, 100)}%`, height: "100%", background: T.green, borderRadius: 999 }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: T.textMuted, marginTop: 4 }}>
                <span>{clamp((patrimonioInvestidoAtual / fireTargetComCasa) * 100, 0, 100).toFixed(1)}% concluído</span>
                <span>Previsão: {activePlan?.ms?.fc?.date || "—"} {activePlan?.ms?.fc?.age ? `(${activePlan.ms.fc.age}a)` : ""}</span>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, paddingTop: 6, borderTop: `1px solid ${T.border}` }}>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
                  Piloto Automático (Coast FIRE)
                  <InfoTip text="Capital necessário hoje para que, mesmo sem poupares mais nada, os juros compostos atinjam o teu objetivo FIRE até à idade de reforma." />
                </div>
                <div className="v-num money-blur" style={{ fontSize: 15, fontWeight: 800, color: coastFire?.jaAtingiu ? T.green : T.text, marginTop: 2 }}>
                  {coastFire ? ff(safeNum(coastFire.coastAtual, 0)) : "—"}
                </div>
                <div style={{ fontSize: 10, color: T.textSub }}>
                  {coastFire?.jaAtingiu ? "✓ Já atingido" : coastFire ? `Faltam ${ff(safeNum(coastFire.faltaEmEuros, 0))}` : ""}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
                  Ponto de Viragem
                  <InfoTip text="Data em que o rendimento passivo mensal da tua carteira ultrapassa as tuas despesas mensais." />
                </div>
                <div className="v-num" style={{ fontSize: 15, fontWeight: 800, color: T.violet, marginTop: 2 }}>
                  {crossover?.crossoverDate || "—"}
                </div>
                <div style={{ fontSize: 10, color: T.textSub }}>
                  {crossover?.crossoverAge ? `Aos ${crossover.crossoverAge} anos` : "Rendimentos > despesas"}
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card style={{ padding: 20 }}>
          <SectionTitle
            title="Simulação Monte Carlo (Stress de Mercado)"
            subtitle="Testa milhares de sequências aleatórias de retornos a partir do teu saldo real até ao horizonte do plano."
            action={
              <button
                type="button"
                disabled={mcRunning}
                onClick={() => runMonteCarlo(10000, { isManual: true })}
                style={{
                  padding: "8px 14px",
                  borderRadius: T.radiusSm || 8,
                  background: T.accent,
                  color: T.onAccent || "var(--v-on-accent)",
                  border: "none",
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: mcRunning ? "wait" : "pointer",
                  opacity: mcRunning ? 0.65 : 1,
                }}
              >
                {mcRunning ? "A simular..." : "Simular 10.000 Cenários"}
              </button>
            }
            T={T}
          />

          <Slider
            label="Volatilidade Anual Estimada (S&P 500 ≈ 15%)"
            value={mcVol}
            min={8}
            max={25}
            step={1}
            fmtFn={(v) => `${v}%`}
            onChange={(v) => setMcVol(v)}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
            <VeltroCheckbox
              checked={mcComInflacao}
              onChange={setMcComInflacao}
              label={`Inflação no alvo (${(safeNum(inflationAdjusted?.projectionRate, inflacaoAnual / 100) * 100).toFixed(1)}%/ano)`}
            />
            <PillGroup
              options={[
                { id: "aritmetico", label: "Retorno Aritmético", desc: "Aplica drag de volatilidade (-½σ²) à mediana" },
                { id: "cagr", label: "Mediana = CAGR", desc: "Centra a mediana exatamente no retorno composto do plano" },
              ]}
              active={mcModoRetorno}
              onChange={setMcModoRetorno}
              T={T}
            />
          </div>

          {mcResultado ? (
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ padding: "12px 14px", borderRadius: 10, background: `${withAlpha(mcVerdict.color, 8)}`, border: `1px solid ${withAlpha(mcVerdict.color, 25)}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13, color: mcVerdict.color }}>{mcVerdict.label} · {probMC.toFixed(1)}%</strong>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Badge color={mcVerdict.color}>{mcResultado.nSims?.toLocaleString("pt-PT")} cenários</Badge>
                    {mcLastRun && <span style={{ fontSize: 10, color: T.textMuted }}>{mcLastRun}</span>}
                  </div>
                </div>
                <div style={{ fontSize: 11, color: T.textSub, marginTop: 4, lineHeight: 1.5 }}>{mcVerdict.desc}</div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                {(() => {
                  const mcSrc = baseValores === "real" && mcResultado.patrimonioFinalReal
                    ? mcResultado.patrimonioFinalReal
                    : mcResultado.patrimonioFinal;
                  return [
                    { lbl: "P10 (Pessimista)", val: mcSrc?.p10, dt: mcResultado.p90?.date, age: mcResultado.p90?.age, c: T.rose },
                    { lbl: "P50 (Mediana)",    val: mcSrc?.p50, dt: mcResultado.p50?.date, age: mcResultado.p50?.age, c: T.cyan },
                    { lbl: "P90 (Otimista)",   val: mcSrc?.p90, dt: mcResultado.p10?.date, age: mcResultado.p10?.age, c: T.green },
                  ];
                })().map((p) => (
                  <div key={p.lbl} style={{ padding: "10px 12px", borderRadius: 10, background: T.bgInput, border: `1px solid ${T.border}` }}>
                    <div style={{ fontSize: 10, color: T.textMuted }}>{p.lbl}</div>
                    <div className="v-num money-blur" style={{ fontSize: 14, fontWeight: 800, color: p.c, marginTop: 2 }}>
                      {fmt(safeNum(p.val, 0))}
                    </div>
                    <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>
                      {p.dt ? `FIRE: ${p.dt}${p.age ? ` (${p.age}a)` : ""}` : "Sem FIRE no horizonte"}
                    </div>
                  </div>
                ))}
              </div>

              {solverRes && Number.isFinite(solverRes.fator) && solverRes.fator > 1.01 && (
                <div style={{ fontSize: 11, color: T.textSub, padding: "9px 12px", borderRadius: 8, background: T.bgInput, border: `1px solid ${T.border}`, lineHeight: 1.5 }}>
                  {solverRes.saturado === "max"
                    ? <>Mesmo triplicando os aportes com volatilidade de <strong style={{ color: T.text }}>{mcVol}%</strong>, atingir 90% exige também mais horizonte ou reduzir a despesa alvo FIRE.</>
                    : <>Para subir a probabilidade de sucesso para <strong style={{ color: T.text }}>90%</strong> com volatilidade de <strong style={{ color: T.text }}>{mcVol}%</strong>, o plano precisaria de aumentar os aportes em cerca de <strong style={{ color: T.amber }}>+{Math.round((solverRes.fator - 1) * 100)}%</strong>.</>}
                </div>
              )}
            </div>
          ) : (
            <div style={{ fontSize: 11, color: T.textMuted, padding: "12px 0" }}>
              A calcular simulação Monte Carlo...
            </div>
          )}
        </Card>
      </div>

      {mcResultado?.patrimonioFinal && (() => {
        const isReal = baseValores === "real";
        const mcDist = isReal && mcResultado.patrimonioFinalReal ? mcResultado.patrimonioFinalReal : mcResultado.patrimonioFinal;
        const alvoChart = isReal ? safeNum(mcResultado.alvoFinalReal, ssot.alvoFireReal) : safeNum(mcResultado.alvoFinal, ssot.alvoFireNominalHorizonte);
        return (
          <Card style={{ padding: 20 }}>
            <SectionTitle
              title={`Distribuição de Cenários Monte Carlo vs. Alvo FIRE (${ssot.horizonteAno} · ${ssot.horizonteIdade}a)`}
              subtitle={`Património projetado em ${mcResultado.nSims?.toLocaleString("pt-PT")} simulações com volatilidade anual de ${mcVol}% · ${isReal ? "Preços de Hoje (Real)" : `Valores Nominais (${ssot.horizonteAno})`}.`}
              T={T}
            />
            <div className="money-blur" style={{ width: "100%", height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={[
                    { nome: "P10 (Pessimista)", valor: Math.round(safeNum(mcDist.p10, 0)), cor: T.rose },
                    { nome: "Alvo FIRE",        valor: Math.round(alvoChart), cor: T.amber },
                    { nome: "P50 (Mediana)",    valor: Math.round(safeNum(mcDist.p50, 0)), cor: T.cyan },
                    { nome: "P90 (Otimista)",   valor: Math.round(safeNum(mcDist.p90, 0)), cor: T.green },
                  ]}
                  margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid {...getChartGridProps(T)} />
                  <XAxis dataKey="nome" {...getXAxisProps(T)} />
                  <YAxis {...getYAxisProps(T, (v) => fmt(v))} />
                  <Tooltip content={<VeltroChartTooltip />} cursor={getCursorProps(T)} />
                  <ReferenceLine y={alvoChart} stroke={T.amber} strokeDasharray="5 5" />
                  <Bar dataKey="valor" name={isReal ? "Património (Real)" : "Património (Nominal)"} radius={[6, 6, 0, 0]} maxBarSize={64}>
                    {[T.rose, T.amber, T.cyan, T.green].map((c, idx) => (
                      <Cell key={idx} fill={c} />
                    ))}
                  </Bar>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>
        );
      })()}

      {(unifiedSequenceRisk || ssot) && (() => {
        const isReal = baseValores === "real";
        const seqNo = isReal ? safeNum(unifiedSequenceRisk?.spNoShockReal, safeNum(unifiedSequenceRisk?.spNoShock, 0)) : safeNum(unifiedSequenceRisk?.spNoShock, 0);
        const seqEarly = isReal ? safeNum(unifiedSequenceRisk?.spEarlyShockReal, safeNum(unifiedSequenceRisk?.spEarlyShock, 0)) : safeNum(unifiedSequenceRisk?.spEarlyShock, 0);
        const seqLate = isReal ? safeNum(unifiedSequenceRisk?.spLateShockReal, safeNum(unifiedSequenceRisk?.spLateShock, 0)) : safeNum(unifiedSequenceRisk?.spLateShock, 0);
        const earlyPct = safeNum(unifiedSequenceRisk?.earlyShockPct, 0) * 100;
        const latePct = safeNum(unifiedSequenceRisk?.lateShockPct, 0) * 100;

        const nominalFim = safeNum(ssot.spPlanoHorizonteNominal, safeNum(ssot.richPlanoHorizonteNominal, 0));
        const realFim = safeNum(ssot.spPlanoHorizonteReal, safeNum(ssot.richPlanoHorizonteReal, 0));
        const infPct = ssot.inflacaoAnual * 100;
        const fireNominalFim = safeNum(ssot.alvoFireNominalHorizonte, 0);
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
            {unifiedSequenceRisk && (
              <Card style={{ padding: 18 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.amber, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
                  Risco de Crash no Fim da Acumulação (-30% em 3 anos · {ssot.horizonteAno})
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 10 }}>
                  <div style={{ padding: "8px 10px", borderRadius: 8, background: T.bgInput, border: `1px solid ${T.border}` }}>
                    <div style={{ fontSize: 10, color: T.textMuted }}>Sem crash ({isReal ? "Real" : "Nominal"})</div>
                    <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.text, marginTop: 2 }}>{fmt(seqNo)}</div>
                  </div>
                  <div style={{ padding: "8px 10px", borderRadius: 8, background: T.bgInput, border: `1px solid ${T.border}` }}>
                    <div style={{ fontSize: 10, color: T.textMuted }}>Crash no início</div>
                    <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.amber, marginTop: 2 }}>{fmt(seqEarly)}</div>
                    <div style={{ fontSize: 10, color: T.amber }}>{earlyPct.toFixed(0)}%</div>
                  </div>
                  <div style={{ padding: "8px 10px", borderRadius: 8, background: T.bgInput, border: `1px solid ${T.border}` }}>
                    <div style={{ fontSize: 10, color: T.textMuted }}>Crash no fim</div>
                    <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.rose, marginTop: 2 }}>{fmt(seqLate)}</div>
                    <div style={{ fontSize: 10, color: T.rose }}>{latePct.toFixed(0)}%</div>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: T.textSub, lineHeight: 1.55 }}>
                  Calculado sobre os mesmos aportes de O Meu Plano até {ssot.horizonteAno} ({ssot.horizonteIdade}a). Manter 18–24 meses de despesas no Fundo de Maneio evita vender ativos em baixa.
                </div>
              </Card>
            )}
            <Card style={{ padding: 18 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
                Poder de Compra Real ({ssot.horizonteAno} · Inflação ≈ {infPct.toFixed(1)}%/ano)
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                <div style={{ padding: "8px 10px", borderRadius: 8, background: T.bgInput, border: `1px solid ${T.border}` }}>
                  <div style={{ fontSize: 10, color: T.textMuted }}>Carteira Nominal ({ssot.horizonteAno})</div>
                  <div className="v-num money-blur" style={{ fontSize: 14, fontWeight: 800, color: T.text, marginTop: 2 }}>{fmt(nominalFim)}</div>
                </div>
                <div style={{ padding: "8px 10px", borderRadius: 8, background: T.bgInput, border: `1px solid ${T.border}` }}>
                  <div style={{ fontSize: 10, color: T.textMuted }}>Equivalente a Preços de Hoje</div>
                  <div className="v-num money-blur" style={{ fontSize: 14, fontWeight: 800, color: T.cyan, marginTop: 2 }}>{fmt(realFim)}</div>
                </div>
              </div>
              <div style={{ fontSize: 11, color: T.textSub, lineHeight: 1.55 }}>
                Com inflação média de <strong style={{ color: T.text }}>{infPct.toFixed(1)}%/ano</strong>, os <span className="money-blur">{fmt(nominalFim)}</span> em {ssot.horizonteAno} compram o equivalente a <strong className="money-blur" style={{ color: T.cyan }}>{fmt(realFim)}</strong> hoje{fireNominalFim > 0 ? (<> (e o teu alvo FIRE equivale a <span className="money-blur">{fmt(fireNominalFim)}</span> nominais nessa data)</>) : ""}.
              </div>
            </Card>
          </div>
        );
      })()}
    </div>
  );
}
