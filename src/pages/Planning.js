import { useState, useEffect, useMemo, Fragment } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
import useModalA11y from "../hooks/useModalA11y";
import { Card, Slider, InfoTip, PageHeader, PageShell, Slicer } from "../components/ui";
import VeltroChartTooltip from "../components/VeltroChartTooltip";
import {
  getChartGridProps,
  getXAxisProps,
  getYAxisProps,
  getActiveDot,
  getCursorProps,
  renderAreaGradients,
} from "../components/charts/chartTheme";
import VeltroTabs from "../components/VeltroTabs";
import DarkDropdown from "../components/DarkDropdown";
import VeltroMonthPicker from "../components/VeltroMonthPicker";
import { RegimeHistoryPanel, DecisionJournalCard } from "../components/PlanningPanels";
import { T as THEME } from "../theme";
import { ff, ff2, fmt, pp, f3, mLabel, runPlan, MO, idadeNoMes } from "../engine";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine,
} from "recharts";

const fM = (n) => n >= 1e6 ? `€${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `€${Math.round(n / 1000)}k` : `€${Math.round(n)}`;

const STATUS_COLOR = {
  "on-track": THEME.teal,
  "watch":    THEME.amber,
  "lagging":  THEME.rose,
};
const STATUS_LABEL = {
  "on-track": "▲ Acima",
  "watch":    "● Alinhado",
  "lagging":  "▼ Abaixo",
};

function Tip({ active, payload, label, T }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: T.bgElevated || T.bgCard,
      border: `1px solid ${T.borderStrong || T.border}`,
      borderRadius: T.radiusMd || 12,
      padding: `${T.sp(12)}px ${T.sp(16)}px`,
      boxShadow: T.shadowLg || "0 10px 25px rgba(0,0,0,0.4)",
      backdropFilter: "blur(14px)",
    }}>
      <div style={{ color: T.textMuted, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 8 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: T.sp(8), marginBottom: 4 }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: p.color, boxShadow: `0 0 8px ${p.color}` }} />
          <span style={{ color: T.textSub, fontSize: 12 }}>
            {p.name}: <strong className="money-blur" style={{ color: T.text, fontFamily: "var(--v-font-num)" }}>{typeof p.value === "number" ? fM(p.value) : p.value}</strong>
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Planning() {
  const ctx = useApp();
  const {
    T,
    realData,
    saveNewRegime, savePlanConfig, planConfig, paramHistory, saveStatus,
    despesasAnalysis, lifestyleCreep, categoryHeatmap,
    fmProjectedRunway, planAccuracy, cashflowVolatility,
  } = ctx;

  const cCyan   = T?.cyan   || THEME.teal;
  const cRose   = T?.rose   || THEME.rose;
  const cViolet = T?.violet || THEME.violet;
  const cYellow = T?.yellow || THEME.amber;
  const cOrange = T?.orange || THEME.orange;
  const cText   = T?.text   || "#ffffff";
  const cSub    = T?.textSub|| "rgba(255,255,255,0.4)";

  const [planStartYear, setPlanStartYear] = useState(ctx.planStartYear ?? 2026);
  const [planStartMonth, setPlanStartMonth] = useState(ctx.planStartMonth ?? 4);
  const [numFases, setNumFases] = useState(ctx.numFases ?? 4);
  const [usarAno2026, setUsarAno2026] = useState(ctx.usarAno2026 ?? true);
  const [f1_end_m, setF1EndM] = useState(ctx.f1_end_m ?? 0);
  const [f2_end_m, setF2EndM] = useState(ctx.f2_end_m ?? 0);
  const decisionLog = useMemo(() => Array.isArray(ctx.decisionLog) ? ctx.decisionLog : [], [ctx.decisionLog]);

  const savePlanWithLog = (payload) => {
    if (!savePlanConfig) return;
    const prevSnap = {
      sal: Number(planConfig?.sal ?? ctx.sal ?? 0),
      sal_novo: Number(planConfig?.sal_novo || 0),
      sal_novo_inicio: planConfig?.sal_novo_inicio ?? "",
      salGrowthAnchorYm: planConfig?.salGrowthAnchorYm ?? "",
      sub_val: Number(planConfig?.sub_val || 0),
      sub_mes_1: Number(planConfig?.sub_mes_1 ?? 7),
      sub_mes_2: Number(planConfig?.sub_mes_2 ?? 12),
      desp: Number(ctx.desp || 0),
      fm_t: Number(ctx.fm_t || 0),
      car_t: Number(ctx.car_t || 0),
      cas_t: Number(ctx.casa_v || 0),
    };
    const nextSnap = {
      sal: Number(payload.sal ?? planConfig?.sal ?? ctx.sal ?? 0),
      sal_novo: Number(payload.sal_novo ?? planConfig?.sal_novo ?? 0),
      sal_novo_inicio: payload.sal_novo_inicio ?? planConfig?.sal_novo_inicio ?? "",
      salGrowthAnchorYm: payload.salGrowthAnchorYm ?? planConfig?.salGrowthAnchorYm ?? "",
      sub_val: Number(payload.sub_val ?? planConfig?.sub_val ?? 0),
      sub_mes_1: Number(payload.sub_mes_1 ?? planConfig?.sub_mes_1 ?? 7),
      sub_mes_2: Number(payload.sub_mes_2 ?? planConfig?.sub_mes_2 ?? 12),
      desp: Number(payload.desp ?? ctx.desp ?? 0),
      fm_t: Number(payload.fm_t ?? ctx.fm_t ?? 0),
      car_t: Number(payload.car_t ?? ctx.car_t ?? 0),
      cas_t: Number(payload.casa_v ?? ctx.casa_v ?? 0),
    };
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: new Date().toISOString().slice(0, 10),
      title: "Atualização de Parâmetros do Plano",
      note: "",
      prevSnapshot: prevSnap,
      snapshot: nextSnap,
    };
    savePlanConfig({ ...payload, decisionLog: [entry, ...decisionLog] });
  };
  const [f3_end_m, setF3EndM] = useState(ctx.f3_end_m ?? 0);
  const [goalLabels, setGoalLabels] = useState(() => ({
    fm:  { nome: ctx.goalLabels?.fm?.nome  || "Fundo de Maneio",  icon: ctx.goalLabels?.fm?.icon  || "🛡️", ativo: (ctx.fm_t ?? 15000) > 0 },
    car: { nome: ctx.goalLabels?.car?.nome || "Poupança Veículo", icon: ctx.goalLabels?.car?.icon || "🚗", ativo: (ctx.car_t ?? 10000) > 0 },
    cas: { nome: ctx.goalLabels?.cas?.nome || "Entrada Imóvel",   icon: ctx.goalLabels?.cas?.icon || "🏡", ativo: (ctx.casa_v ?? 300000) > 0, modoDireto: !!ctx.goalLabels?.cas?.modoDireto },
  }));
  const [extraGoals, setExtraGoals] = useState(() => Array.isArray(ctx.extraGoals) ? ctx.extraGoals : []);

  const [sal,        setSal]       = useState(planConfig?.sal ?? ctx.sal ?? 1250);
  const [desp,       setDesp]      = useState(ctx.desp       ?? 500);
  const [sp_pct,     setSpPct]     = useState(ctx.sp_pct     ?? 0.10);
  const [fm_t,       setFmT]       = useState(ctx.fm_t       ?? 15000);
  const [grow,       setGrow]      = useState(ctx.grow       ?? 0.03);
  const [grow_f1,    setGrowF1]    = useState(ctx.grow_f1    ?? ctx.grow ?? 0.03);
  const [grow_f2,    setGrowF2]    = useState(ctx.grow_f2    ?? ctx.grow ?? 0.03);
  const [grow_f3,    setGrowF3]    = useState(ctx.grow_f3    ?? ctx.grow ?? 0.03);
  const [grow_f4,    setGrowF4]    = useState(ctx.grow_f4    ?? ctx.grow ?? 0.03);
  const [sp_ret,     setSpRet]     = useState(ctx.sp_ret     ?? 0.10);
  const [crypto_m,   setCryptoM]   = useState(ctx.crypto_m   ?? 250);
  const [crypto_until_m, setCryptoUntilM] = useState(ctx.crypto_until_m ?? 9);
  const [crypto_ret, setCryptoRet] = useState(ctx.crypto_ret ?? 0);
  const [car_t,      setCarT]      = useState(ctx.car_t      ?? 10000);
  const [casa_v,     setCasaV]     = useState(ctx.casa_v     ?? 300000);
  const [fm_26,      setFm26]      = useState(ctx.fm_26      ?? 0.20);
  const [fm_f1,      setFmF1]      = useState(ctx.fm_f1      ?? 0.40);
  const [fm_f2,      setFmF2]      = useState(ctx.fm_f2      ?? 0.20);
  const [fm_sub,     setFmSub]     = useState(ctx.fm_sub     ?? 0.80);
  const [ca_f3,      setCaF3]      = useState(ctx.ca_f3      ?? 0.15);
  const [cs_f3,      setCsF3]      = useState(ctx.cs_f3      ?? 0.20);
  const [cs_f4,      setCsF4]      = useState(ctx.cs_f4      ?? 0.35);
  const [fire_desp,  setFireDesp]  = useState(ctx.fire_desp  ?? 1200);
  const [fire_desp2, setFireDesp2] = useState(ctx.fire_desp2 ?? 800);
  const [fm_f2_thresh, setFmF2Thresh] = useState(ctx.fm_f2_thresh ?? 0.533);
  const [casa_obj_pct, setCasaObjPct] = useState(ctx.casa_obj_pct ?? 0.13);
  const [car_f1, setCarF1] = useState(ctx.car_f1 ?? 0.05);
  const [car_f2, setCarF2] = useState(ctx.car_f2 ?? 0.10);
  const [casa_f1, setCasaF1] = useState(ctx.casa_f1 ?? 0.05);
  const [casa_f2, setCasaF2] = useState(ctx.casa_f2 ?? 0.10);
  const [car_sub_hi, setCarSubHi] = useState(ctx.car_sub_hi ?? 0.60);
  const [car_sub_lo, setCarSubLo] = useState(ctx.car_sub_lo ?? 0.20);
  const [casa_sub_f4, setCasaSubF4] = useState(ctx.casa_sub_f4 ?? 1.00);
  const [casa_sub_f3, setCasaSubF3] = useState(ctx.casa_sub_f3 ?? 0.40);

  useEffect(() => {
    setPlanStartYear(ctx.planStartYear ?? 2026);
    setPlanStartMonth(ctx.planStartMonth ?? 4);
    setNumFases(ctx.numFases ?? 4);
    setUsarAno2026(ctx.usarAno2026 ?? true);
    setF1EndM(ctx.f1_end_m ?? 0);
    setF2EndM(ctx.f2_end_m ?? 0);
    setF3EndM(ctx.f3_end_m ?? 0);
    setExtraGoals(Array.isArray(ctx.extraGoals) ? ctx.extraGoals : []);
    setSal(planConfig?.sal ?? ctx.sal ?? 1250);
    setDesp(ctx.desp ?? 500);
    setSpPct(ctx.sp_pct ?? 0.10);
    setFmT(ctx.fm_t ?? 15000);
    setCarT(ctx.car_t ?? 10000);
    setCasaV(ctx.casa_v ?? 300000);
    setCryptoM(ctx.crypto_m ?? 250);
    setCryptoUntilM(ctx.crypto_until_m ?? 9);
    setSalNovo(planConfig?.sal_novo ?? 0);
    setSalNovoInicio(planConfig?.sal_novo_inicio ?? "");
    setSalGrowthAnchorYm(planConfig?.salGrowthAnchorYm ?? "");
    setSubVal(planConfig?.sub_val ?? 0);
    setSubMes1(planConfig?.sub_mes_1 ?? 7);
    setSubMes2(planConfig?.sub_mes_2 ?? 12);
    setGoalLabels({
      fm:  { nome: ctx.goalLabels?.fm?.nome  || "Fundo de Maneio",  icon: ctx.goalLabels?.fm?.icon  || "🛡️", ativo: (ctx.fm_t ?? 15000) > 0 },
      car: { nome: ctx.goalLabels?.car?.nome || "Poupança Veículo", icon: ctx.goalLabels?.car?.icon || "🚗", ativo: (ctx.car_t ?? 10000) > 0 },
      cas: { nome: ctx.goalLabels?.cas?.nome || "Entrada Imóvel",   icon: ctx.goalLabels?.cas?.icon || "🏡", ativo: (ctx.casa_v ?? 300000) > 0, modoDireto: !!ctx.goalLabels?.cas?.modoDireto },
    });
  }, [ctx.planStartYear, ctx.planStartMonth, ctx.numFases, ctx.usarAno2026, ctx.f1_end_m, ctx.f2_end_m, ctx.f3_end_m, ctx.extraGoals, ctx.sal, ctx.desp, ctx.sp_pct, ctx.fm_t, ctx.car_t, ctx.casa_v, ctx.crypto_m, ctx.crypto_until_m, ctx.goalLabels, planConfig?.sal_novo, planConfig?.sal_novo_inicio, planConfig?.salGrowthAnchorYm, planConfig?.sub_val, planConfig?.sub_mes_1, planConfig?.sub_mes_2]);

  const location = useLocation();
  const [mainTab, setMainTab] = useState(location.state?.tab === "compare" ? "compare" : "plan");
  const [chartView, setChartView] = useState("stack");
  const [showSliders, setShowSliders] = useState(false);
  const { dialogProps: slidersDialogProps } = useModalA11y(showSliders, () => setShowSliders(false), { autoFocus: false });

  useEffect(() => {
    if (!showSliders) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setShowSliders(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSliders]);
  const [editorTab, setEditorTab] = useState("rendimento");
  const [activePhaseEdit, setActivePhaseEdit] = useState(1);
  const [sal_novo, setSalNovo] = useState(planConfig?.sal_novo ?? 0);
  const [sal_novo_inicio, setSalNovoInicio] = useState(planConfig?.sal_novo_inicio ?? "");
  const [salGrowthAnchorYm, setSalGrowthAnchorYm] = useState(planConfig?.salGrowthAnchorYm ?? "");
  const effectiveSalGrowthAnchorYm = salGrowthAnchorYm || (Number(sal_novo) > 0 && sal_novo_inicio ? sal_novo_inicio : "");
  const [sub_val, setSubVal] = useState(planConfig?.sub_val ?? 0);
  const [sub_mes_1, setSubMes1] = useState(planConfig?.sub_mes_1 ?? 7);
  const [sub_mes_2, setSubMes2] = useState(planConfig?.sub_mes_2 ?? 12);
  const [gridFilterYr, setGridFilterYr] = useState("all");
  const [gridGranularity, setGridGranularity] = useState("trimestral");
  const [etfPriceHistory, setEtfPriceHistory] = useState({});
  const [completedGoals, setCompletedGoals] = useState(() => (
    planConfig?.completedGoals && typeof planConfig.completedGoals === "object"
      ? planConfig.completedGoals
      : {}
  ));
  const concludableGoals = useMemo(() => {
    const list = [];
    if ((Number(car_t) || 0) > 0) {
      list.push({ value: "car", label: goalLabels.car?.nome || "Poupança Veículo", icon: goalLabels.car?.icon || "🚗" });
    }
    if ((Number(casa_v) || 0) > 0) {
      list.push({ value: "cas", label: goalLabels.cas?.nome || "Entrada Imóvel", icon: goalLabels.cas?.icon || "🏡" });
    }
    (Array.isArray(extraGoals) ? extraGoals : []).forEach((eg) => {
      if (eg?.id && (Number(eg.alvo) || 0) > 0) {
        list.push({ value: eg.id, label: eg.nome || eg.id, icon: eg.icon || "🎯" });
      }
    });
    if (list.length === 0) {
      list.push({ value: "car", label: goalLabels.car?.nome || "Poupança Veículo", icon: "🚗" });
    }
    return list;
  }, [car_t, casa_v, goalLabels, extraGoals]);

  const [cgDraftKey, setCgDraftKey] = useState("car");
  const [cgDraftYm, setCgDraftYm] = useState("2027-07");
  const [cgDraftSplitByPhase, setCgDraftSplitByPhase] = useState({
    F1: { fm: 0, sp: 0, cas: 0, car: 0 },
    F2: { fm: 0, sp: 0, cas: 0, car: 0 },
    F3: { fm: 0, sp: 0, cas: 0, car: 0 },
    F4: { fm: 0, sp: 0, cas: 0, car: 0 },
  });

  useEffect(() => {
    if (!concludableGoals.some(g => g.value === cgDraftKey) && concludableGoals[0]) {
      setCgDraftKey(concludableGoals[0].value);
    }
  }, [concludableGoals, cgDraftKey]);

  useEffect(() => {
    if (planConfig?.completedGoals && typeof planConfig.completedGoals === "object") {
      setCompletedGoals(planConfig.completedGoals);
    }
  }, [planConfig?.completedGoals]);

  const hasSplitOverflow = Array.from({ length: numFases }, (_, i) => `F${i + 1}`).some((fk) => {
    const row = cgDraftSplitByPhase[fk] || {};
    const sum = ["fm", "sp", "cas", "car"].reduce((acc, dk) => acc + (dk === cgDraftKey ? 0 : (Number(row[dk]) || 0)), 0);
    return sum > 100;
  });

  const handleSaveCompletedGoal = () => {
    if (!/^\d{4}-\d{2}$/.test(cgDraftYm) || hasSplitOverflow) return;
    const cleanSplit = {};
    Array.from({ length: numFases }, (_, i) => `F${i + 1}`).forEach((fk) => {
      const row = { ...(cgDraftSplitByPhase[fk] || {}) };
      row[cgDraftKey] = 0;
      cleanSplit[fk] = row;
    });
    const next = {
      ...completedGoals,
      [cgDraftKey]: {
        ym: cgDraftYm,
        fundedBy: [],
        residualByBucket: {},
        reallocateSplitByPhase: cleanSplit,
      },
    };
    setCompletedGoals(next);
    const goalNome = concludableGoals.find(g => g.value === cgDraftKey)?.label || goalLabels[cgDraftKey]?.nome || cgDraftKey;
    const splitDesc = Array.from({ length: numFases }, (_, i) => `F${i + 1}`).map((fk) => {
      const row = cleanSplit[fk] || {};
      const parts = [["fm", "FM"], ["sp", "SP"], ["cas", "CAS"], ["car", "CAR"]]
        .filter(([dk]) => dk !== cgDraftKey && (Number(row[dk]) || 0) > 0)
        .map(([dk, lbl]) => `${lbl} ${Number(row[dk])}%`);
      const used = ["fm", "sp", "cas", "car"].reduce((s, dk) => s + (dk === cgDraftKey ? 0 : (Number(row[dk]) || 0)), 0);
      if (used < 100) parts.push(`Livre ${100 - used}%`);
      return `${fk}*: ${parts.join(" + ")}`;
    }).join(" · ");
    const entry = {
      id: `cg-${cgDraftKey}-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      type: "decision",
      title: `Conclusão antecipada: ${goalNome} (${cgDraftYm})`,
      note: `Conclusão registada (${cgDraftYm}; saldos reais refletidos via Movimentos). Fases reconfiguradas (F*): ${splitDesc}.`,
      changes: [{ field: `completedGoals.${cgDraftKey}`, from: "ativo", to: `concluído (${cgDraftYm})` }],
    };
    const nextLog = [entry, ...(Array.isArray(decisionLog) ? decisionLog : [])];
    if (savePlanConfig) savePlanConfig({ ...(planConfig || {}), completedGoals: next, decisionLog: nextLog });
  };

  const handleRemoveCompletedGoal = (key) => {
    const next = { ...completedGoals };
    delete next[key];
    setCompletedGoals(next);
    if (savePlanConfig) savePlanConfig({ ...(planConfig || {}), completedGoals: next });
  };

  const etfPositions = useMemo(
    () => (ctx.portfolio_posicoes || []).filter(p => p.categoria === "ETF" && p.ticker),
    [ctx.portfolio_posicoes]
  );

  useEffect(() => {
    if (mainTab !== "grid" || !etfPositions.length || !window.electronAPI?.fetchPriceHistory) return;
    let cancelled = false;
    (async () => {
      const next = {};
      await Promise.all(
        etfPositions.map(async (p) => {
          try {
            const raw = await window.electronAPI.fetchPriceHistory(p.ticker, "2y", p.nome);
            const pts = Array.isArray(raw) ? raw : (Array.isArray(raw?.points) ? raw.points : []);
            if (pts.length > 0) {
              next[p.ticker] = pts
                .filter(pt => pt?.date && Number(pt?.price) > 0)
                .sort((a, b) => String(a.date).localeCompare(String(b.date)));
            }
          } catch {
            // Mantém fallback para valor investido se falhar
          }
        })
      );
      if (!cancelled && Object.keys(next).length > 0) {
        setEtfPriceHistory(prev => ({ ...prev, ...next }));
      }
    })();
    return () => { cancelled = true; };
  }, [mainTab, etfPositions]);

  const getRealSpAtMonthEnd = (year, month, spInvestedAtM) => {
    if (!etfPositions.length || spInvestedAtM == null || spInvestedAtM <= 0) return null;
    const totalInvested = etfPositions.reduce(
      (sum, p) => sum + (Number(p.quantidade) || 0) * (Number(p.precoMedio) || 0),
      0
    );
    if (totalInvested <= 0) return null;
    const lastDayStr = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    let totalMarket = 0;
    let hasAllPrices = true;
    for (const p of etfPositions) {
      const hist = etfPriceHistory[p.ticker];
      if (!hist || !hist.length) {
        hasAllPrices = false;
        break;
      }
      let closePrice = null;
      for (let i = hist.length - 1; i >= 0; i--) {
        if (String(hist[i].date).slice(0, 10) <= lastDayStr) {
          closePrice = Number(hist[i].price);
          break;
        }
      }
      if (!closePrice || closePrice <= 0) {
        hasAllPrices = false;
        break;
      }
      const estQty = (Number(p.quantidade) || 0) * (spInvestedAtM / totalInvested);
      totalMarket += estQty * closePrice;
    }
    return hasAllPrices ? totalMarket : null;
  };

  const accumRealData = useMemo(() => {
    const keys = Object.keys(realData || {}).map(Number).sort((a, b) => a - b);
    const accum = {};
    const ACCUM_KEYS = ["sp", "fm", "car", "cas", "crypto"];
    keys.forEach((k, i) => {
      accum[k] = { ...realData[k] };
      ACCUM_KEYS.forEach(field => {
        const prev = i > 0 ? (accum[keys[i - 1]]?.[field] ?? 0) : 0;
        const cur = realData[k]?.[field];
        accum[k][field] = cur != null ? prev + cur : null;
      });
    });
    return accum;
  }, [realData]);

  const accumRealDataForPlan = useMemo(() => {
    const keys = Object.keys(accumRealData || {}).map(Number).sort((a, b) => a - b);
    if (!keys.length || !etfPositions.length) return accumRealData;
    const out = {};
    keys.forEach((m) => {
      const base = accumRealData[m];
      if (!base) return;
      const totalMonths = (planStartYear * 12 + (planStartMonth - 1)) + (m - 1);
      const yr = Math.floor(totalMonths / 12);
      const mo = (totalMonths % 12) + 1;
      const spMarket = getRealSpAtMonthEnd(yr, mo, base.sp);
      out[m] = spMarket != null ? { ...base, sp: spMarket } : base;
    });
    return out;
  }, [accumRealData, etfPositions, etfPriceHistory, planStartYear, planStartMonth]);

  const effectiveFmT = goalLabels.fm.ativo ? fm_t : 0;
  const effectiveCarT = goalLabels.car.ativo ? car_t : 0;
  const effectiveCasaV = goalLabels.cas.ativo ? casa_v : 0;
  const effectiveCasaPct = goalLabels.cas.modoDireto ? 1 : casa_obj_pct;

  const plan = useMemo(() => runPlan({
    sal, grow, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret,
    numFases, usarAno2026, planStartYear, planStartMonth, extraGoals, f1_end_m, f2_end_m, f3_end_m,
    fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub, car_t: effectiveCarT, ca_f3, casa_v: effectiveCasaV, cs_f3, cs_f4,
    fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct,
    car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
    ppr_m: 0, ppr_ret: 0.02,
    sal_novo, sal_novo_inicio, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2,
    completedGoals,
  }), [sal, grow, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret, numFases, usarAno2026, planStartYear, planStartMonth, extraGoals, f1_end_m, f2_end_m, f3_end_m, effectiveFmT, effectiveCarT, effectiveCasaV, fm_26, fm_f1, fm_f2, fm_sub, ca_f3, cs_f3, cs_f4, fire_desp, fire_desp2, fm_f2_thresh, effectiveCasaPct, car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3, sal_novo, sal_novo_inicio, effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2, completedGoals]);

  const planRealista = useMemo(() => runPlan({
    sal, grow, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret,
    numFases, usarAno2026, planStartYear, planStartMonth, extraGoals, f1_end_m, f2_end_m, f3_end_m,
    fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub, car_t: effectiveCarT, ca_f3, casa_v: effectiveCasaV, cs_f3, cs_f4,
    fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct,
    car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
    ppr_m: 0, ppr_ret: 0.02,
    sal_novo, sal_novo_inicio, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2,
    completedGoals,
  }, accumRealDataForPlan), [sal, grow, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret, numFases, usarAno2026, planStartYear, planStartMonth, extraGoals, f1_end_m, f2_end_m, f3_end_m, effectiveFmT, effectiveCarT, effectiveCasaV, fm_26, fm_f1, fm_f2, fm_sub, ca_f3, cs_f3, cs_f4, fire_desp, fire_desp2, fm_f2_thresh, effectiveCasaPct, car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3, sal_novo, sal_novo_inicio, effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2, completedGoals, accumRealDataForPlan]);

  const yearlyData = useMemo(() => {
    const out = [];
    for (let yr = 1; yr <= 34; yr++) {
      const row = planRealista.monthly[Math.min(yr * 12, 417) - 1];
      const age = idadeNoMes(row.m, ctx.birthYear || 2001, ctx.birthMonth || 8, planStartYear, planStartMonth);
      out.push({ label: `${row.yr}`, age, yr, ...row });
    }
    return out;
  }, [planRealista, ctx.birthYear, ctx.birthMonth, planStartYear, planStartMonth]);

  const chartData = yearlyData.map(y => ({
    label: `${y.age}a`, "S&P500": y.sp, "FM": y.fm, "Casa": y.cas, "Carro": y.car, "Riqueza": y.rich, "Livre": y.livre,
  }));

  const compareData = useMemo(() => Object.entries(accumRealData)
    .filter(([, v]) => Object.values(v).some(x => x != null))
    .map(([m, rv]) => {
      const pm = plan.monthly[Number(m) - 1];
      return {
        m: Number(m),
        label: mLabel(Number(m), planStartYear, planStartMonth),
        "SP500 Plano": pm?.sp,   "SP500 Real": rv.sp,
        "FM Plano":    pm?.fm,   "FM Real":    rv.fm,
        "Carro Plano": pm?.car,  "Carro Real": rv.car,
        "Casa Plano":  pm?.cas,  "Casa Real":  rv.cas,
        "Livre Plano": pm?.livre,"Livre Real": rv.livre,
        "Riqueza Plano": pm?.rich,
        "Riqueza Real": (rv.sp ?? pm?.sp ?? 0) + (rv.fm ?? pm?.fm ?? 0) + (rv.car ?? pm?.car ?? 0) + (rv.cas ?? pm?.cas ?? 0),
      };
    }).sort((a, b) => a.m - b.m), [accumRealData, plan, planStartYear, planStartMonth]);

  // Último mês com dados reais para o Resumo de Aderência
  const latestComparison = compareData.length > 0 ? compareData[compareData.length - 1] : null;

  // Fases da vida construídas dinamicamente consoante numFases (1 a 4) e objetivos ativos
  const phasesTimeline = useMemo(() => {
    const g1 = `${goalLabels.fm.icon} ${goalLabels.fm.nome}`;
    const g2 = `${goalLabels.car.icon} ${goalLabels.car.nome}`;
    const g3 = `${goalLabels.cas.icon} ${goalLabels.cas.nome}`;

    const mkSplits = (pFm, pCar, pCas, faseNum = 1) => {
      const list = [];
      if (goalLabels.fm.ativo) list.push({ l: g1, pct: pFm, eur: sal * pFm, c: cCyan });
      list.push({ l: "📈 S&P 500 (ETF)", pct: sp_pct, eur: sal * sp_pct, c: cOrange });
      if (goalLabels.car.ativo) list.push({ l: g2, pct: pCar, eur: sal * pCar, c: cYellow });
      if (goalLabels.cas.ativo) list.push({ l: g3, pct: pCas, eur: sal * pCas, c: cViolet });
      (extraGoals || []).forEach(g => {
        if (g && Number(g.alvo) > 0) {
          const pct = Number(g[`pctF${faseNum}`] ?? g.pctMensal ?? 0) || 0;
          list.push({ l: `${g.icon} ${g.nome}`, pct, eur: sal * pct, c: THEME.teal });
        }
      });
      return list;
    };

    const cards = [];

    if (numFases === 1) {
      cards.push({
        id: "f1_unica",
        badge: "FASE ÚNICA · PLANO LINEAR CONTÍNUO",
        title: "Alocação Mensal Constante até Concluir Cada Objetivo",
        trigger: `Vigora continuamente desde ${mLabel(1, planStartYear, planStartMonth)}`,
        endMilestone: `FIRE previsto: ${plan.ms?.fnc?.date ?? "—"}`,
        color: cCyan,
        splits: mkSplits(fm_f1, car_f1, casa_f1, 1),
        note: crypto_m > 0 && crypto_until_m > 0
          ? `+ €${crypto_m}/mês em Cripto até ${mLabel(crypto_until_m, planStartYear, planStartMonth)} (mês #${crypto_until_m}). Quando um objetivo atinge 100%, deixa de descontar.`
          : "Quando cada objetivo atinge 100%, para automaticamente.",
      });
      return cards;
    }

    if (numFases === 4 && usarAno2026 && planStartYear === 2026 && planStartMonth === 4) {
      cards.push({
        id: "2026",
        badge: "FASE 0 · ANO DE ARRANQUE (2026)",
        title: "Construção Acelerada de Liquidez",
        trigger: "Vigora durante 2026 (Abr–Dez 2026)",
        endMilestone: "Jan 2027",
        color: cYellow,
        splits: mkSplits(fm_26, car_f1, casa_f1, 1),
        note: crypto_m > 0 && crypto_until_m > 0
          ? `+ €${crypto_m}/mês em Cripto (até ${mLabel(crypto_until_m, planStartYear, planStartMonth)}, mês #${crypto_until_m}) · ${pp(fm_sub)} dos subsídios vão para ${goalLabels.fm.nome}`
          : `${pp(fm_sub)} dos subsídios vão para ${goalLabels.fm.nome}`,
      });
    }

    const f1EndText = f1_end_m > 0
      ? `Termina no fim do Mês #${f1_end_m} (${mLabel(f1_end_m, planStartYear, planStartMonth)})`
      : numFases === 4
        ? `Termina ao atingir ${pp(fm_f2_thresh)} de ${goalLabels.fm.nome} (${ff(effectiveFmT * fm_f2_thresh)})`
        : `Termina ao concluir 100% de ${goalLabels.fm.nome} (${ff(effectiveFmT)})`;

    cards.push({
      id: "f1",
      badge: "FASE 1 · PRIORIDADE #1",
      title: numFases === 4 && goalLabels.fm.ativo
        ? `${goalLabels.fm.nome} até ${pp(fm_f2_thresh)} (${ff(effectiveFmT * fm_f2_thresh)})`
        : goalLabels.fm.ativo ? `Concluir ${goalLabels.fm.nome} (${ff(effectiveFmT)})` : "Acumulação Inicial",
      trigger: (numFases === 4 && usarAno2026 && planStartYear === 2026 && planStartMonth === 4) ? "De Jan 2027 até fim da Fase 1" : `Desde ${mLabel(1, planStartYear, planStartMonth)}`,
      endMilestone: f1EndText,
      color: cCyan,
      splits: mkSplits(fm_f1, car_f1, casa_f1, 1),
      note: "Foco na reserva prioritária mantendo o aporte no S&P 500.",
    });

    if (numFases === 2) {
      cards.push({
        id: "f2_2",
        badge: "FASE 2 · ACELERAÇÃO & METAS FINAIS",
        title: `${goalLabels.fm.nome} Concluído → Foco Metas & S&P 500`,
        trigger: f1_end_m > 0 ? `Após Mês #${f1_end_m} (${mLabel(f1_end_m + 1, planStartYear, planStartMonth)})` : `Assim que ${goalLabels.fm.nome} = ${ff(effectiveFmT)}`,
        endMilestone: `FIRE previsto: ${plan.ms?.fnc?.date ?? "—"}`,
        color: THEME.teal,
        splits: mkSplits(0, ca_f3, cs_f4, 2),
        note: "Redireciona a poupança para os restantes objetivos e S&P 500.",
      });
      return cards;
    }

    if (numFases === 3) {
      cards.push({
        id: "f2_3",
        badge: "FASE 2 · OBJETIVO #2",
        title: goalLabels.car.ativo ? `Foco em ${goalLabels.car.nome} (${ff(effectiveCarT)})` : "Fase Intermédia",
        trigger: f1_end_m > 0 ? `Após Mês #${f1_end_m}` : `Quando ${goalLabels.fm.nome} está completo`,
        endMilestone: f2_end_m > 0 ? `Termina após Mês #${f2_end_m} (${mLabel(f2_end_m, planStartYear, planStartMonth)})` : (plan.ms?.car ? `${goalLabels.car.nome} em ${plan.ms.car.date}` : "—"),
        color: cOrange,
        splits: mkSplits(0, ca_f3, cs_f3, 2),
        note: `Subsídios reforçam ${goalLabels.car.nome} e ${goalLabels.cas.nome}.`,
      });
      cards.push({
        id: "f3_3",
        badge: "FASE 3 · OBJETIVO FINAL & FIRE",
        title: goalLabels.cas.ativo ? `${goalLabels.cas.nome} (${ff(plan.cs_obj)}) & S&P 500` : "Acumulação Pura S&P 500",
        trigger: f2_end_m > 0 ? `Após Mês #${f2_end_m}` : "Quando Objetivos #1 e #2 estão completos",
        endMilestone: plan.ms?.cas ? `${goalLabels.cas.nome} em ${plan.ms.cas.date}` : `FIRE ${plan.ms?.fnc?.date ?? "—"}`,
        color: cRose,
        splits: mkSplits(0, 0, cs_f4, 3),
        note: "Reta final até à independência financeira.",
      });
      return cards;
    }

    // numFases === 4
    cards.push(
      {
        id: "f2",
        badge: "FASE 2 · TRANSIÇÃO DE OBJETIVOS",
        title: `${goalLabels.fm.nome} até 100% (${ff(effectiveFmT)}) + Aceleração`,
        trigger: f1_end_m > 0 ? `Após Mês #${f1_end_m}` : `Quando ${goalLabels.fm.nome} atinge ${ff(effectiveFmT * fm_f2_thresh)}`,
        endMilestone: f2_end_m > 0 ? `Termina em Mês #${f2_end_m} (${mLabel(f2_end_m, planStartYear, planStartMonth)})` : (plan.ms?.fm ? `100% em ${plan.ms.fm.date} (${plan.ms.fm.age}a)` : "—"),
        color: THEME.teal,
        splits: mkSplits(fm_f2, car_f2, casa_f2, 2),
        note: "Reduz esforço no Objetivo #1 e acelera os objetivos seguintes.",
      },
      {
        id: "f3",
        badge: `FASE 3 · FOCO ${goalLabels.car.nome.toUpperCase()}`,
        title: `${goalLabels.fm.nome} Concluído → ${goalLabels.car.nome} (${ff(effectiveCarT)})`,
        trigger: f2_end_m > 0 ? `Após Mês #${f2_end_m}` : `Assim que ${goalLabels.fm.nome} = ${ff(effectiveFmT)}`,
        endMilestone: f3_end_m > 0 ? `Termina em Mês #${f3_end_m} (${mLabel(f3_end_m, planStartYear, planStartMonth)})` : (plan.ms?.car ? `100% em ${plan.ms.car.date} (${plan.ms.car.age}a)` : "—"),
        color: cOrange,
        splits: mkSplits(0, ca_f3, cs_f3, 3),
        note: `Subsídios: ${pp(car_sub_lo)} ${goalLabels.car.nome} + ${pp(casa_sub_f3)} ${goalLabels.cas.nome}.`,
      },
      {
        id: "f4",
        badge: `FASE 4 · ${goalLabels.cas.nome.toUpperCase()} & FIRE`,
        title: `${goalLabels.cas.nome} (${ff(plan.cs_obj)}) & Juro Composto S&P 500`,
        trigger: f3_end_m > 0 ? `Após Mês #${f3_end_m}` : `Quando ${goalLabels.fm.nome} + ${goalLabels.car.nome} estão completos`,
        endMilestone: plan.ms?.cas ? `100% em ${plan.ms.cas.date} (${plan.ms.cas.age}a)` : "—",
        color: cRose,
        splits: mkSplits(0, 0, cs_f4, 4),
        note: `Após atingir ${ff(plan.cs_obj)}, foco em acumulação patrimonial pura.`,
      }
    );
    return cards;
  }, [numFases, usarAno2026, planStartYear, planStartMonth, f1_end_m, f2_end_m, f3_end_m, goalLabels, extraGoals, sal, fm_26, sp_pct, car_f1, casa_f1, crypto_m, crypto_until_m, fm_sub, fm_f2_thresh, effectiveFmT, plan, fm_f1, fm_f2, car_f2, casa_f2, effectiveCarT, ca_f3, cs_f3, car_sub_lo, casa_sub_f3, cs_f4, cYellow, cOrange, cCyan, cViolet, cRose]);

  const yearsList = useMemo(() => {
    const s = new Set(planRealista.monthly.map(r => r.yr));
    return Array.from(s);
  }, [planRealista]);

  const filteredMonthlyRows = useMemo(() => {
    const rows = planRealista?.monthly || [];
    if (gridFilterYr !== "all") {
      return rows.filter(r => String(r.yr) === String(gridFilterYr));
    }
    if (gridGranularity === "mensal") return rows;
    if (gridGranularity === "anual") {
      return rows.filter((r, idx) => r.mo === 12 || idx === 0 || idx === rows.length - 1);
    }
    return rows.filter((_, idx) => idx % 3 === 0 || idx === rows.length - 1);
  }, [planRealista, gridFilterYr, gridGranularity]);

  // Eixo X escalável (1 a 120+ meses): mostra sempre o mês atual e evita colisões em 10+ anos
  const compareXAxis = useMemo(() => {
    const n = compareData.length;
    if (n === 0) return { ticks: undefined, formatter: (v) => v };
    if (n <= 12) {
      return {
        ticks: compareData.map(d => d.label),
        formatter: (v) => {
          if (n <= 6) return v;
          const parts = String(v || "").split(" ");
          return parts.length === 2 ? `${parts[0]} '${parts[1].slice(-2)}` : v;
        },
      };
    }
    const step = n <= 24 ? 3 : n <= 60 ? 6 : 12;
    const ticks = [];
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1 || i % step === 0) {
        const lbl = compareData[i].label;
        if (!ticks.includes(lbl)) ticks.push(lbl);
      }
    }
    // Evitar sobreposição entre penúltimo e último tick quando muito próximos
    if (ticks.length >= 2 && n > 12) {
      const lastIdx = n - 1;
      const prevLbl = ticks[ticks.length - 2];
      const prevIdx = compareData.findIndex(d => d.label === prevLbl);
      if (prevIdx >= 0 && lastIdx - prevIdx < Math.ceil(step * 0.55)) {
        ticks.splice(ticks.length - 2, 1);
      }
    }
    return {
      ticks,
      formatter: (v) => {
        const parts = String(v || "").split(" ");
        if (parts.length !== 2) return v;
        if (n > 72) return parts[1];
        return `${parts[0]} '${parts[1].slice(-2)}`;
      },
    };
  }, [compareData]);

  return (
    <PageShell gap={22}>
      <style>{`
        .tab-btn { background:transparent; border:1px solid ${cSub}30; border-radius:10px; color:${cSub}; cursor:pointer; font-family:var(--v-font-ui); font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; padding:9px 16px; transition:all 0.2s; }
        .tab-btn:hover { color:${cText}; background:${cSub}15; border-color:${cSub}40; }
        .tab-btn.on.cyan   { background:${cCyan}1f;  border-color:${cCyan}; color:${cCyan}; }
        .tab-btn.on.purple { background:${cViolet}22; border-color:${cViolet}; color:${cViolet}; }
        .sec-title { font-size:12px; color:${cText}; font-weight:800; text-transform:uppercase; letter-spacing:0.09em; margin-bottom:16px; font-family:var(--v-font-ui); }
      `}</style>

      {/* ── HEADER & NAVEGAÇÃO DO PLANO ─────────────────────────────────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
          <PageHeader eyebrow="Arquitetura Estratégica & Execução" title="O MEU PLANO" />
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("show-onboarding"))}
            style={{ padding: "9px 14px", borderRadius: T.radiusSm || 8, background: T.bgCard, border: `1px solid ${T.border}`, color: T.violet, fontSize: 11, fontWeight: 700, cursor: "pointer" }}
          >Configurar Plano / Idade</button>
        </div>
        <VeltroTabs
          active={mainTab}
          onChange={setMainTab}
          tabs={[
            { id: "plan",    label: "Arquitetura & Fases" },
            { id: "compare", label: "Real vs. Plano", badge: `${compareData.length}m` },
            { id: "grid",    label: "Projeção",       badge: `${planRealista?.monthly?.length || 417}m` },
          ]}
        />
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          ABA 1: ARQUITETURA & FASES DO PLANO (NARRATIVA VISUAL)
         ══════════════════════════════════════════════════════════════════ */}
      {mainTab === "plan" && (
        <>
          {/* 1.1 RESUMO EXECUTIVO DAS REGRAS DO JOGO (DINÂMICO CONSOANTE OBJETIVOS ATIVOS) */}
          {(() => {
            const topCards = [
              { l: "Salário Base & Crescimento", v: ff(sal), sub: `+${pp(grow)}/ano · Despesa fixa: ${ff(desp)}`, c: cCyan },
            ];
            if (goalLabels.fm.ativo) {
              topCards.push({ l: `Meta · ${goalLabels.fm.icon} ${goalLabels.fm.nome}`, v: ff(effectiveFmT), sub: `Concluído em: ${plan.ms?.fm?.date ?? "—"} (${plan.ms?.fm?.age ?? "—"}a)`, c: cViolet });
            }
            if (goalLabels.car.ativo) {
              topCards.push({ l: `Meta · ${goalLabels.car.icon} ${goalLabels.car.nome}`, v: ff(effectiveCarT), sub: `Concluído em: ${plan.ms?.car?.date ?? "—"} (${plan.ms?.car?.age ?? "—"}a)`, c: cOrange });
            }
            if (goalLabels.cas.ativo) {
              topCards.push({
                l: `Meta · ${goalLabels.cas.icon} ${goalLabels.cas.nome}`,
                v: ff(plan.cs_obj),
                sub: goalLabels.cas.modoDireto ? `Concluído: ${plan.ms?.cas?.date ?? "—"}` : `Imóvel ${fmt(effectiveCasaV)} · Concluído: ${plan.ms?.cas?.date ?? "—"}`,
                c: cYellow,
              });
            }
            (plan.ms?.extraGoals || []).forEach(eg => {
              topCards.push({
                l: `Extra · ${eg.icon} ${eg.nome}`,
                v: ff(eg.alvo),
                sub: `${pp(eg.pctMensal)}/mês · Meta: ${eg.date}${eg.age ? ` (${eg.age}a)` : ""}`,
                c: THEME.teal,
              });
            });
            topCards.push({ l: "Motor S&P 500 + Cripto", v: `${pp(sp_pct)} + ${ff(crypto_m)}`, sub: `Início ${mLabel(1, planStartYear, planStartMonth)} · Cripto até ${crypto_until_m === 0 ? "Desativado" : mLabel(crypto_until_m, planStartYear, planStartMonth)} · ${plan.final?.yr || planStartYear + 34}: ${fmt(plan.final.rich)}`, c: THEME.teal });

            return (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))", gap: 14 }}>
                {topCards.map((k, i) => (
                  <Card key={i} style={{ padding: 18 }}>
                    <div style={{ fontSize: 10, color: cSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>{k.l}</div>
                    <div className="v-num" style={{ fontSize: 21, fontWeight: 900, color: k.c, marginTop: 6 }}><span className="money-blur">{k.v}</span></div>
                    <div style={{ fontSize: 10, color: cSub, marginTop: 4 }}>{k.sub}</div>
                  </Card>
                ))}
              </div>
            );
          })()}

          {/* 1.2 MAPA VISUAL DAS 5 FASES DO PLANO */}
          <Card style={{ padding: 26 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
              <div>
                <div className="sec-title" style={{ marginBottom: 4 }}>
                  📐 Como Funciona o Teu Plano — Alocação Automática por Fase da Vida
                </div>
                <div style={{ fontSize: 11, color: cSub }}>
                  À medida que cada meta atinge 100%, o plano redireciona automaticamente a percentagem do teu salário para o objetivo seguinte.
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  className="tab-btn purple on"
                  onClick={() => window.dispatchEvent(new CustomEvent("show-onboarding"))}
                >
                  🧙 Assistente Passo-a-Passo (Idade & Plano)
                </button>
                <button
                  className={`tab-btn cyan ${showSliders ? "on" : ""}`}
                  onClick={() => setShowSliders(s => !s)}
                >
                  {showSliders ? "✕ Fechar Editor" : "⚙️ Editar Plano"}
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
              {phasesTimeline.map((ph, idx) => {
                const totalPct = ph.splits.reduce((s, x) => s + x.pct, 0);
                return (
                  <div
                    key={ph.id}
                    style={{
                      background: "rgba(255,255,255,0.02)",
                      border: `1px solid ${ph.color}35`,
                      borderRadius: 14,
                      padding: 16,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      position: "relative",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontSize: 10, fontWeight: 800, color: ph.color, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                          {ph.badge}
                        </span>
                        <span style={{ fontSize: 10, fontWeight: 900, color: cSub }}>#{idx + 1}</span>
                      </div>

                      <div className="v-num" style={{ fontSize: 13, fontWeight: 800, color: cText, lineHeight: 1.35, marginBottom: 6 }}>
                        {ph.title}
                      </div>
                      <div style={{ fontSize: 10, color: cSub, marginBottom: 12 }}>
                        ⏱️ {ph.trigger}
                      </div>

                      {/* Barra empilhada da alocação salarial */}
                      <div style={{ height: 8, background: "rgba(255,255,255,0.06)", borderRadius: 4, overflow: "hidden", display: "flex", marginBottom: 12 }}>
                        {ph.splits.filter(s => s.pct > 0).map((s, si) => (
                          <div key={si} style={{ width: `${Math.min(100, s.pct * 100)}%`, background: s.c, height: "100%" }} title={`${s.l}: ${pp(s.pct)}`} />
                        ))}
                      </div>

                      {/* Lista de baldes */}
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {ph.splits.map((s, si) => (
                          <div key={si} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11 }}>
                            <span style={{ color: s.pct > 0 ? cText : cSub, display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.c }} />
                              {s.l}
                            </span>
                            <span className="v-num" style={{ fontWeight: 800, color: s.pct > 0 ? s.c : cSub }}>
                              {pp(s.pct)} <span style={{ fontSize: 10, fontWeight: 600, color: cSub }}>({ff(s.eur)})</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ marginTop: 14, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
                        <span style={{ color: cSub, fontWeight: 700 }}>Taxa Alocada:</span>
                        <span className="v-num" style={{ fontWeight: 900, color: ph.color }}>{pp(totalPct)} do salário</span>
                      </div>
                      <div style={{ fontSize: 10, color: cSub, lineHeight: 1.4 }}>{ph.note}</div>
                      <div style={{ fontSize: 10, fontWeight: 800, color: ph.color, marginTop: 6 }}>🏁 {ph.endMilestone}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* 1.3 CONSTRUTOR E EDITOR UNIVERSAL DO PLANO (MODAL COM 4 SEPARADORES) */}
          {showSliders && (
            <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", backdropFilter: "blur(6px)", zIndex: 3000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={() => setShowSliders(false)}>
            <div {...slidersDialogProps} style={{ width: "min(1040px, 95vw)", maxHeight: "88vh", display: "flex", flexDirection: "column" }} onClick={e => e.stopPropagation()}>
            <Card style={{ padding: 24, border: `1px solid ${cCyan}50`, width: "100%", maxHeight: "88vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 14, paddingBottom: 12, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <div>
                  <div className="sec-title" style={{ color: cCyan, marginBottom: 4 }}>⚙️ Editor do Plano & Regras</div>
                  <VeltroTabs
                    size="sm"
                    active={editorTab}
                    onChange={setEditorTab}
                    style={{ marginTop: 8 }}
                    tabs={[
                      { id: "rendimento", label: "1. Rendimento & Subsídios" },
                      { id: "metas", label: "2. Metas & Objetivos" },
                      { id: "investimentos", label: "3. S&P 500 & Cripto" },
                      { id: "fases", label: "4. Fases & Regras" },
                    ]}
                  />
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button className="tab-btn" onClick={() => setShowSliders(false)}>✕ Fechar</button>
                </div>
              </div>
              <div style={{ flex: 1, overflowY: "auto", paddingRight: 6 }}>
              {editorTab === "fases" && (<>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16, marginBottom: 20, paddingBottom: 16, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <div>
                  <div style={{ fontSize: 11, color: cSub }}>
                    Escolhe um perfil base ou ajusta os parâmetros nos separadores acima e clica em <strong style={{ color: cText }}>Guardar como Meu Plano Oficial</strong>.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button
                    className="tab-btn"
                    onClick={() => {
                      setFmT(10000); setCarT(8000); setCasaV(220000); setCasaObjPct(0.15);
                      setSpPct(0.10); setCryptoM(0); setCryptoUntilM(0);
                      setFm26(0.30); setFmF1(0.45); setCarF1(0.05); setCasaF1(0.05);
                    }}
                  >🛡️ Perfil Conservador (Sem Cripto)</button>
                  <button
                    className="tab-btn"
                    onClick={() => {
                      setSal(1250); setGrow(0.02); setDesp(500);
                      setSpPct(0.10); setSpRet(0.10); setCryptoM(250); setCryptoUntilM(9); setCryptoRet(0);
                      setFmT(15000); setCarT(10000); setCasaV(300000); setCasaObjPct(0.13);
                      setFm26(0.20); setFmF1(0.40); setFmF2(0.20); setFmSub(0.80);
                      setCaF3(0.15); setCsF3(0.20); setCsF4(0.35);
                    }}
                  >⚡ Perfil Equilibrado (Veltro Base)</button>
                  <button
                    className="tab-btn"
                    onClick={() => {
                      setSpPct(0.20); setCryptoM(150); setCryptoUntilM(36);
                      setFmT(9000); setCarT(5000); setCasaObjPct(0.10);
                      setCsF4(0.40);
                    }}
                  >🚀 Perfil FIRE Agressivo</button>
                  <button
                    className="tab-btn cyan on"
                    disabled={saveStatus === "saving"}
                    onClick={() => savePlanWithLog({
                      numFases, usarAno2026, goalLabels,
                      planStartYear: Number(planStartYear), planStartMonth: Number(planStartMonth),
                      extraGoals, f1_end_m: Number(f1_end_m), f2_end_m: Number(f2_end_m), f3_end_m: Number(f3_end_m),
                      sal, grow, grow_f1, grow_f2, grow_f3, grow_f4, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret,
                      fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub,
                      car_t: effectiveCarT, ca_f3,
                      casa_v: effectiveCasaV, cs_f3, cs_f4,
                      fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct,
                      car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
                      sal_novo, sal_novo_inicio, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2,
                    })}
                  >
                    {saveStatus === "saving" ? "A guardar…" : saveStatus === "saved" ? "✓ Plano Oficial Guardado!" : "💾 Guardar como Meu Plano Oficial"}
                  </button>
                </div>
              </div>

              {/* BARRA DE ESCOLHA DO NÚMERO DE FASES (1 A 4), DATA DE INÍCIO & OBJETIVOS */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 0.75fr 1.25fr", gap: 16, marginBottom: 14 }}>
                <div style={{ background: "rgba(255,255,255,0.03)", padding: 14, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase", marginBottom: 8 }}>
                    🔢 Quantas Fases queres no teu Plano?
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[
                      { n: 1, l: "1 Fase (Linear Simples)" },
                      { n: 2, l: "2 Fases" },
                      { n: 3, l: "3 Fases" },
                      { n: 4, l: "4 Fases (Progressivo)" },
                    ].map(opt => (
                      <button
                        key={opt.n}
                        className={`tab-btn cyan ${numFases === opt.n ? "on" : ""}`}
                        style={{ padding: "6px 12px", fontSize: 10 }}
                        onClick={() => setNumFases(opt.n)}
                      >{opt.l}</button>
                    ))}
                  </div>
                </div>

                <div style={{ background: "rgba(255,255,255,0.03)", padding: 14, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: THEME.teal, textTransform: "uppercase", marginBottom: 8 }}>
                    📅 Início do Plano (Mês #1 = {mLabel(1, planStartYear, planStartMonth)})
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <DarkDropdown
                      value={planStartMonth}
                      onChange={v => setPlanStartMonth(Number(v))}
                      T={T}
                      options={MO.map((mName, idx) => ({ value: idx + 1, label: `${idx + 1} — ${mName}` }))}
                      buttonStyle={{ padding: "6px 8px", fontSize: 11, fontWeight: 700 }}
                    />
                    <input
                      type="number" min={2020} max={2040} value={planStartYear}
                      onChange={e => setPlanStartYear(Number(e.target.value))}
                      style={{ background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.12)", color: cCyan, borderRadius: 8, padding: "6px 8px", fontSize: 12, fontWeight: 800 }}
                    />
                  </div>
                </div>

                <div style={{ background: "rgba(255,255,255,0.03)", padding: 14, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cYellow, textTransform: "uppercase", marginBottom: 8 }}>
                    🎯 Objetivos Principais (Ativar / Remover / Renomear)
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                    {[
                      { k: "fm", c: cCyan },
                      { k: "car", c: cOrange },
                      { k: "cas", c: cYellow },
                    ].map(({ k, c }) => (
                      <div key={k} style={{ display: "flex", alignItems: "center", gap: 4, background: "rgba(0,0,0,0.35)", padding: "5px 8px", borderRadius: 8, border: `1px solid ${goalLabels[k].ativo ? c + "50" : "rgba(255,255,255,0.08)"}` }}>
                        <input
                          value={goalLabels[k].icon}
                          onChange={e => setGoalLabels(p => ({ ...p, [k]: { ...p[k], icon: e.target.value } }))}
                          style={{ width: 26, background: "transparent", border: "none", color: cText, fontSize: 13, textAlign: "center" }}
                        />
                        <input
                          value={goalLabels[k].nome}
                          disabled={!goalLabels[k].ativo}
                          onChange={e => setGoalLabels(p => ({ ...p, [k]: { ...p[k], nome: e.target.value } }))}
                          style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", color: goalLabels[k].ativo ? cText : cSub, fontSize: 11, fontWeight: 700 }}
                        />
                        <button
                          onClick={() => setGoalLabels(p => ({ ...p, [k]: { ...p[k], ativo: !p[k].ativo } }))}
                          title={goalLabels[k].ativo ? "Remover este objetivo" : "Ativar este objetivo"}
                          style={{ background: "transparent", border: "none", color: goalLabels[k].ativo ? cRose : THEME.teal, fontSize: 10, fontWeight: 900, cursor: "pointer" }}
                        >
                          {goalLabels[k].ativo ? "✕" : "+"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              </>)}

              {/* ALTERAÇÃO SALARIAL FUTURA & SUBSÍDIOS */}
              {editorTab === "rendimento" && (
              <div style={{ background: "rgba(255,255,255,0.02)", border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 14, marginBottom: 18 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase", marginBottom: 10 }}>
                  📅 Alteração Salarial Futura & Subsídios (Opcional)
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Novo Salário Líquido (€)</div>
                    <input type="number" min={0} step={10} placeholder="ex: 1380" value={sal_novo || ""} onChange={e => setSalNovo(Number(e.target.value) || 0)} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Início (AAAA-MM)</div>
                    <input type="text" placeholder="ex: 2027-01" value={sal_novo_inicio} onChange={e => setSalNovoInicio(e.target.value.trim())} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Valor Líquido Subsídio (€)</div>
                    <input type="number" min={0} step={10} placeholder="0 = igual ao salário" value={sub_val || ""} onChange={e => setSubVal(Number(e.target.value) || 0)} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Mês Subsídio 1 (1–12)</div>
                    <input type="number" min={1} max={12} value={sub_mes_1} onChange={e => setSubMes1(Math.min(12, Math.max(1, Number(e.target.value) || 7)))} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Mês Subsídio 2 (1–12)</div>
                    <input type="number" min={1} max={12} value={sub_mes_2} onChange={e => setSubMes2(Math.min(12, Math.max(1, Number(e.target.value) || 12)))} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
                  </div>
                </div>
              </div>
              )}

              {/* OBJETIVOS EXTRA ILIMITADOS NO CONSTRUTOR */}
              {editorTab === "metas" && (
              <div style={{ background: "rgba(255,255,255,0.02)", border: `1px dashed ${cCyan}40`, borderRadius: 12, padding: 14, marginBottom: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase" }}>
                    ➕ Objetivos Extra Personalizados ({extraGoals.length}) — Além dos 3 Principais
                  </div>
                  <button
                    className="tab-btn cyan on"
                    style={{ padding: "6px 12px", fontSize: 10 }}
                    onClick={() => setExtraGoals(prev => [...prev, { id: `extra_${Date.now()}`, icon: "🎯", nome: `Objetivo #${prev.length + 1}`, alvo: 3000, pctMensal: 0.05, pctF1: 0.05, pctF2: 0.05, pctF3: 0.05, pctF4: 0.05 }])}
                  >
                    + Adicionar Novo Objetivo
                  </button>
                </div>
                {extraGoals.length > 0 && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginTop: 12 }}>
                    {extraGoals.map(g => (
                      <div key={g.id} style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: 12 }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                          <input
                            value={g.icon}
                            onChange={e => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, icon: e.target.value } : x))}
                            style={{ width: 32, background: "rgba(255,255,255,0.05)", border: "none", borderRadius: 6, textAlign: "center", color: cText, fontSize: 14 }}
                          />
                          <input
                            value={g.nome}
                            onChange={e => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, nome: e.target.value } : x))}
                            style={{ flex: 1, minWidth: 0, background: "rgba(255,255,255,0.05)", border: "none", borderRadius: 6, padding: "4px 8px", color: cText, fontSize: 11, fontWeight: 700 }}
                          />
                          <button
                            onClick={() => setExtraGoals(prev => prev.filter(x => x.id !== g.id))}
                            style={{ background: "transparent", border: `1px solid ${cRose}`, color: cRose, borderRadius: 6, padding: "2px 6px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
                          >✕</button>
                        </div>
                        <Slider label="Valor Alvo (€)" value={g.alvo} min={500} max={50000} step={250} onChange={v => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, alvo: v } : x))} fmtFn={ff} color={cCyan} />
                        <Slider label={`Alocação base (${ff(sal * g.pctMensal)}/mês)`} value={g.pctMensal} min={0.01} max={0.30} step={0.01} onChange={v => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, pctMensal: v, pctF1: v, pctF2: v, pctF3: v, pctF4: v } : x))} fmtFn={pp} color={THEME.teal} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18, marginBottom: 20 }}>
                {editorTab === "rendimento" && (
                <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase", marginBottom: 12 }}>Rendimento & Despesa Base</div>
                  <Slider label="Salário Base Líquido" value={sal} min={600} max={8000} step={25} onChange={setSal} fmtFn={ff} color={cCyan} />
                  <Slider label="Crescimento Salarial/Ano (Global)" value={grow} min={0} max={0.12} step={0.005} onChange={setGrow} fmtFn={pp} color={cCyan} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginTop: 6 }}>
                    <Slider label="Cresc. F1" value={grow_f1} min={0} max={0.12} step={0.005} onChange={setGrowF1} fmtFn={pp} color={cCyan} />
                    <Slider label="Cresc. F2" value={grow_f2} min={0} max={0.12} step={0.005} onChange={setGrowF2} fmtFn={pp} color={cViolet} />
                    <Slider label="Cresc. F3" value={grow_f3} min={0} max={0.12} step={0.005} onChange={setGrowF3} fmtFn={pp} color={cOrange} />
                    <Slider label="Cresc. F4" value={grow_f4} min={0} max={0.12} step={0.005} onChange={setGrowF4} fmtFn={pp} color={cYellow} />
                  </div>
                  <Slider label="Despesas Operacionais Alvo" value={desp} min={250} max={4000} step={25} onChange={setDesp} fmtFn={ff} color={cRose} />
                  <Slider label="Despesa Mensal no FIRE (s/ Casa)" value={fire_desp} min={400} max={4000} step={50} onChange={setFireDesp} fmtFn={ff} color={cRose} />
                  <Slider label="Despesa Mensal no FIRE (c/ Casa)" value={fire_desp2} min={300} max={3500} step={50} onChange={setFireDesp2} fmtFn={ff} color={cRose} />
                </div>
                )}

                {editorTab === "investimentos" && (
                <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cOrange, textTransform: "uppercase", marginBottom: 12 }}>S&P 500 & Horizonte Cripto</div>
                  <Slider label="Aporte S&P 500 (% Salário)" value={sp_pct} min={0.00} max={0.50} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
                  <Slider label="Retorno Anual S&P 500" value={sp_ret} min={0.03} max={0.15} step={0.005} onChange={setSpRet} fmtFn={pp} color={cOrange} />
                  <Slider label="Aporte Mensal Cripto (€)" value={crypto_m} min={0} max={1000} step={25} onChange={setCryptoM} fmtFn={ff} color={cViolet} />
                  <Slider
                    label={`Investir em Cripto até Mês #${crypto_until_m} (${crypto_until_m === 0 ? "Nunca" : mLabel(crypto_until_m, planStartYear, planStartMonth)})`}
                    value={crypto_until_m}
                    min={0}
                    max={120}
                    step={1}
                    onChange={setCryptoUntilM}
                    fmtFn={v => v === 0 ? "0m (Off)" : `Mês ${v} (${mLabel(v, planStartYear, planStartMonth)})`}
                    color={cViolet}
                  />
                  <Slider label="Crescimento Anual Cripto" value={crypto_ret} min={0} max={0.20} step={0.01} onChange={setCryptoRet} fmtFn={pp} color={cViolet} />
                </div>
                )}

                {editorTab === "metas" && (
                <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cYellow, textTransform: "uppercase", marginBottom: 12 }}>Metas Patrimoniais (0 € = Desativar)</div>
                  <Slider label="Meta Fundo de Maneio" value={fm_t} min={0} max={40000} step={500} onChange={setFmT} fmtFn={ff} color={cYellow} />
                  <Slider label="Meta Poupança Veículo" value={car_t} min={0} max={40000} step={500} onChange={setCarT} fmtFn={ff} color={cYellow} />
                  <Slider label="Valor Total do Imóvel" value={casa_v} min={0} max={800000} step={10000} onChange={setCasaV} fmtFn={v => `€${(v / 1000).toFixed(0)}k`} color={cYellow} />
                  <Slider label={`Entrada + Impostos Casa (${ff(casa_v * casa_obj_pct)})`} value={casa_obj_pct} min={0.05} max={0.40} step={0.01} onChange={setCasaObjPct} fmtFn={pp} color={cYellow} />
                </div>
                )}

                {editorTab === "fases" && (
                <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: cViolet, textTransform: "uppercase", marginBottom: 12 }}>Gatilhos de Fim de Fase & Subsídios</div>
                  <Slider label="Passar da Fase 1 → 2 (% do FM)" value={fm_f2_thresh} min={0.20} max={0.95} step={0.01} onChange={setFmF2Thresh} fmtFn={pp} color={cViolet} />
                  <Slider label="Subsídios Férias/Natal → FM %" value={fm_sub} min={0.00} max={1.00} step={0.05} onChange={setFmSub} fmtFn={pp} color={cCyan} />
                  <Slider label="Alocação FM no Ano 2026 (%)" value={fm_26} min={0.00} max={0.60} step={0.05} onChange={setFm26} fmtFn={pp} color={cYellow} />
                  {numFases >= 2 && (
                    <Slider
                      label={`Fim Fase 1 (${f1_end_m === 0 ? "Por Meta" : `Mês #${f1_end_m}`})`}
                      value={f1_end_m} min={0} max={120} step={1} onChange={setF1EndM}
                      fmtFn={v => v === 0 ? "Auto (Meta)" : mLabel(v, planStartYear, planStartMonth)}
                      color={cCyan}
                    />
                  )}
                  {numFases >= 3 && (
                    <Slider
                      label={`Fim Fase 2 (${f2_end_m === 0 ? "Por Meta" : `Mês #${f2_end_m}`})`}
                      value={f2_end_m} min={0} max={180} step={1} onChange={setF2EndM}
                      fmtFn={v => v === 0 ? "Auto (Meta)" : mLabel(v, planStartYear, planStartMonth)}
                      color={THEME.teal}
                    />
                  )}
                  {numFases === 4 && (
                    <Slider
                      label={`Fim Fase 3 (${f3_end_m === 0 ? "Por Meta" : `Mês #${f3_end_m}`})`}
                      value={f3_end_m} min={0} max={240} step={1} onChange={setF3EndM}
                      fmtFn={v => v === 0 ? "Auto (Meta)" : mLabel(v, planStartYear, planStartMonth)}
                      color={cOrange}
                    />
                  )}
                </div>
                )}
              </div>

              {editorTab === "fases" && (() => {
                const saveCapPct = sal > 0 ? Math.max(0, (sal - desp) / sal) : 0;
                const extraSum = (fNum) => (extraGoals || []).reduce((s, g) => s + (Number(g[`pctF${fNum}`] ?? g.pctMensal ?? 0) || 0), 0);
                const s1 = fm_f1 + car_f1 + casa_f1 + extraSum(1) + sp_pct;
                const s2 = fm_f2 + car_f2 + casa_f2 + extraSum(2) + sp_pct;
                const s3 = ca_f3 + cs_f3 + extraSum(3) + sp_pct;
                const s4 = cs_f4 + extraSum(4) + sp_pct;
                const renderAlert = (total) => {
                  if (total > 1.0001) {
                    return (
                      <div style={{ marginTop: 8, fontSize: 10, fontWeight: 700, color: cRose, background: `${cRose}18`, border: `1px solid ${cRose}50`, borderRadius: 7, padding: "6px 9px" }}>
                        🚨 Alocação &gt; 100%: excede {pp(total - 1)} ({ff(sal * (total - 1))}/mês).
                      </div>
                    );
                  }
                  if (total > saveCapPct + 0.0001) {
                    return (
                      <div style={{ marginTop: 8, fontSize: 10, fontWeight: 700, color: cYellow, background: `${cYellow}18`, border: `1px solid ${cYellow}50`, borderRadius: 7, padding: "6px 9px" }}>
                        ⚠️ Excede poupança disponível ({pp(saveCapPct)}) em {pp(total - saveCapPct)} ({ff(sal * (total - saveCapPct))}/mês).
                      </div>
                    );
                  }
                  return null;
                };
                const renderExtraInPhase = (fNum, fKey, color) => (extraGoals || []).map(g => (
                  <Slider
                    key={`${g.id}_${fKey}`}
                    label={`${g.icon} ${g.nome} %`}
                    value={Number(g[fKey] ?? g.pctMensal ?? 0)}
                    min={0} max={0.30} step={0.01}
                    onChange={v => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, [fKey]: v } : x))}
                    fmtFn={pp} color={color}
                  />
                ));
                const phaseInfo = {
                  0: {
                    title: "FASE 0 · Ano de Arranque (2026)",
                    when: "Termina automaticamente em Dez 2026 (entra na Fase 1 em Jan 2027).",
                    why: "Ano inicial de estabilização: combina o aporte em Cripto com construção gradual do Fundo de Maneio antes dos subsídios completos.",
                  },
                  1: {
                    title: "FASE 1 · Construção Base",
                    when: f1_end_m > 0 ? `Termina no Mês #${f1_end_m} (${mLabel(f1_end_m, planStartYear, planStartMonth)}).` : `Termina quando Fundo de Maneio atingir ${pp(fm_f2_thresh)} (${ff(effectiveFmT * fm_f2_thresh)}).`,
                    why: "Prioridade máxima na reserva de emergência (FM) mantendo o aporte base no S&P 500. Ao atingir o gatilho, liberta esforço para acelerar Carro e Casa.",
                  },
                  2: {
                    title: "FASE 2 · Transição de Objetivos",
                    when: f2_end_m > 0 ? `Termina no Mês #${f2_end_m} (${mLabel(f2_end_m, planStartYear, planStartMonth)}).` : `Termina quando Fundo de Maneio atingir 100% (${ff(effectiveFmT)}) · Previsto: ${plan.ms?.fm?.date ?? "—"}.`,
                    why: "Reduz o ritmo no FM e sobe os aportes para Poupança Veículo e Entrada Imóvel em simultâneo.",
                  },
                  3: {
                    title: "FASE 3 · Foco Veículo & Imóvel",
                    when: f3_end_m > 0 ? `Termina no Mês #${f3_end_m} (${mLabel(f3_end_m, planStartYear, planStartMonth)}).` : `Termina quando Poupança Veículo atingir 100% (${ff(effectiveCarT)}) · Previsto: ${plan.ms?.car?.date ?? "—"}.`,
                    why: "Com o Fundo de Maneio completo, 100% do esforço disponível vai para concluir o Veículo e acelerar a Entrada do Imóvel.",
                  },
                  4: {
                    title: "FASE 4 · Entrada Imóvel & FIRE",
                    when: `Entrada Imóvel 100% (${ff(effectiveCasaV * effectiveCasaPct)}) · Previsto: ${plan.ms?.cas?.date ?? "—"}.`,
                    why: "Após concluir o Imóvel, todo o excedente passa a alimentar a acumulação patrimonial pura (S&P 500 / FIRE).",
                  },
                }[activePhaseEdit] || {};

                return (
                  <div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
                      {[
                        { n: 0, l: "Fase 0 · Arranque (2026)" },
                        { n: 1, l: "Fase 1 · Construção Base" },
                        { n: 2, l: "Fase 2 · Transição FM" },
                        { n: 3, l: "Fase 3 · Foco Carro & Casa" },
                        { n: 4, l: "Fase 4 · Imóvel & FIRE" },
                      ].map(p => (
                        <button
                          key={p.n}
                          className={`tab-btn ${activePhaseEdit === p.n ? "cyan on" : ""}`}
                          onClick={() => setActivePhaseEdit(p.n)}
                          style={{ fontSize: 11, padding: "6px 12px" }}
                        >
                          {p.l}
                        </button>
                      ))}
                    </div>

                    <div style={{ background: "rgba(0,245,212,0.04)", border: `1px solid ${cCyan}35`, borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: cCyan, marginBottom: 4 }}>{phaseInfo.title}</div>
                      <div style={{ fontSize: 11, color: cText, marginBottom: 3 }}><strong>Quando termina:</strong> {phaseInfo.when}</div>
                      <div style={{ fontSize: 11, color: cSub, lineHeight: 1.45 }}><strong>Porquê / Regra:</strong> {phaseInfo.why}</div>
                    </div>

                    {activePhaseEdit === 0 && (
                      <div style={{ background: "rgba(255,255,255,0.02)", padding: 14, borderRadius: 10, border: `1px solid ${cYellow}40` }}>
                        <Slider label="Alocação FM no Ano 2026 (%)" value={fm_26} min={0.00} max={0.60} step={0.05} onChange={setFm26} fmtFn={pp} color={cYellow} />
                        <Slider label="Subsídios Férias/Natal → FM % (a partir de 2027)" value={fm_sub} min={0.00} max={1.00} step={0.05} onChange={setFmSub} fmtFn={pp} color={cCyan} />
                      </div>
                    )}

                    <div style={{ display: activePhaseEdit === 0 ? "none" : "grid", gridTemplateColumns: "1fr", gap: 16 }}>
                    <div style={{ display: activePhaseEdit === 1 ? "block" : "none", background: "rgba(0,245,212,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${s1 > 1.0001 ? cRose : s1 > saveCapPct + 0.0001 ? cYellow : cCyan}40` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <span style={{ fontSize: 10, fontWeight: 800, color: cCyan }}>FASE 1 · Construção Base</span>
                        <span style={{ fontSize: 10, fontWeight: 800, color: s1 > 1.0001 ? cRose : s1 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s1)}</span>
                      </div>
                      <Slider label="Fundo Maneio %" value={fm_f1} min={0.00} max={0.60} step={0.05} onChange={setFmF1} fmtFn={pp} color={cCyan} />
                      <Slider label="Meta Carro %" value={car_f1} min={0.00} max={0.40} step={0.05} onChange={setCarF1} fmtFn={pp} color={cCyan} />
                      <Slider label="Meta Casa %" value={casa_f1} min={0.00} max={0.40} step={0.05} onChange={setCasaF1} fmtFn={pp} color={cCyan} />
                      {renderExtraInPhase(1, "pctF1", THEME.teal)}
                      <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
                      {renderAlert(s1)}
                    </div>
                    <div style={{ display: activePhaseEdit === 2 ? "block" : "none", background: "rgba(0,245,212,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${s2 > 1.0001 ? cRose : s2 > saveCapPct + 0.0001 ? cYellow : cCyan}40` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <span style={{ fontSize: 10, fontWeight: 800, color: cCyan }}>FASE 2 · Transição FM</span>
                        <span style={{ fontSize: 10, fontWeight: 800, color: s2 > 1.0001 ? cRose : s2 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s2)}</span>
                      </div>
                      <Slider label="Fundo Maneio %" value={fm_f2} min={0.00} max={0.50} step={0.05} onChange={setFmF2} fmtFn={pp} color={cCyan} />
                      <Slider label="Meta Carro %" value={car_f2} min={0.00} max={0.40} step={0.05} onChange={setCarF2} fmtFn={pp} color={cCyan} />
                      <Slider label="Meta Casa %" value={casa_f2} min={0.00} max={0.40} step={0.05} onChange={setCasaF2} fmtFn={pp} color={cCyan} />
                      {renderExtraInPhase(2, "pctF2", THEME.teal)}
                      <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
                      {renderAlert(s2)}
                    </div>
                    <div style={{ display: activePhaseEdit === 3 ? "block" : "none", background: "rgba(251,146,60,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${s3 > 1.0001 ? cRose : s3 > saveCapPct + 0.0001 ? cYellow : cOrange}40` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <span style={{ fontSize: 10, fontWeight: 800, color: cOrange }}>FASE 3 · Foco Carro & Casa</span>
                        <span style={{ fontSize: 10, fontWeight: 800, color: s3 > 1.0001 ? cRose : s3 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s3)}</span>
                      </div>
                      <Slider label="Meta Carro %" value={ca_f3} min={0.00} max={0.50} step={0.05} onChange={setCaF3} fmtFn={pp} color={cOrange} />
                      <Slider label="Meta Casa %" value={cs_f3} min={0.00} max={0.50} step={0.05} onChange={setCsF3} fmtFn={pp} color={cOrange} />
                      {renderExtraInPhase(3, "pctF3", THEME.teal)}
                      <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
                      <Slider label="Subsídio → Carro %" value={car_sub_lo} min={0.00} max={1.00} step={0.05} onChange={setCarSubLo} fmtFn={pp} color={cOrange} />
                      <Slider label="Subsídio → Casa %" value={casa_sub_f3} min={0.00} max={1.00} step={0.05} onChange={setCasaSubF3} fmtFn={pp} color={cOrange} />
                      {renderAlert(s3)}
                    </div>
                    <div style={{ display: activePhaseEdit === 4 ? "block" : "none", background: "rgba(244,63,94,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${s4 > 1.0001 ? cRose : s4 > saveCapPct + 0.0001 ? cYellow : cRose}40` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <span style={{ fontSize: 10, fontWeight: 800, color: cRose }}>FASE 4 · Entrada Imóvel</span>
                        <span style={{ fontSize: 10, fontWeight: 800, color: s4 > 1.0001 ? cRose : s4 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s4)}</span>
                      </div>
                      <Slider label="Meta Casa %" value={cs_f4} min={0.00} max={0.70} step={0.05} onChange={setCsF4} fmtFn={pp} color={cRose} />
                      {renderExtraInPhase(4, "pctF4", THEME.teal)}
                      <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
                      <Slider label="Subsídio → Casa %" value={casa_sub_f4} min={0.00} max={1.00} step={0.05} onChange={setCasaSubF4} fmtFn={pp} color={cRose} />
                      {renderAlert(s4)}
                    </div>
                  </div>
                  </div>
                );
              })()}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingTop: 12, marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", fontSize: 11, color: cSub }}>
                <div>
                  Marcos previstos: <strong style={{ color: cText }}>FM 100%:</strong> {plan.ms?.fm?.date ?? "—"} · <strong style={{ color: cText }}>Veículo:</strong> {plan.ms?.car?.date ?? "—"} · <strong style={{ color: cText }}>Imóvel:</strong> {plan.ms?.cas?.date ?? "—"}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="tab-btn cyan on"
                    disabled={saveStatus === "saving"}
                    onClick={() => savePlanWithLog({
                      numFases, usarAno2026, goalLabels,
                      planStartYear: Number(planStartYear), planStartMonth: Number(planStartMonth),
                      extraGoals, f1_end_m: Number(f1_end_m), f2_end_m: Number(f2_end_m), f3_end_m: Number(f3_end_m),
                      sal, grow, grow_f1, grow_f2, grow_f3, grow_f4, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret,
                      fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub,
                      car_t: effectiveCarT, ca_f3,
                      casa_v: effectiveCasaV, cs_f3, cs_f4,
                      fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct,
                      car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
                      sal_novo, sal_novo_inicio, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2,
                    })}
                  >
                    {saveStatus === "saving" ? "A guardar…" : saveStatus === "saved" ? "✓ Guardado!" : "💾 Guardar Plano Oficial"}
                  </button>
                  <button className="tab-btn" onClick={() => setShowSliders(false)}>Fechar</button>
                </div>
              </div>
            </Card>
            </div>
            </div>
          )}

          {/* 1.4 CURVA DE EVOLUÇÃO PATRIMONIAL + MARCOS DO PLANO */}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 20 }}>
            <Card style={{ padding: 26 }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
                <div style={{ minWidth: 0, flex: "1 1 280px" }}>
                  <div className="sec-title" style={{ marginBottom: 4, fontSize: 12, letterSpacing: "0.07em" }}>Trajetória de Acumulação por Balde ({planStartYear}–{plan.final?.yr || planStartYear + 34})</div>
                  <div style={{ fontSize: 11, color: cSub, marginBottom: 10 }}>Combina os meses reais já auditados com a projeção futura do teu plano ({numFases} {numFases === 1 ? "fase" : "fases"})</div>
                  {chartView === "stack" && (
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 10, color: cSub }}>
                      {[["S&P 500", THEME.cyan], ["Fundo Maneio", cViolet], ["Casa", cYellow], ["Carro", cOrange]].map(([lbl, col]) => (
                        <span key={lbl} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 600 }}>
                          <span style={{ width: 8, height: 8, borderRadius: "50%", background: col }} />
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <Slicer
                  size="sm"
                  value={chartView}
                  onChange={setChartView}
                  options={[
                    { value: "stack", label: "Por Balde" },
                    { value: "wealth", label: "Riqueza Total" },
                    { value: "cashflow", label: "Livre/Mês" },
                  ]}
                />
              </div>
              <ResponsiveContainer width="100%" height={300}>
                {chartView === "cashflow" ? (
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid {...getChartGridProps(T)} />
                    <XAxis dataKey="label" {...getXAxisProps(T, { minTickGap: 28 })} />
                    <YAxis {...getYAxisProps(T, v => `€${v}`, { width: 52 })} />
                    <Tooltip cursor={{ fill: T.isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)" }} content={<VeltroChartTooltip valueFormatter={v => ff(v)} />} />
                    <ReferenceLine y={0} stroke={T.textFaint} strokeDasharray="4 4" strokeOpacity={0.6} />
                    <Bar dataKey="Livre" name="Liquidez Livre" fill={cCyan} radius={[6, 6, 0, 0]} opacity={0.92} />
                  </BarChart>
                ) : chartView === "stack" ? (
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      {renderAreaGradients([
                        { id: "gssp",   color: THEME.cyan, topOpacity: 0.52, bottomOpacity: 0.10 },
                        { id: "gsfm",   color: cViolet,    topOpacity: 0.48, bottomOpacity: 0.10 },
                        { id: "gscasa", color: cYellow,    topOpacity: 0.45, bottomOpacity: 0.08 },
                        { id: "gscar",  color: cOrange,    topOpacity: 0.45, bottomOpacity: 0.08 },
                      ])}
                    </defs>
                    <CartesianGrid {...getChartGridProps(T)} />
                    <XAxis dataKey="label" {...getXAxisProps(T, { minTickGap: 28 })} />
                    <YAxis {...getYAxisProps(T, fM, { width: 54 })} />
                    <Tooltip cursor={getCursorProps(T)} content={<VeltroChartTooltip valueFormatter={v => ff(v)} />} />
                    {[["S&P500", THEME.cyan, "sp"], ["FM", cViolet, "fm"], ["Casa", cYellow, "casa"], ["Carro", cOrange, "car"]].map(([n, c, k]) => (
                      <Area key={n} type="monotone" dataKey={n} stackId="1" stroke={c} fill={`url(#gs${k})`} strokeWidth={1.8} activeDot={getActiveDot(c, T)} />
                    ))}
                  </AreaChart>
                ) : (
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      {renderAreaGradients([{ id: "gRV3", color: cCyan, topOpacity: 0.36, bottomOpacity: 0.03 }])}
                    </defs>
                    <CartesianGrid {...getChartGridProps(T)} />
                    <XAxis dataKey="label" {...getXAxisProps(T, { minTickGap: 28 })} />
                    <YAxis {...getYAxisProps(T, fM, { width: 54 })} />
                    <Tooltip cursor={getCursorProps(T)} content={<VeltroChartTooltip valueFormatter={v => ff(v)} />} />
                    <ReferenceLine y={plan.fire_n2} stroke={cRose} strokeDasharray="5 4" strokeWidth={1.5} label={{ value: "FIRE c/casa", fill: cRose, fontSize: 10, fontWeight: 700, position: "insideTopRight" }} />
                    <ReferenceLine y={plan.fire_n1} stroke={THEME.cyan} strokeDasharray="5 4" strokeWidth={1.5} label={{ value: "FIRE s/casa", fill: THEME.cyan, fontSize: 10, fontWeight: 700, position: "insideTopRight" }} />
                    <Area type="monotone" dataKey="Riqueza" name="Riqueza Total" stroke={cCyan} fill="url(#gRV3)" strokeWidth={2.6} dot={false} activeDot={getActiveDot(cCyan, T)} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </Card>

            <Card style={{ padding: 26 }}>
              <div className="sec-title">🏁 Marcos Previstos do Plano</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  goalLabels.fm.ativo && { l: `${goalLabels.fm.icon} ${goalLabels.fm.nome} 100%`, ms: plan.ms.fm, t: ff(effectiveFmT), c: cViolet },
                  goalLabels.car.ativo && { l: `${goalLabels.car.icon} ${goalLabels.car.nome} 100%`, ms: plan.ms.car, t: ff(effectiveCarT), c: cOrange },
                  numFases === 4 && goalLabels.fm.ativo && goalLabels.car.ativo && { l: "Entrada na Fase 4", ms: plan.ms.f4, t: "Objetivos #1 e #2 concluídos", c: THEME.cyan },
                  goalLabels.cas.ativo && { l: `${goalLabels.cas.icon} ${goalLabels.cas.nome} (${fmt(plan.cs_obj)})`, ms: plan.ms.cas, t: ff(plan.cs_obj), c: cYellow },
                  ...(plan.ms?.extraGoals || []).map(eg => ({ l: `${eg.icon} ${eg.nome} 100%`, ms: eg, t: ff(eg.alvo), c: THEME.teal })),
                  { l: "🔥 Independência FIRE (s/ Casa)", ms: plan.ms.fnc, t: ff(plan.fire_n1), c: cCyan },
                  { l: "🔥 Independência FIRE (c/ Casa)", ms: plan.ms.fc, t: ff(plan.fire_n2), c: cRose },
                ].filter(Boolean).map((m, i) => (
                  <div key={i} style={{ background: "rgba(255,255,255,0.02)", borderRadius: 11, padding: "11px 14px", border: `1px solid ${m.c}25`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: cText }}>{m.l}</div>
                      <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>Alvo: <span className="money-blur">{m.t}</span></div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="v-num" style={{ fontSize: 14, fontWeight: 900, color: m.c }}>{m.ms?.date ?? "—"}</div>
                      {m.ms?.age && <div style={{ fontSize: 10, color: cSub, marginTop: 1 }}>aos {m.ms.age} anos</div>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card style={{ padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
              <div style={{ minWidth: 220, flex: 1 }}>
                <div className="sec-title" style={{ marginBottom: 4 }}>🎯 Concluir Objetivo Antecipadamente & Realocar %</div>
                <div style={{ fontSize: 11, color: cSub, lineHeight: 1.5 }}>
                  Marca um objetivo concluído numa data específica e escolhe para onde vai o % mensal libertado. Os saldos de sobra das contas são atualizados automaticamente pelos teus movimentos reais em Movimentos.
                </div>
              </div>
              <button
                type="button"
                className="tab-btn cyan on"
                disabled={hasSplitOverflow}
                style={{ padding: "9px 16px", fontSize: 11, fontWeight: 800, whiteSpace: "nowrap", opacity: hasSplitOverflow ? 0.45 : 1, cursor: hasSplitOverflow ? "not-allowed" : "pointer" }}
                onClick={handleSaveCompletedGoal}
              >
                Registar Conclusão
              </button>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-end", marginBottom: 16 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 200 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: cSub, textTransform: "uppercase", letterSpacing: "0.06em" }}>Objetivo a Concluir</span>
                <DarkDropdown
                  value={cgDraftKey}
                  onChange={val => setCgDraftKey(val)}
                  options={concludableGoals.map(g => ({ value: g.value, label: g.label }))}
                  buttonStyle={{ padding: "8px 12px", fontSize: 12, minWidth: 200 }}
                />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: cSub, textTransform: "uppercase", letterSpacing: "0.06em" }}>Mês de Conclusão</span>
                <VeltroMonthPicker
                  value={cgDraftYm}
                  onChange={val => setCgDraftYm(val)}
                  ariaLabel="Mês de conclusão antecipada"
                />
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "14px 16px", borderRadius: 12, background: "rgba(255,255,255,0.025)", border: `1px solid ${T.border}`, marginBottom: Object.keys(completedGoals).length > 0 ? 14 : 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span style={{ fontSize: 10, color: cSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Distribuir % libertado por fase (o restante fica como Livre)
                </span>
                <span style={{ fontSize: 10, color: T.textMuted }}>
                  Fundo de Maneio é a Fase 1 do plano e pode receber realocação
                </span>
              </div>
              {Array.from({ length: numFases }, (_, i) => `F${i + 1}`).map((fk) => {
                const row = cgDraftSplitByPhase[fk] || { fm: 0, sp: 0, cas: 0, car: 0 };
                const destCols = [["fm", "FM"], ["sp", "S&P 500"], ["cas", "Casa"], ["car", "Carro"]].filter(([dk]) => dk !== cgDraftKey);
                const sum = destCols.reduce((acc, [dk]) => acc + (Number(row[dk]) || 0), 0);
                const livrePct = Math.max(0, 100 - sum);
                return (
                  <div
                    key={fk}
                    style={{
                      display: "grid",
                      gridTemplateColumns: `42px repeat(${destCols.length}, minmax(110px, 1fr)) minmax(105px, auto)`,
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: "rgba(255,255,255,0.02)",
                      border: `1px solid ${sum > 100 ? `${cRose}50` : "rgba(255,255,255,0.05)"}`,
                      fontSize: 11,
                      color: cText,
                    }}
                  >
                    <span style={{ fontWeight: 800, color: cViolet, fontSize: 12 }}>{fk}</span>
                    {destCols.map(([dk, dlbl]) => (
                      <label key={dk} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: 11, color: cSub, background: "rgba(255,255,255,0.03)", border: `1px solid ${T.border}`, borderRadius: 8, padding: "4px 8px" }}>
                        <span style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{dlbl}</span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            value={row[dk] ?? 0}
                            onChange={e => {
                              const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              setCgDraftSplitByPhase(prev => ({
                                ...prev,
                                [fk]: { ...(prev[fk] || {}), [dk]: val },
                              }));
                            }}
                            style={{ width: 42, background: "transparent", color: cText, border: "none", outline: "none", fontSize: 11, fontWeight: 700, textAlign: "right" }}
                          />
                          <span style={{ fontSize: 10, color: T.textMuted }}>%</span>
                        </span>
                      </label>
                    ))}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: sum > 100 ? cRose : cCyan,
                        textAlign: "right",
                        whiteSpace: "nowrap",
                        padding: "4px 8px",
                        borderRadius: 6,
                        background: sum > 100 ? `${cRose}14` : `${cCyan}12`,
                      }}
                    >
                      {sum > 100 ? `Excede 100% (${sum}%)` : `Livre: ${livrePct}%`}
                    </span>
                  </div>
                );
              })}
            </div>

            {Object.entries(completedGoals).map(([k, cg]) => {
              const resolvedName = concludableGoals.find(g => g.value === k)?.label || goalLabels[k]?.nome || k;
              const phaseSummary = cg.reallocateSplitByPhase
                ? Array.from({ length: numFases }, (_, i) => `F${i + 1}`).map((fk) => {
                    const row = cg.reallocateSplitByPhase[fk] || {};
                    const parts = [["fm", "FM"], ["sp", "SP"], ["cas", "CAS"], ["car", "CAR"]]
                      .filter(([dk]) => (Number(row[dk]) || 0) > 0)
                      .map(([dk, lbl]) => `${lbl} ${Number(row[dk])}%`);
                    const used = ["fm", "sp", "cas", "car"].reduce((s, dk) => s + (Number(row[dk]) || 0), 0);
                    if (used < 100) parts.push(`Livre ${100 - used}%`);
                    return `${fk}: ${parts.join(" + ")}`;
                  }).join(" · ")
                : cg.reallocateByPhase
                  ? Object.entries(cg.reallocateByPhase)
                      .slice(0, numFases)
                      .map(([fk, dest]) => `${fk}: ${dest === "none" ? "Livre" : dest.toUpperCase()}`)
                      .join(" · ")
                  : `→ ${(cg.reallocateTo || "none").toUpperCase()}`;
              return (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 14px", borderRadius: 10, background: "rgba(0,245,212,0.06)", border: "1px solid rgba(0,245,212,0.22)", marginTop: 8, fontSize: 11 }}>
                  <div style={{ lineHeight: 1.5 }}>
                    <strong style={{ color: cCyan }}>✓ {resolvedName}</strong>
                    <span style={{ color: cSub }}> · em {cg.ym}{(cg.fundedBy || []).length > 0 ? ` · financiado por ${(cg.fundedBy || []).map(x => {
                      const keep = Number(cg.residualByBucket?.[x]) || 0;
                      return keep > 0 ? `${x.toUpperCase()} (manter €${keep})` : x.toUpperCase();
                    }).join(" + ")}` : ""} · {phaseSummary}</span>
                  </div>
                  <button type="button" className="tab-btn" style={{ padding: "5px 10px", fontSize: 10 }} onClick={() => handleRemoveCompletedGoal(k)}>
                    Remover
                  </button>
                </div>
              );
            })}
          </Card>

          <RegimeHistoryPanel
            paramHistory={paramHistory}
            currentParams={{ planStartYear, planStartMonth, numFases, usarAno2026, f1_end_m, f2_end_m, f3_end_m, extraGoals, sal, grow, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret, fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub, car_t: effectiveCarT, ca_f3, casa_v: effectiveCasaV, cs_f3, cs_f4, fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct, car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3, sal_novo, sal_novo_inicio, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2, ppr_m: 0, ppr_ret: 0.02 }}
            saveNewRegime={saveNewRegime}
            saveStatus={saveStatus}
            T={T}
          />
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 2: ESTOU DE ACORDO COM O PLANEADO? (ADERÊNCIA ACUMULADA)
         ══════════════════════════════════════════════════════════════════ */}
      {mainTab === "compare" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {compareData.length === 0 ? (
            <Card style={{ padding: 60, textAlign: "center" }}>
              <div style={{ fontSize: 42, marginBottom: 14 }}>📊</div>
              <div className="v-num" style={{ fontSize: 18, fontWeight: 800, color: cText }}>Sem meses registados para comparar</div>
              <div style={{ fontSize: 12, color: cSub, marginTop: 6 }}>Sincroniza os teus meses na aba Auditoria Mensal para veres se estás adiantado ou atrasado face ao plano.</div>
            </Card>
          ) : (
            <>
              {/* Cartões de Estado Atual (Acumulado Real vs. Acumulado Planeado no último mês) */}
              {latestComparison && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
                  {[
                    { l: "Património Acumulado", real: latestComparison["Riqueza Real"], plan: latestComparison["Riqueza Plano"], c: cViolet },
                    { l: "S&P 500 Acumulado", real: latestComparison["SP500 Real"], plan: latestComparison["SP500 Plano"], c: cCyan },
                    { l: "Fundo de Maneio", real: latestComparison["FM Real"], plan: latestComparison["FM Plano"], c: THEME.teal },
                    { l: "Poupança Veículo", real: latestComparison["Carro Real"], plan: latestComparison["Carro Plano"], c: cOrange },
                    { l: "Poupança Imóvel", real: latestComparison["Casa Real"], plan: latestComparison["Casa Plano"], c: cYellow },
                  ].map((item, idx) => {
                    const diff = (item.real ?? 0) - (item.plan ?? 0);
                    const isAhead = diff >= 0;
                    return (
                      <Card key={idx} style={{ padding: 18, border: `1px solid ${isAhead ? THEME.teal : THEME.rose}35` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 10, color: cSub, fontWeight: 800, textTransform: "uppercase" }}>{item.l}</span>
                          <span style={{ fontSize: 10, fontWeight: 800, color: isAhead ? THEME.teal : THEME.rose }}>
                            {isAhead ? "▲ ADIANTADO" : "▼ ATRASADO"}
                          </span>
                        </div>
                        <div className="v-num" style={{ fontSize: 20, fontWeight: 900, color: cText, marginTop: 6 }}>
                          <span className="money-blur">{ff(item.real ?? 0)}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginTop: 4 }}>
                          <span style={{ color: cSub }}>Plano ({latestComparison.label}): <span className="money-blur">{ff(item.plan ?? 0)}</span></span>
                          <span style={{ fontWeight: 800, color: isAhead ? THEME.teal : THEME.rose }}>
                            {diff >= 0 ? "+" : ""}{ff(diff)}
                          </span>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}

              {/* Gráficos Real vs Plano */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                <Card style={{ padding: 24 }}>
                  <div className="sec-title" style={{ marginBottom: 16 }}>📈 S&P 500 Acumulado · Real vs. Planeado</div>
                  <ResponsiveContainer width="100%" height={230}>
                    <LineChart data={compareData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                      <XAxis dataKey="label" ticks={compareXAxis.ticks} tickFormatter={compareXAxis.formatter} interval={0} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} padding={{ left: 6, right: 6 }} />
                      <YAxis tickFormatter={fM} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} width={45} />
                      <Tooltip content={<Tip T={T} />} />
                      <Line type="monotone" dataKey="SP500 Plano" stroke="rgba(0,245,212,0.4)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                      <Line type="monotone" dataKey="SP500 Real" stroke={cCyan} strokeWidth={3} dot={compareData.length <= 24 ? { fill: cCyan, r: 4 } : false} activeDot={{ r: 5, fill: cCyan }} />
                    </LineChart>
                  </ResponsiveContainer>
                </Card>

                <Card style={{ padding: 24 }}>
                  <div className="sec-title" style={{ marginBottom: 16 }}>🏛️ Património Total Acumulado · Real vs. Planeado</div>
                  <ResponsiveContainer width="100%" height={230}>
                    <LineChart data={compareData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                      <XAxis dataKey="label" ticks={compareXAxis.ticks} tickFormatter={compareXAxis.formatter} interval={0} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} padding={{ left: 6, right: 6 }} />
                      <YAxis tickFormatter={fM} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} width={45} />
                      <Tooltip content={<Tip T={T} />} />
                      <Line type="monotone" dataKey="Riqueza Plano" stroke="rgba(155,93,229,0.4)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                      <Line type="monotone" dataKey="Riqueza Real" stroke={cViolet} strokeWidth={3} dot={compareData.length <= 24 ? { fill: cViolet, r: 4 } : false} activeDot={{ r: 5, fill: cViolet }} />
                    </LineChart>
                  </ResponsiveContainer>
                </Card>
              </div>

              {/* Tabela de Desvios Acumulados por Sub-Conta */}
              <Card style={{ padding: 26 }}>
                <div className="sec-title" style={{ marginBottom: 16 }}>🔍 Desvio Acumulado Mês a Mês Face ao Plano</div>
                <div style={{ display: "grid", gridTemplateColumns: "120px repeat(5, 1fr)", gap: 16, marginBottom: 10, paddingBottom: 8, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                  {["Período", "S&P 500", "Fundo Maneio", "Meta Carro", "Fundo Casa", "Cashflow Livre"].map(h => (
                    <div key={h} style={{ fontSize: 10, color: cSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>{h}</div>
                  ))}
                </div>
                {compareData.map((d, i) => {
                  const diffs = [
                    d["SP500 Real"] != null ? d["SP500 Real"] - d["SP500 Plano"] : null,
                    d["FM Real"] != null ? d["FM Real"] - d["FM Plano"] : null,
                    d["Carro Real"] != null ? d["Carro Real"] - d["Carro Plano"] : null,
                    d["Casa Real"] != null ? d["Casa Real"] - d["Casa Plano"] : null,
                    d["Livre Real"] != null ? d["Livre Real"] - d["Livre Plano"] : null,
                  ];
                  return (
                    <div key={i} style={{ display: "grid", gridTemplateColumns: "120px repeat(5, 1fr)", gap: 16, padding: "10px 0", borderBottom: i === compareData.length - 1 ? "none" : "1px solid rgba(255,255,255,0.04)", alignItems: "center" }}>
                      <span className="v-num" style={{ fontSize: 11, color: cText, fontWeight: 800 }}>{d.label}</span>
                      {diffs.map((diff, j) => {
                        const color = diff === null ? "rgba(255,255,255,0.15)" : diff > 0 ? THEME.teal : diff < 0 ? THEME.rose : cText;
                        const status = diff === null ? null : diff > 0 ? "on-track" : diff < 0 ? "lagging" : "watch";
                        return (
                          <div key={j} style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                            <span className="v-num" style={{ fontSize: 13, fontWeight: 800, color }}>
                              {diff !== null ? `${diff >= 0 ? "+" : ""}${f3(diff)}` : "—"}
                            </span>
                            {status && (
                              <span style={{ fontSize: 10, fontWeight: 800, color: STATUS_COLOR[status] }}>
                                {STATUS_LABEL[status]}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </Card>

              {/* Heatmap + Métricas de Ritmo e Rigor do Plano */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 18 }}>
                {fmProjectedRunway && (
                  <Card style={{ padding: 22 }}>
                    <div className="sec-title" style={{ marginBottom: 4, fontSize: 11 }}>🏁 Ritmo Real para Fechar o FM</div>
                    <div style={{ fontSize: 10, color: cSub, marginBottom: 12 }}>Ao teu ritmo real de poupança</div>
                    {fmProjectedRunway.alreadyReached ? (
                      <div className="v-num" style={{ fontSize: 18, fontWeight: 900, color: THEME.teal }}>✓ Meta atingida</div>
                    ) : fmProjectedRunway.stalled ? (
                      <div className="v-num" style={{ fontSize: 15, fontWeight: 900, color: THEME.rose }}>Aportes estagnados</div>
                    ) : (
                      <>
                        <div className="v-num" style={{ fontSize: 20, fontWeight: 900, color: cCyan }}>~{fmProjectedRunway.monthsToTarget} meses</div>
                        <div style={{ fontSize: 10, color: cSub, marginTop: 4 }}>Média real: <span className="money-blur">{ff(fmProjectedRunway.avgMonthlyGrowth)}</span>/mês</div>
                      </>
                    )}
                  </Card>
                )}

                {planAccuracy && (
                  <Card style={{ padding: 22 }}>
                    <div className="sec-title" style={{ marginBottom: 4, fontSize: 11 }}>🎯 Taxa de Rigor face ao Plano</div>
                    <div style={{ fontSize: 10, color: cSub, marginBottom: 10 }}>Meses com ≥ 95% do previsto</div>
                    <div className="v-num" style={{ fontSize: 22, fontWeight: 900, color: planAccuracy.overallAccuracy >= 0.6 ? THEME.teal : THEME.amber, marginBottom: 8 }}>
                      {(planAccuracy.overallAccuracy * 100).toFixed(0)}%
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                      {planAccuracy.rows.map((r, i) => (
                        <div key={i} title={`${r.within5} de ${r.total} meses cumpriram ≥ 95% do valor previsto`} style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
                          <span style={{ color: cSub }}>{r.l}</span>
                          <span className="tabular-nums" style={{ color: cText, fontWeight: 700 }}>{r.within5}/{r.total}m</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                {cashflowVolatility && (
                  <Card style={{ padding: 22 }}>
                    <div className="sec-title" style={{ marginBottom: 4, fontSize: 11 }}>📉 Previsibilidade Mensal</div>
                    <div style={{ fontSize: 10, color: cSub, marginBottom: 10 }}>Estabilidade do saldo livre</div>
                    <div className="v-num" style={{ fontSize: 20, fontWeight: 900, color: cashflowVolatility.grade === "stable" ? THEME.teal : THEME.amber }}>
                      {cashflowVolatility.grade === "stable" ? "Estável" : cashflowVolatility.grade === "moderate" ? "Moderada" : "Volátil"}
                    </div>
                    <div style={{ fontSize: 10, color: cSub, marginTop: 4 }}>
                      Desvio: <span className="money-blur">{ff(cashflowVolatility.stdDev)}</span> · Média: <span className="money-blur">{ff(cashflowVolatility.avg)}</span>
                    </div>
                  </Card>
                )}
              </div>

              {categoryHeatmap && categoryHeatmap.months.length > 0 && (
                <Card style={{ padding: 26, overflowX: "auto" }}>
                  <div className="sec-title" style={{ marginBottom: 6 }}>🔥 Heatmap de Cumprimento por Categoria × Mês</div>
                  <div style={{ fontSize: 11, color: cSub, marginBottom: 16 }}>Verde = acumulado igual ou acima do planeado · Rosa = abaixo do planeado</div>
                  <div style={{ display: "grid", gridTemplateColumns: `120px repeat(${categoryHeatmap.months.length}, 70px)`, gap: 4 }}>
                    <div />
                    {categoryHeatmap.months.map((mo, i) => (
                      <div key={i} style={{ fontSize: 10, color: cSub, textAlign: "center", fontWeight: 700, textTransform: "uppercase" }}>{mo.label.split(" ")[0]}</div>
                    ))}
                    {categoryHeatmap.rows.map((row, ri) => (
                      <Fragment key={ri}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: cText, display: "flex", alignItems: "center" }}>{row.l}</div>
                        {row.cells.map((cell, ci) => {
                          const pct = cell.pct;
                          const color = pct == null ? "rgba(255,255,255,0.03)" : pct >= 0 ? `rgba(0,245,212,${Math.min(Math.abs(pct) * 3, 0.5) + 0.1})` : `rgba(244,63,94,${Math.min(Math.abs(pct) * 3, 0.5) + 0.1})`;
                          const textColor = pct == null ? cSub : pct >= 0 ? THEME.teal : THEME.rose;
                          return (
                            <div key={ci} style={{ background: color, borderRadius: 6, height: 30, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, color: textColor }}>
                              {pct != null ? `${pct >= 0 ? "+" : ""}${(pct * 100).toFixed(0)}%` : "—"}
                            </div>
                          );
                        })}
                      </Fragment>
                    ))}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 3: CALENDÁRIO DE PROJEÇÃO (417 MESES)
         ══════════════════════════════════════════════════════════════════ */}
      {mainTab === "grid" && (
        <Card style={{ padding: 26 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
            <div>
              <div className="sec-title" style={{ marginBottom: 4 }}>📅 Calendário Completo do Plano ({planRealista.monthly.length} Meses · {planStartYear}–{planRealista.final?.yr || plan.final?.yr || planStartYear + 34})</div>
              <div style={{ fontSize: 11, color: cSub }}>Alterna entre vista mensal, trimestral ou anual, ou filtra por um ano específico ({filteredMonthlyRows.length} linhas visíveis)</div>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              {[
                { id: "anual", label: "Anual" },
                { id: "trimestral", label: "Trimestral" },
                { id: "mensal", label: "Mensal" },
              ].map(mode => (
                <button
                  key={mode.id}
                  type="button"
                  className={`tab-btn cyan ${gridFilterYr === "all" && gridGranularity === mode.id ? "on" : ""}`}
                  style={{ padding: "6px 11px", fontSize: 10 }}
                  onClick={() => { setGridFilterYr("all"); setGridGranularity(mode.id); }}
                >{mode.label}</button>
              ))}
              <DarkDropdown
                value={gridFilterYr}
                onChange={v => setGridFilterYr(v)}
                T={T}
                options={[
                  { value: "all", label: "Todos os Anos" },
                  ...yearsList.map(yr => ({ value: yr, label: `Ano ${yr} (12 meses)` })),
                ]}
                buttonStyle={{ padding: "7px 12px", fontSize: 11, fontWeight: 700 }}
              />
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", fontSize: 10, color: cSub, marginBottom: 10, padding: "7px 12px", borderRadius: 8, background: T.bgElevated, border: `1px solid ${T.border}` }}>
            <span><strong style={{ color: cCyan }}>● REAL</strong> mês auditado</span>
            <span><strong style={{ color: cViolet }}>F1*…F4*</strong> fase reconfigurada pós-conclusão</span>
            <span><strong style={{ color: cCyan }}>✓</strong> meta concluída</span>
            <span><strong style={{ color: cOrange }}>↺</strong> recuo de fase</span>
            <span><strong>—</strong> balde já concluído ou sem saldo</span>
          </div>

          <div className="table-scroll" style={{ maxHeight: "65vh", overflowY: "auto" }}>
            <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse", fontSize: 11 }}>
              <thead style={{ position: "sticky", top: 0, zIndex: 2, background: T.bgCard || "#0e1218" }}>
                <tr style={{ borderBottom: `1px solid ${T.border}`, textAlign: "right", color: cSub, fontSize: 10, textTransform: "uppercase" }}>
                  <th style={{ padding: "10px 8px", textAlign: "left" }}>Mês</th>
                  <th style={{ padding: "10px 8px", textAlign: "left" }}>Data</th>
                  <th style={{ padding: "10px 8px", textAlign: "center" }}>Fase</th>
                  <th style={{ padding: "10px 8px" }}>Salário</th>
                  <th style={{ padding: "10px 8px" }}>S&P 500 Acum.</th>
                  <th style={{ padding: "10px 8px" }}>FM Acum.</th>
                  <th style={{ padding: "10px 8px" }}>Carro Acum.</th>
                  <th style={{ padding: "10px 8px" }}>Casa Acum.</th>
                  <th style={{ padding: "10px 8px" }}>Riqueza Total</th>
                </tr>
              </thead>
              <tbody>
                {filteredMonthlyRows.map((r) => {
                  const isReal = !!(realData?.[r.m] && Object.values(realData[r.m]).some(x => x != null));
                  const prevM = planRealista?.monthly?.find(x => x.m === r.m - 1);
                  const casTarget = effectiveCasaV * effectiveCasaPct;
                  const fmDonePrev = prevM && effectiveFmT > 0 && prevM.fm >= effectiveFmT;
                  const carDonePrev = prevM && effectiveCarT > 0 && prevM.car >= effectiveCarT;
                  const casDonePrev = prevM && casTarget > 0 && prevM.cas >= casTarget;
                  const spInvestedReal = isReal ? (accumRealData?.[r.m]?.sp ?? null) : null;
                  const spMarketReal = isReal ? getRealSpAtMonthEnd(r.yr, r.mo, spInvestedReal) : null;
                  const displaySp = isReal ? (spMarketReal ?? spInvestedReal ?? r.sp) : r.sp;
                  const displayFm = isReal ? (accumRealData?.[r.m]?.fm ?? r.fm) : r.fm;
                  const displayCar = isReal ? (accumRealData?.[r.m]?.car ?? r.car) : r.car;
                  const displayCas = isReal ? (accumRealData?.[r.m]?.cas ?? r.cas) : r.cas;
                  const displayRich = isReal ? (displaySp + displayFm + displayCar + displayCas) : r.rich;
                  return (
                    <tr key={r.m} style={{ borderBottom: `1px solid ${T.borderSubtle}`, textAlign: "right", background: isReal ? "rgba(0,245,212,0.04)" : "transparent" }}>
                      <td style={{ padding: "9px 8px", textAlign: "left", fontWeight: 700, color: cSub }}>#{r.m}</td>
                      <td style={{ padding: "9px 8px", textAlign: "left", fontWeight: 800, color: cText }}>
                        {mLabel(r.m, planStartYear, planStartMonth)}
                        {isReal && <span style={{ fontSize: 10, color: cCyan, marginLeft: 4 }}>● REAL</span>}
                        {Array.isArray(r.completedEvents) && r.completedEvents.map((ev, idx) => (
                          <span key={idx} style={{ fontSize: 10, color: cCyan, background: `${cCyan}1a`, border: `1px solid ${cCyan}55`, borderRadius: 4, padding: "1px 4px", marginLeft: 5, fontWeight: 800 }}>
                            ✓ {(goalLabels[ev.key]?.nome || ev.key).toUpperCase()}
                          </span>
                        ))}
                        {r.faseDrop && (
                          <span style={{ fontSize: 10, color: cOrange, background: "rgba(255,159,67,0.14)", border: "1px solid rgba(255,159,67,0.35)", borderRadius: 4, padding: "1px 4px", marginLeft: 5, fontWeight: 800 }}>
                            ↺ F{r.faseDrop.from}→F{r.faseDrop.to}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: "9px 8px", textAlign: "center", fontWeight: 800, color: cViolet }} title={(() => {
                        const rowYm = `${r.yr}-${String(r.mo).padStart(2, "0")}`;
                        const done = Object.entries(completedGoals || {}).filter(([, cg]) => cg?.ym && rowYm > cg.ym);
                        return done.length > 0
                          ? `Fase reconfigurada pós-conclusão de ${done.map(([k, cg]) => `${goalLabels[k]?.nome || k} (${cg.ym})`).join(", ")}`
                          : undefined;
                      })()}>
                        {(() => {
                          const rowYm = `${r.yr}-${String(r.mo).padStart(2, "0")}`;
                          const isPost = Object.values(completedGoals || {}).some(cg => cg?.ym && rowYm > cg.ym);
                          return `F${r.fase}${isPost ? "*" : ""}`;
                        })()}
                      </td>
                      <td className="money-blur" style={{ padding: "9px 8px", color: T.green, fontWeight: 700 }}>{isReal ? ff2(realData?.[r.m]?.sal_real ?? r.sal) : ff(r.sal)}</td>
                      <td className="money-blur" style={{ padding: "9px 8px", color: cCyan, fontWeight: 700 }} title={isReal && spMarketReal != null ? `Valor de mercado no fim do mês (investido: ${ff(spInvestedReal)})` : undefined}>{ff(displaySp)}</td>
                      {(() => {
                        const rowYm = `${r.yr}-${String(r.mo).padStart(2, "0")}`;
                        const fmDoneEarly = !!(completedGoals?.fm?.ym && rowYm >= completedGoals.fm.ym);
                        const carDoneEarly = !!(completedGoals?.car?.ym && rowYm >= completedGoals.car.ym);
                        const casDoneEarly = !!(completedGoals?.cas?.ym && rowYm >= completedGoals.cas.ym);
                        const doneBadge = <span style={{ color: T.green, fontWeight: 700, fontSize: 10 }}>✓ Concluído</span>;
                        return (
                          <>
                            <td className="money-blur" style={{ padding: "9px 8px", color: fmDonePrev ? cSub : cViolet }}>{fmDoneEarly ? doneBadge : fmDonePrev ? "—" : ff(displayFm)}</td>
                            <td className="money-blur" style={{ padding: "9px 8px", color: carDonePrev ? cSub : cOrange }}>{carDoneEarly ? doneBadge : carDonePrev ? "—" : ff(displayCar)}</td>
                            <td className="money-blur" style={{ padding: "9px 8px", color: casDonePrev ? cSub : cYellow }}>{casDoneEarly ? doneBadge : casDonePrev ? "—" : ff(displayCas)}</td>
                          </>
                        );
                      })()}
                      <td className="v-num money-blur" style={{ padding: "9px 8px", color: cText, fontWeight: 800 }}>{ff(displayRich)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <DecisionJournalCard decisionLog={decisionLog} savePlanConfig={savePlanConfig} currentParams={{ sal, sal_novo, sal_novo_inicio, sub_val, desp, fm_t, car_t, cas_t: casa_v }} T={T} />
    </PageShell>
  );
}
