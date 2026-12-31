import React from "react";
import { withAlpha } from "../../theme";
import {
  Card, KpiCard, Slider, InfoTip,
} from "../../components/ui";
import VeltroChartTooltip from "../../components/VeltroChartTooltip";
import { ff, fmt } from "../../engine";
import {
  ResponsiveContainer, ComposedChart, Area, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from "recharts";
import {
  getXAxisProps, getYAxisProps, getChartGridProps, getCursorProps,
} from "../../components/charts/chartTheme";
import {
  safeNum, FUTURE_SCENARIOS, SWR_STRATEGIES, IRS_HOLDING_OPTS,
  PillGroup, SectionTitle,
} from "./pensoesHelpers";

function PensoesBridgeTab({
  T,
  fireBridge,
  bridgeIdadeFire,
  idadeReforma,
  bridgeDespesa,
  setBridgeDespesa,
  irsOpt,
  simSS,
  bridgeCapital,
  bridgeRetornoReal,
  cenarioFuturo,
  setCenarioFuturo,
  bridgeEstrategia,
  setBridgeEstrategia,
  bridgeIrsId,
  setBridgeIrsId,
}) {
  return (
    <div key="tab-bridge" className="veltro-tab-panel" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
        <KpiCard
          label="Duração da Ponte (Fase 1)"
          value={`${safeNum(fireBridge?.anosPonte, 0)} anos`}
          sub={`Dos ${bridgeIdadeFire} aos ${idadeReforma} anos`}
          color={T.cyan}
        />
        <KpiCard
          label="Retirada Bruta c/ IRS"
          value={`${ff(safeNum(fireBridge?.despesaAnualBrutaFase1, 0) / 12)}/mês`}
          sub={`Para ${ff(bridgeDespesa)}/mês líquidos (${(irsOpt.taxa * 100).toFixed(1)}% IRS)`}
          color={T.amber}
        />
        <KpiCard
          label="Alívio na Carteira c/ Pensão PT"
          value={fireBridge?.alivioSWR != null ? `-${safeNum(fireBridge.alivioSWR, 0).toFixed(2)} p.p.` : "—"}
          sub={`Pensão pública cobre ${ff(safeNum(simSS?.pensaoEfetivaLiquida12, 0))}/mês`}
          color={T.green}
        />
        <KpiCard
          label="Sustentabilidade até 92 anos"
          value={fireBridge?.sucessoAteAos90 ? "✓ Sustentável" : "⚠ Esgota antes"}
          sub={fireBridge?.sucessoAteAos90 ? `Saldo final: ${fmt(safeNum(fireBridge?.trajeto?.[fireBridge.trajeto.length - 1]?.saldoInicial, 0))}` : `Esgota aos ${fireBridge?.capitalEsgotadoIdade || "—"} anos`}
          color={fireBridge?.sucessoAteAos90 ? T.green : T.rose}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <Card style={{ padding: 20 }}>
          <SectionTitle
            title="Configurar Ponte FIRE"
            subtitle="A idade de início FIRE e o capital alvo são calculados automaticamente a partir de O Meu Plano."
            T={T}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{
              padding: "12px 14px", borderRadius: 10,
              background: `${withAlpha(T.cyan, 5)}`, border: `1px solid ${withAlpha(T.cyan, 21)}`,
              display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10,
            }}>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
                  Idade FIRE Automática
                  <InfoTip text="Calculada automaticamente com base no teu capital atual, poupança mensal, crescimento salarial, inflação e retorno real de O Meu Plano." />
                </div>
                <div className="v-num" style={{ fontSize: 18, fontWeight: 800, color: T.cyan, marginTop: 2 }}>
                  {bridgeIdadeFire} anos
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Capital no Dia FIRE</div>
                <div className="v-num money-blur" style={{ fontSize: 15, fontWeight: 800, color: T.text, marginTop: 4 }}>
                  {fmt(bridgeCapital)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Retorno Real</div>
                <div className="v-num" style={{ fontSize: 15, fontWeight: 800, color: T.green, marginTop: 4 }}>
                  {bridgeRetornoReal.toFixed(1)}%/ano
                </div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub, marginBottom: 6 }}>Cenário de Evolução Futura</div>
              <PillGroup options={FUTURE_SCENARIOS} active={cenarioFuturo} onChange={setCenarioFuturo} T={T} />
            </div>

            <Slider
              label="Despesa Mensal Líquida na Reforma"
              value={bridgeDespesa}
              min={600}
              max={5000}
              step={50}
              fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`}
              onChange={(v) => setBridgeDespesa(v)}
            />

            <div style={{ paddingTop: 8, borderTop: `1px solid ${T.border}` }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub, marginBottom: 6, display: "flex", alignItems: "center", gap: 4 }}>
                Estratégia de Retirada
                <InfoTip text="Define como levantas dinheiro da carteira todos os anos: Regra Fixa (4% ajustados à inflação), Guyton-Klinger (ajusta em anos extremos) ou VPW (percentagem variável)." />
              </div>
              <PillGroup options={SWR_STRATEGIES} active={bridgeEstrategia} onChange={setBridgeEstrategia} T={T} />
            </div>

            <div>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub, marginBottom: 6 }}>Imposto sobre Mais-Valias (IRS PT · Lei 31/2024)</div>
              <PillGroup options={IRS_HOLDING_OPTS} active={bridgeIrsId} onChange={setBridgeIrsId} T={T} />
            </div>
          </div>
        </Card>

        <Card style={{ padding: 20 }}>
          <SectionTitle
            title="Trajetória do Património na Reforma"
            subtitle="A linha vertical marca a entrada da Pensão Seg. Social PT, reduzindo o esforço sobre a carteira."
            T={T}
          />
          <div className="money-blur" style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={fireBridge?.trajeto || []} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid {...getChartGridProps(T)} />
                <XAxis dataKey="idade" {...getXAxisProps(T)} />
                <YAxis {...getYAxisProps(T, (v) => fmt(v))} />
                <Tooltip content={<VeltroChartTooltip />} cursor={getCursorProps(T)} />
                <ReferenceLine x={idadeReforma} stroke={T.violet} strokeDasharray="4 4" label={{ value: "Início SS", fill: T.violet, fontSize: 10, position: "insideTopRight" }} />
                <Area type="monotone" dataKey="saldoInicial" name="Carteira" stroke={T.cyan} fill={`${withAlpha(T.cyan, 13)}`} strokeWidth={2.2} />
                <Line type="monotone" dataKey="levantamentoBruto" name="Retirada Anual" stroke={T.amber} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default React.memo(PensoesBridgeTab);
