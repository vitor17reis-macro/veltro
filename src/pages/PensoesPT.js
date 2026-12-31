import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { withAlpha } from "../theme";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import {
  Card, KpiCard, PageHeader, PageShell, Badge,
} from "../components/ui";
import VeltroTabs from "../components/VeltroTabs";
import {
  ff, fmt,
  calcMonteCarloFIRE,
  calcFatorAporteParaProbabilidade, calcCoastFire, calcSequenceRisk,
} from "../engine";
import {
  PT_PENSION_CONSTANTS, simularPensaoPortugal, calcFireBridgeSimulation,
  buildUnifiedFireAssumptions,
} from "../engine/pensoesPT";
import {
  safeNum, clamp, IRS_HOLDING_OPTS, FUTURE_SCENARIOS,
  calcAutoFireAge, PillGroup,
} from "./pensoes/pensoesHelpers";
import PensoesFireTab from "./pensoes/PensoesFireTab";
import PensoesBridgeTab from "./pensoes/PensoesBridgeTab";
import PensoesSegSocialTab from "./pensoes/PensoesSegSocialTab";

export { calcAutoFireAge };

export default function PensoesPT() {
  const ctx = useApp();
  const { showToast } = useToast();
  const {
    T, cfg, plan, planRealista, accumRealData,
    sp500MarketValue, portfolioMarketTotal, preferencias, savePreferencias,
    crossover, inflationAdjusted, sequenceRisk,
  } = ctx || {};

  const activePlan = planRealista || plan;
  const nowYear = new Date().getFullYear();
  const birthYear = safeNum(preferencias?.birthYear, nowYear - 30);
  const idadeDerivada = clamp(nowYear - birthYear, 18, 65);
  const saved = preferencias?.pensoesPT || {};

  const [activeTab, setActiveTab] = useState("fire");
  const [baseValores, setBaseValores] = useState("real"); // "real" (Preços de Hoje) | "nominal"
  const [horizonteModo, setHorizonteModo] = useState("reforma"); // "reforma" (67a) | "fire" (Data FIRE do Plano)
  const [syncWithPlan, setSyncWithPlan] = useState(true);
  const [showOrigemDetail, setShowOrigemDetail] = useState(false);

  // Single Source of Truth (SSOT) — ligado diretamente a "O Meu Plano"
  const ssot = useMemo(() => buildUnifiedFireAssumptions({
    cfg,
    activePlan,
    accumRealData: accumRealData || {},
    realKeys: ctx?.realKeys || [],
    portfolioMarketTotal,
    sp500MarketValue,
    inflationAdjusted,
    preferencias,
    horizonteModo,
  }), [cfg, activePlan, accumRealData, ctx?.realKeys, portfolioMarketTotal, sp500MarketValue, inflationAdjusted, preferencias, horizonteModo]);

  // ── Parâmetros Seg. Social PT & Complemento (persistíveis em preferencias.pensoesPT) ──
  const [idadeAtual, setIdadeAtual] = useState(() => clamp(saved.idadeAtual ?? idadeDerivada, 18, 65));
  const [idadeInicio, setIdadeInicio] = useState(() => clamp(saved.idadeInicio ?? Math.max(18, idadeDerivada - 4), 16, 45));
  const [idadeReforma, setIdadeReforma] = useState(() => clamp(saved.idadeReforma ?? Math.round(PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS), 60, 70));
  const [salarioBruto, setSalarioBruto] = useState(() => {
    const liq = safeNum(cfg?.sal, 1500);
    return clamp(saved.salarioBruto ?? Math.round((liq / 0.76) / 50) * 50, 870, 12000);
  });
  const [crescSalReal, setCrescSalReal] = useState(() => clamp(saved.crescSalReal ?? (safeNum(cfg?.grow, 0.02) * 100), 0, 6));
  const [inflacaoAnual, setInflacaoAnual] = useState(() => clamp(saved.inflacaoAnual ?? 2.2, 0, 6));
  const [retornoReal, setRetornoReal] = useState(() => clamp(saved.retornoReal ?? Math.max(1, (safeNum(cfg?.sp_ret, 0.07) * 100) - 2.2), 0, 10));
  const [capitalAtual, setCapitalAtual] = useState(() => Math.max(0, Math.round(saved.capitalAtual ?? safeNum(portfolioMarketTotal, safeNum(sp500MarketValue, 0)))));
  const [aporteMensal, setAporteMensal] = useState(() => {
    const baseAporte = Math.round(safeNum(cfg?.sal, 1500) * safeNum(cfg?.sp_pct, 0.15));
    return clamp(saved.aporteMensal ?? baseAporte, 0, 5000);
  });
  const [swrAnual] = useState(() => clamp(saved.swrAnual ?? 3.8, 2.5, 5.5));
  const [substituicaoAlvo, setSubstituicaoAlvo] = useState(() => clamp(saved.substituicaoAlvo ?? 80, 50, 100));
  const [aplicarFS, setAplicarFS] = useState(() => saved.aplicarFS ?? true);
  const [cenarioAgeing, setCenarioAgeing] = useState(() => saved.cenarioAgeing ?? true);
  const [showLegalDetail, setShowLegalDetail] = useState(false);

  // ── Cenário de Evolução Futura & Ponte FIRE (Idade FIRE 100% Automática) ────
  const [cenarioFuturo, setCenarioFuturo] = useState(() => saved.cenarioFuturo ?? "base");
  const [showAdvancedSS, setShowAdvancedSS] = useState(false);
  const [bridgeDespesa, setBridgeDespesa] = useState(() => clamp(saved.bridgeDespesa ?? safeNum(cfg?.fire_desp, 1500), 600, 5000));
  const [bridgeEstrategia, setBridgeEstrategia] = useState(() => saved.bridgeEstrategia ?? "bengen");
  const [bridgeIrsId, setBridgeIrsId] = useState(() => saved.bridgeIrsId ?? "gt8");

  // ── Monte Carlo & Solver ────────────────────────────────────────────────────
  const [mcVol, setMcVol] = useState(15);
  const [mcComInflacao, setMcComInflacao] = useState(true);
  const [mcModoRetorno, setMcModoRetorno] = useState("aritmetico");
  const [mcResultado, setMcResultado] = useState(null);
  const [mcRunning, setMcRunning] = useState(false);
  const [solverRes, setSolverRes] = useState(null);
  const [mcLastRun, setMcLastRun] = useState(null);
  const mcTimerRef = useRef(null);
  const mcRunCountRef = useRef(0);

  useEffect(() => () => {
    if (mcTimerRef.current) clearTimeout(mcTimerRef.current);
  }, []);

  // Single Source of Truth: sincroniza parâmetros sempre que "O Meu Plano" ou o Portfólio muda
  useEffect(() => {
    if (!syncWithPlan || !ssot) return;
    setIdadeAtual(ssot.idadeAtual);
    setSalarioBruto(ssot.salarioBrutoEstimado);
    setCrescSalReal(Math.round(ssot.crescSalRealAnual * 1000) / 10);
    setInflacaoAnual(Math.round(ssot.inflacaoAnual * 1000) / 10);
    setRetornoReal(Math.round(ssot.retornoRealAnual * 1000) / 10);
    setCapitalAtual(Math.max(0, Math.round(ssot.capitalAtual)));
    setAporteMensal(clamp(ssot.aporteMensalPlano, 0, 5000));
    setBridgeDespesa(clamp(Math.round(ssot.despesaMensalFire), 600, 5000));
  }, [syncWithPlan, ssot]);

  const scenarioObj = FUTURE_SCENARIOS.find(sc => sc.id === cenarioFuturo) || FUTURE_SCENARIOS[1];
  const retornoRealEfetivo = clamp(retornoReal + scenarioObj.deltaRet, 0.5, 10);
  const crescSalRealEfetivo = clamp(crescSalReal + scenarioObj.deltaCresc, 0, 6);

  const autoFireCalc = useMemo(() => calcAutoFireAge({
    idadeAtual,
    capitalAtual,
    aporteMensal,
    retornoRealAnual: retornoRealEfetivo / 100,
    crescSalRealAnual: crescSalRealEfetivo / 100,
    despesaMensalAlvo: bridgeDespesa,
    baseDespesa: ssot?.despesaMensalFire,
    baseIdadeFire: ssot?.idadeFirePlano,
    isBaseScenario: cenarioFuturo === "base" && syncWithPlan,
  }), [idadeAtual, capitalAtual, aporteMensal, retornoRealEfetivo, crescSalRealEfetivo, bridgeDespesa, ssot?.despesaMensalFire, ssot?.idadeFirePlano, cenarioFuturo, syncWithPlan]);

  const bridgeIdadeFire = autoFireCalc.idadeFire;
  // Nunca injetar capital alvo fictício (ex: €450k) se o alvo não for atingido até aos 75 anos
  const bridgeCapital = autoFireCalc.atingido ? autoFireCalc.capitalAlvo : Math.max(0, autoFireCalc.capitalProjetado);
  const bridgeRetornoReal = retornoRealEfetivo;

  const patrimonioInvestidoAtual = useMemo(() => {
    const pTotal = safeNum(portfolioMarketTotal, 0);
    const spTotal = safeNum(sp500MarketValue, 0);
    if (pTotal > 0) return pTotal;
    if (spTotal > 0) return spTotal;
    const keys = ctx?.realKeys || [];
    const lastReal = keys.length > 0 ? accumRealData?.[keys[keys.length - 1]] : null;
    return safeNum(lastReal?.sp, safeNum(activePlan?.monthly?.[0]?.sp, 0));
  }, [portfolioMarketTotal, sp500MarketValue, ctx?.realKeys, accumRealData, activePlan]);

  const fireTargetSemCasa = Math.max(1, safeNum(activePlan?.fire_n1, safeNum(cfg?.fire_desp, 1500) * 12 * 25));
  const fireTargetComCasa = Math.max(1, safeNum(activePlan?.fire_n2, safeNum(cfg?.fire_desp2, 1200) * 12 * 25));
  const progressoFirePct = clamp((patrimonioInvestidoAtual / fireTargetSemCasa) * 100, 0, 100);

  const coastFire = useMemo(() => {
    if (!activePlan) return null;
    try {
      return calcCoastFire(activePlan, accumRealData || {}, ctx?.realKeys || [], Math.max(0.01, safeNum(cfg?.sp_ret, 0.07)));
    } catch {
      return null;
    }
  }, [activePlan, accumRealData, ctx?.realKeys, cfg]);

  // Simulação Seg. Social PT (cenário escolhido + comparação Base vs Ageing)
  const simSS = useMemo(() => simularPensaoPortugal({
    idadeAtual,
    idadeInicioDescontos: Math.min(idadeInicio, idadeAtual),
    idadeReforma,
    salarioBrutoMensal: salarioBruto,
    crescSalReal: crescSalRealEfetivo / 100,
    inflacaoAnual: inflacaoAnual / 100,
    retornoRealCarteira: retornoRealEfetivo / 100,
    capitalAtualComplementar: capitalAtual,
    aporteMensalAtual: aporteMensal,
    swrAnual: swrAnual / 100,
    taxaSubstituicaoAlvoLiquida: substituicaoAlvo / 100,
    aplicarFatorSustentabilidade: aplicarFS,
    cenarioAgeingReport: cenarioAgeing,
    anosNaReforma: 22,
  }), [
    idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalRealEfetivo,
    inflacaoAnual, retornoRealEfetivo, capitalAtual, aporteMensal, swrAnual,
    substituicaoAlvo, aplicarFS, cenarioAgeing,
  ]);

  const simSSBase = useMemo(() => simularPensaoPortugal({
    idadeAtual,
    idadeInicioDescontos: Math.min(idadeInicio, idadeAtual),
    idadeReforma,
    salarioBrutoMensal: salarioBruto,
    crescSalReal: crescSalRealEfetivo / 100,
    inflacaoAnual: inflacaoAnual / 100,
    retornoRealCarteira: retornoRealEfetivo / 100,
    capitalAtualComplementar: capitalAtual,
    aporteMensalAtual: aporteMensal,
    swrAnual: swrAnual / 100,
    taxaSubstituicaoAlvoLiquida: substituicaoAlvo / 100,
    aplicarFatorSustentabilidade: aplicarFS,
    cenarioAgeingReport: false,
    anosNaReforma: 22,
  }), [
    idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalRealEfetivo,
    inflacaoAnual, retornoRealEfetivo, capitalAtual, aporteMensal, swrAnual,
    substituicaoAlvo, aplicarFS,
  ]);

  const simSSAgeing = useMemo(() => simularPensaoPortugal({
    idadeAtual,
    idadeInicioDescontos: Math.min(idadeInicio, idadeAtual),
    idadeReforma,
    salarioBrutoMensal: salarioBruto,
    crescSalReal: crescSalRealEfetivo / 100,
    inflacaoAnual: inflacaoAnual / 100,
    retornoRealCarteira: retornoRealEfetivo / 100,
    capitalAtualComplementar: capitalAtual,
    aporteMensalAtual: aporteMensal,
    swrAnual: swrAnual / 100,
    taxaSubstituicaoAlvoLiquida: substituicaoAlvo / 100,
    aplicarFatorSustentabilidade: aplicarFS,
    cenarioAgeingReport: true,
    anosNaReforma: 22,
  }), [
    idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalRealEfetivo,
    inflacaoAnual, retornoRealEfetivo, capitalAtual, aporteMensal, swrAnual,
    substituicaoAlvo, aplicarFS,
  ]);

  // FIRE Bridge & SWR
  const irsOpt = IRS_HOLDING_OPTS.find(o => o.id === bridgeIrsId) || IRS_HOLDING_OPTS[3];
  const fireBridge = useMemo(() => calcFireBridgeSimulation({
    idadeAtual,
    idadeFIRE: bridgeIdadeFire,
    idadeSegSocial: idadeReforma,
    capitalNoFIRE: bridgeCapital,
    despesaMensalAlvo: bridgeDespesa,
    pensaoLiquidaMensal12: safeNum(simSS?.pensaoEfetivaLiquida12, 0),
    retornoReal: bridgeRetornoReal / 100,
    estrategiaSWR: bridgeEstrategia,
    taxaIRS: irsOpt.taxa,
    fracaoMaisValia: 0.60,
    anosHorizonteTotal: Math.max(25, 92 - bridgeIdadeFire),
  }), [idadeAtual, bridgeIdadeFire, idadeReforma, bridgeCapital, bridgeDespesa, simSS, bridgeRetornoReal, bridgeEstrategia, irsOpt.taxa]);

  // Monte Carlo runner (assinaturas exatas: 5 args MC, 6 args Solver com probAlvo em 0..1)
  const runMonteCarlo = useCallback((nSims = 10000, { isManual = true } = {}) => {
    if (!activePlan || !cfg) return;
    setMcRunning(true);
    if (mcTimerRef.current) clearTimeout(mcTimerRef.current);
    mcTimerRef.current = setTimeout(() => {
      try {
        if (isManual) mcRunCountRef.current += 1;
        const seed = 20260920 + (isManual ? mcRunCountRef.current * 7919 : 0);
        const vol = clamp(mcVol, 5, 35) / 100;
        const realMap = accumRealData || {};
        const rKeys = ctx?.realKeys || [];
        const infMC = mcComInflacao ? ssot.inflacaoAnual : 0;
        const res = calcMonteCarloFIRE(activePlan, cfg, realMap, rKeys, {
          nSims,
          volatilidadeAnual: vol,
          inflacaoAnual: infMC,
          modoRetorno: mcModoRetorno,
          horizonteMeses: ssot.horizonteMeses,
          spInicialOverride: ssot.capitalAtual,
          seed,
        });
        setMcResultado(res);
        setMcLastRun(new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        if (res && safeNum(res.probabilidade, 0) < 0.90) {
          const sol = calcFatorAporteParaProbabilidade(activePlan, cfg, realMap, rKeys, 0.90, {
            volatilidadeAnual: vol,
            inflacaoAnual: infMC,
            modoRetorno: mcModoRetorno,
            horizonteMeses: ssot.horizonteMeses,
            spInicialOverride: ssot.capitalAtual,
            nSims: 600,
            iteracoes: 10,
            seed,
          });
          setSolverRes(sol);
        } else {
          setSolverRes(null);
        }
        if (isManual) {
          showToast(`✓ ${nSims.toLocaleString("pt-PT")} cenários simulados (vol. ${mcVol}%)`, "success");
        }
      } catch {
        setMcResultado(null);
        setSolverRes(null);
      } finally {
        setMcRunning(false);
      }
    }, isManual ? 30 : 80);
  }, [activePlan, cfg, mcVol, mcComInflacao, mcModoRetorno, ssot.inflacaoAnual, ssot.horizonteMeses, ssot.capitalAtual, accumRealData, ctx?.realKeys, showToast]);

  // Preview ligeiro não-bloqueante ao entrar ou ao mexer nos parâmetros (evita travar a abertura da página)
  useEffect(() => {
    if (!activePlan || !cfg) return undefined;
    const t = setTimeout(() => {
      runMonteCarlo(1500, { isManual: false });
    }, 90);
    return () => {
      clearTimeout(t);
      if (mcTimerRef.current) clearTimeout(mcTimerRef.current);
    };
  }, [activePlan, cfg, mcVol, mcComInflacao, mcModoRetorno, runMonteCarlo]);

  // Sequence of Returns Risk alinhado ao MESMO horizonte, aportes e capital do Monte Carlo & Plano
  const unifiedSequenceRisk = useMemo(() => {
    if (!activePlan || !cfg) return sequenceRisk;
    try {
      return calcSequenceRisk(cfg, {
        plan: activePlan,
        accumRealData: accumRealData || {},
        realKeys: ctx?.realKeys || [],
        horizonteMeses: ssot.horizonteMeses,
        spInicialOverride: ssot.capitalAtual,
        inflacaoAnual: ssot.inflacaoAnual,
      });
    } catch {
      return sequenceRisk;
    }
  }, [activePlan, cfg, accumRealData, ctx?.realKeys, ssot.horizonteMeses, ssot.capitalAtual, ssot.inflacaoAnual, sequenceRisk]);

  const handleGuardarPrefs = async () => {
    if (!savePreferencias) return;
    const ok = await savePreferencias({
      pensoesPT: {
        idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalReal,
        inflacaoAnual, retornoReal, capitalAtual, aporteMensal, swrAnual,
        substituicaoAlvo, aplicarFS, cenarioAgeing, cenarioFuturo,
        bridgeDespesa, bridgeEstrategia, bridgeIrsId,
      },
    });
    if (ok === false) {
      showToast("Erro ao guardar parâmetros de Reforma & FIRE", "error");
    } else {
      showToast("✓ Parâmetros de Reforma & FIRE guardados", "success");
    }
  };

  const handleSyncCarteira = () => {
    setSyncWithPlan(true);
    setCapitalAtual(Math.max(0, Math.round(ssot.capitalAtual)));
    setAporteMensal(clamp(ssot.aporteMensalPlano, 0, 5000));
    showToast(`✓ Sincronizado com O Meu Plano: ${ff(ssot.capitalAtual)} · ${ff(ssot.aporteMensalPlano)}/mês`, "success");
  };

  if (!ctx || !T) return null;

  const probMC = safeNum(mcResultado?.probabilidade, 0) * 100;
  const mcVerdict = probMC >= 85
    ? { label: "Plano Robusto", color: T.green, desc: "Alta probabilidade de atingir o objetivo FIRE mesmo em mercados adversos." }
    : probMC >= 65
      ? { label: "Zona de Atenção", color: T.amber, desc: "Viável, mas vulnerável a quedas prolongadas — aumentar aporte ou prazo dá margem de segurança." }
      : { label: "Risco Elevado", color: T.rose, desc: "Com a volatilidade atual, o plano tem margem curta — vê a recomendação do Solver abaixo." };

  const iasAtivo = PT_PENSION_CONSTANTS.IAS_2026;
  const fsAtivo = PT_PENSION_CONSTANTS.FS_2026;
  const idadeNormalAtiva = PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS;

  return (
    <PageShell gap={20}>
      {/* ── CABEÇALHO + SUB-ABAS SEMPRE IMEDIATAMENTE ABAIXO ─────────────── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <PageHeader
          eyebrow="Independência Financeira · Monte Carlo · Segurança Social PT"
          title="REFORMA & FIRE"
        />
        <button
          type="button"
          onClick={handleGuardarPrefs}
          style={{
            padding: "9px 14px",
            borderRadius: T.radiusSm || 8,
            background: `${withAlpha(T.accent, 9)}`,
            border: `1px solid ${withAlpha(T.accent, 33)}`,
            color: T.accent,
            fontSize: 11,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Guardar Parâmetros
        </button>
      </div>

      <VeltroTabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "fire",   label: "FIRE & Monte Carlo" },
          { id: "bridge", label: "FIRE Bridge & SWR" },
          { id: "ss",     label: "Pensão Seg. Social PT" },
        ]}
      />

      {/* ── SINGLE SOURCE OF TRUTH: ORIGEM DOS DADOS & PRESSUPOSTOS ATIVOS ── */}
      <Card style={{ padding: "14px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Badge color={syncWithPlan ? T.green : T.amber}>
              {syncWithPlan ? "✓ Ligado a O Meu Plano" : "✎ Simulação personalizada"}
            </Badge>
            <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>
              Origem dos dados & Pressupostos ativos
            </span>
            <span style={{ fontSize: 11, color: T.textSub }}>
              Base: <strong style={{ color: T.cyan }}>{baseValores === "real" ? "Preços de Hoje (Real)" : `Nominais (${ssot.horizonteAno})`}</strong> · Horizonte: <strong style={{ color: T.text }}>{ssot.horizonteAno} ({ssot.horizonteIdade}a)</strong>
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <PillGroup
              options={[
                { id: "real", label: "Preços de Hoje (Real)", desc: "Remove o efeito da inflação para mostrar poder de compra real" },
                { id: "nominal", label: "Nominais (Futuros)", desc: "Mostra euros futuros na data do horizonte" },
              ]}
              active={baseValores}
              onChange={setBaseValores}
              T={T}
            />
            <PillGroup
              options={[
                { id: "reforma", label: `Reforma (${ssot.idadeReformaLegal}a)`, desc: "Avalia todos os gráficos até à idade legal de reforma PT" },
                { id: "fire", label: `Alvo FIRE (${Math.round(ssot.idadeFirePlano)}a)`, desc: "Avalia todos os gráficos na data FIRE prevista no Plano" },
              ]}
              active={horizonteModo}
              onChange={setHorizonteModo}
              T={T}
            />
            {!syncWithPlan && (
              <button
                type="button"
                onClick={handleSyncCarteira}
                style={{
                  padding: "6px 11px", borderRadius: T.radiusSm || 8,
                  border: `1px solid ${withAlpha(T.cyan, 40)}`, background: `${withAlpha(T.cyan, 9)}`,
                  color: T.cyan, fontSize: 11, fontWeight: 700, cursor: "pointer",
                }}
              >
                ↻ Sincronizar com O Meu Plano
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowOrigemDetail(v => !v)}
              style={{
                padding: "6px 10px", borderRadius: T.radiusSm || 8,
                border: `1px solid ${T.border}`, background: T.bgInput,
                color: T.textSub, fontSize: 11, fontWeight: 700, cursor: "pointer",
              }}
            >
              {showOrigemDetail ? "Ocultar detalhe ▲" : "Ver origem dos dados ▼"}
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.border}`, fontSize: 11, color: T.textSub }}>
          <span>Capital: <strong className="v-num money-blur" style={{ color: T.text }}>{ff(ssot.capitalAtual)}</strong></span>
          <span>Aporte Plano: <strong className="v-num money-blur" style={{ color: T.text }}>{ff(ssot.aporteMensalPlano)}/mês</strong></span>
          <span>Retorno Nominal: <strong className="v-num" style={{ color: T.text }}>{(ssot.retornoNominalAnual * 100).toFixed(1)}%</strong></span>
          <span>Inflação: <strong className="v-num" style={{ color: T.text }}>{(ssot.inflacaoAnual * 100).toFixed(1)}%</strong></span>
          <span>Retorno Real (acima da inflação): <strong className="v-num" style={{ color: T.green }}>{(ssot.retornoRealAnual * 100).toFixed(2)}%</strong></span>
          <span>Alvo FIRE: <strong className="v-num money-blur" style={{ color: T.cyan }}>{ff(baseValores === "real" ? ssot.alvoFireReal : ssot.alvoFireNominalHorizonte)}</strong></span>
        </div>

        {showOrigemDetail && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 8, marginTop: 12 }}>
            {ssot.origemDados.map((item) => (
              <div key={item.id} style={{ padding: "8px 10px", borderRadius: 8, background: T.bgInput, border: `1px solid ${T.border}` }}>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.04em" }}>{item.campo}</div>
                <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.text, marginTop: 2 }}>
                  {item.formato === "eur" ? ff(item.valor)
                    : item.formato === "eurMes" ? `${ff(item.valor)}/mês`
                    : item.formato === "pct" ? `${Number(item.valor).toFixed(2)}%`
                    : item.valor}
                </div>
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>{item.origem}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ── FAIXA EXECUTIVA DE 4 KPIs (LIGAÇÃO DIRETA AO PLANO + CARTEIRA + SS PT) ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
        <KpiCard
          label="Data FIRE Estimada (s/ Casa)"
          value={activePlan?.ms?.fnc?.date || "—"}
          sub={activePlan?.ms?.fnc?.age ? `Aos ${activePlan.ms.fnc.age} anos · Alvo ${fmt(fireTargetSemCasa)}` : `Alvo ${fmt(fireTargetSemCasa)}`}
          color={T.cyan}
        />
        <KpiCard
          label="Progresso FIRE Atual"
          value={`${progressoFirePct.toFixed(1)}%`}
          sub={`${ff(patrimonioInvestidoAtual)} de ${fmt(fireTargetSemCasa)}`}
          color={T.green}
        />
        <KpiCard
          label="Pensão Pública PT (12m equiv.)"
          value={ff(safeNum(simSS?.pensaoEfetivaLiquida12, 0))}
          sub={`Aos ${idadeReforma} anos · ${cenarioAgeing ? "Ageing 2050" : "Base"}`}
          color={T.violet}
        />
        <KpiCard
          label="Sucesso Monte Carlo"
          value={mcResultado ? `${probMC.toFixed(1)}%` : "—"}
          sub={mcResultado ? `${mcVerdict.label} · Vol. ${mcVol}%` : "A calcular..."}
          color={mcVerdict.color}
        />
      </div>

      {activeTab === "fire" && (
        <PensoesFireTab
          T={T}
          cfg={cfg}
          activePlan={activePlan}
          ssot={ssot}
          baseValores={baseValores}
          patrimonioInvestidoAtual={patrimonioInvestidoAtual}
          fireTargetSemCasa={fireTargetSemCasa}
          fireTargetComCasa={fireTargetComCasa}
          progressoFirePct={progressoFirePct}
          coastFire={coastFire}
          crossover={crossover}
          inflationAdjusted={inflationAdjusted}
          inflacaoAnual={inflacaoAnual}
          mcVol={mcVol}
          setMcVol={setMcVol}
          mcComInflacao={mcComInflacao}
          setMcComInflacao={setMcComInflacao}
          mcModoRetorno={mcModoRetorno}
          setMcModoRetorno={setMcModoRetorno}
          mcResultado={mcResultado}
          mcRunning={mcRunning}
          mcVerdict={mcVerdict}
          probMC={probMC}
          mcLastRun={mcLastRun}
          solverRes={solverRes}
          runMonteCarlo={runMonteCarlo}
          unifiedSequenceRisk={unifiedSequenceRisk}
        />
      )}

      {activeTab === "bridge" && (
        <PensoesBridgeTab
          T={T}
          fireBridge={fireBridge}
          bridgeIdadeFire={bridgeIdadeFire}
          idadeReforma={idadeReforma}
          bridgeDespesa={bridgeDespesa}
          setBridgeDespesa={setBridgeDespesa}
          irsOpt={irsOpt}
          simSS={simSS}
          bridgeCapital={bridgeCapital}
          bridgeRetornoReal={bridgeRetornoReal}
          cenarioFuturo={cenarioFuturo}
          setCenarioFuturo={setCenarioFuturo}
          bridgeEstrategia={bridgeEstrategia}
          setBridgeEstrategia={setBridgeEstrategia}
          bridgeIrsId={bridgeIrsId}
          setBridgeIrsId={setBridgeIrsId}
        />
      )}

      {activeTab === "ss" && (
        <PensoesSegSocialTab
          T={T}
          iasAtivo={iasAtivo}
          fsAtivo={fsAtivo}
          idadeNormalAtiva={idadeNormalAtiva}
          cenarioAgeing={cenarioAgeing}
          setCenarioAgeing={setCenarioAgeing}
          aplicarFS={aplicarFS}
          setAplicarFS={setAplicarFS}
          handleSyncCarteira={handleSyncCarteira}
          simSS={simSS}
          simSSBase={simSSBase}
          simSSAgeing={simSSAgeing}
          idadeAtual={idadeAtual}
          idadeInicio={idadeInicio}
          setIdadeInicio={setIdadeInicio}
          idadeReforma={idadeReforma}
          setIdadeReforma={setIdadeReforma}
          substituicaoAlvo={substituicaoAlvo}
          setSubstituicaoAlvo={setSubstituicaoAlvo}
          salarioBruto={salarioBruto}
          setSalarioBruto={setSalarioBruto}
          aporteMensal={aporteMensal}
          setAporteMensal={setAporteMensal}
          capitalAtual={capitalAtual}
          setCapitalAtual={setCapitalAtual}
          crescSalRealEfetivo={crescSalRealEfetivo}
          retornoRealEfetivo={retornoRealEfetivo}
          cenarioFuturo={cenarioFuturo}
          setCenarioFuturo={setCenarioFuturo}
          showAdvancedSS={showAdvancedSS}
          setShowAdvancedSS={setShowAdvancedSS}
          setSyncWithPlan={setSyncWithPlan}
          showLegalDetail={showLegalDetail}
          setShowLegalDetail={setShowLegalDetail}
        />
      )}
    </PageShell>
  );
}
