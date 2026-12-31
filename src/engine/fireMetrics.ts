// Métricas FIRE, Monte Carlo, Eficiência & Alertas — Veltro Pro
import type { BucketKey, CashflowVolatilityResult, CategoryHeatmapResult, CoastFireDateInfo, CoastFireResult, CrossoverResult, DespesaCategoryAnalysis, DespesaFireCostItem, DespesasAnalysisResult, FatorAporteOptions, FireMetricsResult, FireSensitivityRow, FireVelocityPoint, FireVelocityResult, FmProjectedRunwayResult, LifestyleCreepComparison, LifestyleCreepSegment, MonteCarloOptions, MonteCarloPercentile, MonteCarloResult, MonteCarloSensibilidadeRow, ParamHistoryEntry, PlanAccuracyResult, PlanAlert, PlanConfig, PlanMonthlyRow, PlanResult, RealDataMap, RealMonthRecord, RecuperarAtrasoResult, ResilienceResult, SavingsEfficiencyResult, ScoreBreakdownItem, ScoreResult, TargetProjectionResult } from "./engineTypes";
import { ff, pp, mLabel, idadeNoMes, MO } from "./formatters";
import { runPlan } from "./planEngine";

export function calcScore(
  realData: RealDataMap,
  plan: PlanResult,
  sal: number,
  desp: number,
): ScoreResult | null {
  const entries = Object.entries(realData).filter(([, v]) => v && Object.values(v).some((x) => x != null));
  if (!entries.length) return null;

  const nM = entries.length;
  const lastM = Math.max(...entries.map(([k]) => Number(k)));
  const last = realData[lastM];
  const planRow = plan.monthly[lastM - 1];

  let score = 0;
  let max = 0;
  const bd: ScoreBreakdownItem[] = [];

  // 1. S&P500 vs Plano (25 pts)
  const sp_ratio = last.sp != null && planRow && planRow.sp > 0 ? last.sp / planRow.sp : null;
  if (sp_ratio != null) {
    const pts = Math.min(Math.round(sp_ratio * 25), 25);
    score += pts;
    max += 25;
    bd.push({
      label: "S&P500 vs Plano",
      pts,
      max: 25,
      pct: sp_ratio,
      status: sp_ratio >= 1 ? "on-track" : sp_ratio >= 0.9 ? "watch" : "lagging",
    });
  }

  // 2. FM Runway (20 pts)
  if (last.fm != null) {
    const runway = last.fm / desp;
    const pts = Math.min(Math.round((runway / 6) * 20), 20);
    score += pts;
    max += 20;
    bd.push({
      label: `FM Runway (${runway.toFixed(1)}× despesas)`,
      pts,
      max: 20,
      pct: runway / 6,
      status: runway >= 6 ? "on-track" : runway >= 3 ? "watch" : "lagging",
    });
  }

  // 3. Cashflow livre (20 pts)
  if (last.livre != null) {
    const livre_pct = last.livre / sal;
    const pts = last.livre >= 0 ? Math.min(Math.round(livre_pct * 40), 20) : 0;
    score += pts;
    max += 20;
    bd.push({
      label: `Cashflow livre (${pp(Math.max(0, livre_pct))} sal.)`,
      pts,
      max: 20,
      pct: Math.max(0, livre_pct) * 2,
      status: livre_pct >= 0.2 ? "on-track" : livre_pct >= 0 ? "watch" : "lagging",
    });
  }

  // 4. Poupança casa (15 pts)
  if (last.cas != null && plan.cs_obj > 0) {
    const pct = last.cas / plan.cs_obj;
    const pts = Math.min(Math.round(pct * 15), 15);
    score += pts;
    max += 15;
    bd.push({
      label: "Poupança Casa",
      pts,
      max: 15,
      pct,
      status: pct >= 1 ? "on-track" : pct >= 0.5 ? "watch" : "lagging",
    });
  }

  // 5. Streak de consistência (20 pts) — 6 meses consecutivos = máximo
  const allKeys = entries.map(([k]) => Number(k)).sort((a, b) => a - b);
  let streak = 1;
  let maxStreak = 1;
  for (let i = 1; i < allKeys.length; i++) {
    if (allKeys[i] - allKeys[i - 1] === 1) {
      streak++;
      maxStreak = Math.max(maxStreak, streak);
    } else {
      streak = 1;
    }
  }
  const consistPct = Math.min(maxStreak / 6, 1);
  const pts2 = Math.round(consistPct * 20);
  score += pts2;
  max += 20;
  bd.push({
    label: `Consistência (streak: ${maxStreak} meses)`,
    pts: pts2,
    max: 20,
    pct: consistPct,
    status: maxStreak >= 6 ? "on-track" : maxStreak >= 3 ? "watch" : "lagging",
  });

  const finalScore = max > 0 ? Math.round((score / max) * 100) : 0;
  const fireGrade =
    finalScore >= 90
      ? { label: "FIRE Elite", color: "var(--v-cyan)" }
      : finalScore >= 75
        ? { label: "On Track", color: "var(--v-teal)" }
        : finalScore >= 55
          ? { label: "Watch", color: "var(--v-amber)" }
          : finalScore >= 35
            ? { label: "At Risk", color: "var(--v-orange)" }
            : { label: "Off Track", color: "var(--v-rose)" };

  return { score: finalScore, bd, fireGrade, nMonths: nM, streak: maxStreak };
}

// ── FIRE Metrics ──────────────────────────────────────────────────────────────

export function calcFIREMetrics(
  realData: RealDataMap,
  plan: PlanResult,
  _sal?: number,
  _desp?: number,
): FireMetricsResult | null {
  const entries = Object.entries(realData).filter(([, v]) => v && Object.values(v).some((x) => x != null));
  if (!entries.length) return null;

  const sortedKeys = entries.map(([k]) => Number(k)).sort((a, b) => a - b);
  const nM = sortedKeys.length;
  const lastM = sortedKeys[nM - 1];
  const last = realData[lastM];
  const planRow = plan.monthly[lastM - 1];

  const savingsRates = entries
    .map(([, v]) => {
      if (v.sal_real == null) return null;
      const sumRubricas =
        (v.d_alimentacao || 0) +
        (v.d_transporte || 0) +
        (v.d_renda || 0) +
        (v.d_saude || 0) +
        (v.d_lazer || 0) +
        (v.d_outros || 0);
      const despTotal = sumRubricas > 0 ? sumRubricas : Number(v.desp_real) || 0;
      const poupado = v.sal_real - despTotal;
      return v.sal_real > 0 ? poupado / v.sal_real : null;
    })
    .filter((x): x is number => x != null);
  const avgSavingsRate = savingsRates.length
    ? savingsRates.reduce((a, b) => a + b, 0) / savingsRates.length
    : null;

  const richReal = (last.sp ?? 0) + (last.fm ?? 0) + (last.car ?? 0) + (last.cas ?? 0);
  const richPlan = planRow ? planRow.rich : null;
  const richDelta = richPlan != null ? richReal - richPlan : null;
  const richDeltaPct = richPlan != null && richPlan > 0 && richDelta != null ? richDelta / richPlan : null;

  const fireProgress = last.sp != null ? last.sp / plan.fire_n1 : null;
  const fireProgressCasa = last.sp != null ? last.sp / plan.fire_n2 : null;
  const mesesAteFirePlano = plan.ms?.fnc?.m != null ? plan.ms.fnc.m - lastM : null;

  return {
    nMonths: nM,
    avgSavingsRate,
    fireProgress,
    fireProgressCasa,
    mesesAteFirePlano,
    richReal,
    richDelta,
    richDeltaPct,
    lastM,
    annualizedWarning: nM < 12 ? `Histórico de ${nM} mês${nM > 1 ? "es" : ""} — retornos anualizados não aplicáveis` : null,
  };
}

// ── FIRE VELOCITY & ACCELERATION ─────────────────────────────────────────────

export function calcFIREVelocity(
  accumRealData: RealDataMap,
  plan: PlanResult,
): FireVelocityResult | null {
  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  if (keys.length < 2) return null;

  const richOf = (k: number): number | null => {
    const r = accumRealData[k];
    if (!r) return null;
    return (r.sp ?? 0) + (r.fm ?? 0) + (r.car ?? 0) + (r.cas ?? 0);
  };

  const velocities: FireVelocityPoint[] = [];
  for (let i = 1; i < keys.length; i++) {
    const prev = richOf(keys[i - 1]);
    const curr = richOf(keys[i]);
    if (prev == null || curr == null) continue;
    const delta = curr - prev;
    const vel = plan.fire_n1 > 0 ? (delta / plan.fire_n1) * 100 : 0;
    velocities.push({ m: keys[i], label: mLabel(keys[i]), velocity: vel, richDelta: delta });
  }

  if (!velocities.length) return null;

  const last = velocities[velocities.length - 1];
  const prevLast = velocities.length >= 2 ? velocities[velocities.length - 2] : null;
  const acceleration = prevLast ? last.velocity - prevLast.velocity : null;

  const lastRich = richOf(keys[keys.length - 1]) ?? 0;
  const remaining = plan.fire_n1 - lastRich;
  const avgVelEur = velocities.reduce((s, v) => s + v.richDelta, 0) / velocities.length;
  const mesesEstimados = avgVelEur > 0 ? Math.round(remaining / avgVelEur) : null;

  return {
    velocities,
    currentVelocity: last.velocity,
    acceleration,
    mesesEstimados,
    trend:
      acceleration == null
        ? "neutral"
        : acceleration > 0
          ? "accelerating"
          : acceleration < 0
            ? "decelerating"
            : "stable",
  };
}

// ── CROSSOVER POINT ───────────────────────────────────────────────────────────

export function calcCrossover(
  plan: PlanResult,
  accumRealData: RealDataMap,
  desp: number,
): CrossoverResult {
  const passiveIncome = (rich: number): number => (rich * 0.04) / 12;

  const crossoverRow = plan.monthly.find((r) => passiveIncome(r.rich) >= desp);

  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  const realPoints = keys.map((k) => {
    const r = accumRealData[k];
    const rich = (r?.sp ?? 0) + (r?.fm ?? 0) + (r?.car ?? 0) + (r?.cas ?? 0);
    return { m: k, label: mLabel(k), rich, passive: passiveIncome(rich), desp };
  });

  const lastReal = realPoints[realPoints.length - 1];
  const crossoverPct = lastReal ? (lastReal.passive / desp) * 100 : 0;

  return {
    crossoverRow,
    crossoverDate: crossoverRow ? `${MO[crossoverRow.mo - 1]} ${crossoverRow.yr}` : "—",
    crossoverAge: crossoverRow ? idadeNoMes(crossoverRow.m) : null,
    crossoverPct: Math.min(crossoverPct, 100),
    currentPassive: lastReal?.passive ?? 0,
    desp,
    realPoints,
    planSeries: plan.monthly
      .filter((_, i) => i % 12 === 11)
      .map((r) => ({
        label: `${r.yr}`,
        passive: passiveIncome(r.rich),
        desp,
        rich: r.rich,
      })),
  };
}

// ── RESILIENCE INDEX ──────────────────────────────────────────────────────────

export function calcResilience(
  accumRealData: RealDataMap,
  plan: PlanResult,
  _fm_t: number,
  _car_t: number,
  desp: number,
  _sal?: number,
): ResilienceResult | null {
  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;
  const last = accumRealData[keys[keys.length - 1]];
  if (!last) return null;

  const fm = last.fm ?? 0;
  const sp = last.sp ?? 0;
  const rich = fm + sp + (last.car ?? 0) + (last.cas ?? 0);

  const employmentShock = desp > 0 ? fm / desp : 0;

  const spAfterCrash = sp * 0.60;
  const planFire = plan.ms?.fnc?.m ?? null;
  const recoveryRow = plan.monthly.find((r) => r.sp >= spAfterCrash);
  const marketShockMonths =
    recoveryRow && planFire ? Math.max(0, recoveryRow.m - keys[keys.length - 1]) : null;

  const newDesp = desp * 1.30;
  const fmRunwayStressed = newDesp > 0 ? fm / newDesp : 0;

  let score = 0;
  score += Math.min((employmentShock / 6) * 33, 33);
  if (marketShockMonths != null) score += Math.max(0, 33 - (marketShockMonths / 24) * 33);
  else score += 16;
  score += Math.min((fmRunwayStressed / 3) * 34, 34);

  const finalScore = Math.round(score);
  const grade =
    finalScore >= 80
      ? { label: "Antifrágil", color: "var(--v-teal)" }
      : finalScore >= 60
        ? { label: "Resiliente", color: "var(--v-blue)" }
        : finalScore >= 40
          ? { label: "Vulnerável", color: "var(--v-amber)" }
          : { label: "Frágil", color: "var(--v-rose)" };

  return {
    score: finalScore,
    grade,
    employmentShock: +employmentShock.toFixed(1),
    marketShockMonths,
    expenseShockRunway: +fmRunwayStressed.toFixed(1),
    fm,
    rich,
  };
}

// ── CUSTO FIRE DAS DESPESAS ───────────────────────────────────────────────────

export function calcDespesasFIRECost(
  realData: RealDataMap,
  plan: PlanResult,
  _desp?: number,
): DespesaFireCostItem[] | null {
  const keys = Object.keys(realData).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;

  const DESP_CATS = [
    { k: "d_renda", l: "Renda / Prestação" },
    { k: "d_alimentacao", l: "Alimentação" },
    { k: "d_transporte", l: "Transporte" },
    { k: "d_saude", l: "Saúde / Seguros" },
    { k: "d_lazer", l: "Lazer" },
    { k: "d_outros", l: "Outros" },
  ];

  const avgs: Record<string, number> = {};
  DESP_CATS.forEach((cat) => {
    const vals = keys
      .map((k) => Number(realData[k]?.[cat.k]))
      .filter((x) => Number.isFinite(x) && x > 0);
    avgs[cat.k] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  });

  const fireCostPerEuro = 12 * 25;

  return DESP_CATS.map((cat) => {
    const avg = avgs[cat.k];
    const fireCost = avg * fireCostPerEuro;
    const firePct = plan.fire_n1 > 0 ? (fireCost / plan.fire_n1) * 100 : 0;
    const fireDays = plan.fire_n1 > 0 && avg > 0 ? avg / (plan.fire_n1 / (12 * 25)) / 30 : 0;
    return { ...cat, avg, fireCost, firePct, fireDays: +fireDays.toFixed(1) };
  }).filter((c) => c.avg > 0);
}

// ── SAVINGS RATE EFFICIENCY ───────────────────────────────────────────────────

export function calcSavingsEfficiency(
  realData: RealDataMap,
  plan: PlanResult,
  sal: number,
  _desp?: number,
): SavingsEfficiencyResult | null {
  const keys = Object.keys(realData).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;

  const rates = keys
    .map((k) => {
      const v = realData[k];
      if (!v?.sal_real) return null;
      const despTotal =
        (v.d_alimentacao || 0) +
        (v.d_transporte || 0) +
        (v.d_renda || 0) +
        (v.d_saude || 0) +
        (v.d_lazer || 0) +
        (v.d_outros || 0);
      return v.sal_real > 0 ? (v.sal_real - despTotal) / v.sal_real : null;
    })
    .filter((x): x is number => x != null);

  const realRate = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;
  const planRates = plan.monthly.slice(0, 12).map((r) => r.save_rate);
  const neededRate = planRates.reduce((a, b) => a + b, 0) / planRates.length;

  if (realRate == null) return null;

  const efficiency = neededRate > 0 ? realRate / neededRate : null;
  const margin = sal * (realRate - neededRate);
  const fireImpact =
    efficiency != null && plan.ms?.fnc?.m ? Math.round((1 - efficiency) * plan.ms.fnc.m * 0.1) : null;

  return {
    realRate,
    neededRate,
    efficiency,
    margin,
    fireImpact,
    status:
      efficiency == null
        ? "unknown"
        : efficiency >= 1.1
          ? "excellent"
          : efficiency >= 0.9
            ? "on-track"
            : efficiency >= 0.7
              ? "watch"
              : "critical",
  };
}

// ── ANÁLISE DE DESPESAS ──────────────────────────────────────────────────────

export function calcDespesasAnalysis(realData: RealDataMap): DespesasAnalysisResult | null {
  const keys = Object.keys(realData).map(Number).sort((a, b) => a - b);
  if (keys.length < 1) return null;

  const CATS = [
    { k: "d_renda", l: "Renda", color: "var(--v-violet)" },
    { k: "d_alimentacao", l: "Alimentação", color: "var(--v-cyan)" },
    { k: "d_transporte", l: "Transporte", color: "var(--v-amber-strong)" },
    { k: "d_saude", l: "Saúde", color: "var(--v-emerald)" },
    { k: "d_lazer", l: "Lazer", color: "var(--v-rose)" },
    { k: "d_outros", l: "Outros", color: "var(--v-purple)" },
  ];

  const analysis: DespesaCategoryAnalysis[] = CATS.map((cat) => {
    const vals = keys.map((k) => Number(realData[k]?.[cat.k]) || 0);
    const nonZero = vals.filter((v) => v > 0);
    const avg = nonZero.length ? nonZero.reduce((a, b) => a + b, 0) / nonZero.length : 0;
    const last = vals[vals.length - 1];
    const max = Math.max(...vals);
    const min = nonZero.length ? Math.min(...nonZero) : 0;

    const variance =
      nonZero.length > 1 ? nonZero.reduce((s, v) => s + Math.pow(v - avg, 2), 0) / nonZero.length : 0;
    const std = Math.sqrt(variance);

    const isAnomaly = std > 0 && last > avg + 1.5 * std;
    const anomalyFactor = avg > 0 ? last / avg : 1;

    return {
      ...cat,
      vals,
      avg,
      last,
      max,
      min,
      std,
      isAnomaly,
      anomalyFactor,
      trend: vals.length >= 2 ? vals[vals.length - 1] - vals[vals.length - 2] : 0,
    };
  }).filter((c) => c.avg > 0 || c.last > 0);

  const totalByMonth = keys.map((k) => ({
    label: mLabel(k),
    total: CATS.reduce((s, c) => s + (Number(realData[k]?.[c.k]) || 0), 0),
  }));

  return { categories: analysis, totalByMonth, keys };
}

export {
  calcMonteCarloFIRE,
  calcCoastFire,
  calcRecuperarAtraso,
  calcFatorAporteParaProbabilidade,
  calcMonteCarloSensibilidade,
} from "./monteCarlo";

// ── LIFESTYLE CREEP TRACKER ───────────────────────────────────────────────────

export function calcLifestyleCreep(
  realData: RealDataMap,
  paramHistory: ParamHistoryEntry[] | null | undefined,
): { segments: LifestyleCreepSegment[]; comparisons: LifestyleCreepComparison[] } | null {
  const keys = Object.keys(realData).map(Number).sort((a, b) => a - b);
  if (keys.length < 2 || !paramHistory || paramHistory.length < 2) return null;

  const sortedRegimes = [...paramHistory].sort((a, b) => (a.planMonthFrom || 1) - (b.planMonthFrom || 1));

  const segments = sortedRegimes
    .map((regime, i) => {
      const from = regime.planMonthFrom || 1;
      const to = sortedRegimes[i + 1]?.planMonthFrom ? (sortedRegimes[i + 1].planMonthFrom as number) - 1 : Infinity;
      const monthsInSegment = keys.filter((k) => k >= from && k <= to);
      if (!monthsInSegment.length) return null;

      const sals = monthsInSegment
        .map((k) => realData[k]?.sal_real)
        .filter((x): x is number => x != null);
      const desps = monthsInSegment
        .map((k) => {
          const v = realData[k];
          const total =
            (v.d_alimentacao || 0) +
            (v.d_transporte || 0) +
            (v.d_renda || 0) +
            (v.d_saude || 0) +
            (v.d_lazer || 0) +
            (v.d_outros || 0);
          return total > 0 ? total : null;
        })
        .filter((x): x is number => x != null);

      const avgSal = sals.length ? sals.reduce((a, b) => a + b, 0) / sals.length : null;
      const avgDesp = desps.length ? desps.reduce((a, b) => a + b, 0) / desps.length : null;
      if (avgSal == null || avgDesp == null) return null;

      return {
        label: regime.label || `Regime desde ${mLabel(from)}`,
        fromMonth: from,
        avgSal,
        avgDesp,
        nMonths: monthsInSegment.length,
      };
    })
    .filter((s): s is LifestyleCreepSegment => s !== null);

  if (segments.length < 2) return null;

  const comparisons: LifestyleCreepComparison[] = [];
  for (let i = 1; i < segments.length; i++) {
    const prev = segments[i - 1];
    const curr = segments[i];
    const salChangePct = prev.avgSal > 0 ? (curr.avgSal - prev.avgSal) / prev.avgSal : 0;
    const despChangePct = prev.avgDesp > 0 ? (curr.avgDesp - prev.avgDesp) / prev.avgDesp : 0;
    const creepRatio = salChangePct !== 0 ? despChangePct / salChangePct : null;
    comparisons.push({
      from: prev.label,
      to: curr.label,
      salChangePct,
      despChangePct,
      creepRatio,
      isCreeping: creepRatio != null && creepRatio > 0.5,
    });
  }

  return { segments, comparisons };
}

// ── HEATMAP CATEGORIA × MÊS ───────────────────────────────────────────────────


export function calcCategoryHeatmap(
  accumRealData: RealDataMap,
  plan: PlanResult,
): CategoryHeatmapResult | null {
  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;

  const CATS: Array<{ k: BucketKey; l: string }> = [
    { k: "sp", l: "S&P500" },
    { k: "fm", l: "FM" },
    { k: "car", l: "Carro" },
    { k: "cas", l: "Casa" },
  ];

  const rows = CATS.map((cat) => {
    const cells = keys.map((m) => {
      const real = accumRealData[m]?.[cat.k];
      const planned = plan.monthly[m - 1]?.[cat.k];
      if (real == null || planned == null || planned === 0) return { m, label: mLabel(m), pct: null };
      const pct = (real - planned) / planned;
      return { m, label: mLabel(m), pct };
    });
    return { ...cat, cells };
  });

  return { rows, months: keys.map((m) => ({ m, label: mLabel(m) })) };
}

// ── SENSIBILIDADE DO FIRE DATE ────────────────────────────────────────────────

export function calcFIRESensitivity(
  baseCfg: PlanConfig,
): { results: FireSensitivityRow[]; avgMonthsPerPp: number | null } {
  const steps = [-2, -1, 0, 1, 2];
  const results = steps.map((deltaPp) => {
    const cfg: PlanConfig = { ...baseCfg, sp_pct: Math.max(0.01, baseCfg.sp_pct + deltaPp / 100) };
    const plan = runPlan(cfg);
    return {
      deltaPp,
      sp_pct: cfg.sp_pct,
      fireM: plan.ms?.fnc?.m ?? null,
      fireDate: plan.ms?.fnc?.date ?? "—",
    };
  });

  const baseline = results.find((r) => r.deltaPp === 0);
  const withDeltas: FireSensitivityRow[] = results.map((r) => ({
    ...r,
    monthsDiff: baseline?.fireM != null && r.fireM != null ? r.fireM - baseline.fireM : null,
  }));

  const minus2 = withDeltas.find((r) => r.deltaPp === -2);
  const plus2 = withDeltas.find((r) => r.deltaPp === 2);
  const avgMonthsPerPp =
    minus2?.monthsDiff != null && plus2?.monthsDiff != null
      ? (minus2.monthsDiff - plus2.monthsDiff) / 4
      : null;

  return { results: withDeltas, avgMonthsPerPp };
}

// ── RUNWAY PROJETADO DO FM ───────────────────────────────────────────────────

export function calcFMProjectedRunway(
  accumRealData: RealDataMap,
  fm_t: number,
): FmProjectedRunwayResult | null {
  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  if (keys.length < 2) return null;

  const last = accumRealData[keys[keys.length - 1]];
  const first = accumRealData[keys[0]];
  if (last?.fm == null || first?.fm == null) return null;

  const monthsElapsed = keys[keys.length - 1] - keys[0];
  if (monthsElapsed <= 0) return null;

  const avgMonthlyGrowth = (last.fm - first.fm) / monthsElapsed;
  const remaining = fm_t - last.fm;

  if (remaining <= 0) return { alreadyReached: true, monthsToTarget: 0, avgMonthlyGrowth };
  if (avgMonthlyGrowth <= 0) return { alreadyReached: false, monthsToTarget: null, avgMonthlyGrowth, stalled: true };

  const monthsToTarget = Math.ceil(remaining / avgMonthlyGrowth);
  return { alreadyReached: false, monthsToTarget, avgMonthlyGrowth, stalled: false };
}

// ── PREVISÃO "QUANDO TEREI X€" ────────────────────────────────────────────────

export function calcTargetProjection(
  accumRealData: RealDataMap,
  targetValue: number,
): TargetProjectionResult | null {
  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  if (keys.length < 2) return null;

  const nwAt = (k: number): number | null => {
    const d = accumRealData[k];
    if (!d) return null;
    const fm = d.fm ?? 0;
    const sp = d.sp ?? 0;
    const car = d.car ?? 0;
    const cas = d.cas ?? 0;
    return fm + sp + car + cas;
  };

  const firstKey = keys[0];
  const lastKey = keys[keys.length - 1];
  const first = nwAt(firstKey);
  const last = nwAt(lastKey);
  if (first == null || last == null) return null;

  const monthsElapsed = lastKey - firstKey;
  if (monthsElapsed <= 0) return null;

  const avgMonthlyGrowth = (last - first) / monthsElapsed;
  const remaining = targetValue - last;

  if (remaining <= 0) {
    return { alreadyReached: true, monthsToTarget: 0, avgMonthlyGrowth, currentValue: last, targetMonth: lastKey };
  }
  if (avgMonthlyGrowth <= 0) {
    return { alreadyReached: false, monthsToTarget: null, avgMonthlyGrowth, stalled: true, currentValue: last };
  }

  const monthsToTarget = Math.ceil(remaining / avgMonthlyGrowth);
  return {
    alreadyReached: false,
    monthsToTarget,
    avgMonthlyGrowth,
    stalled: false,
    currentValue: last,
    targetMonth: lastKey + monthsToTarget,
  };
}

// ── TAXA DE ACERTO DO PLANO ───────────────────────────────────────────────────

export function calcPlanAccuracy(
  accumRealData: RealDataMap,
  plan: PlanResult,
): PlanAccuracyResult | null {
  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;

  const CATS: Array<{ k: BucketKey; l: string }> = [
    { k: "sp", l: "S&P500" },
    { k: "fm", l: "FM" },
    { k: "car", l: "Carro" },
    { k: "cas", l: "Casa" },
  ];

  const rows = CATS.map((cat) => {
    let within5 = 0;
    let total = 0;
    keys.forEach((m) => {
      const realCum = accumRealData[m]?.[cat.k];
      const planCum = plan.monthly[m - 1]?.[cat.k];
      if (realCum == null || planCum == null) return;
      const prevReal = m > 1 ? (accumRealData[m - 1]?.[cat.k] ?? 0) : 0;
      const prevPlan = m > 1 ? (plan.monthly[m - 2]?.[cat.k] ?? 0) : 0;
      const realMes = realCum - prevReal;
      const planMes = planCum - prevPlan;
      if (planMes <= 0) return;
      total++;
      if (realMes >= planMes * 0.95) within5++;
    });
    return { ...cat, within5, total, accuracyPct: total > 0 ? within5 / total : null };
  }).filter((r) => r.total > 0);

  if (!rows.length) return null;

  const overallAccuracy = rows.reduce((s, r) => s + (r.accuracyPct || 0), 0) / rows.length;
  return { rows, overallAccuracy };
}

// ── VOLATILIDADE DO CASHFLOW LIVRE ────────────────────────────────────────────

export function calcCashflowVolatility(realData: RealDataMap): CashflowVolatilityResult | null {
  const keys = Object.keys(realData).map(Number).sort((a, b) => a - b);
  const livres = keys.map((k) => realData[k]?.livre).filter((x): x is number => x != null);
  if (livres.length < 2) return null;

  const avg = livres.reduce((a, b) => a + b, 0) / livres.length;
  const variance = livres.reduce((s, v) => s + Math.pow(v - avg, 2), 0) / livres.length;
  const stdDev = Math.sqrt(variance);
  const coefficientOfVariation = avg !== 0 ? Math.abs(stdDev / avg) : null;

  const grade =
    coefficientOfVariation == null
      ? "unknown"
      : coefficientOfVariation < 0.2
        ? "stable"
        : coefficientOfVariation < 0.5
          ? "moderate"
          : "volatile";

  return { avg, stdDev, coefficientOfVariation, grade, nMonths: livres.length };
}

// ── ALERTS ───────────────────────────────────────────────────────────────────

export function getAlerts(
  realData: RealDataMap,
  plan: PlanResult,
  fm_t: number,
  car_t: number,
  desp: number,
): PlanAlert[] {
  const alerts: PlanAlert[] = [];
  const keys = Object.keys(realData).map(Number).sort((a, b) => a - b);
  if (!keys.length) return alerts;
  const lastM = keys[keys.length - 1];
  const rv = realData[lastM];
  const pr = plan.monthly[lastM - 1];
  if (!rv || !pr) return alerts;
  if (rv.sp != null && rv.sp < pr.sp * 0.95)
    alerts.push({ type: "warn", icon: "📉", msg: `S&P500 abaixo do plano em ${ff(pr.sp - rv.sp)}` });
  if (rv.fm != null && rv.fm < desp * 3)
    alerts.push({ type: "danger", icon: "⚠️", msg: `FM cobre só ${(rv.fm / desp).toFixed(1)}× despesas — mínimo 3×` });
  if (rv.fm != null && rv.fm >= fm_t)
    alerts.push({ type: "success", icon: "✅", msg: "Fundo de Maneio completo!" });
  if (rv.car != null && rv.car >= car_t)
    alerts.push({ type: "success", icon: "🚗", msg: "Poupança carro atingida!" });
  if (rv.livre != null && rv.livre < 0)
    alerts.push({ type: "danger", icon: "🔴", msg: `Cashflow negativo em ${ff(rv.livre)}` });
  if (rv.sp != null && rv.sp >= plan.fire_n2)
    alerts.push({ type: "fire", icon: "🔥", msg: "FIRE com casa atingido!" });
  return alerts;
}
