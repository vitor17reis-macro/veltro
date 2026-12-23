import { useMemo, useState, useCallback, Fragment } from "react";
import { useApp } from "../context/AppContext";
import { Card, KpiCard, Slider, InfoTip, PageHeader, Badge, TableHeader, TableRow } from "../components/ui";
import VeltroTabs from "../components/VeltroTabs";
import { T as THEME } from "../theme";
import {
  ff, fmt, pp, runPlan,
  calcFIREMetrics, calcMonteCarloFIRE, calcMonteCarloSensibilidade,
  calcFatorAporteParaProbabilidade, calcCoastFire, calcRecuperarAtraso,
} from "../engine";
import { PT_PENSION_CONSTANTS, simularPensaoPortugal, calcFireBridgeSimulation } from "../engine/pensoesPT";
import {
  AreaChart, Area, ComposedChart, Bar, LineChart, Line, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine,
} from "recharts";

const fK = (n) => n >= 1e6 ? `€${(n / 1e6).toFixed(2)}M` : n >= 1000 ? `€${Math.round(n / 1000)}k` : `€${Math.round(n)}`;

function formatIdadeAnosMeses(anosDecimais) {
  const anos = Math.floor(anosDecimais);
  const meses = Math.round((anosDecimais - anos) * 12);
  if (meses === 12) return `${anos + 1}a 0m`;
  return `${anos}a ${meses}m`;
}

function WhatIfAndComparator({ baseCfg, basePlan, T }) {
  const [salDelta, setSalDelta] = useState(0);
  const [spRetDelta, setSpRetDelta] = useState(0);
  const [despDelta, setDespDelta] = useState(0);

  const mkDeltas = () => ({ sal: 0, spRet: 0, desp: 0 });
  const [a, setA] = useState(mkDeltas());
  const [b, setB] = useState({ sal: 300, spRet: 0.01, desp: 0 });

  const cCyan = T?.cyan || THEME.teal;
  const cRose = T?.rose || THEME.rose;
  const cSub = T?.textSub || "rgba(255,255,255,0.4)";
  const cText = T?.text || "#fff";

  const whatIfCfg = useMemo(() => ({
    ...baseCfg,
    sal: Math.max(0, baseCfg.sal + salDelta),
    sp_ret: Math.max(0.01, baseCfg.sp_ret + spRetDelta),
    desp: Math.max(0, baseCfg.desp + despDelta),
  }), [baseCfg, salDelta, spRetDelta, despDelta]);

  const whatIfPlan = useMemo(() => runPlan(whatIfCfg), [whatIfCfg]);
  const baseFireM = basePlan?.ms?.fnc?.m ?? null;
  const whatIfFireM = whatIfPlan?.ms?.fnc?.m ?? null;
  const monthsDiff = (baseFireM != null && whatIfFireM != null) ? whatIfFireM - baseFireM : null;

  const cfgA = useMemo(() => ({ ...baseCfg, sal: Math.max(0, baseCfg.sal + a.sal), sp_ret: Math.max(0.01, baseCfg.sp_ret + a.spRet), desp: Math.max(0, baseCfg.desp + a.desp) }), [baseCfg, a]);
  const cfgB = useMemo(() => ({ ...baseCfg, sal: Math.max(0, baseCfg.sal + b.sal), sp_ret: Math.max(0.01, baseCfg.sp_ret + b.spRet), desp: Math.max(0, baseCfg.desp + b.desp) }), [baseCfg, b]);
  const planA = useMemo(() => runPlan(cfgA), [cfgA]);
  const planB = useMemo(() => runPlan(cfgB), [cfgB]);

  const mA = planA.ms?.fnc?.m ?? null, mB = planB.ms?.fnc?.m ?? null;
  const diffMesesAB = (mA != null && mB != null) ? mB - mA : null;
  const diffRiquezaAB = planB.final.rich - planA.final.rich;

  const SlidersAB = ({ deltas, setDeltas, cor }) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {[
        { k: "sal", l: "Variação Salarial", min: -500, max: 1500, step: 50, fmt: v => `${v >= 0 ? "+" : ""}${ff(v)}` },
        { k: "spRet", l: "Variação Retorno S&P 500", min: -0.05, max: 0.05, step: 0.005, fmt: v => `${v >= 0 ? "+" : ""}${pp(v)}` },
        { k: "desp", l: "Variação Despesas Fixas", min: -300, max: 600, step: 25, fmt: v => `${v >= 0 ? "+" : ""}${ff(v)}` },
      ].map(s => (
        <div key={s.k}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
            <span style={{ fontSize: 10, color: cSub, textTransform: "uppercase" }}>{s.l}</span>
            <span style={{ fontSize: 11, fontWeight: 800, color: cor }}>{s.fmt(deltas[s.k])}</span>
          </div>
          <input type="range" aria-label={s.l} aria-valuetext={s.fmt(deltas[s.k])} min={s.min} max={s.max} step={s.step} value={deltas[s.k]} onChange={e => setDeltas(d => ({ ...d, [s.k]: Number(e.target.value) }))} style={{ width: "100%" }} />
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <Card style={{ padding: 28 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div>
            <div className="sec-title" style={{ marginBottom: 4, color: THEME.violet }}>🔮 Simulador Instantâneo "E Se..."</div>
            <div style={{ fontSize: 11, color: cSub }}>Testa choques de salário, mercado ou despesas sem alterar o teu plano oficial guardado.</div>
          </div>
          {(salDelta !== 0 || spRetDelta !== 0 || despDelta !== 0) && (
            <button className="tab-btn" onClick={() => { setSalDelta(0); setSpRetDelta(0); setDespDelta(0); }}>↺ Repor Zero</button>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 22 }}>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 11, color: cSub, textTransform: "uppercase" }}>Choque Salarial</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: salDelta >= 0 ? cCyan : cRose }}>{salDelta >= 0 ? "+" : ""}{ff(salDelta)}</span>
            </div>
            <input type="range" aria-label="Choque Salarial" aria-valuetext={`${salDelta >= 0 ? "+" : ""}${ff(salDelta)}`} min={-500} max={1500} step={50} value={salDelta} onChange={e => setSalDelta(Number(e.target.value))} style={{ width: "100%" }} />
          </div>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 11, color: cSub, textTransform: "uppercase" }}>Choque Retorno S&P 500</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: spRetDelta >= 0 ? cCyan : cRose }}>{spRetDelta >= 0 ? "+" : ""}{pp(spRetDelta)}</span>
            </div>
            <input type="range" aria-label="Choque Retorno S&P 500" aria-valuetext={`${spRetDelta >= 0 ? "+" : ""}${pp(spRetDelta)}`} min={-0.05} max={0.05} step={0.005} value={spRetDelta} onChange={e => setSpRetDelta(Number(e.target.value))} style={{ width: "100%" }} />
          </div>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 11, color: cSub, textTransform: "uppercase" }}>Choque de Despesas</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: despDelta <= 0 ? cCyan : cRose }}>{despDelta >= 0 ? "+" : ""}{ff(despDelta)}</span>
            </div>
            <input type="range" aria-label="Choque de Despesas" aria-valuetext={`${despDelta >= 0 ? "+" : ""}${ff(despDelta)}`} min={-300} max={600} step={25} value={despDelta} onChange={e => setDespDelta(Number(e.target.value))} style={{ width: "100%" }} />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginTop: 22, paddingTop: 18, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ background: "rgba(255,255,255,0.02)", padding: 14, borderRadius: 12, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 4 }}>Data FIRE Simulada</div>
            <div className="font-syne v-num" style={{ fontSize: 20, fontWeight: 900, color: cText }}>{whatIfPlan.ms?.fnc?.date ?? "—"}</div>
          </div>
          <div style={{ background: "rgba(255,255,255,0.02)", padding: 14, borderRadius: 12, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 4 }}>Diferença vs. Plano Base</div>
            <div className="font-syne v-num" style={{ fontSize: 20, fontWeight: 900, color: monthsDiff == null ? cSub : monthsDiff < 0 ? cCyan : monthsDiff > 0 ? cRose : cSub }}>
              {monthsDiff == null ? "—" : monthsDiff === 0 ? "0 meses" : `${monthsDiff < 0 ? "" : "+"}${monthsDiff} meses`}
            </div>
          </div>
          <div style={{ background: "rgba(255,255,255,0.02)", padding: 14, borderRadius: 12, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 4 }}>Riqueza Final 2060 Simulada</div>
            <div className="font-syne v-num" style={{ fontSize: 20, fontWeight: 900, color: cCyan }}><span className="money-blur">{fmt(whatIfPlan.final.rich)}</span></div>
          </div>
        </div>
      </Card>

      <Card style={{ padding: 28 }}>
        <div className="sec-title" style={{ marginBottom: 6, color: cCyan }}>⚖️ Comparador Lado a Lado (Cenário A vs. Cenário B)</div>
        <div style={{ fontSize: 11, color: cSub, marginBottom: 20 }}>Compara duas trajetórias alternativas de carreira ou mercado.</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          <div style={{ padding: 18, border: "1px solid rgba(0,240,255,0.25)", borderRadius: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: cCyan, marginBottom: 12, textTransform: "uppercase" }}>Cenário A (Conservador / Base)</div>
            <SlidersAB deltas={a} setDeltas={setA} cor={cCyan} />
          </div>
          <div style={{ padding: 18, border: "1px solid rgba(246,102,102,0.25)", borderRadius: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: cRose, marginBottom: 12, textTransform: "uppercase" }}>Cenário B (Alternativo)</div>
            <SlidersAB deltas={b} setDeltas={setB} cor={cRose} />
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginTop: 20, paddingTop: 18, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 4 }}>FIRE Date A</div>
            <div className="font-syne v-num" style={{ fontSize: 17, fontWeight: 900, color: cCyan }}>{planA.ms?.fnc?.date ?? "—"}</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 4 }}>FIRE Date B</div>
            <div className="font-syne v-num" style={{ fontSize: 17, fontWeight: 900, color: cRose }}>{planB.ms?.fnc?.date ?? "—"}</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 4 }}>Ganho Temporal (B vs A)</div>
            <div className="font-syne v-num" style={{ fontSize: 17, fontWeight: 900, color: diffMesesAB == null ? cSub : diffMesesAB < 0 ? cCyan : cRose }}>
              {diffMesesAB == null ? "—" : diffMesesAB === 0 ? "Igual" : `${diffMesesAB < 0 ? "" : "+"}${diffMesesAB} meses`}
            </div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 4 }}>Diferença Patrimonial (B vs A)</div>
            <div className="font-syne v-num" style={{ fontSize: 17, fontWeight: 900, color: diffRiquezaAB >= 0 ? cCyan : cRose }}>
              {diffRiquezaAB >= 0 ? "+" : ""}<span className="money-blur">{fmt(diffRiquezaAB)}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* SIMULADOR CRÉDITO HABITAÇÃO: AMORTIZAR VS. INVESTIR NO S&P 500 */}
      <Card style={{ padding: 28, border: "1px solid rgba(0,245,212,0.25)" }}>
        <div className="sec-title" style={{ marginBottom: 6, color: cCyan }}>
          🏠 Simulador: Amortizar Crédito Habitação vs. Investir no S&P 500
        </div>
        <div style={{ fontSize: 11, color: cSub, marginBottom: 20 }}>
          Compara o impacto financeiro de amortizar um capital antecipado no empréstimo da casa vs. aplicá-lo em ETF S&P 500 líquido de IRS.
        </div>
        {(() => {
          return <AmortizarVsInvestir T={T} cCyan={cCyan} cRose={cRose} cSub={cSub} cText={cText} />;
        })()}
      </Card>
    </div>
  );
}

function AmortizarVsInvestir({ T, cCyan, cRose, cSub, cText }) {
  const [capitalExtra, setCapitalExtra] = useState(5000);
  const [taxaJuroCH, setTaxaJuroCH] = useState(3.5); // Euribor + Spread
  const [retornoSP500, setRetornoSP500] = useState(8.5); // Nominal bruto
  const [prazoAnos, setPrazoAnos] = useState(25);
  const [taxaIRSInvestimento, setTaxaIRSInvestimento] = useState(0.196); // 19,6% Lei 31/2024 para >=8 anos

  // 1. Amortização: Poupança de juros ao longo do prazo
  // Aproximação de juro composto poupado:
  const poupancaJuros = capitalExtra * (Math.pow(1 + taxaJuroCH / 100, prazoAnos) - 1);
  const beneficioAmortizacao = capitalExtra + poupancaJuros;

  // 2. Investimento no S&P 500 líquido de IRS da Lei 31/2024
  const montanteBrutoInvest = capitalExtra * Math.pow(1 + retornoSP500 / 100, prazoAnos);
  const maisValiaBruta = Math.max(0, montanteBrutoInvest - capitalExtra);
  const impostoIRS = maisValiaBruta * taxaIRSInvestimento;
  const montanteLiquidoInvest = montanteBrutoInvest - impostoIRS;

  const diferencaVencedor = montanteLiquidoInvest - beneficioAmortizacao;
  const investeVence = diferencaVencedor > 0;

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 20 }}>
        <div>
          <label style={{ fontSize: 10, color: cSub, textTransform: "uppercase", fontWeight: 800 }}>Capital em Análise (€)</label>
          <input
            type="number"
            value={capitalExtra}
            onChange={e => setCapitalExtra(Number(e.target.value) || 0)}
            style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: cText, fontSize: 14, fontWeight: 700, marginTop: 4 }}
          />
        </div>
        <div>
          <label style={{ fontSize: 10, color: cSub, textTransform: "uppercase", fontWeight: 800 }}>Taxa Empréstimo (Euribor + Spread %)</label>
          <input
            type="number"
            step="0.1"
            value={taxaJuroCH}
            onChange={e => setTaxaJuroCH(Number(e.target.value) || 0)}
            style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: cText, fontSize: 14, fontWeight: 700, marginTop: 4 }}
          />
        </div>
        <div>
          <label style={{ fontSize: 10, color: cSub, textTransform: "uppercase", fontWeight: 800 }}>Retorno Esperado S&P 500 (%)</label>
          <input
            type="number"
            step="0.1"
            value={retornoSP500}
            onChange={e => setRetornoSP500(Number(e.target.value) || 0)}
            style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: cText, fontSize: 14, fontWeight: 700, marginTop: 4 }}
          />
        </div>
        <div>
          <label style={{ fontSize: 10, color: cSub, textTransform: "uppercase", fontWeight: 800 }}>Horizonte Temporal (Anos)</label>
          <input
            type="number"
            value={prazoAnos}
            onChange={e => setPrazoAnos(Number(e.target.value) || 0)}
            style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: cText, fontSize: 14, fontWeight: 700, marginTop: 4 }}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
        <div style={{ background: "rgba(255,255,255,0.02)", border: `1px solid ${T.border}`, borderRadius: 12, padding: 18, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", fontWeight: 800 }}>1. Opção: Amortizar no Crédito</div>
          <div className="font-syne v-num" style={{ fontSize: 24, fontWeight: 900, color: cCyan, margin: "8px 0 4px" }}>
            <span className="money-blur">{fmt(beneficioAmortizacao)}</span>
          </div>
          <div style={{ fontSize: 11, color: cSub }}>
            Capital ({fmt(capitalExtra)}) + Juros bancários poupados (<span className="money-blur">{fmt(poupancaJuros)}</span>)
          </div>
          <div style={{ fontSize: 10, color: T.green, marginTop: 6 }}>Ganho garantido e isento de impostos</div>
        </div>

        <div style={{ background: "rgba(0,245,212,0.04)", border: `1px solid ${cCyan}40`, borderRadius: 12, padding: 18, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: cCyan, textTransform: "uppercase", fontWeight: 800 }}>2. Opção: Investir no S&P 500</div>
          <div className="font-syne v-num" style={{ fontSize: 24, fontWeight: 900, color: T.green, margin: "8px 0 4px" }}>
            <span className="money-blur">{fmt(montanteLiquidoInvest)}</span>
          </div>
          <div style={{ fontSize: 11, color: cSub }}>
            Bruto: <span className="money-blur">{fmt(montanteBrutoInvest)}</span> · IRS Lei 31/2024: -<span className="money-blur">{fmt(impostoIRS)}</span>
          </div>
          <div style={{ fontSize: 10, color: cCyan, marginTop: 6 }}>Líquido de 19,6% de mais-valias (≥8 anos)</div>
        </div>

        <div style={{ background: investeVence ? "rgba(0,255,102,0.06)" : "rgba(255,100,100,0.06)", border: `1px solid ${investeVence ? T.green : cRose}50`, borderRadius: 12, padding: 18, textAlign: "center" }}>
          <div style={{ fontSize: 10, color: investeVence ? T.green : cRose, textTransform: "uppercase", fontWeight: 800 }}>Veredito Matemático</div>
          <div className="font-syne v-num" style={{ fontSize: 24, fontWeight: 900, color: investeVence ? T.green : cRose, margin: "8px 0 4px" }}>
            {investeVence ? "+" : ""}<span className="money-blur">{fmt(diferencaVencedor)}</span>
          </div>
          <div style={{ fontSize: 11, color: cText, fontWeight: 700 }}>
            {investeVence ? "Investir no S&P 500 gera maior riqueza líquida" : "Amortizar o empréstimo é mais vantajoso"}
          </div>
          <div style={{ fontSize: 10, color: cSub, marginTop: 6 }}>
            {investeVence ? `Spread favorável ao mercado de +${(retornoSP500 - taxaJuroCH).toFixed(1)}% ao ano` : "Juro bancário supera o retorno esperado"}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PensoesPT() {
  const ctx = useApp();
  const {
    T, cfg, plan, realData, accumRealData, sp500MarketValue,
    portfolioMarketTotal, sqliteAccounts,
    preferencias, savePreferencias,
    fireDistribution, crossover, inflationAdjusted, fireSensitivity, sequenceRisk,
  } = ctx;

  const cCyan = T?.cyan || THEME.teal;
  const cRose = T?.rose || THEME.rose;
  const cViolet = T?.violet || THEME.violet;
  const cText = T?.text || "#fff";
  const cSub = T?.textSub || "rgba(255,255,255,0.45)";

  const [activeTab, setActiveTab] = useState("fire"); // "fire" | "bridge" | "ss" | "whatif"

  // ── 1. ESTADO DE PENSÕES PT (SEGURANÇA SOCIAL) ────────────────────────────
  const savedP = preferencias?.pensoesPT || {};

  // Conexão automática ao valor real da carteira (Ações/ETFs + Crypto + Contas Poupança de Investimento)
  const capitalRealConectado = useMemo(() => {
    if (portfolioMarketTotal && portfolioMarketTotal > 0) return Math.round(portfolioMarketTotal);
    const keys = Object.keys(accumRealData || {}).map(Number).sort((a, b) => a - b);
    const last = keys.length ? accumRealData[keys[keys.length - 1]] : null;
    const spVal = sp500MarketValue != null ? sp500MarketValue : (last?.sp || 0);
    return Math.round(spVal || 5000);
  }, [portfolioMarketTotal, accumRealData, sp500MarketValue]);

  // Aporte mensal apurado automaticamente
  const aporteMensalApurado = useMemo(() => {
    const keys = Object.keys(realData || {}).map(Number).sort((a, b) => a - b);
    if (keys.length > 0) {
      const ultimos = keys.slice(-3);
      const soma = ultimos.reduce((s, k) => s + (Number(realData[k]?.sp) || 0) + (Number(realData[k]?.crypto) || 0), 0);
      const media = Math.round(soma / ultimos.length);
      if (media > 0) return media;
    }
    return Math.round((cfg?.sal || 1250) * (cfg?.sp_pct || 0.1) + (cfg?.ppr_m || 0)) || 250;
  }, [realData, cfg]);

  const initIdadeAtual = savedP.idadeAtual ?? 26;
  const [idadeAtual, setIdadeAtual] = useState(initIdadeAtual);
  const [idadeInicio, setIdadeInicio] = useState(Math.min(savedP.idadeInicio ?? 22, initIdadeAtual));
  const [idadeReforma, setIdadeReforma] = useState(savedP.idadeReforma ?? 67);
  const [salarioBruto, setSalarioBruto] = useState(savedP.salarioBruto ?? Math.round(cfg?.sal || 1500));
  const [crescSalReal, setCrescSalReal] = useState(savedP.crescSalReal ?? Number(((cfg?.grow ?? 0.015) * 100).toFixed(1)));
  const [inflacaoAnual, setInflacaoAnual] = useState(savedP.inflacaoAnual ?? 2.2);
  const [retornoRealCarteira, setRetornoRealCarteira] = useState(savedP.retornoRealCarteira ?? 5.5);
  const [capitalAtual, setCapitalAtual] = useState(savedP.capitalAtual ?? capitalRealConectado);
  const [aporteMensal, setAporteMensal] = useState(savedP.aporteMensal ?? aporteMensalApurado);
  const [taxaAlvoLiquida, setTaxaAlvoLiquida] = useState(savedP.taxaAlvoLiquida ?? 85);
  const [swrAnual, setSwrAnual] = useState(savedP.swrAnual ?? 4.0);
  const [anosNaReforma, setAnosNaReforma] = useState(savedP.anosNaReforma ?? 20);
  const [aplicarFS, setAplicarFS] = useState(savedP.aplicarFS ?? true);
  const [cenarioAgeing, setCenarioAgeing] = useState(savedP.cenarioAgeing ?? false);
  const [notaAberta, setNotaAberta] = useState(false);
  const [guardado, setGuardado] = useState(false);

  // Parâmetros da FIRE Bridge (Ponte de Transição) & Estratégias SWR
  const [estrategiaSWR, setEstrategiaSWR] = useState(savedP.estrategiaSWR || "bengen"); // "bengen" | "guyton" | "vpw"
  const [despesaFireMensal, setDespesaFireMensal] = useState(savedP.despesaFireMensal ?? Math.round(cfg?.fire_desp || 1200));
  const [idadeFireAlvo, setIdadeFireAlvo] = useState(savedP.idadeFireAlvo ?? Math.round(plan?.ms?.fnc?.age || 48));
  const [taxaIRSEfetiva, setTaxaIRSEfetiva] = useState(savedP.taxaIRSEfetiva ?? 0.196); // 19,6% Lei 31/2024 para >= 8 anos

  const handleGuardar = async () => {
    if (!savePreferencias) return;
    await savePreferencias({
      pensoesPT: {
        idadeAtual, idadeInicio: Math.min(idadeInicio, idadeAtual), idadeReforma, salarioBruto, crescSalReal,
        inflacaoAnual, retornoRealCarteira, capitalAtual, aporteMensal,
        taxaAlvoLiquida, swrAnual, anosNaReforma, aplicarFS, cenarioAgeing,
        estrategiaSWR, despesaFireMensal, idadeFireAlvo, taxaIRSEfetiva,
      },
    });
    setGuardado(true);
    setTimeout(() => setGuardado(false), 2500);
  };

  const sim = useMemo(() => simularPensaoPortugal({
    idadeAtual,
    idadeInicioDescontos: Math.min(idadeInicio, idadeAtual),
    idadeReforma,
    salarioBrutoMensal: salarioBruto,
    crescSalReal: crescSalReal / 100,
    inflacaoAnual: inflacaoAnual / 100,
    retornoRealCarteira: retornoRealCarteira / 100,
    capitalAtualComplementar: capitalAtual,
    aporteMensalAtual: aporteMensal,
    swrAnual: swrAnual / 100,
    taxaSubstituicaoAlvoLiquida: taxaAlvoLiquida / 100,
    aplicarFatorSustentabilidade: aplicarFS,
    cenarioAgeingReport: cenarioAgeing,
    anosNaReforma,
  }), [
    idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalReal,
    inflacaoAnual, retornoRealCarteira, capitalAtual, aporteMensal,
    taxaAlvoLiquida, swrAnual, anosNaReforma, aplicarFS, cenarioAgeing,
  ]);

  // Simulação viva da FIRE Bridge (Ponte de Transição)
  const fireBridge = useMemo(() => {
    const idadeSS = sim.idadePessoal || 66.75;
    const pensaoLiq12 = sim.pensaoEfetivaLiquida12 || 1000;
    const alvoCap = plan?.fire_n1 || 450000;
    return calcFireBridgeSimulation({
      idadeAtual,
      idadeFIRE: idadeFireAlvo,
      idadeSegSocial: idadeSS,
      despesaMensalAlvo: despesaFireMensal,
      pensaoLiquidaMensal12: pensaoLiq12,
      capitalNoFIRE: alvoCap,
      retornoReal: retornoRealCarteira / 100,
      estrategiaSWR,
      taxaSWRBase: swrAnual / 100,
      anosHorizonteTotal: Math.max(20, 90 - idadeFireAlvo),
      fracaoMaisValia: 0.60,
      taxaIRS: taxaIRSEfetiva,
    });
  }, [
    sim.idadePessoal, sim.pensaoEfetivaLiquida12, plan?.fire_n1,
    idadeAtual, idadeFireAlvo, despesaFireMensal, retornoRealCarteira,
    estrategiaSWR, swrAnual, taxaIRSEfetiva,
  ]);

  // ── 2. ESTADO DE SIMULAÇÃO FIRE & MONTE CARLO ────────────────────────────
  const sp_ret = cfg?.sp_ret ?? 0.10;
  const sal = cfg?.sal ?? 1250;
  const desp = cfg?.desp ?? 500;

  const fireMetrics = useMemo(() => calcFIREMetrics(accumRealData || {}, plan, sal, desp), [accumRealData, plan, sal, desp]);

  const ritmoAportes = useMemo(() => {
    let real = 0, previsto = 0, n = 0;
    Object.keys(realData || {}).map(Number).forEach(k => {
      const v = realData[k]?.sp;
      const a = plan?.monthly?.[k - 1]?.asp;
      if (v != null && a > 0) { real += Number(v); previsto += a; n++; }
    });
    return n > 0 && previsto > 0 ? { fator: real / previsto, meses: n } : null;
  }, [realData, plan]);

  const [mcResult, setMcResult] = useState(null);
  const [mcSens, setMcSens] = useState(null);
  const [mcLoading, setMcLoading] = useState(false);
  const [mcParams, setMcParams] = useState({ modoRetorno: "aritmetico", volatilidadeAnual: 0.16, fatorAporte: 1, inflacaoAnual: 0 });

  const recuperarAtraso = useMemo(() => {
    const rKeys = Object.keys(accumRealData || {}).map(Number);
    return calcRecuperarAtraso(accumRealData || {}, rKeys, plan, sp_ret);
  }, [accumRealData, plan, sp_ret]);

  const coastFire = useMemo(() => {
    const rKeys = Object.keys(accumRealData || {}).map(Number);
    const ultimaChave = rKeys.length ? Math.max(...rKeys) : 0;
    const arranqueMercado = sp500MarketValue != null && sp500MarketValue > 0 && rKeys.length > 0;
    const accInicio = arranqueMercado
      ? { ...accumRealData, [ultimaChave]: { ...accumRealData[ultimaChave], sp: sp500MarketValue } }
      : (accumRealData || {});
    const r = calcCoastFire(plan, accInicio, rKeys, sp_ret);
    return r && { ...r, arranqueMercado };
  }, [plan, sp_ret, accumRealData, sp500MarketValue]);

  const [probAlvo, setProbAlvo] = useState(0.75);
  const [solverResult, setSolverResult] = useState(null);
  const [solverLoading, setSolverLoading] = useState(false);

  const runSolver = useCallback(() => {
    setSolverLoading(true);
    setTimeout(() => {
      const rKeys = Object.keys(accumRealData || {}).map(Number);
      const ultimaChave = rKeys.length ? Math.max(...rKeys) : 0;
      const arranqueMercado = sp500MarketValue != null && sp500MarketValue > 0 && rKeys.length > 0;
      const accInicio = arranqueMercado
        ? { ...accumRealData, [ultimaChave]: { ...accumRealData[ultimaChave], sp: sp500MarketValue } }
        : (accumRealData || {});
      const { fatorAporte, ...pressupostos } = mcParams;
      const s = calcFatorAporteParaProbabilidade(plan, { sp_ret }, accInicio, rKeys, probAlvo, { ...pressupostos, seed: 20260920 });
      setSolverResult(s);
      setSolverLoading(false);
    }, 30);
  }, [plan, sp_ret, accumRealData, probAlvo, mcParams, sp500MarketValue]);

  const runMonteCarlo = useCallback(() => {
    setMcLoading(true);
    setTimeout(() => {
      const rKeys = Object.keys(accumRealData || {}).map(Number);
      const ultimaChave = rKeys.length ? Math.max(...rKeys) : 0;
      const arranqueMercado = sp500MarketValue != null && sp500MarketValue > 0 && rKeys.length > 0;
      const accInicio = arranqueMercado
        ? { ...accumRealData, [ultimaChave]: { ...accumRealData[ultimaChave], sp: sp500MarketValue } }
        : (accumRealData || {});
      const base = { ...mcParams, nSims: 10000, seed: 20260920 };
      const res = calcMonteCarloFIRE(plan, { sp_ret }, accInicio, rKeys, base);
      setMcResult(res && { ...res, arranqueMercado, spArranque: accInicio[ultimaChave]?.sp ?? 0, spAportes: accumRealData?.[ultimaChave]?.sp ?? 0 });
      setMcSens(calcMonteCarloSensibilidade(plan, { sp_ret }, accInicio, rKeys, { ...base, nSims: 5000 }));
      setMcLoading(false);
    }, 30);
  }, [plan, sp_ret, accumRealData, mcParams, sp500MarketValue]);

  const gapClosed = sim.excessoOuDeficeCapital >= 0;
  const subColor = sim.taxaSubstituicaoBruta >= 0.65 ? T.green : sim.taxaSubstituicaoBruta >= 0.48 ? T.amber : T.rose;

  const ChartTooltipBox = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{
        background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 10,
        padding: "10px 14px", fontSize: 11, color: T.text,
      }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>{label}</div>
        {payload.map((entry, idx) => (
          <div key={idx} style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 2 }}>
            <span style={{ color: entry.color }}>{entry.name}</span>
            <span className="money-blur" style={{ fontWeight: 700 }}>{ff(entry.value)}</span>
          </div>
        ))}
      </div>
    );
  };

  const baseCfgForWhatIf = useMemo(() => ({
    sal: cfg?.sal ?? 1250,
    grow: cfg?.grow ?? 0.03,
    desp: cfg?.desp ?? 500,
    sp_pct: cfg?.sp_pct ?? 0.10,
    sp_ret: cfg?.sp_ret ?? 0.10,
    crypto_m: cfg?.crypto_m ?? 250,
    fm_t: cfg?.fm_t ?? 15000,
    fm_26: cfg?.fm_26 ?? 0.20,
    fm_f1: cfg?.fm_f1 ?? 0.40,
    fm_f2: cfg?.fm_f2 ?? 0.20,
    fm_sub: cfg?.fm_sub ?? 0.80,
    car_t: cfg?.car_t ?? 10000,
    ca_f3: cfg?.ca_f3 ?? 0.15,
    casa_v: cfg?.casa_v ?? 300000,
    cs_f3: cfg?.cs_f3 ?? 0.20,
    cs_f4: cfg?.cs_f4 ?? 0.35,
    fire_desp: cfg?.fire_desp ?? 1200,
    fire_desp2: cfg?.fire_desp2 ?? 800,
    fm_f2_thresh: cfg?.fm_f2_thresh ?? 0.533,
    casa_obj_pct: cfg?.casa_obj_pct ?? 0.13,
    car_f1: cfg?.car_f1 ?? 0.05,
    car_f2: cfg?.car_f2 ?? 0.10,
    casa_f1: cfg?.casa_f1 ?? 0.05,
    casa_f2: cfg?.casa_f2 ?? 0.10,
    car_sub_hi: cfg?.car_sub_hi ?? 0.60,
    car_sub_lo: cfg?.car_sub_lo ?? 0.20,
    casa_sub_f4: cfg?.casa_sub_f4 ?? 1.00,
    casa_sub_f3: cfg?.casa_sub_f3 ?? 0.40,
    ppr_m: 0,
    ppr_ret: 0.02,
    numFases: cfg?.numFases ?? ctx.numFases ?? 4,
    usarAno2026: cfg?.usarAno2026 ?? ctx.usarAno2026 ?? true,
    extraGoals: cfg?.extraGoals ?? ctx.extraGoals ?? [],
    planStartYear: cfg?.planStartYear ?? ctx.planStartYear ?? 2026,
    planStartMonth: cfg?.planStartMonth ?? ctx.planStartMonth ?? 4,
    f1_end_m: cfg?.f1_end_m ?? ctx.f1_end_m ?? 0,
    f2_end_m: cfg?.f2_end_m ?? ctx.f2_end_m ?? 0,
    f3_end_m: cfg?.f3_end_m ?? ctx.f3_end_m ?? 0,
    crypto_until_m: cfg?.crypto_until_m ?? 9,
    crypto_ret: cfg?.crypto_ret ?? 0,
    sal_novo: cfg?.sal_novo ?? 0,
    sal_novo_inicio: cfg?.sal_novo_inicio ?? "",
    salGrowthAnchorYm: cfg?.salGrowthAnchorYm ?? "",
    sub_val: cfg?.sub_val ?? 0,
    sub_mes_1: cfg?.sub_mes_1 ?? 7,
    sub_mes_2: cfg?.sub_mes_2 ?? 12,
  }), [cfg, ctx.numFases, ctx.usarAno2026, ctx.extraGoals, ctx.planStartYear, ctx.planStartMonth, ctx.f1_end_m, ctx.f2_end_m, ctx.f3_end_m]);

  return (
    <div style={{ padding: `${T.sp(28)}px ${T.sp(36)}px`, maxWidth: 1480, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
      <style>{`
        .tab-btn { background:transparent; border:1px solid ${cSub}30; border-radius:10px; color:${cSub}; cursor:pointer; font-family:var(--v-font-display, 'Syne', sans-serif); font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; padding:9px 16px; transition:all 0.2s; }
        .tab-btn:hover { color:${cText}; background:${cSub}15; border-color:${cSub}40; }
        .tab-btn.on.cyan   { background:rgba(0,245,212,0.12);  border-color:#00f5d4; color:#00f5d4; }
        .tab-btn.on.purple { background:rgba(155,93,229,0.14); border-color:#9b5de5; color:#9b5de5; }
        .sec-title { font-size:12px; color:${cText}; font-weight:800; text-transform:uppercase; letter-spacing:0.09em; margin-bottom:14px; font-family:var(--v-font-display, 'Syne', sans-serif); }
      `}</style>

      {/* ── HEADER UNIFICADO + BARRA DE 3 ABAS ──────────────────────────── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
        <PageHeader
          eyebrow="Independência Financeira · Monte Carlo · Segurança Social (DL 187/2007)"
          title="REFORMA & FIRE"
          size={48}
        />
        <VeltroTabs
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "fire", label: "🔥 FIRE & Monte Carlo" },
            { id: "bridge", label: "🌉 FIRE Bridge & SWR" },
            { id: "ss", label: "🏛️ Pensão Seg. Social PT" },
            { id: "whatif", label: "🔮 Laboratório \"E Se...\"" },
          ]}
        />
      </div>

      {/* ── FAIXA DE SÍNTESE: REFORMA ANTECIPADA (FIRE) vs. REFORMA ESTATUTÁRIA PT ── */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        gap: 14,
        background: T.bgCard,
        border: `1px solid ${T.border}`,
        borderRadius: 14,
        padding: 16,
      }}>
        <div style={{ padding: "6px 12px", borderRight: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Liberdade Financeira (FIRE s/ Casa)</div>
          <div className="font-syne v-num" style={{ fontSize: 19, fontWeight: 900, color: cCyan, marginTop: 4 }}>
            {plan?.ms?.fnc?.date ?? "—"} <span style={{ fontSize: 12, color: cSub }}>({plan?.ms?.fnc?.age ?? "—"} anos)</span>
          </div>
          <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>Alvo: <span className="money-blur">{fmt(plan?.fire_n1 || 0)}</span></div>
        </div>

        <div style={{ padding: "6px 12px", borderRight: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Idade Legal Reforma PT (Seg. Social)</div>
          <div className="font-syne v-num" style={{ fontSize: 19, fontWeight: 900, color: cViolet, marginTop: 4 }}>
            {formatIdadeAnosMeses(sim.idadePessoal)} <span style={{ fontSize: 12, color: cSub }}>(Normal: {formatIdadeAnosMeses(sim.idadeNormal)})</span>
          </div>
          <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>
            Ganho FIRE: <strong style={{ color: T.green }}>+{Math.max(0, (sim.idadePessoal - (plan?.ms?.fnc?.age || sim.idadePessoal))).toFixed(1)} anos de vida livre</strong>
          </div>
        </div>

        <div style={{ padding: "6px 12px", borderRight: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Pensão Pública Estimada (×14m)</div>
          <div className="font-syne v-num" style={{ fontSize: 19, fontWeight: 900, color: subColor, marginTop: 4 }}>
            <span className="money-blur">{ff(sim.pensaoEfetivaBruta14)}</span>
          </div>
          <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>Taxa Substituição Bruta: <strong>{pp(sim.taxaSubstituicaoBruta)}</strong></div>
        </div>

        <div style={{ padding: "6px 12px" }}>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Coast FIRE (Parar de Aportar Hoje)</div>
          <div className="font-syne v-num" style={{ fontSize: 19, fontWeight: 900, color: coastFire?.jaAtingiu ? T.green : T.amber, marginTop: 4 }}>
            {coastFire?.jaAtingiu ? "✓ JÁ ATINGIDO" : coastFire?.mesCoast ? coastFire.mesCoast.data : "—"}
          </div>
          <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>
            {coastFire ? <>Coast Hoje: <span className="money-blur">{fmt(coastFire.coastAtual)}</span></> : "Calculado sobre S&P 500"}
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          ABA 1: INDEPENDÊNCIA FIRE & MONTE CARLO
         ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "fire" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Progresso FIRE + Crossover Point lado a lado */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            {fireMetrics && (
              <Card style={{ padding: 26 }}>
                <div className="sec-title">🎯 Progresso para o Número FIRE</div>
                {[
                  { l: "FIRE s/ Casa (25× Despesas)", target: plan.fire_n1, pct: fireMetrics.fireProgress, c: cCyan },
                  { l: "FIRE c/ Casa", target: plan.fire_n2, pct: fireMetrics.fireProgressCasa, c: cRose },
                ].map((f, i) => (
                  <div key={i} style={{ marginBottom: i === 0 ? 18 : 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: cText }}>{f.l}</span>
                      <span className="font-syne v-num" style={{ fontSize: 14, fontWeight: 900, color: f.c }}>
                        {f.pct != null ? `${(f.pct * 100).toFixed(1)}%` : "—"}
                      </span>
                    </div>
                    <div style={{ height: 8, background: "rgba(255,255,255,0.05)", borderRadius: 4, overflow: "hidden", marginBottom: 4 }}>
                      <div style={{ height: "100%", width: `${Math.min((f.pct || 0) * 100, 100)}%`, background: f.c, borderRadius: 4 }} />
                    </div>
                    <div style={{ fontSize: 10, color: cSub }}>Alvo: <span className="money-blur">{fmt(f.target)}</span></div>
                  </div>
                ))}
              </Card>
            )}

            {crossover && (
              <Card style={{ padding: 26, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div className="sec-title" style={{ marginBottom: 4 }}>⚡ Crossover Point (Regra dos 4%)</div>
                    <div style={{ fontSize: 11, color: cSub }}>Momento em que o rendimento passivo supera as despesas</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="font-syne v-num" style={{ fontSize: 20, fontWeight: 900, color: cCyan }}>{crossover.crossoverDate}</div>
                    <div style={{ fontSize: 10, color: cSub }}>Idade {crossover.crossoverAge}</div>
                  </div>
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 10 }}>
                    <span className="font-syne v-num" style={{ fontSize: 28, fontWeight: 900, color: cText }}>{crossover.crossoverPct.toFixed(2)}%</span>
                    <span style={{ fontSize: 11, color: cSub }}>
                      Passivo atual: <strong style={{ color: cCyan }}>{ff(crossover.currentPassive)}/mês</strong> vs. Despesa: <strong style={{ color: cRose }}>{ff(crossover.desp)}/mês</strong>
                    </span>
                  </div>
                  <div style={{ height: 8, background: "rgba(255,255,255,0.05)", borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${crossover.crossoverPct}%`, background: `linear-gradient(90deg, ${cViolet}, ${cCyan})` }} />
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Simulação Monte Carlo + Solver */}
          <Card style={{ padding: 28 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <div className="sec-title" style={{ marginBottom: 4 }}>
                  🎲 Simulação Estocástica Monte Carlo (10.000 Trajetórias S&P 500)
                </div>
                <div style={{ fontSize: 11, color: cSub }}>Avalia a probabilidade real de atingir o FIRE considerando volatilidade e crises de mercado</div>
              </div>
              <button className="tab-btn cyan on" onClick={runMonteCarlo} disabled={mcLoading}>
                {mcLoading ? "A simular…" : mcResult ? "↻ Simular de Novo" : "▶ Correr 10.000 Simulações"}
              </button>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginBottom: 18 }}>
              {[
                { k: "modoRetorno", l: "Retorno do Plano", opts: [["aritmetico", "Aritmético"], ["cagr", "CAGR"]] },
                { k: "volatilidadeAnual", l: "Volatilidade Anual", opts: [[0.10, "10%"], [0.16, "16%"], [0.20, "20%"], [0.25, "25%"]] },
                { k: "fatorAporte", l: "Ritmo de Aportes", opts: [[1, "100% Plano"], ...(ritmoAportes && Math.abs(ritmoAportes.fator - 1) > 0.005 ? [[ritmoAportes.fator, `Real (${Math.round(ritmoAportes.fator * 100)}%)`]] : []), [0.85, "85%"], [0.7, "70%"]] },
                { k: "inflacaoAnual", l: "Alvo FIRE", opts: [[0, "€ Nominais"], [0.02, "+2% Inflação/Ano"]] },
              ].map(g => (
                <div key={g.k}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cSub, textTransform: "uppercase", marginBottom: 6 }}>{g.l}</div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {g.opts.map(([v, lab]) => (
                      <button key={String(v)} className={`tab-btn cyan ${mcParams[g.k] === v ? "on" : ""}`} style={{ padding: "6px 12px", fontSize: 10 }} onClick={() => setMcParams(p => ({ ...p, [g.k]: v }))}>{lab}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {mcResult && (() => {
              const r = mcResult;
              const pr = r.probabilidade;
              const pc = pr >= 0.75 ? "#34d399" : pr >= 0.5 ? "#fbbf24" : "#fb7185";
              const pct = x => `${(x * 100).toFixed(1)}%`;
              return (
                <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr 1fr", gap: 16, marginTop: 12, paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
                  <div style={{ textAlign: "center", padding: 12, background: "rgba(255,255,255,0.02)", borderRadius: 12 }}>
                    <div className="font-syne v-num" style={{ fontSize: 36, fontWeight: 900, color: pc }}>{pct(pr)}</div>
                    <div style={{ fontSize: 10, color: cSub, marginTop: 4 }}>Probabilidade de Sucesso FIRE</div>
                    <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>IC 95%: {pct(r.ic95[0])} – {pct(r.ic95[1])}</div>
                  </div>
                  {[
                    { l: "P10 · Cenário Otimista", v: r.p10, val: r.patrimonioFinal.p90, c: "#34d399" },
                    { l: "P50 · Mediana Central", v: r.p50, val: r.patrimonioFinal.p50, c: cCyan },
                    { l: "P90 · Cenário Pessimista", v: r.p90, val: r.patrimonioFinal.p10, c: "#fb7185" },
                  ].map((x, i) => (
                    <div key={i} style={{ padding: 14, border: `1px solid ${x.c}30`, borderRadius: 12, background: `${x.c}08`, textAlign: "center" }}>
                      <div style={{ fontSize: 10, fontWeight: 800, color: cSub, textTransform: "uppercase" }}>{x.l}</div>
                      <div className="font-syne v-num" style={{ fontSize: 18, fontWeight: 900, color: x.c, marginTop: 6 }}>{x.v?.date ?? "—"}</div>
                      <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>{x.v?.age != null ? `aos ${x.v.age} anos` : "fora do horizonte"}</div>
                      <div style={{ fontSize: 10, color: cText, marginTop: 6, fontWeight: 700 }}>2060: <span className="money-blur">{fmt(x.val)}</span></div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </Card>

          {/* Coast FIRE + Solver + Recuperar Atraso */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <Card style={{ padding: 26 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                <div className="sec-title" style={{ marginBottom: 0 }}>🎯 Solver: Quanto Preciso de Aportar?</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {[0.5, 0.75, 0.85, 0.9].map(p => (
                    <button key={p} className={`tab-btn cyan ${probAlvo === p ? "on" : ""}`} style={{ padding: "5px 10px", fontSize: 10 }} onClick={() => setProbAlvo(p)}>{Math.round(p * 100)}%</button>
                  ))}
                  <button className="tab-btn cyan on" style={{ padding: "5px 12px", fontSize: 10 }} onClick={runSolver} disabled={solverLoading}>
                    {solverLoading ? "…" : "Calcular"}
                  </button>
                </div>
              </div>
              {solverResult ? (() => {
                const sr = solverResult;
                const rKeys = Object.keys(accumRealData || {}).map(Number);
                const ultimaChave = rKeys.length ? Math.max(...rKeys) : 0;
                const proximoAporte = plan?.monthly?.[ultimaChave]?.asp ?? plan?.monthly?.[0]?.asp ?? 0;
                const euroMes = proximoAporte * sr.fator;
                return (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, textAlign: "center", marginTop: 10 }}>
                    <div style={{ background: "rgba(255,255,255,0.02)", padding: 12, borderRadius: 10 }}>
                      <div className="font-syne v-num" style={{ fontSize: 22, fontWeight: 900, color: cCyan }}>{Math.round(sr.fator * 100)}%</div>
                      <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>do aporte do plano</div>
                    </div>
                    <div style={{ background: "rgba(255,255,255,0.02)", padding: 12, borderRadius: 10 }}>
                      <div className="font-syne v-num" style={{ fontSize: 18, fontWeight: 900, color: cText }}><span className="money-blur">{ff(euroMes)}</span>/mês</div>
                      <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>aporte S&P necessário</div>
                    </div>
                    <div style={{ background: "rgba(255,255,255,0.02)", padding: 12, borderRadius: 10 }}>
                      <div className="font-syne v-num" style={{ fontSize: 18, fontWeight: 900, color: T.green }}>{(sr.resultado.probabilidade * 100).toFixed(1)}%</div>
                      <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>confiança atingida</div>
                    </div>
                  </div>
                );
              })() : (
                <div style={{ fontSize: 11, color: cSub }}>Seleciona a probabilidade desejada (ex.: 75% ou 90%) e clica em "Calcular" para descobrir o aporte mensal exato.</div>
              )}
            </Card>

            {sequenceRisk && (
              <Card style={{ padding: 26 }}>
                <div className="sec-title" style={{ marginBottom: 6 }}>⚡ Risco de Sequência de Retornos (Crash -30%)</div>
                <div style={{ fontSize: 10, color: cSub, marginBottom: 14 }}>Impacto de uma queda severa nos primeiros 3 anos vs. nos últimos 3 anos antes do FIRE</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                  <div style={{ background: "rgba(255,255,255,0.02)", padding: 12, borderRadius: 10, textAlign: "center" }}>
                    <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase" }}>Sem Choque</div>
                    <div className="font-syne v-num" style={{ fontSize: 16, fontWeight: 900, color: cText, marginTop: 4 }}><span className="money-blur">{fmt(sequenceRisk.spNoShock)}</span></div>
                  </div>
                  <div style={{ background: "rgba(244,63,94,0.06)", border: "1px solid rgba(244,63,94,0.2)", padding: 12, borderRadius: 10, textAlign: "center" }}>
                    <div style={{ fontSize: 10, color: cRose, textTransform: "uppercase" }}>Crash no Início</div>
                    <div className="font-syne v-num" style={{ fontSize: 16, fontWeight: 900, color: cRose, marginTop: 4 }}><span className="money-blur">{fmt(sequenceRisk.spEarlyShock)}</span></div>
                  </div>
                  <div style={{ background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.2)", padding: 12, borderRadius: 10, textAlign: "center" }}>
                    <div style={{ fontSize: 10, color: THEME.amber, textTransform: "uppercase" }}>Crash no Fim</div>
                    <div className="font-syne v-num" style={{ fontSize: 16, fontWeight: 900, color: THEME.amber, marginTop: 4 }}><span className="money-blur">{fmt(sequenceRisk.spLateShock)}</span></div>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Sensibilidade + Poder de Compra Real (Inflação) */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            {fireSensitivity && fireSensitivity.results.length > 0 && (
              <Card style={{ padding: 26 }}>
                <div className="sec-title" style={{ marginBottom: 6 }}>⚖️ Sensibilidade da Data FIRE à Poupança</div>
                <div style={{ fontSize: 11, color: cSub, marginBottom: 14 }}>
                  Cada +1 ponto percentual investido no S&P 500 antecipa o teu FIRE em média <strong style={{ color: cCyan }}>{Math.abs(fireSensitivity.avgMonthsPerPp || 0).toFixed(1)} meses</strong>.
                </div>
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${fireSensitivity.results.length}, 1fr)`, gap: 8 }}>
                  {fireSensitivity.results.map((r, i) => {
                    const isBase = r.deltaPp === 0;
                    const col = isBase ? cText : r.monthsDiff < 0 ? THEME.teal : THEME.rose;
                    return (
                      <div key={i} style={{ background: isBase ? "rgba(0,245,212,0.08)" : "rgba(255,255,255,0.02)", border: `1px solid ${isBase ? cCyan : "rgba(255,255,255,0.06)"}`, borderRadius: 10, padding: 10, textAlign: "center" }}>
                        <div style={{ fontSize: 10, color: cSub }}>{r.deltaPp >= 0 ? "+" : ""}{r.deltaPp}pp</div>
                        <div className="font-syne v-num" style={{ fontSize: 12, fontWeight: 900, color: cText, margin: "4px 0" }}>{r.fireDate}</div>
                        {!isBase && r.monthsDiff != null && (
                          <div style={{ fontSize: 10, fontWeight: 800, color: col }}>{r.monthsDiff > 0 ? "+" : ""}{r.monthsDiff}m</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {inflationAdjusted && (
              <Card style={{ padding: 26, border: "1px solid rgba(251,191,36,0.25)" }}>
                <div className="sec-title" style={{ marginBottom: 6, color: THEME.amber }}>🪙 Poder de Compra Real (Ajustado à Inflação)</div>
                <div style={{ fontSize: 11, color: cSub, marginBottom: 14 }}>
                  Traduz a riqueza nominal de 2060 para euros de poder de compra de hoje ({(inflationAdjusted.projectionRate * 100).toFixed(1)}%/ano).
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                  <div style={{ background: "rgba(251,191,36,0.06)", padding: 12, borderRadius: 10 }}>
                    <div style={{ fontSize: 10, color: THEME.amber, textTransform: "uppercase" }}>Nominal 2060</div>
                    <div className="font-syne v-num" style={{ fontSize: 17, fontWeight: 900, color: cText, marginTop: 4 }}><span className="money-blur">{fmt(inflationAdjusted.finalNominalRich)}</span></div>
                  </div>
                  <div style={{ background: "rgba(251,191,36,0.06)", padding: 12, borderRadius: 10 }}>
                    <div style={{ fontSize: 10, color: THEME.amber, textTransform: "uppercase" }}>Em Euros de Hoje</div>
                    <div className="font-syne v-num" style={{ fontSize: 17, fontWeight: 900, color: THEME.amber, marginTop: 4 }}><span className="money-blur">{fmt(inflationAdjusted.finalRealRich)}</span></div>
                  </div>
                  <div style={{ background: "rgba(251,191,36,0.06)", padding: 12, borderRadius: 10 }}>
                    <div style={{ fontSize: 10, color: THEME.amber, textTransform: "uppercase" }}>Erosão Inflacionária</div>
                    <div className="font-syne v-num" style={{ fontSize: 17, fontWeight: 900, color: THEME.rose, marginTop: 4 }}>-{(inflationAdjusted.purchasingPowerLoss * 100).toFixed(0)}%</div>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 2: FIRE BRIDGE (PONTE DE TRANSIÇÃO) & SWR DINÂMICO
         ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "bridge" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {/* Barra de Ações & Guardar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ fontSize: 12, color: cSub }}>
              Modelação da <strong style={{ color: cCyan }}>Ponte de Transição</strong> entre a paragem de trabalhar e a entrada da Pensão Pública (Seg. Social).
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={handleGuardar}
                style={{
                  padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                  border: `1px solid ${guardado ? T.green : T.border}`,
                  background: guardado ? `${T.green}18` : T.bgCard,
                  color: guardado ? T.green : T.textSub,
                }}
              >
                {guardado ? "✓ Guardado" : "💾 Guardar Parâmetros"}
              </button>
            </div>
          </div>

          {/* Cards de Síntese da Ponte */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
            <KpiCard
              label="Duração da Ponte FIRE"
              value={`${fireBridge.anosPonte.toFixed(1)} anos`}
              sub={<span>Dos {idadeFireAlvo} anos aos {formatIdadeAnosMeses(sim.idadePessoal)}</span>}
              color={cCyan}
            />
            <KpiCard
              label="Despesa Bruta com IRS (Lei 31/2024)"
              value={<span className="money-blur">{ff(fireBridge.despesaAnualBrutaFase1 / 12)}<span style={{ fontSize: 13, fontWeight: 500, color: T.textSub }}>/mês</span></span>}
              sub={<span>Líq: <span className="money-blur">{ff(despesaFireMensal)}</span> · Taxa IRS {fireBridge.taxaIRSEfetiva}%</span>}
              color={T.amber}
            />
            <KpiCard
              label="Alívio de SWR na Pensão SS"
              value={`-${fireBridge.alivioSWR.toFixed(2)}pp`}
              sub={<span>SWR cai de {fireBridge.swrFase1.toFixed(1)}% para {fireBridge.swrFase2.toFixed(1)}%</span>}
              color={T.green}
            />
            <KpiCard
              label="Capital Mínimo Puro da Ponte"
              value={<span className="money-blur">{fK(fireBridge.capitalPuroPonte)}</span>}
              sub={<span>Saldo aos {Math.round(sim.idadePessoal)}a: <span className="money-blur">{fK(fireBridge.saldoPrevistoInicioSS)}</span></span>}
              color={fireBridge.sucessoAteAos90 ? T.green : T.rose}
            />
          </div>

          {/* Painel de Configuração da Ponte & Estratégia SWR */}
          <div className="bento-grid">
            <Card style={{ gridColumn: "span 5", padding: 24 }}>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: cCyan, marginBottom: 14 }}>
                ⚙️ Configuração da Transição & Impostos
              </div>

              {/* Seletor de Estratégias SWR */}
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: cSub, textTransform: "uppercase", marginBottom: 6 }}>
                  Estratégia de Levantamento (SWR)
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                  {[
                    { id: "bengen", l: "Bengen (4% Fixo)", d: "Regra clássica indexada à inflação" },
                    { id: "guyton", l: "Guyton-Klinger", d: "Guardrails dinâmicos anticrises" },
                    { id: "vpw", l: "VPW Variável", d: "Percentagem adaptada à longevidade" },
                  ].map(e => (
                    <button
                      key={e.id}
                      onClick={() => setEstrategiaSWR(e.id)}
                      className={`tab-btn cyan ${estrategiaSWR === e.id ? "on" : ""}`}
                      style={{ padding: "8px 10px", textAlign: "center", fontSize: 10, display: "flex", flexDirection: "column", gap: 3 }}
                    >
                      <strong style={{ fontSize: 11 }}>{e.l}</strong>
                      <span style={{ fontSize: 10, opacity: 0.75 }}>{e.d}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Sliders de Controlo */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <Slider label="Idade Alvo de Saída (FIRE)" value={idadeFireAlvo} min={35} max={65} step={1} onChange={setIdadeFireAlvo} fmtFn={v => `${v} anos`} color={cCyan} />
                <Slider label="Despesa Mensal Líquida no FIRE" value={despesaFireMensal} min={500} max={4000} step={50} onChange={setDespesaFireMensal} fmtFn={ff} color={cRose} />
                <Slider label="Taxa Retorno Real da Carteira" value={retornoRealCarteira} min={1} max={10} step={0.2} onChange={setRetornoRealCarteira} fmtFn={v => `${v.toFixed(1)}%`} color={T.green} />
                <Slider label="SWR Base de Levantamento" value={swrAnual} min={2.5} max={6.0} step={0.1} onChange={setSwrAnual} fmtFn={v => `${v.toFixed(1)}%`} color={T.amber} />
              </div>

              {/* Seletor de IRS Lei 31/2024 */}
              <div style={{ marginTop: 16, padding: "12px 14px", background: "rgba(255,255,255,0.02)", borderRadius: 10, border: `1px solid ${T.border}` }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: T.text, marginBottom: 4 }}>
                  ⚖️ Regime Fiscal de Desinvestimento (IRS Cat. G)
                </div>
                <div style={{ fontSize: 10, color: cSub, marginBottom: 8 }}>
                  Aplicado sobre 60% de mais-valia estimada no levantamento da carteira de ETFs/Ações.
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {[
                    { taxa: 0.28, l: "28,0% (< 2 anos)" },
                    { taxa: 0.252, l: "25,2% (2-5 anos)" },
                    { taxa: 0.224, l: "22,4% (5-8 anos)" },
                    { taxa: 0.196, l: "19,6% (≥ 8 anos - Lei 31/2024)" },
                  ].map(t => (
                    <button
                      key={t.taxa}
                      onClick={() => setTaxaIRSEfetiva(t.taxa)}
                      className={`tab-btn cyan ${taxaIRSEfetiva === t.taxa ? "on" : ""}`}
                      style={{ padding: "5px 10px", fontSize: 10 }}
                    >
                      {t.l}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 10, color: T.green, marginTop: 6 }}>
                  Poupança fiscal estimada face aos 28%: <strong className="money-blur">{ff(fireBridge.poupançaFiscalAnual)}/ano</strong>
                </div>
              </div>
            </Card>

            {/* Gráfico da Trajetória com Ponte e Entrada da Pensão */}
            <Card style={{ gridColumn: "span 7", padding: 24, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: cViolet }}>
                    Trajetória do Património: Fase Ponte vs. Fase Segurança Social
                  </div>
                  <Badge color={fireBridge.sucessoAteAos90 ? T.green : T.rose}>
                    {fireBridge.sucessoAteAos90 ? "✓ Sustentável até aos 90 anos" : `⚠️ Esgota aos ${fireBridge.capitalEsgotadoIdade}a`}
                  </Badge>
                </div>
                <div style={{ fontSize: 11, color: cSub, marginBottom: 14 }}>
                  Observa como o ritmo de consumo do património abranda drasticamente aos {Math.round(sim.idadePessoal)} anos, quando entra a pensão pública.
                </div>
                <div style={{ height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={fireBridge.trajeto} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gradBridge" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={cCyan} stopOpacity={0.35} />
                          <stop offset="95%" stopColor={cCyan} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={T.gridStroke} vertical={false} />
                      <XAxis dataKey="idade" stroke={T.textMuted} tick={{ fontSize: 11 }} tickFormatter={v => `${Math.round(v)}a`} />
                      <YAxis stroke={T.textMuted} tick={{ fontSize: 11 }} tickFormatter={fK} />
                      <Tooltip content={<ChartTooltipBox />} />
                      <ReferenceLine x={Math.round(sim.idadePessoal)} stroke={cViolet} strokeDasharray="4 4" label={{ value: `Início Pensão SS (${Math.round(sim.idadePessoal)}a)`, fill: cViolet, fontSize: 10, position: "insideTopLeft" }} />
                      <Area type="monotone" dataKey="saldoInicial" name="Património Carteira Privada" stroke={cCyan} strokeWidth={2.5} fill="url(#gradBridge)" />
                      <Line type="monotone" dataKey="rendimentoTotalLiquido" name="Rendimento Total Líquido / ano" stroke={T.green} strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="pensaoSegSocialLiquida" name="Pensão Pública Líquida / ano" stroke={cViolet} strokeWidth={2} dot={false} strokeDasharray="3 3" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Tabela Resumo das Duas Fases */}
              <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div style={{ padding: "10px 14px", borderRadius: 10, background: "rgba(0,245,212,0.06)", border: `1px solid ${cCyan}30` }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase" }}>
                    Fase 1: Ponte FIRE ({idadeFireAlvo} aos {Math.round(sim.idadePessoal)}a)
                  </div>
                  <div style={{ fontSize: 11, color: cText, marginTop: 4 }}>
                    • Cobertura da carteira: <strong>100% da despesa</strong><br />
                    • Levantamento bruto: <strong className="money-blur">{ff(fireBridge.despesaAnualBrutaFase1 / 12)}/mês</strong><br />
                    • Taxa de esforço da carteira: <strong style={{ color: T.amber }}>{fireBridge.swrFase1.toFixed(2)}%</strong>
                  </div>
                </div>

                <div style={{ padding: "10px 14px", borderRadius: 10, background: "rgba(155,93,229,0.06)", border: `1px solid ${cViolet}30` }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cViolet, textTransform: "uppercase" }}>
                    Fase 2: FIRE + Seg. Social ({Math.round(sim.idadePessoal)}a em diante)
                  </div>
                  <div style={{ fontSize: 11, color: cText, marginTop: 4 }}>
                    • Pensão pública cobre: <strong className="money-blur">{ff(sim.pensaoEfetivaLiquida12)}/mês</strong><br />
                    • Carteira cobre apenas: <strong className="money-blur">{ff(fireBridge.despesaAnualBrutaFase2 / 12)}/mês</strong><br />
                    • Taxa de esforço residual: <strong style={{ color: T.green }}>{fireBridge.swrFase2.toFixed(2)}%</strong>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 3: PENSÃO SEGURANÇA SOCIAL PORTUGAL (DL 187/2007)
         ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "ss" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div style={{ fontSize: 12, color: cSub }}>
              Simulador Oficial <strong style={{ color: cText }}>Decreto-Lei n.º 187/2007</strong> · Indexante dos Apoios Sociais <strong style={{ color: cCyan }}>IAS 2026 (€537,13)</strong>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                onClick={() => setCenarioAgeing(v => !v)}
                style={{
                  padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                  border: `1px solid ${cenarioAgeing ? T.rose : T.border}`,
                  background: cenarioAgeing ? `${T.rose}18` : T.bgCard,
                  color: cenarioAgeing ? T.rose : T.textSub,
                }}
              >
                {cenarioAgeing ? "● Cenário Ageing Report (2050) Ativo" : "○ Simular Compressão Ageing Report (2050)"}
              </button>
              <button
                onClick={() => setAplicarFS(v => !v)}
                style={{
                  padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                  border: `1px solid ${aplicarFS ? T.amber : T.border}`,
                  background: aplicarFS ? `${T.amber}18` : T.bgCard,
                  color: aplicarFS ? T.amber : T.textSub,
                }}
              >
                {aplicarFS ? `● Fator Sustentabilidade (${PT_PENSION_CONSTANTS.FS_2026})` : "○ Sem Fator Sustentabilidade"}
              </button>
              <button
                onClick={handleGuardar}
                style={{
                  padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                  border: `1px solid ${guardado ? T.green : T.border}`,
                  background: guardado ? `${T.green}18` : T.bgCard,
                  color: guardado ? T.green : T.textSub,
                }}
              >
                {guardado ? "✓ Guardado" : "💾 Guardar Parâmetros"}
              </button>
              <button
                onClick={() => setNotaAberta(v => !v)}
                style={{
                  padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                  border: `1px solid ${notaAberta ? T.cyan : T.border}`,
                  background: notaAberta ? `${T.cyan}18` : T.bgCard,
                  color: notaAberta ? T.cyan : T.textSub,
                }}
              >
                {notaAberta ? "✕ Fechar Metodologia" : "📖 Metodologia Legal"}
              </button>
            </div>
          </div>

          {notaAberta && (
            <Card style={{ padding: 20, border: `1px solid ${T.cyan}35`, background: `${T.cyan}08` }}>
              <div style={{ fontSize: 11, color: T.textSub, lineHeight: 1.65, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div>
                  <strong style={{ color: T.text }}>1. Pensão Estatutária (DL n.º 187/2007):</strong> Projeta a tua carreira contributiva a preços constantes de hoje (14 meses/ano) e aplica as taxas marginais indexadas ao <strong>IAS 2026 (€537,13)</strong> — de 2,30% a 2,00% por ano (teto de 40 anos). Inclui redução de 0,50%/mês + Fator de Sustentabilidade (0,8237) na antecipação e bonificação até aos 70 anos.
                </div>
                <div>
                  <strong style={{ color: T.text }}>2. Risco Demográfico & Pilar Complementar:</strong> O botão <strong>Ageing Report (2050)</strong> simula a compressão estrutural projetada pela Comissão Europeia (~38,5% de taxa de substituição), comparando a TIR implícita da TSU (34,75%) com a tua carteira privada.
                </div>
              </div>
            </Card>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
            <KpiCard
              label={cenarioAgeing ? "Pensão Pública (Ageing 2050)" : "Pensão Estatutária (DL 187/2007)"}
              value={<span className="money-blur">{ff(sim.pensaoEfetivaBruta14)}<span style={{ fontSize: 13, fontWeight: 500, color: T.textSub }}> ×14m</span></span>}
              sub={<span>Equiv. 12m: <span className="money-blur">{ff(sim.pensaoEfetiva12)}</span> · Líq: <span className="money-blur">{ff(sim.pensaoEfetivaLiquida12)}</span></span>}
              color={subColor}
            />
            <KpiCard
              label="Taxa de Substituição"
              value={pp(sim.taxaSubstituicaoBruta)}
              sub={`Líquida: ${pp(sim.taxaSubstituicaoLiquida)} · Legal base: ${pp(sim.taxaSubstituicaoBrutaLegal)}`}
              color={subColor}
            />
            <KpiCard
              label="Fosso Mensal a Colmatar (12m)"
              value={<span className="money-blur">{ff(sim.fossoMensal12)}</span>}
              sub={<span>Meta {taxaAlvoLiquida}% líq. (<span className="money-blur">{ff(sim.rendimentoAlvoLiquido12)}</span>) · Cap. Alvo: <span className="money-blur">{fK(sim.capitalNecessario)}</span></span>}
              color={sim.fossoMensal12 > 0 ? T.amber : T.green}
            />
            <KpiCard
              label="Esforço Complementar (ETF/PPR)"
              value={sim.esforcoAdicionalMes > 0
                ? <span className="money-blur">+{ff(sim.esforcoAdicionalMes)}<span style={{ fontSize: 13, fontWeight: 500, color: T.textSub }}>/mês</span></span>
                : <span style={{ color: T.green }}>Coberto</span>
              }
              sub={<span>Total nec: <span className="money-blur">{ff(sim.aporteTotalNecessarioMes)}</span>/mês · Proj: <span className="money-blur">{fK(sim.capitalProjetadoNaReforma)}</span></span>}
              color={gapClosed ? T.green : T.rose}
            />
          </div>

          <div className="bento-grid">
            <Card style={{ gridColumn: "span 5", padding: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan }}>
                  Parâmetros da Carreira & Carteira (Valores Reais)
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    onClick={() => {
                      setCapitalAtual(capitalRealConectado);
                      setAporteMensal(aporteMensalApurado);
                    }}
                    title="Sincronizar com os valores atuais da carteira de investimentos"
                    style={{
                      background: "rgba(0,245,212,0.1)", border: `1px solid ${T.cyan}50`, color: T.cyan,
                      borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 700, cursor: "pointer",
                    }}
                  >
                    ⚡ Auto-Sincronizar Carteira
                  </button>
                  <InfoTip text="Todos os valores monetários são projetados a preços constantes de hoje (termos reais)." />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <Slider label="Idade Atual" value={idadeAtual} min={18} max={64} step={1} onChange={v => { setIdadeAtual(v); setIdadeInicio(prev => Math.min(prev, v)); }} fmtFn={v => `${v} anos`} color={T.cyan} />
                <Slider label="Início Descontos" value={idadeInicio} min={16} max={idadeAtual} step={1} onChange={setIdadeInicio} fmtFn={v => `${v} anos`} color={T.cyan} />
                <Slider label="Idade Reforma Pretendida" value={idadeReforma} min={60} max={70} step={0.25} onChange={setIdadeReforma} fmtFn={formatIdadeAnosMeses} color={T.violet} />
                <Slider label="Salário Bruto Atual (×14)" value={salarioBruto} min={870} max={10000} step={50} onChange={setSalarioBruto} fmtFn={ff} color={T.green} />
                <Slider label="Cresc. Salarial Real / ano" value={crescSalReal} min={-1} max={5} step={0.1} onChange={setCrescSalReal} fmtFn={v => `${v.toFixed(1)}%`} color={T.teal} />
                <Slider label="Inflação Média / ano" value={inflacaoAnual} min={0.5} max={6} step={0.1} onChange={setInflacaoAnual} fmtFn={v => `${v.toFixed(1)}%`} color={T.amber} />
                <Slider label="Capital Atual (ETF / PPR)" value={capitalAtual} min={0} max={250000} step={1000} onChange={setCapitalAtual} fmtFn={fK} color={T.violet} />
                <Slider label="Aporte Mensal Atual" value={aporteMensal} min={0} max={3000} step={25} onChange={setAporteMensal} fmtFn={ff} color={T.violet} />
                <Slider label="Retorno Real Carteira / ano" value={retornoRealCarteira} min={1} max={10} step={0.2} onChange={setRetornoRealCarteira} fmtFn={v => `${v.toFixed(1)}%`} color={T.green} />
                <Slider label="Safe Withdrawal Rate (SWR)" value={swrAnual} min={2.5} max={5.5} step={0.1} onChange={setSwrAnual} fmtFn={v => `${v.toFixed(1)}%`} color={T.amber} />
                <Slider label="Meta Substituição Líquida" value={taxaAlvoLiquida} min={50} max={110} step={5} onChange={setTaxaAlvoLiquida} fmtFn={v => `${v}%`} color={T.cyan} />
                <Slider label="Horizonte Reforma (Anos)" value={anosNaReforma} min={10} max={35} step={1} onChange={setAnosNaReforma} fmtFn={v => `${v} anos`} color={T.textSub} />
              </div>
            </Card>

            <Card style={{ gridColumn: "span 7", padding: 24, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.violet }}>
                    Auditoria Actuarial · Segurança Social vs. Capitalização
                  </div>
                  <Badge color={sim.base.elegivel ? T.green : T.rose}>
                    {sim.base.elegivel ? `${sim.carreira.anosTotais} anos carreira · ${sim.base.regra}` : "Carreira < 15 anos"}
                  </Badge>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 18 }}>
                  <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 10, color: T.textSub }}>Rem. Referência (RR)</div>
                    <div className="money-blur" style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>{ff(sim.carreira.rrMensal)}</div>
                  </div>
                  <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 10, color: T.textSub }}>Último Salário Real</div>
                    <div className="money-blur" style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>{ff(sim.carreira.ultimoSalarioReal)}</div>
                  </div>
                  <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 10, color: T.textSub }}>Idade Pessoal / Normal</div>
                    <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4, color: T.cyan }}>
                      {formatIdadeAnosMeses(sim.idadePessoal)} / {formatIdadeAnosMeses(sim.idadeNormal)}
                    </div>
                  </div>
                  <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 10, color: T.textSub }}>Ajuste Antec. / Bonif.</div>
                    <div style={{ fontSize: 15, fontWeight: 800, marginTop: 4, color: sim.mesesAntecipacao > 0 ? T.rose : sim.mesesAdiamento > 0 ? T.green : T.text }}>
                      {sim.mesesAntecipacao > 0
                        ? `-${(sim.mesesAntecipacao * 0.5).toFixed(1)}% (${sim.mesesAntecipacao}m)`
                        : sim.mesesAdiamento > 0
                        ? `+${((sim.fatorAjusteIdade - 1) * 100).toFixed(1)}% (${sim.mesesAdiamento}m)`
                        : "0,0% (Normal)"}
                    </div>
                  </div>
                </div>

                <TableHeader
                  columns={["Escalão (IAS = €537,13)", "Taxa Anual", "Parcela RR", "Pensão Base/mês"]}
                  gridTemplateColumns="1.6fr 0.8fr 1fr 1fr"
                />
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {sim.base.escaloes.map((esc, idx) => (
                    <TableRow key={esc.id} index={idx} gridTemplateColumns="1.6fr 0.8fr 1fr 1fr" style={{ padding: "9px 14px" }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{esc.label}</div>
                      <div style={{ fontSize: 12, color: T.cyan, fontWeight: 700 }}>{(esc.rate * 100).toFixed(2)}%</div>
                      <div className="money-blur" style={{ fontSize: 12, color: T.textSub }}>{ff(esc.parcelaEuros)}</div>
                      <div className="money-blur" style={{ fontSize: 12, fontWeight: 700 }}>{ff(esc.pensaoParcela)}</div>
                    </TableRow>
                  ))}
                </div>
              </div>

              <div style={{
                marginTop: 18, padding: "14px 16px", borderRadius: 12,
                background: `${T.violet}10`, border: `1px solid ${T.violet}30`,
                display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12,
              }}>
                <div>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase" }}>TSU Total Carreira (34,75%)</div>
                  <div className="money-blur" style={{ fontSize: 16, fontWeight: 800, marginTop: 3 }}>{fK(sim.carreira.totalTSUTotal)}</div>
                  <div style={{ fontSize: 10, color: T.textMuted }}>Só trabalhador (11%): <span className="money-blur">{fK(sim.carreira.totalTSUTrabalhador)}</span></div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase" }}>TIR Real Implícita PAYG (34,75%)</div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginTop: 3, color: (sim.tirTotalPAYG ?? 0) < retornoRealCarteira / 100 ? T.amber : T.green }}>
                    {sim.tirTotalPAYG != null ? `${(sim.tirTotalPAYG * 100).toFixed(2)}% / ano` : "—"}
                  </div>
                  <div style={{ fontSize: 10, color: T.textMuted }}>vs. {retornoRealCarteira.toFixed(1)}% real em carteira</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase" }}>TIR Real Sobre Quota 11%</div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginTop: 3, color: T.cyan }}>
                    {sim.tirTrabPAYG != null ? `${(sim.tirTrabPAYG * 100).toFixed(2)}% / ano` : "—"}
                  </div>
                  <div style={{ fontSize: 10, color: T.textMuted }}>Horizonte {anosNaReforma}a pós-reforma</div>
                </div>
              </div>
            </Card>
          </div>

          <div className="bento-grid">
            <Card style={{ gridColumn: "span 6", padding: 24 }}>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan, marginBottom: 4 }}>
                Pensão Mensal por Idade de Reforma (×14m)
              </div>
              <div style={{ fontSize: 11, color: T.textSub, marginBottom: 14 }}>
                Penalização de 0,5%/mês + FS antes da idade pessoal vs. bonificação até aos 70 anos
              </div>
              <div style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={sim.curvaIdades} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke={T.gridStroke} vertical={false} />
                    <XAxis dataKey="idade" stroke={T.textMuted} tick={{ fontSize: 11 }} />
                    <YAxis stroke={T.textMuted} tick={{ fontSize: 11 }} tickFormatter={v => `€${Math.round(v)}`} />
                    <Tooltip content={<ChartTooltipBox />} />
                    <Bar dataKey="pensaoLegal" name="Pensão Estatutária (DL 187/2007)" fill={T.cyan} radius={[6, 6, 0, 0]} />
                    <Bar dataKey="pensaoAgeing" name="Cenário Ageing Report (2050)" fill={T.rose} radius={[6, 6, 0, 0]} />
                    <Line type="monotone" dataKey="pensaoComCarteira" name="Pensão + Carteira ETF/PPR" stroke={T.green} strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="ultimoSalario" name="Último Salário Real" stroke={T.amber} strokeDasharray="4 4" strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card style={{ gridColumn: "span 6", padding: 24 }}>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green, marginBottom: 4 }}>
                Trajetória da Carteira Complementar vs. Fosso Alvo
              </div>
              <div style={{ fontSize: 11, color: T.textSub, marginBottom: 14 }}>
                Capital acumulado a {retornoRealCarteira.toFixed(1)}%/ano real face ao capital necessário para {taxaAlvoLiquida}% do rendimento líquido
              </div>
              <div style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sim.trajetoCarteira} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradPensaoCap" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={T.green} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={T.green} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={T.gridStroke} vertical={false} />
                    <XAxis dataKey="idade" stroke={T.textMuted} tick={{ fontSize: 11 }} tickFormatter={v => `${v}a`} />
                    <YAxis stroke={T.textMuted} tick={{ fontSize: 11 }} tickFormatter={fK} />
                    <Tooltip content={<ChartTooltipBox />} />
                    <ReferenceLine y={sim.capitalNecessario} stroke={T.amber} strokeDasharray="5 5" label={{ value: `Alvo ${fK(sim.capitalNecessario)}`, fill: T.amber, fontSize: 10, position: "insideTopLeft" }} />
                    <Area type="monotone" dataKey="capitalCarteira" name="Carteira ETF / PPR Projetada" stroke={T.green} strokeWidth={2.5} fill="url(#gradPensaoCap)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 3: LABORATÓRIO DE CENÁRIOS ("E SE...")
         ══════════════════════════════════════════════════════════════════ */}
      {activeTab === "whatif" && (
        <WhatIfAndComparator baseCfg={baseCfgForWhatIf} basePlan={plan} T={T} />
      )}
    </div>
  );
}
