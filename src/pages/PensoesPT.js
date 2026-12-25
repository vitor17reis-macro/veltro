import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import {
  Card, KpiCard, Slider, InfoTip, PageHeader, PageShell, Badge, TableHeader, TableRow,
} from "../components/ui";
import VeltroTabs from "../components/VeltroTabs";
import VeltroCheckbox from "../components/VeltroCheckbox";
import VeltroChartTooltip from "../components/VeltroChartTooltip";
import {
  ff, fmt, pp, runPlan,
  calcFIREMetrics, calcMonteCarloFIRE,
  calcFatorAporteParaProbabilidade, calcCoastFire, calcSequenceRisk,
} from "../engine";
import {
  PT_PENSION_CONSTANTS, simularPensaoPortugal, calcFireBridgeSimulation,
  buildUnifiedFireAssumptions,
} from "../engine/pensoesPT";
import {
  ResponsiveContainer, ComposedChart, AreaChart, Area, Line, Bar, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from "recharts";
import {
  getXAxisProps, getYAxisProps, getChartGridProps, getCursorProps, getActiveDot,
} from "../components/charts/chartTheme";

const safeNum = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);
const clamp = (v, min, max) => Math.max(min, Math.min(max, safeNum(v, min)));

const IRS_HOLDING_OPTS = [
  { id: "lt2",   label: "≤ 2 anos",  taxa: 0.28,  desc: "Taxa liberatória padrão (28%)" },
  { id: "2a5",   label: "> 2–5 anos", taxa: 0.252, desc: "Exclusão 10% · Lei 31/2024 (25,2%)" },
  { id: "5a8",   label: "5–8 anos",  taxa: 0.224, desc: "Exclusão 20% · Lei 31/2024 (22,4%)" },
  { id: "gt8",   label: "≥ 8 anos",  taxa: 0.196, desc: "Exclusão 30% · Lei 31/2024 (19,6%)" },
];

const CH_COMISSAO_OPTS = [
  { id: "0",    label: "0% (Isenta)",     taxa: 0,    desc: "Sem comissão de reembolso antecipado" },
  { id: "0.5",  label: "0,5% (Variável)", taxa: 0.5,  desc: "Máximo legal taxa variável (+ 4% Imposto do Selo = 0,52%)" },
  { id: "2.0",  label: "2,0% (Fixa)",     taxa: 2.0,  desc: "Máximo legal taxa fixa (+ 4% Imposto do Selo = 2,08%)" },
];

const SWR_STRATEGIES = [
  { id: "bengen", label: "Regra Fixa (4%)", desc: "Retirada constante ajustada à inflação." },
  { id: "guyton", label: "Guyton-Klinger",  desc: "Guardrails dinâmicos ±10% em mercados extremos." },
  { id: "vpw",    label: "VPW Dinâmico",    desc: "Percentagem variável que acompanha horizonte e saldo." },
];

function PillGroup({ options, active, onChange, T }) {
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
              background: on ? `${T.accent}1a` : T.bgInput,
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

function SectionTitle({ title, subtitle, action, T }) {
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

export default function PensoesPT() {
  const ctx = useApp();
  const { showToast } = useToast();
  const {
    T, cfg, plan, planRealista, realData, accumRealData,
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
  const [swrAnual, setSwrAnual] = useState(() => clamp(saved.swrAnual ?? 3.8, 2.5, 5.5));
  const [substituicaoAlvo, setSubstituicaoAlvo] = useState(() => clamp(saved.substituicaoAlvo ?? 80, 50, 100));
  const [aplicarFS, setAplicarFS] = useState(() => saved.aplicarFS ?? true);
  const [cenarioAgeing, setCenarioAgeing] = useState(() => saved.cenarioAgeing ?? true);
  const [showLegalDetail, setShowLegalDetail] = useState(false);

  // ── Parâmetros FIRE Bridge & SWR ────────────────────────────────────────────
  const fireAgePlan = safeNum(activePlan?.ms?.fnc?.age, Math.min(58, idadeAtual + 20));
  const [bridgeIdadeFire, setBridgeIdadeFire] = useState(() => clamp(saved.bridgeIdadeFire ?? Math.round(fireAgePlan), Math.max(30, idadeAtual + 1), 65));
  const [bridgeDespesa, setBridgeDespesa] = useState(() => clamp(saved.bridgeDespesa ?? safeNum(cfg?.fire_desp, 1500), 500, 6000));
  const [bridgeCapital, setBridgeCapital] = useState(() => {
    const alvo = safeNum(activePlan?.fire_n1, safeNum(cfg?.fire_desp, 1500) * 12 * 25);
    return clamp(saved.bridgeCapital ?? Math.round(alvo / 5000) * 5000, 50000, 2000000);
  });
  const [bridgeRetornoReal, setBridgeRetornoReal] = useState(() => clamp(saved.bridgeRetornoReal ?? 4.5, 0, 9));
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

  // ── Laboratório "E Se..." & Amortizar vs Investir ──────────────────────────
  const [deltaAporte, setDeltaAporte] = useState(0);
  const [deltaRetorno, setDeltaRetorno] = useState(0);
  const [deltaDespesa, setDeltaDespesa] = useState(0);
  const [chCapital, setChCapital] = useState(10000);
  const [chTaxa, setChTaxa] = useState(3.5);
  const [chRetorno, setChRetorno] = useState(Math.round(safeNum(cfg?.sp_ret, 0.07) * 1000) / 10);
  const [chAnos, setChAnos] = useState(15);
  const [chComissaoId, setChComissaoId] = useState("0.5");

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
    setBridgeIdadeFire(clamp(Math.round(ssot.idadeFirePlano), Math.max(35, ssot.idadeAtual + 1), 65));
    setBridgeDespesa(clamp(Math.round(ssot.despesaMensalFire), 600, 5000));
    setBridgeCapital(clamp(Math.round(ssot.alvoFireReal / 10000) * 10000, 100000, 1500000));
    setBridgeRetornoReal(clamp(Math.round(ssot.retornoRealAnual * 400) / 4, 1, 8));
  }, [syncWithPlan, ssot]);

  // ── Cálculos Core ───────────────────────────────────────────────────────────
  const fireMetrics = useMemo(() => {
    if (!activePlan) return null;
    try {
      return calcFIREMetrics(realData || {}, activePlan, cfg?.sal, cfg?.desp);
    } catch {
      return null;
    }
  }, [activePlan, realData, cfg?.sal, cfg?.desp]);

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
    crescSalReal: crescSalReal / 100,
    inflacaoAnual: inflacaoAnual / 100,
    retornoRealCarteira: retornoReal / 100,
    capitalAtualComplementar: capitalAtual,
    aporteMensalAtual: aporteMensal,
    swrAnual: swrAnual / 100,
    taxaSubstituicaoAlvoLiquida: substituicaoAlvo / 100,
    aplicarFatorSustentabilidade: aplicarFS,
    cenarioAgeingReport: cenarioAgeing,
    anosNaReforma: 22,
  }), [
    idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalReal,
    inflacaoAnual, retornoReal, capitalAtual, aporteMensal, swrAnual,
    substituicaoAlvo, aplicarFS, cenarioAgeing,
  ]);

  const simSSBase = useMemo(() => simularPensaoPortugal({
    idadeAtual,
    idadeInicioDescontos: Math.min(idadeInicio, idadeAtual),
    idadeReforma,
    salarioBrutoMensal: salarioBruto,
    crescSalReal: crescSalReal / 100,
    inflacaoAnual: inflacaoAnual / 100,
    retornoRealCarteira: retornoReal / 100,
    capitalAtualComplementar: capitalAtual,
    aporteMensalAtual: aporteMensal,
    swrAnual: swrAnual / 100,
    taxaSubstituicaoAlvoLiquida: substituicaoAlvo / 100,
    aplicarFatorSustentabilidade: aplicarFS,
    cenarioAgeingReport: false,
    anosNaReforma: 22,
  }), [
    idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalReal,
    inflacaoAnual, retornoReal, capitalAtual, aporteMensal, swrAnual,
    substituicaoAlvo, aplicarFS,
  ]);

  const simSSAgeing = useMemo(() => simularPensaoPortugal({
    idadeAtual,
    idadeInicioDescontos: Math.min(idadeInicio, idadeAtual),
    idadeReforma,
    salarioBrutoMensal: salarioBruto,
    crescSalReal: crescSalReal / 100,
    inflacaoAnual: inflacaoAnual / 100,
    retornoRealCarteira: retornoReal / 100,
    capitalAtualComplementar: capitalAtual,
    aporteMensalAtual: aporteMensal,
    swrAnual: swrAnual / 100,
    taxaSubstituicaoAlvoLiquida: substituicaoAlvo / 100,
    aplicarFatorSustentabilidade: aplicarFS,
    cenarioAgeingReport: true,
    anosNaReforma: 22,
  }), [
    idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalReal,
    inflacaoAnual, retornoReal, capitalAtual, aporteMensal, swrAnual,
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

  // Laboratório "E Se..."
  const whatIfPlan = useMemo(() => {
    if (!cfg) return null;
    const baseSal = Math.max(1, safeNum(cfg.sal, 1500));
    const newSpPct = clamp(safeNum(cfg.sp_pct, 0.10) + (deltaAporte / baseSal), 0, 0.85);
    const newSpRet = clamp(safeNum(cfg.sp_ret, 0.07) + (deltaRetorno / 100), 0.01, 0.16);
    const newFireDesp = Math.max(400, safeNum(cfg.fire_desp, 1500) + deltaDespesa);
    const newFireDesp2 = Math.max(300, safeNum(cfg.fire_desp2, 1200) + deltaDespesa);
    try {
      return runPlan({
        ...cfg,
        sp_pct: newSpPct,
        sp_ret: newSpRet,
        fire_desp: newFireDesp,
        fire_desp2: newFireDesp2,
      });
    } catch {
      return null;
    }
  }, [cfg, deltaAporte, deltaRetorno, deltaDespesa]);

  // Amortizar CH vs Investir (sistema francês de prestação constante + comissão reembolso c/ 4% IS + IRS Lei 31/2024)
  const chComissaoOpt = CH_COMISSAO_OPTS.find(o => o.id === chComissaoId) || CH_COMISSAO_OPTS[1];
  const amortVsInv = useMemo(() => {
    const cap = clamp(chCapital, 0, 1000000);
    const txCh = clamp(chTaxa, 0, 15) / 100;
    const txInv = clamp(chRetorno, 0, 20) / 100;
    const anos = clamp(chAnos, 1, 40);
    const taxaIrs = anos >= 8 ? 0.196 : anos >= 5 ? 0.224 : anos > 2 ? 0.252 : 0.28;
    // Poupança real de juros em prestação constante (sistema francês) sobre a tranche amortizada
    const nMeses = anos * 12;
    const rMes = txCh / 12;
    const pmtTranche = rMes > 0
      ? cap * (rMes * Math.pow(1 + rMes, nMeses)) / (Math.pow(1 + rMes, nMeses) - 1)
      : cap / nMeses;
    const jurosPoupadosBrutos = Math.max(0, (pmtTranche * nMeses) - cap);
    const custoComissao = cap * (chComissaoOpt.taxa / 100) * 1.04; // inclui 4% Imposto do Selo sobre a comissão
    const poupancaJuros = jurosPoupadosBrutos - custoComissao;
    const ganhoBrutoInv = cap * (Math.pow(1 + txInv, anos) - 1);
    const ganhoLiquidoInv = ganhoBrutoInv * (1 - taxaIrs);
    const vantagemInv = ganhoLiquidoInv - poupancaJuros;
    return { cap, anos, taxaIrs, poupancaJuros, custoComissao, ganhoLiquidoInv, vantagemInv };
  }, [chCapital, chTaxa, chRetorno, chAnos, chComissaoOpt.taxa]);

  const handleGuardarPrefs = async () => {
    if (!savePreferencias) return;
    const ok = await savePreferencias({
      pensoesPT: {
        idadeAtual, idadeInicio, idadeReforma, salarioBruto, crescSalReal,
        inflacaoAnual, retornoReal, capitalAtual, aporteMensal, swrAnual,
        substituicaoAlvo, aplicarFS, cenarioAgeing,
        bridgeIdadeFire, bridgeDespesa, bridgeCapital, bridgeRetornoReal,
        bridgeEstrategia, bridgeIrsId,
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
            background: `${T.accent}18`,
            border: `1px solid ${T.accent}55`,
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
          { id: "whatif", label: 'Laboratório "E Se..."' },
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
                  border: `1px solid ${T.cyan}66`, background: `${T.cyan}18`,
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
          <span>Retorno Real (Fisher): <strong className="v-num" style={{ color: T.green }}>{(ssot.retornoRealAnual * 100).toFixed(2)}%</strong></span>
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

      {/* ════════════════════════════════════════════════════════════════════
          ABA 1: FIRE & MONTE CARLO
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "fire" && (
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
                    <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Coast FIRE (aos {coastFire?.dataAlvo?.idade || Math.round(idadeNormalAtiva)}a)</div>
                    <div className="v-num money-blur" style={{ fontSize: 15, fontWeight: 800, color: coastFire?.jaAtingiu ? T.green : T.text, marginTop: 2 }}>
                      {coastFire ? ff(safeNum(coastFire.coastAtual, 0)) : "—"}
                    </div>
                    <div style={{ fontSize: 10, color: T.textSub }}>
                      {coastFire?.jaAtingiu ? "✓ Já atingido" : coastFire ? `Faltam ${ff(safeNum(coastFire.faltaEmEuros, 0))}` : ""}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Crossover Point</div>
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
                      color: T.onAccent || (T.isDark ? "#05070a" : "#ffffff"),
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
                  <div style={{ padding: "12px 14px", borderRadius: 10, background: `${mcVerdict.color}14`, border: `1px solid ${mcVerdict.color}40` }}>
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
      )}

      {/* ════════════════════════════════════════════════════════════════════
          ABA 2: FIRE BRIDGE & SWR (ANTES E DEPOIS DA SEG. SOCIAL PT)
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "bridge" && (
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
              label="Alívio de SWR c/ Seg. Social"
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
                subtitle="Simula a transição entre reforma antecipada (Fase 1) e entrada da pensão pública PT (Fase 2)."
                T={T}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <Slider label="Idade de Início FIRE" value={bridgeIdadeFire} min={35} max={65} step={1} fmtFn={(v) => `${v} anos`} onChange={(v) => { setSyncWithPlan(false); setBridgeIdadeFire(v); }} />
                <Slider label="Despesa Mensal Líquida Alvo" value={bridgeDespesa} min={600} max={5000} step={50} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={(v) => { setSyncWithPlan(false); setBridgeDespesa(v); }} />
                <Slider label="Capital Inicial no Dia do FIRE" value={bridgeCapital} min={100000} max={1500000} step={10000} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={(v) => { setSyncWithPlan(false); setBridgeCapital(v); }} />
                <Slider label="Retorno Real Anual na Reforma" value={bridgeRetornoReal} min={1} max={8} step={0.25} fmtFn={(v) => `${v}%`} onChange={(v) => { setSyncWithPlan(false); setBridgeRetornoReal(v); }} />

                <div style={{ paddingTop: 8, borderTop: `1px solid ${T.border}` }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub, marginBottom: 6 }}>Estratégia de Retirada (SWR)</div>
                  <PillGroup options={SWR_STRATEGIES} active={bridgeEstrategia} onChange={setBridgeEstrategia} T={T} />
                </div>

                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub, marginBottom: 6 }}>Regime Fiscal Mais-Valias (Lei 31/2024)</div>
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
                    <Area type="monotone" dataKey="saldoInicial" name="Carteira" stroke={T.cyan} fill={`${T.cyan}20`} strokeWidth={2.2} />
                    <Line type="monotone" dataKey="levantamentoBruto" name="Retirada Anual" stroke={T.amber} strokeWidth={2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          ABA 3: PENSÃO SEG. SOCIAL PT (DL 187/2007)
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "ss" && (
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
                    background: `${T.cyan}14`,
                    border: `1px solid ${T.cyan}45`,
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
            <div style={{ padding: "10px 14px", borderRadius: 10, background: `${T.amber}16`, border: `1px solid ${T.amber}45`, fontSize: 11, color: T.textSub, lineHeight: 1.5 }}>
              <strong style={{ color: T.amber }}>Atenção legal (DL 187/2007):</strong> Com início de descontos aos {idadeInicio} anos, terás {simSS?.carreira?.anosAos60 ?? 0} anos de carreira aos 60 anos. A reforma antecipada por flexibilização exige <strong>≥ 40 anos de descontos aos 60 anos</strong> (e nesse caso está isenta do Fator de Sustentabilidade). O valor abaixo é ilustrativo com FS aplicado.
            </div>
          )}
          {simSS?.elegivelFlexibilizacao && idadeReforma < simSS?.idadePessoal && (
            <div style={{ padding: "10px 14px", borderRadius: 10, background: `${T.green}14`, border: `1px solid ${T.green}45`, fontSize: 11, color: T.textSub, lineHeight: 1.5 }}>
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
              label="Gap Mensal a Cobrir c/ Carteira"
              value={`${ff(safeNum(simSS?.fossoMensal12, 0))}/mês`}
              sub={`Alvo: ${substituicaoAlvo}% do último salário líquido`}
              color={safeNum(simSS?.fossoMensal12, 0) <= 0 ? T.green : T.rose}
            />
            <KpiCard
              label="Renda da Carteira Complementar"
              value={`${ff(safeNum(simSS?.rendaComplementarProjetada12, 0))}/mês`}
              sub={`Capital aos ${idadeReforma}a: ${fmt(safeNum(simSS?.capitalProjetadoNaReforma, 0))}`}
              color={T.green}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
            <Card style={{ padding: 20 }}>
              <SectionTitle
                title="Carreira Contributiva & Complemento"
                subtitle="Ajusta salário, carreira e idade de reforma para ver o impacto imediato na pensão."
                T={T}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <Slider label="Idade Atual" value={idadeAtual} min={18} max={65} step={1} fmtFn={(v) => `${v} anos`} onChange={setIdadeAtual} />
                <Slider label="Idade de Início de Descontos" value={idadeInicio} min={16} max={45} step={1} fmtFn={(v) => `${v} anos`} onChange={setIdadeInicio} />
                <Slider label="Idade de Reforma Pretendida" value={idadeReforma} min={60} max={70} step={1} fmtFn={(v) => `${v} anos`} onChange={setIdadeReforma} />
                <Slider label="Salário Bruto Mensal (×14)" value={salarioBruto} min={870} max={10000} step={50} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={setSalarioBruto} />
                <Slider label="Crescimento Salarial Real" value={crescSalReal} min={0} max={5} step={0.25} fmtFn={(v) => `${v}%`} onChange={setCrescSalReal} />
                <Slider label="Capital Complementar Atual" value={capitalAtual} min={0} max={250000} step={1000} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={setCapitalAtual} />
                <Slider label="Aporte Mensal Complementar" value={aporteMensal} min={0} max={3000} step={25} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={setAporteMensal} />
                <Slider label="Retorno Real Anual da Carteira" value={retornoReal} min={1} max={9} step={0.25} fmtFn={(v) => `${v}%`} onChange={setRetornoReal} />
                <Slider label="Taxa de Substituição Alvo" value={substituicaoAlvo} min={50} max={100} step={5} fmtFn={(v) => `${v}%`} onChange={setSubstituicaoAlvo} />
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
      )}

      {/* ════════════════════════════════════════════════════════════════════
          ABA 4: LABORATÓRIO "E SE..." & AMORTIZAR CH VS INVESTIR
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === "whatif" && (
        <div key="tab-whatif" className="veltro-tab-panel" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <Card style={{ padding: 20 }}>
            <SectionTitle
              title='Laboratório Instantâneo "E Se..."'
              subtitle="Testa o impacto de poupar mais, mudar o retorno esperado ou reduzir despesas na data do teu FIRE."
              action={
                <button
                  type="button"
                  onClick={() => { setDeltaAporte(0); setDeltaRetorno(0); setDeltaDespesa(0); }}
                  style={{
                    padding: "6px 12px",
                    borderRadius: T.radiusSm || 8,
                    background: T.bgInput,
                    border: `1px solid ${T.border}`,
                    color: T.textSub,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  ↺ Repor Zero
                </button>
              }
              T={T}
            />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18 }}>
              <Slider label="Aporte Mensal S&P 500 (Delta)" value={deltaAporte} min={-500} max={1000} step={25} fmtFn={(v) => `${v > 0 ? "+" : ""}${v} €/mês`} onChange={setDeltaAporte} />
              <Slider label="Retorno Anual S&P 500 (Delta)" value={deltaRetorno} min={-3} max={3} step={0.25} fmtFn={(v) => `${v > 0 ? "+" : ""}${v} p.p.`} onChange={setDeltaRetorno} />
              <Slider label="Despesa Alvo FIRE (Delta)" value={deltaDespesa} min={-500} max={1000} step={50} fmtFn={(v) => `${v > 0 ? "+" : ""}${v} €/mês`} onChange={setDeltaDespesa} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginTop: 18 }}>
              <KpiCard
                label="Nova Data FIRE (s/ Casa)"
                value={whatIfPlan?.ms?.fnc?.date || "—"}
                sub={`Plano atual: ${activePlan?.ms?.fnc?.date || "—"}`}
                color={T.cyan}
              />
              <KpiCard
                label="Nova Idade FIRE"
                value={whatIfPlan?.ms?.fnc?.age ? `${whatIfPlan.ms.fnc.age} anos` : "—"}
                sub={activePlan?.ms?.fnc?.age && whatIfPlan?.ms?.fnc?.age
                  ? `Diferença: ${(whatIfPlan.ms.fnc.age - activePlan.ms.fnc.age) > 0 ? "+" : ""}${whatIfPlan.ms.fnc.age - activePlan.ms.fnc.age} anos`
                  : "Sem alteração"}
                color={T.green}
              />
              <KpiCard
                label="Património Final Projetado"
                value={fmt(safeNum(whatIfPlan?.final?.rich, 0))}
                sub={`Atual: ${fmt(safeNum(activePlan?.final?.rich, 0))}`}
                color={T.violet}
              />
            </div>
          </Card>

          <Card style={{ padding: 20 }}>
            <SectionTitle
              title="Amortizar Crédito Habitação vs. Investir"
              subtitle="Compara a poupança garantida de juros no CH com o ganho líquido esperado em ETFs (já com IRS Lei 31/2024)."
              T={T}
            />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 16 }}>
              <Slider label="Capital Disponível" value={chCapital} min={1000} max={150000} step={1000} fmtFn={(v) => `${Number(v).toLocaleString("pt-PT")} €`} onChange={setChCapital} />
              <Slider label="Taxa de Juro CH (TAN)" value={chTaxa} min={1} max={8} step={0.1} fmtFn={(v) => `${v}%`} onChange={setChTaxa} />
              <Slider label="Retorno Bruto ETF" value={chRetorno} min={2} max={12} step={0.25} fmtFn={(v) => `${v}%`} onChange={setChRetorno} />
              <Slider label="Horizonte" value={chAnos} min={1} max={35} step={1} fmtFn={(v) => `${v} anos`} onChange={setChAnos} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub, marginBottom: 6 }}>Comissão de Amortização Antecipada (+ 4% Imposto do Selo)</div>
              <PillGroup options={CH_COMISSAO_OPTS} active={chComissaoId} onChange={setChComissaoId} T={T} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
              <KpiCard
                label="Poupança Líquida (Amortizar CH)"
                value={ff(amortVsInv.poupancaJuros)}
                sub={`Prestação constante · ${amortVsInv.anos}a${amortVsInv.custoComissao > 0 ? ` (desc. ${ff(amortVsInv.custoComissao)} comiss.)` : ""}`}
                color={T.amber}
              />
              <KpiCard
                label="Ganho Líquido (Investir ETF)"
                value={ff(amortVsInv.ganhoLiquidoInv)}
                sub={`Após IRS ${(amortVsInv.taxaIrs * 100).toFixed(1)}%`}
                color={T.cyan}
              />
              <KpiCard
                label="Veredito Matemático"
                value={amortVsInv.vantagemInv >= 0 ? "Investir Vence" : "Amortizar Vence"}
                sub={`Diferença: ${amortVsInv.vantagemInv >= 0 ? "+" : ""}${ff(amortVsInv.vantagemInv)}`}
                color={amortVsInv.vantagemInv >= 0 ? T.green : T.amber}
              />
            </div>
          </Card>
        </div>
      )}
    </PageShell>
  );
}
