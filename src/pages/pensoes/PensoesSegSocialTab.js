import React from "react";
import { withAlpha } from "../../theme";
import {
  Card, KpiCard, Slider, TableHeader, TableRow,
} from "../../components/ui";
import VeltroCheckbox from "../../components/VeltroCheckbox";
import VeltroChartTooltip from "../../components/VeltroChartTooltip";
import { ff, fmt, pp } from "../../engine";
import {
  ResponsiveContainer, ComposedChart, Bar, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from "recharts";
import {
  getXAxisProps, getYAxisProps, getChartGridProps, getCursorProps,
} from "../../components/charts/chartTheme";
import { safeNum, FUTURE_SCENARIOS, PillGroup, SectionTitle } from "./pensoesHelpers";

function PensoesSegSocialTab({
  T,
  iasAtivo,
  fsAtivo,
  idadeNormalAtiva,
  cenarioAgeing,
  setCenarioAgeing,
  aplicarFS,
  setAplicarFS,
  handleSyncCarteira,
  simSS,
  simSSBase,
  simSSAgeing,
  idadeAtual,
  idadeInicio,
  setIdadeInicio,
  idadeReforma,
  setIdadeReforma,
  substituicaoAlvo,
  setSubstituicaoAlvo,
  salarioBruto,
  setSalarioBruto,
  aporteMensal,
  setAporteMensal,
  capitalAtual,
  setCapitalAtual,
  crescSalRealEfetivo,
  retornoRealEfetivo,
  cenarioFuturo,
  setCenarioFuturo,
  showAdvancedSS,
  setShowAdvancedSS,
  setSyncWithPlan,
  showLegalDetail,
  setShowLegalDetail,
}) {
  return (
    <div key="tab-ss" className="veltro-tab-panel" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Pressupostos legais ativos (vindos de Configurações) */}
      <Card style={{ padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", fontSize: 11, color: T.textSub }}>
            <span><strong style={{ color: T.text }}>Pressupostos PT ativos:</strong></span>
            <span>IAS <strong className="v-num" style={{ color: T.cyan }}>€{iasAtivo.toFixed(2)}</strong></span>
            <span>Fator Sustentabilidade <strong className="v-num" style={{ color: T.amber }}>{(fsAtivo * 100).toFixed(2)}%</strong></span>
            <span>Idade Normal <strong className="v-num" style={{ color: T.violet }}>{idadeNormalAtiva.toFixed(2)} anos</strong></span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
            <VeltroCheckbox checked={cenarioAgeing} onChange={setCenarioAgeing} label="Ageing Report 2050" />
            <VeltroCheckbox checked={aplicarFS} onChange={setAplicarFS} label="Fator Sustentabilidade" />
            <button
              type="button"
              onClick={handleSyncCarteira}
              style={{
                padding: "6px 11px",
                borderRadius: T.radiusSm || 8,
                background: `${withAlpha(T.cyan, 8)}`,
                border: `1px solid ${withAlpha(T.cyan, 27)}`,
                color: T.cyan,
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ⚡ Auto-Sincronizar Carteira
            </button>
          </div>
        </div>
      </Card>

      {!simSS?.elegivelNaIdade && idadeReforma < simSS?.idadePessoal && (
        <div style={{ padding: "10px 14px", borderRadius: 10, background: `${withAlpha(T.amber, 9)}`, border: `1px solid ${withAlpha(T.amber, 27)}`, fontSize: 11, color: T.textSub, lineHeight: 1.5 }}>
          <strong style={{ color: T.amber }}>Atenção legal (DL 187/2007):</strong> Com início de descontos aos {idadeInicio} anos, terás {simSS?.carreira?.anosAos60 ?? 0} anos de carreira aos 60 anos. A reforma antecipada por flexibilização exige <strong>≥ 40 anos de descontos aos 60 anos</strong> (e nesse caso está isenta do Fator de Sustentabilidade). O valor abaixo é ilustrativo com FS aplicado.
        </div>
      )}
      {simSS?.elegivelFlexibilizacao && idadeReforma < simSS?.idadePessoal && (
        <div style={{ padding: "10px 14px", borderRadius: 10, background: `${withAlpha(T.green, 8)}`, border: `1px solid ${withAlpha(T.green, 27)}`, fontSize: 11, color: T.textSub, lineHeight: 1.5 }}>
          <strong style={{ color: T.green }}>Regime de Flexibilização ativo:</strong> Com ≥ 40 anos de carreira aos 60 anos, ficas <strong>isento do Fator de Sustentabilidade</strong> (aplica-se apenas 0,5%/mês face à idade pessoal de {simSS.idadePessoal.toFixed(1)} anos).
        </div>
      )}
      {/* Comparação Direta: Cenário Base vs Ageing Report */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        <KpiCard
          label="Cenário Base (Legislação Atual)"
          value={`${ff(safeNum(simSSBase?.pensaoEfetivaLiquida12, 0))}/mês`}
          sub={`Taxa substituição: ${pp(safeNum(simSSBase?.taxaSubstituicaoLiquida, 0))}`}
          color={T.cyan}
        />
        <KpiCard
          label="Cenário Ageing Report (Prudente)"
          value={`${ff(safeNum(simSSAgeing?.pensaoEfetivaLiquida12, 0))}/mês`}
          sub={`Taxa substituição: ${pp(safeNum(simSSAgeing?.taxaSubstituicaoLiquida, 0))}`}
          color={T.amber}
        />
        <KpiCard
          label="Diferença Mensal a Cobrir pela Carteira"
          value={`${ff(safeNum(simSS?.fossoMensal12, 0))}/mês`}
          sub={`Objetivo: ${substituicaoAlvo}% do último salário líquido`}
          color={safeNum(simSS?.fossoMensal12, 0) <= 0 ? T.green : T.rose}
        />
        <KpiCard
          label="Complemento Mensal da Carteira"
          value={`${ff(safeNum(simSS?.rendaComplementarProjetada12, 0))}/mês`}
          sub={`Capital estimado aos ${idadeReforma}a: ${fmt(safeNum(simSS?.capitalProjetadoNaReforma, 0))}`}
          color={T.green}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <Card style={{ padding: 20 }}>
          <SectionTitle
            title="Carreira Contributiva & Complemento"
            subtitle="Salário, capital, poupança e retorno vêm automaticamente de O Meu Plano. Ajusta apenas as tuas decisões de reforma."
            T={T}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{
              display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8,
              padding: "10px 12px", borderRadius: 10, background: T.bgInput, border: `1px solid ${T.border}`,
            }}>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Idade Atual</div>
                <div className="v-num" style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{idadeAtual} anos</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Salário Bruto est.</div>
                <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{Number(salarioBruto).toLocaleString("pt-PT")} €</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Poupança Mensal</div>
                <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.cyan }}>{Number(aporteMensal).toLocaleString("pt-PT")} €</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Capital Atual</div>
                <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{fmt(capitalAtual)}</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Cresc. Salarial</div>
                <div className="v-num" style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{crescSalRealEfetivo.toFixed(1)}%/ano</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Retorno Real</div>
                <div className="v-num" style={{ fontSize: 13, fontWeight: 800, color: T.green }}>{retornoRealEfetivo.toFixed(1)}%/ano</div>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub, marginBottom: 6 }}>Cenário de Evolução Futura</div>
              <PillGroup options={FUTURE_SCENARIOS} active={cenarioFuturo} onChange={setCenarioFuturo} T={T} />
            </div>

            <Slider label="Idade de Início de Descontos" value={idadeInicio} min={16} max={45} step={1} fmtFn={(v) => `${v} anos`} onChange={setIdadeInicio} />
            <Slider label="Idade de Reforma Pretendida" value={idadeReforma} min={60} max={70} step={1} fmtFn={(v) => `${v} anos`} onChange={setIdadeReforma} />
            <Slider label="Objetivo de Rendimento na Reforma (% do último salário)" value={substituicaoAlvo} min={50} max={100} step={5} fmtFn={(v) => `${v}%`} onChange={setSubstituicaoAlvo} />

            <div style={{ paddingTop: 6, borderTop: `1px solid ${T.border}` }}>
              <button
                type="button"
                onClick={() => setShowAdvancedSS(v => !v)}
                style={{
                  background: "none", border: "none", padding: 0, cursor: "pointer",
                  fontSize: 11, fontWeight: 700, color: T.textSub,
                }}
              >
                {showAdvancedSS ? "▲ Ocultar ajustes avançados" : "▼ Ajustar salário ou poupança manualmente"}
              </button>
              {showAdvancedSS && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
                  <Slider label="Salário Bruto Mensal (×14)" value={salarioBruto} min={870} max={10000} step={50} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={(v) => { setSyncWithPlan(false); setSalarioBruto(v); }} />
                  <Slider label="Poupança Mensal Complementar" value={aporteMensal} min={0} max={3000} step={25} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={(v) => { setSyncWithPlan(false); setAporteMensal(v); }} />
                  <Slider label="Capital Complementar Atual" value={capitalAtual} min={0} max={250000} step={1000} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={(v) => { setSyncWithPlan(false); setCapitalAtual(v); }} />
                </div>
              )}
            </div>
          </div>
        </Card>

        <Card style={{ padding: 20 }}>
          <SectionTitle
            title="Pensão Mensal por Idade de Reforma (60–70 anos)"
            subtitle="Penalizações por antecipação (0,5%/mês + FS) vs. bonificações por adiamento."
            action={
              <button
                type="button"
                onClick={() => setShowLegalDetail(s => !s)}
                style={{
                  padding: "5px 10px",
                  borderRadius: T.radiusSm || 8,
                  background: T.bgInput,
                  border: `1px solid ${T.border}`,
                  color: T.textSub,
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {showLegalDetail ? "Ocultar Escalões IAS" : "Ver Escalões IAS"}
              </button>
            }
            T={T}
          />
          <div className="money-blur" style={{ width: "100%", height: 290 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={simSS?.curvaIdades || []} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid {...getChartGridProps(T)} />
                <XAxis dataKey="idade" {...getXAxisProps(T)} />
                <YAxis {...getYAxisProps(T, (v) => fmt(v))} />
                <Tooltip content={<VeltroChartTooltip />} cursor={getCursorProps(T)} />
                <ReferenceLine x={`${Math.round(idadeNormalAtiva)}a`} stroke={T.violet} strokeDasharray="4 4" />
                <Bar dataKey="pensaoLegal12" name="Cenário Base (12m)" fill={T.cyan} radius={[6, 6, 0, 0]} />
                <Line type="monotone" dataKey="pensaoAgeing12" name="Ageing Report (12m)" stroke={T.violet} strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {showLegalDetail && Array.isArray(simSS?.base?.escaloes) && (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${T.border}` }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.text, marginBottom: 8 }}>
                Escalões Estatutários (DL 187/2007 · IAS €{iasAtivo.toFixed(2)})
              </div>
              <TableHeader cols={["Escalão IAS", "Taxa Anual", "Parcela"]} />
              {simSS.base.escaloes.map((e, idx) => (
                <TableRow
                  key={idx}
                  cols={[
                    e.label || `Escalão ${idx + 1}`,
                    `${(safeNum(e.rate, 0) * 100).toFixed(2)}%`,
                    <span key="p" className="v-num money-blur">{ff(safeNum(e.pensaoParcela, 0))}</span>,
                  ]}
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export default React.memo(PensoesSegSocialTab);
