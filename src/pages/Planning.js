import { useState, useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
import useModalA11y from "../hooks/useModalA11y";
import { Card, PageHeader, PageShell } from "../components/ui";
import VeltroTabs from "../components/VeltroTabs";
import { RegimeHistoryPanel, DecisionJournalCard } from "../components/PlanningPanels";
import { T as THEME, withAlpha } from "../theme";
import { ff, fmt, pp, mLabel, runPlan, idadeNoMes } from "../engine";
import PlanningEditorModal from "./planning/PlanningEditorModal";
import PlanningTrajectorySection from "./planning/PlanningTrajectorySection";
import PlanningCompletedGoalsCard from "./planning/PlanningCompletedGoalsCard";
import PlanningCompareTab from "./planning/PlanningCompareTab";
import PlanningGridTab from "./planning/PlanningGridTab";
import PlanningPhasesCard from "./planning/PlanningPhasesCard";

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
  const cText   = T?.text   || "var(--v-text)";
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
        .tab-btn { background:transparent; border:1px solid ${withAlpha(cSub, 19)}; border-radius:10px; color:${cSub}; cursor:pointer; font-family:var(--v-font-ui); font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.08em; padding:9px 16px; transition:all 0.2s; }
        .tab-btn:hover { color:${cText}; background:${withAlpha(cSub, 8)}; border-color:${withAlpha(cSub, 25)}; }
        .tab-btn.on.cyan   { background:${withAlpha(cCyan, 12)};  border-color:${cCyan}; color:${cCyan}; }
        .tab-btn.on.purple { background:${withAlpha(cViolet, 13)}; border-color:${cViolet}; color:${cViolet}; }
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
          <PlanningPhasesCard
            cSub={cSub}
            cText={cText}
            phasesTimeline={phasesTimeline}
            showSliders={showSliders}
            setShowSliders={setShowSliders}
          />

          {/* 1.3 CONSTRUTOR E EDITOR UNIVERSAL DO PLANO (MODAL COM 4 SEPARADORES) */}
          {showSliders && (
            <PlanningEditorModal
              T={T}
              activePhaseEdit={activePhaseEdit}
              cCyan={cCyan}
              cOrange={cOrange}
              cRose={cRose}
              cSub={cSub}
              cText={cText}
              cViolet={cViolet}
              cYellow={cYellow}
              ca_f3={ca_f3}
              car_f1={car_f1}
              car_f2={car_f2}
              car_sub_hi={car_sub_hi}
              car_sub_lo={car_sub_lo}
              car_t={car_t}
              casa_f1={casa_f1}
              casa_f2={casa_f2}
              casa_obj_pct={casa_obj_pct}
              casa_sub_f3={casa_sub_f3}
              casa_sub_f4={casa_sub_f4}
              casa_v={casa_v}
              crypto_m={crypto_m}
              crypto_ret={crypto_ret}
              crypto_until_m={crypto_until_m}
              cs_f3={cs_f3}
              cs_f4={cs_f4}
              desp={desp}
              editorTab={editorTab}
              effectiveCarT={effectiveCarT}
              effectiveCasaPct={effectiveCasaPct}
              effectiveCasaV={effectiveCasaV}
              effectiveFmT={effectiveFmT}
              effectiveSalGrowthAnchorYm={effectiveSalGrowthAnchorYm}
              extraGoals={extraGoals}
              f1_end_m={f1_end_m}
              f2_end_m={f2_end_m}
              f3_end_m={f3_end_m}
              fire_desp={fire_desp}
              fire_desp2={fire_desp2}
              fm_26={fm_26}
              fm_f1={fm_f1}
              fm_f2={fm_f2}
              fm_f2_thresh={fm_f2_thresh}
              fm_sub={fm_sub}
              fm_t={fm_t}
              goalLabels={goalLabels}
              grow={grow}
              grow_f1={grow_f1}
              grow_f2={grow_f2}
              grow_f3={grow_f3}
              grow_f4={grow_f4}
              numFases={numFases}
              plan={plan}
              planStartMonth={planStartMonth}
              planStartYear={planStartYear}
              sal={sal}
              salGrowthAnchorYm={salGrowthAnchorYm}
              sal_novo={sal_novo}
              sal_novo_inicio={sal_novo_inicio}
              savePlanWithLog={savePlanWithLog}
              saveStatus={saveStatus}
              setActivePhaseEdit={setActivePhaseEdit}
              setCaF3={setCaF3}
              setCarF1={setCarF1}
              setCarF2={setCarF2}
              setCarSubLo={setCarSubLo}
              setCarT={setCarT}
              setCasaF1={setCasaF1}
              setCasaF2={setCasaF2}
              setCasaObjPct={setCasaObjPct}
              setCasaSubF3={setCasaSubF3}
              setCasaSubF4={setCasaSubF4}
              setCasaV={setCasaV}
              setCryptoM={setCryptoM}
              setCryptoRet={setCryptoRet}
              setCryptoUntilM={setCryptoUntilM}
              setCsF3={setCsF3}
              setCsF4={setCsF4}
              setDesp={setDesp}
              setEditorTab={setEditorTab}
              setExtraGoals={setExtraGoals}
              setF1EndM={setF1EndM}
              setF2EndM={setF2EndM}
              setF3EndM={setF3EndM}
              setFireDesp={setFireDesp}
              setFireDesp2={setFireDesp2}
              setFm26={setFm26}
              setFmF1={setFmF1}
              setFmF2={setFmF2}
              setFmF2Thresh={setFmF2Thresh}
              setFmSub={setFmSub}
              setFmT={setFmT}
              setGoalLabels={setGoalLabels}
              setGrow={setGrow}
              setGrowF1={setGrowF1}
              setGrowF2={setGrowF2}
              setGrowF3={setGrowF3}
              setGrowF4={setGrowF4}
              setNumFases={setNumFases}
              setPlanStartMonth={setPlanStartMonth}
              setPlanStartYear={setPlanStartYear}
              setSal={setSal}
              setSalNovo={setSalNovo}
              setSalNovoInicio={setSalNovoInicio}
              setShowSliders={setShowSliders}
              setSpPct={setSpPct}
              setSpRet={setSpRet}
              setSubMes1={setSubMes1}
              setSubMes2={setSubMes2}
              setSubVal={setSubVal}
              slidersDialogProps={slidersDialogProps}
              sp_pct={sp_pct}
              sp_ret={sp_ret}
              sub_mes_1={sub_mes_1}
              sub_mes_2={sub_mes_2}
              sub_val={sub_val}
              usarAno2026={usarAno2026}
            />
          )}

          {/* 1.4 CURVA DE EVOLUÇÃO PATRIMONIAL + MARCOS DO PLANO */}
          <PlanningTrajectorySection
            T={T}
            cCyan={cCyan}
            cOrange={cOrange}
            cRose={cRose}
            cSub={cSub}
            cText={cText}
            cViolet={cViolet}
            cYellow={cYellow}
            chartData={chartData}
            chartView={chartView}
            effectiveCarT={effectiveCarT}
            effectiveFmT={effectiveFmT}
            goalLabels={goalLabels}
            numFases={numFases}
            plan={plan}
            planStartYear={planStartYear}
            setChartView={setChartView}
          />

          <PlanningCompletedGoalsCard
            T={T}
            cCyan={cCyan}
            cRose={cRose}
            cSub={cSub}
            cText={cText}
            cViolet={cViolet}
            cgDraftKey={cgDraftKey}
            cgDraftSplitByPhase={cgDraftSplitByPhase}
            cgDraftYm={cgDraftYm}
            completedGoals={completedGoals}
            concludableGoals={concludableGoals}
            goalLabels={goalLabels}
            handleRemoveCompletedGoal={handleRemoveCompletedGoal}
            handleSaveCompletedGoal={handleSaveCompletedGoal}
            hasSplitOverflow={hasSplitOverflow}
            numFases={numFases}
            setCgDraftKey={setCgDraftKey}
            setCgDraftSplitByPhase={setCgDraftSplitByPhase}
            setCgDraftYm={setCgDraftYm}
          />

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
        <PlanningCompareTab
          T={T}
          cCyan={cCyan}
          cOrange={cOrange}
          cSub={cSub}
          cText={cText}
          cViolet={cViolet}
          cYellow={cYellow}
          cashflowVolatility={cashflowVolatility}
          categoryHeatmap={categoryHeatmap}
          compareData={compareData}
          compareXAxis={compareXAxis}
          fmProjectedRunway={fmProjectedRunway}
          latestComparison={latestComparison}
          plan={plan}
          planAccuracy={planAccuracy}
        />
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 3: CALENDÁRIO DE PROJEÇÃO (417 MESES)
         ══════════════════════════════════════════════════════════════════ */}
      {mainTab === "grid" && (
        <PlanningGridTab
          T={T}
          accumRealData={accumRealData}
          cCyan={cCyan}
          cOrange={cOrange}
          cSub={cSub}
          cText={cText}
          cViolet={cViolet}
          cYellow={cYellow}
          completedGoals={completedGoals}
          effectiveCarT={effectiveCarT}
          effectiveCasaPct={effectiveCasaPct}
          effectiveCasaV={effectiveCasaV}
          effectiveFmT={effectiveFmT}
          filteredMonthlyRows={filteredMonthlyRows}
          getRealSpAtMonthEnd={getRealSpAtMonthEnd}
          goalLabels={goalLabels}
          gridFilterYr={gridFilterYr}
          gridGranularity={gridGranularity}
          plan={plan}
          planRealista={planRealista}
          planStartMonth={planStartMonth}
          planStartYear={planStartYear}
          realData={realData}
          setGridFilterYr={setGridFilterYr}
          setGridGranularity={setGridGranularity}
          yearsList={yearsList}
        />
      )}

      <DecisionJournalCard decisionLog={decisionLog} savePlanConfig={savePlanConfig} currentParams={{ sal, sal_novo, sal_novo_inicio, sub_val, desp, fm_t, car_t, cas_t: casa_v }} T={T} />
    </PageShell>
  );
}
