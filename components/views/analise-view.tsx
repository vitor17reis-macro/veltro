"use client";
import { useState, useMemo, useCallback, type CSSProperties } from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useFinance } from "@/components/providers/finance-provider";
import { useCurrency } from "@/contexts/currency-context";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, Line, AreaChart, Area, ReferenceLine, ComposedChart } from "recharts";
import { SafeResponsiveContainer } from "@/components/ui/safe-chart";
import { pt } from "date-fns/locale";
import { format, parseISO, subMonths, addMonths, startOfMonth, endOfMonth, isWithinInterval, getDay, getDaysInMonth } from "date-fns";
import { TrendingUp, TrendingDown, AlertTriangle, Brain, Activity, Flame, Calendar, Layers, ShieldAlert, Zap, CheckCircle2, AlertCircle, XCircle, FlaskConical, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import type { Transaction } from "@/lib/types";
import { computeAmortizationSlices, buildAmortizedMonthlyMap, applyStressTest, computeEmergencyFund, computeSustainability, toMonthKey, MonthlyBucket, AmortizedTransaction } from "@/lib/amortization";
import { detectIncomeArrivalPattern, detectPendingRecurringExpenses, estimateCurrentMonthCompletion, weightedRecentAverage, trimOutliers } from "@/lib/analytics";
import dynamic from "next/dynamic";

const panelLoading = (
  <div className="min-h-[400px] rounded-3xl bg-secondary/60 animate-pulse" />
);

const GoalsDebtsPanel = dynamic(
  () => import("@/components/views/analise/goals-debts-panel").then(m => m.GoalsDebtsPanel),
  { loading: () => panelLoading }
);
const ProjectionsPanel = dynamic(
  () => import("@/components/views/analise/projections-panel").then(m => m.ProjectionsPanel),
  { loading: () => panelLoading }
);
const PatternsPanel = dynamic(
  () => import("@/components/views/analise/patterns-panel").then(m => m.PatternsPanel),
  { loading: () => panelLoading }
);
const AnualTab = dynamic(
  () => import("@/components/views/analise/anual-tab").then(m => m.AnualTab),
  { loading: () => panelLoading }
);
import { getDaysInMonth as gdim } from "date-fns";
import { ChartTooltip } from "@/components/ui/chart-tooltip"
import { emergencyCoveredBalance } from "@/lib/emergency-fund"
import { SensitiveValue } from "@/components/ui/sensitive-value"
const toMK = toMonthKey;
function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }

type SustStatus = "green" | "yellow" | "red";

const WEEK_DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];



// Tooltip customizado extraído para components/ui/chart-tooltip.tsx

// ── Tooltip do donut "Onde Gastas" ──────────────────────────
interface DonutTooltipPayloadItem {
  value?: number
  payload?: { name?: string; color?: string; pct?: number }
}

function DonutTooltip({
  active,
  payload,
  formatCurrency,
}: {
  active?: boolean
  payload?: DonutTooltipPayloadItem[]
  formatCurrency: (v: number) => string
}) {
  if (!active || !payload?.length) return null
  const p = payload[0]
  const item = p?.payload
  if (!item) return null
  return (
    <div className="rounded-xl border border-border/50 bg-card/98 backdrop-blur-sm p-3 shadow-2xl text-xs min-w-32">
      <div className="flex items-center gap-2 mb-1">
        <span className="h-2 w-2 rounded-full flex-shrink-0" style={{ background: item.color }} />
        <span className="font-bold text-foreground">{item.name}</span>
      </div>
      <p className="font-mono font-semibold" style={{ color: item.color }}>
        {formatCurrency(Number(p.value ?? 0))} · {(item.pct ?? 0).toFixed(0)}%
      </p>
    </div>
  )
}

// ── Seletor de mês ───────────────────────────────────────────
function MonthSelector({
  offset, setOffset, isFuture
}: { offset: number; setOffset: (n: number) => void; isFuture: boolean }) {
  const d = addMonths(new Date(), offset)
  return (
    <div className="flex items-center gap-2">
      <button onClick={() => setOffset(offset - 1)}
        className="h-7 w-7 rounded-lg glass-panel hover:bg-secondary flex items-center justify-center transition-colors">
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <div className={cn(
        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold text-sm min-w-32 justify-center",
        isFuture
          ? "border-violet-500/30 bg-violet-500/8 text-violet-700"
          : offset === 0
          ? "border-primary/30 bg-primary/8 text-primary"
          : "glass-panel text-foreground"
      )}>
        {isFuture && <Layers className="h-3 w-3 text-violet-500" />}
        {format(d, "MMMM yyyy", { locale: pt })}
      </div>
      <button onClick={() => setOffset(offset + 1)}
        className="h-7 w-7 rounded-lg glass-panel hover:bg-secondary flex items-center justify-center transition-colors">
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
      {offset !== 0 && (
        <button onClick={() => setOffset(0)}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-lg border border-border/30">
          Hoje
        </button>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────────────
export function AnaliseView() {
  const { transactions, categories, accounts, goals, debts, isAmortizedMode, setIsAmortizedMode } = useFinance()
  const { formatCurrency } = useCurrency()

  const [group, setGroup]       = useState<"agora" | "habitos" | "metas" | "projecoes" | "anual">("agora")
  const [monthOffset, setMonthOffset] = useState(0)   // 0 = mês actual
  const [stressTest, setStressTest]   = useState(false)
  // Para o tooltip do painel Herança
  const [hoveredHeritage, setHoveredHeritage] = useState<string | null>(null)
  const [insightIdx, setInsightIdx] = useState(0)

  const isFutureMonth = monthOffset > 0

  const selectedDate  = useMemo(() => addMonths(new Date(), monthOffset), [monthOffset])
  const selectedStart = useMemo(() => startOfMonth(selectedDate), [selectedDate])
  const selectedEnd   = useMemo(() => endOfMonth(selectedDate),   [selectedDate])
  const selectedMK    = useMemo(() => toMK(selectedDate),         [selectedDate])

  const getCategoryName  = useCallback((id: string) => categories.find(c => c.id === id)?.name  || "Outros", [categories])
  const getCategoryColor = useCallback((id: string) => categories.find(c => c.id === id)?.color || "#888",   [categories])

  // ── Transações amortizadas ───────────────────────────────────
  const amortizedTxs = useMemo((): AmortizedTransaction[] =>
    transactions
      .filter(t => t.isAmortized && t.totalUnits && t.totalUnits > 0 && t.unitType)
      .map(t => ({
        id: t.id,
        date: t.date,
        description: t.description,
        amount: t.amount,
        type: t.type,
        category: t.category,
        isAmortized: true as const,
        amortizationType: t.amortizationType || "linear",
        unitType: t.unitType!,
        totalUnits: t.totalUnits!,
        amortizationStart: t.amortizationStart || t.date,
      })),
  [transactions])

  // ── Mapa mensal bruto (30 meses: passado + futuro amortizado) ─
  const rawMonthlyMap = useMemo(() => {
    const map = new Map<string, MonthlyBucket>()
    // 24 meses passados + 6 futuros
    for (let i = -23; i <= 6; i++) {
      const d = addMonths(new Date(), i)
      const start = startOfMonth(d), end = endOfMonth(d)
      const mk = toMK(d)
      const txs = transactions.filter(t => {
        try { return isWithinInterval(parseISO(t.date), { start, end }) } catch { return false }
      })
      map.set(mk, {
        income:     txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
        expense:    txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
        savings:    txs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0),
        investment: txs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0),
      })
    }
    return map
  }, [transactions])

  // ── Mapa activo (amortizado + stress opcionais) ───────────────
  const activeMonthlyMap = useMemo(() => {
  if (!rawMonthlyMap) return new Map();
    const base = isAmortizedMode
      ? buildAmortizedMonthlyMap(rawMonthlyMap, amortizedTxs)
      : rawMonthlyMap
    if (!stressTest) return base
    const stressed = new Map<string, MonthlyBucket>()
    base.forEach((v, k) => stressed.set(k, applyStressTest(v)))
    return stressed
  }, [rawMonthlyMap, isAmortizedMode, amortizedTxs, stressTest])

  // ── Bucket do mês seleccionado ───────────────────────────────
  const selectedBucket = useMemo(
    () => activeMonthlyMap.get(selectedMK) ?? { income: 0, expense: 0, savings: 0, investment: 0 },
    [activeMonthlyMap, selectedMK]
  )
  const selectedBalance = selectedBucket.income - selectedBucket.expense - selectedBucket.savings - selectedBucket.investment

  // ── Array 12 meses centrado no seleccionado ──────────────────
  const monthlyData12 = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const d = addMonths(selectedDate, i - 11)
    const mk = toMK(d)
    const b = activeMonthlyMap.get(mk) ?? { income: 0, expense: 0, savings: 0, investment: 0 }
    const balance = b.income - b.expense - b.savings - b.investment
    return {
      d, mk, shortMonth: format(d, "MMM", { locale: pt }),
      month: format(d, "MMM yy", { locale: pt }),
      isSelected: mk === selectedMK,
      isFuture: d > new Date(),
      ...b, balance, expenseNeg: -b.expense,
    }
  }), [activeMonthlyMap, selectedDate, selectedMK])

  // ── Bucket anterior (para diffs nos KPIs) ────────────────────
  const prevBucket = useMemo(
    () => activeMonthlyMap.get(toMK(addMonths(selectedDate, -1))) ?? { income: 0, expense: 0, savings: 0, investment: 0 },
    [activeMonthlyMap, selectedDate]
  )

  // ── Sustentabilidade (média últimos 6 meses) ─────────────────
  const sustainability = useMemo(() => {
    const validMonths = monthlyData12.filter(m => m.income > 0 && !m.isFuture)
    if (validMonths.length === 0) return null
    const avgIncome  = validMonths.reduce((s, m) => s + m.income, 0) / validMonths.length
    const avgCost    = validMonths.reduce((s, m) => s + m.expense + m.savings + m.investment, 0) / validMonths.length
    return computeSustainability(avgCost, avgIncome)
  }, [monthlyData12])

  // ── Donut categorias (mês seleccionado) ──────────────────────
  const categoryData = useMemo(() => {
    if (!isAmortizedMode) {
      // Bruto: apenas txs do mês
      const txs = transactions.filter(t =>
        t.type === "expense" && (() => { try { return isWithinInterval(parseISO(t.date), { start: selectedStart, end: selectedEnd }) } catch { return false } })()
      )
      const map: Record<string, number> = {}
      txs.forEach(t => { map[t.category] = (map[t.category] || 0) + t.amount })
      const total = Object.values(map).reduce((s, v) => s + v, 0)
      return Object.entries(map).map(([id, amount]) => ({
        id, name: getCategoryName(id), amount, color: getCategoryColor(id),
        pct: total > 0 ? (amount / total) * 100 : 0,
      })).sort((a, b) => b.amount - a.amount)
    }
    // Amortizado: slices do mês + txs normais
    const catMap: Record<string, number> = {}
    transactions
      .filter(t => t.type === "expense" && !t.isAmortized && (() => { try { return isWithinInterval(parseISO(t.date), { start: selectedStart, end: selectedEnd }) } catch { return false } })())
      .forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + t.amount })
    amortizedTxs.forEach(tx => {
      computeAmortizationSlices({
        startDate: tx.amortizationStart || tx.date,
        totalAmount: tx.amount,
        unitType: tx.unitType,
        totalUnits: tx.totalUnits,
      }).filter(s => s.monthKey === selectedMK).forEach(s => {
        catMap[tx.category] = (catMap[tx.category] || 0) + s.amount
      })
    })
    const total = Object.values(catMap).reduce((s, v) => s + v, 0)
    return Object.entries(catMap).map(([id, amount]) => ({
      id, name: getCategoryName(id), amount, color: getCategoryColor(id),
      pct: total > 0 ? (amount / total) * 100 : 0,
    })).sort((a, b) => b.amount - a.amount)
  }, [transactions, isAmortizedMode, selectedMK, selectedStart, selectedEnd, amortizedTxs, getCategoryName, getCategoryColor])

  // ── Waterfall do mês seleccionado ────────────────────────────
  const waterfallData = useMemo(() => {
    const b = selectedBucket
    return [
      { name: "Receitas",  value: b.income,      fill: "var(--income)" },
      { name: "Despesas",  value: -b.expense,     fill: "var(--expense)" },
      { name: "Poupança",  value: -b.savings,     fill: "var(--savings)" },
      { name: "Investido", value: -b.investment,  fill: "var(--investment)" },
      { name: "Saldo",     value: selectedBalance, fill: selectedBalance >= 0 ? "var(--income)" : "var(--expense)" },
    ]
  }, [selectedBucket, selectedBalance])

  // ── DoW ───────────────────────────────────────────────────────
  const dowData = useMemo(() => {
    const buckets = Array(7).fill(0).map(() => ({ total: 0, count: 0 }))
    transactions.filter(t => t.type === "expense").forEach(t => {
      try { const dow = (getDay(parseISO(t.date)) + 6) % 7; buckets[dow].total += t.amount; buckets[dow].count++ } catch {}
    })
    return WEEK_DAYS.map((day, i) => ({
      day, avg: buckets[i].count > 0 ? buckets[i].total / buckets[i].count : 0,
      total: buckets[i].total, count: buckets[i].count,
    }))
  }, [transactions])

  // ── Velocity ─────────────────────────────────────────────────
  const velocityData = useMemo(() => {
    const now = new Date()
    const daysInMonth = getDaysInMonth(selectedDate)
    let thisCum = 0, prevCum = 0
    const prevMonth = addMonths(selectedDate, -1)
    const points: { day: number; esteMes: number; mesAnterior: number }[] = []
    for (let i = 0; i < daysInMonth; i++) {
      const d = i + 1
      const thisDay = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), d)
      if (thisDay > now && monthOffset === 0) continue
      const filterDay = (month: Date) => transactions.filter(t => {
        try { const dt = parseISO(t.date); return t.type === "expense" && dt.getDate() === d && dt.getMonth() === month.getMonth() && dt.getFullYear() === month.getFullYear() } catch { return false }
      })
      thisCum += filterDay(selectedDate).reduce((s, t) => s + t.amount, 0)
      prevCum += filterDay(prevMonth).reduce((s, t) => s + t.amount, 0)
      points.push({ day: d, esteMes: thisCum, mesAnterior: prevCum })
    }
    return points
  }, [transactions, selectedDate, monthOffset])

  // ── Anomalias (leave-one-out: cada transação é comparada contra
  //    a média/desvio das OUTRAS, evitando que a própria anomalia
  //    infle a sua média e se "esconda" estatisticamente) ────────
  const anomalies = useMemo(() => {
    const catTxs: Record<string, typeof transactions> = {}
    transactions.filter(t => t.type === "expense").forEach(t => {
      if (!catTxs[t.category]) catTxs[t.category] = []
      catTxs[t.category].push(t)
    })
    const results: (Transaction & { mean: number; zScore: number; categoryName: string; color: string })[] = []
    Object.entries(catTxs).forEach(([catId, txs]) => {
      if (txs.length < 4) return // precisa de pelo menos 3 outras transações para comparar
      txs.forEach((t, idx) => {
        const others = txs.filter((_, i) => i !== idx).map(o => o.amount)
        const mean = others.reduce((s, v) => s + v, 0) / others.length
        const std = Math.sqrt(others.map(v => (v - mean) ** 2).reduce((s, v) => s + v, 0) / others.length)
        if (std === 0) return
        const zScore = (t.amount - mean) / std
        if (t.amount > mean + 2 * std) {
          results.push({ ...t, mean, zScore, categoryName: getCategoryName(catId), color: getCategoryColor(catId) })
        }
      })
    })
    return results.sort((a, b) => b.zScore - a.zScore).slice(0, 5)
  }, [transactions, getCategoryName, getCategoryColor])

  // ── Forecast (separa despesas fixas/recorrentes já pagas de
  //    despesas variáveis, que são as únicas extrapoladas — evita
  //    picos irreais no início do mês quando pagas rendas/fixas) ──
  const forecast = useMemo(() => {
    const now = new Date()
    if (monthOffset !== 0) return null
    const daysInMonth = getDaysInMonth(now)
    const dayOfMonth = now.getDate()
    const spent = selectedBucket.expense

    const monthTxs = transactions.filter(t => {
      if (t.type !== "expense") return false
      try { return isWithinInterval(parseISO(t.date), { start: selectedStart, end: selectedEnd }) } catch { return false }
    })
    const fixedSpent    = monthTxs.filter(t => t.isRecurring).reduce((s, t) => s + t.amount, 0)
    const variableSpent = monthTxs.filter(t => !t.isRecurring).reduce((s, t) => s + t.amount, 0)
    const dailyRateVariable = dayOfMonth > 0 ? variableSpent / dayOfMonth : 0
    // fixas já pagas não se repetem este mês; só a parte variável é extrapolada
    const projected = fixedSpent + dailyRateVariable * daysInMonth

    const lastBucket = activeMonthlyMap.get(toMK(subMonths(now, 1))) ?? { expense: 0 }
    const validMonths = monthlyData12.filter(m => m.expense > 0 && !m.isFuture)
    const avgMonthly = validMonths.length > 0 ? validMonths.reduce((s, m) => s + m.expense, 0) / validMonths.length : 0
    return { spent, projected, fixedSpent, variableSpent, dailyRateVariable, lastMonthSpent: lastBucket.expense, avgMonthly, daysLeft: daysInMonth - dayOfMonth }
  }, [selectedBucket, activeMonthlyMap, monthlyData12, monthOffset, transactions, selectedStart, selectedEnd])

  // ── Insights ─────────────────────────────────────────────────
  const insights = useMemo(() => {
    const list: { type: "danger"|"warning"|"success"|"info"; text: string; detail?: string }[] = []
    const lastExpenses = monthlyData12.slice(-3).map(m => m.expense).filter(v => v > 0)
    const avg3 = lastExpenses.length > 0 ? lastExpenses.reduce((s, v) => s + v, 0) / lastExpenses.length : 0
    if (forecast && forecast.projected > avg3 * 1.15)
      list.push({ type: "danger", text: `Ritmo ${((forecast.projected/avg3-1)*100).toFixed(0)}% acima da média dos últimos 3 meses`, detail: `Projeção: ${formatCurrency(forecast.projected)} vs média ${formatCurrency(avg3)}` })
    if (forecast && forecast.projected < avg3 * 0.85 && avg3 > 0)
      list.push({ type: "success", text: `Gastos ${((1-forecast.projected/avg3)*100).toFixed(0)}% abaixo da média`, detail: `Poupas ≈ ${formatCurrency(avg3 - forecast.projected)} este mês` })
    if (categoryData[0]?.pct > 40)
      list.push({ type: "warning", text: `${categoryData[0].name} = ${categoryData[0].pct.toFixed(0)}% das despesas`, detail: "Concentração elevada numa categoria" })
    if (anomalies.length > 0)
      list.push({ type: "warning", text: `${anomalies.length} gasto${anomalies.length > 1 ? "s" : ""} anómalo${anomalies.length > 1 ? "s" : ""} detetado${anomalies.length > 1 ? "s" : ""}`, detail: `"${anomalies[0]?.description}" — ${formatCurrency(anomalies[0]?.amount)} (${anomalies[0]?.zScore.toFixed(1)}σ)` })
    const netWorth = accounts.reduce((s, a) => s + a.balance, 0)
    if (netWorth < 0)
      list.push({ type: "danger", text: "Património líquido negativo", detail: "Dívidas superam os activos — prioriza reduzir despesas" })
    return list.slice(0, 5)
  }, [forecast, categoryData, anomalies, accounts, monthlyData12, formatCurrency])

  // ── Fundo de Emergência ──────────────────────────────────────
  const emergencyFund = useMemo(() => computeEmergencyFund(activeMonthlyMap, 6, 6), [activeMonthlyMap])
  const netWorth      = accounts.reduce((s, a) => s + a.balance, 0)
  const emergencyCovered = emergencyCoveredBalance(accounts)

  // ── Motor obsessivo: padrão de rendimento + compromissos pendentes + fim de mês real ──
  const incomePattern = useMemo(() => detectIncomeArrivalPattern(transactions), [transactions])
  const pendingRecurring = useMemo(
    () => detectPendingRecurringExpenses(transactions, monthlyData12.filter(m => !m.isFuture).map(m => m.mk)),
    [transactions, monthlyData12]
  )
  const avgHistoricalForCurrentMonth = useMemo(() => {
    const validMonths = monthlyData12.filter(m => m.income > 0 && !m.isFuture && m.mk !== toMK(new Date()))
    if (validMonths.length === 0) return { income: 0, savings: 0, investment: 0, expense: 0 }
    // Rendimento: usa média ponderada recente (não simples), porque o rendimento pode ter mudado
    // (aumento salarial, mudança de emprego) — meses antigos não devem "puxar para baixo" o valor atual.
    const incomeValues = validMonths.map(m => m.income)
    const weightedIncome = weightedRecentAverage(trimOutliers(incomeValues))
    return {
      income: weightedIncome,
      savings: validMonths.reduce((s, m) => s + m.savings, 0) / validMonths.length,
      investment: validMonths.reduce((s, m) => s + m.investment, 0) / validMonths.length,
      expense: validMonths.reduce((s, m) => s + m.expense, 0) / validMonths.length,
    }
  }, [monthlyData12])
  const currentMonthEstimate = useMemo(() => {
    const now = new Date()
    return estimateCurrentMonthCompletion(
      transactions,
      startOfMonth(now), endOfMonth(now), now,
      avgHistoricalForCurrentMonth.income, avgHistoricalForCurrentMonth.savings, avgHistoricalForCurrentMonth.investment,
      incomePattern, pendingRecurring, avgHistoricalForCurrentMonth.expense
    )
  }, [transactions, avgHistoricalForCurrentMonth, incomePattern, pendingRecurring])

  // ── Stress snapshot ───────────────────────────────────────────
  const stressSnapshot = useMemo(() => {
    if (!stressTest) return null
    const rawB   = rawMonthlyMap.get(selectedMK) ?? { income: 0, expense: 0, savings: 0, investment: 0 }
    const stressB = applyStressTest(rawB)
    const netNormal = rawB.income   - rawB.expense   - rawB.savings - rawB.investment
    const netStress = stressB.income - stressB.expense - stressB.savings - stressB.investment
    return { rawB, stressB, netNormal, netStress, survives: netStress >= 0 }
  }, [stressTest, rawMonthlyMap, selectedMK])

  // ── Alertas de fim de ciclo ──────────────────────────────────
  const endingAmortizations = useMemo(() =>
    amortizedTxs.filter(tx => {
      const slices = computeAmortizationSlices({ startDate: tx.amortizationStart || tx.date, totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits })
      return slices.length > 0 && slices[slices.length - 1].monthKey === selectedMK
    }),
  [amortizedTxs, selectedMK])

  // ── Comprometimento futuro (6 meses) com breakdown por tx ────
  const futureCommitments = useMemo(() => {
    const avgIncome = monthlyData12.filter(m => m.income > 0 && !m.isFuture).reduce((s, m, _, a) => s + m.income / a.length, 0)
    return Array.from({ length: 6 }, (_, i) => {
      const d = addMonths(new Date(), i + 1)
      const mk = toMK(d)
      const breakdown: { description: string; amount: number; color: string }[] = []
      let committed = 0
      amortizedTxs.forEach(tx => {
        computeAmortizationSlices({ startDate: tx.amortizationStart || tx.date, totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits })
          .filter(s => s.monthKey === mk)
          .forEach(s => {
            committed += s.amount
            breakdown.push({ description: tx.description, amount: s.amount, color: getCategoryColor(tx.category) })
          })
      })
      return { d, mk, committed, breakdown, pct: avgIncome > 0 ? (committed / avgIncome) * 100 : 0 }
    })
  }, [amortizedTxs, monthlyData12, getCategoryColor])

  // ── Semáforo config ───────────────────────────────────────────
  const sustConfig: Record<SustStatus, { icon: LucideIcon; color: string; bg: string; label: string; sub: string }> = {
    green:  { icon: CheckCircle2, color: "text-emerald-500", bg: "border-emerald-500/20 bg-emerald-500/6", label: "Sustentável",  sub: "Custo de vida dentro do seguro" },
    yellow: { icon: AlertCircle,  color: "text-amber-500",   bg: "border-amber-500/20 bg-amber-500/6",   label: "Atenção",      sub: "A aproximar-se do limite de sustentabilidade" },
    red:    { icon: XCircle,      color: "text-red-500",     bg: "border-red-500/20 bg-red-500/6",       label: "Risco",        sub: "Estilo de vida insustentável a longo prazo" },
  }

  const insightColors = {
    danger:  { bg: "bg-red-500/8 border-red-500/20",         dot: "#ef4444" },
    warning: { bg: "bg-amber-500/8 border-amber-500/20",     dot: "#f59e0b" },
    success: { bg: "bg-emerald-500/8 border-emerald-500/20", dot: "#10b981" },
    info:    { bg: "bg-blue-500/8 border-blue-500/20",       dot: "#3b82f6" },
  }

  // ─────────────────────────────────────────────────────────────
  return (
    <div className={cn(
      "terminal-bg space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500",
      stressTest && "relative"
    )}>
      {/* Máscara visual do stress test */}
      {stressTest && (
        <div className="fixed inset-0 pointer-events-none z-0"
          style={{ background: "radial-gradient(ellipse at top, rgba(239,68,68,0.04) 0%, transparent 70%)" }} />
      )}

      {/* ══ CABEÇALHO ══ */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0" style={{ boxShadow: "0 0 10px #10b981", animation: "terminal-pulse 2s ease-in-out infinite" }} />
            <span className="text-[10px] font-black tracking-[0.25em] uppercase text-emerald-500/80">Sistema Ativo</span>
          </div>
          <h2 className="text-3xl font-black tracking-tight hud-number" style={{ ["--hud-color" as string]: "#10b981" } as React.CSSProperties}>Análise</h2>
          <p className="text-sm text-muted-foreground font-mono">{"// centro de controlo financeiro"}</p>
        </div>
        {/* Toggle Modo Amortizado */}
        <div
          onClick={() => setIsAmortizedMode(!isAmortizedMode)}
          className={cn(
            "flex items-center gap-3 px-4 py-2.5 rounded-2xl border transition-all cursor-pointer select-none",
            isAmortizedMode
              ? "border-violet-500/30 bg-violet-500/8"
              : "border-border/40 bg-secondary/40"
          )}>
          <Layers className={cn("h-4 w-4", isAmortizedMode ? "text-violet-500" : "text-muted-foreground")} />
          <div>
            <div className={cn("text-xs font-bold leading-tight", isAmortizedMode ? "text-violet-600" : "text-muted-foreground")}>
              {isAmortizedMode ? "Lente Amortizada" : "Modo Amortizado"}
            </div>
            <div className="text-[10px] text-muted-foreground leading-tight">
              {isAmortizedMode ? "custo de vida real" : "realidade crua"}
            </div>
          </div>
          <div className={cn("relative w-10 h-5 rounded-full transition-colors flex-shrink-0",
            isAmortizedMode ? "bg-violet-500" : "bg-secondary border border-border/50")}>
            <div className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
              isAmortizedMode ? "left-5" : "left-0.5")} />
          </div>
        </div>
      </div>

      {/* ══ SELETOR DE MÊS ══ */}
      <div className="bg-background py-2 -mx-1 px-1 border-b border-border/20">
        <MonthSelector offset={monthOffset} setOffset={setMonthOffset} isFuture={isFutureMonth} />
      </div>

      {/* ══ BANNER: fim de ciclo ══ */}
      {endingAmortizations.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/6 p-4">
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-xl bg-emerald-500/15 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Zap className="h-4 w-4 text-emerald-500" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-700 mb-1">⚡ Alívio Orçamental</p>
              {endingAmortizations.map((tx, i) => {
                const slices = computeAmortizationSlices({ startDate: tx.amortizationStart || tx.date, totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits })
                const monthly = slices.length > 0 ? tx.amount / slices.length : 0
                return (
                  <p key={i} className="text-xs text-emerald-700">
                    A amortização de <strong>{tx.description}</strong> termina este mês.
                    Terás mais <strong className="font-mono">{formatCurrency(monthly)}</strong> livre no próximo mês.
                  </p>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Seletor de grupos — HUD premium */}
      <div className="hud-tabs overflow-x-auto max-w-full">
        {[
          { id: "agora" as const,     label: "Cockpit",           icon: Activity,      color: "#10b981" },
          { id: "habitos" as const,   label: "Padrões",           icon: Calendar,      color: "#f59e0b" },
          { id: "metas" as const,     label: "Metas & Dívidas",   icon: ShieldAlert,   color: "#ef4444" },
          { id: "projecoes" as const, label: "Projeções",         icon: FlaskConical,  color: "#8b5cf6" },
          { id: "anual" as const,     label: "Anual",             icon: Layers,        color: "#3b82f6" },
        ].map(g => (
          <button key={g.id} onClick={() => setGroup(g.id)}
            style={{ "--hud-color": g.color } as CSSProperties}
            className={cn("hud-tab", group === g.id && "hud-tab-active")}>
            <g.icon className="h-3.5 w-3.5" />{g.label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════
          COCKPIT
      ══════════════════════════════════════════════════════════ */}
      {group === "agora" && (
        <div className="space-y-4">

          {/* ── Centro de Comando: gauge de sustentabilidade + KPIs em cartões ── */}
          <div className="space-y-3">
            {sustainability && (() => {
              const cfg = sustConfig[sustainability.status]
              const Icon = cfg.icon
              const pct = Math.min(sustainability.ratio * 100, 100)
              const ringColor = sustainability.status === "green" ? "#10b981" : sustainability.status === "yellow" ? "#f59e0b" : "#ef4444"
              const circumference = 2 * Math.PI * 27
              const dash = (pct / 100) * circumference
              return (
                <div className={cn("hud-corner rounded-2xl border p-5 flex items-center gap-5", cfg.bg)}>
                  <div className="relative h-[72px] w-[72px] flex-shrink-0">
                    <svg viewBox="0 0 64 64" className="h-[72px] w-[72px] -rotate-90">
                      <circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="6" />
                      <circle cx="32" cy="32" r="27" fill="none" stroke={ringColor} strokeWidth="6" strokeLinecap="round"
                        strokeDasharray={`${dash} ${circumference}`} style={{ transition: "stroke-dasharray 0.8s cubic-bezier(0.16,1,0.3,1)" }} />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className={cn("text-base font-black font-mono", cfg.color)}>{pct.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <Icon className={cn("h-4 w-4 flex-shrink-0", cfg.color)} />
                      <span className={cn("text-lg font-black", cfg.color)}>{cfg.label}</span>
                      {isAmortizedMode && (
                        <span className="text-[9px] bg-violet-500/15 text-violet-600 px-1.5 py-0.5 rounded-full font-bold">
                          LENTE AMORTIZADA
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">{cfg.sub}</p>
                  </div>
                </div>
              )
            })()}

            {/* Cartões de KPI — número grande, barra de cor lateral, trend badge */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {(() => {
                const pDiff = (a: number, b: number) => b > 0 ? ((a - b) / b) * 100 : 0
                return [
                  { label: "Receitas",          value: selectedBucket.income,                              prev: prevBucket.income,                              good: true,  color: "var(--income)" },
                  { label: "Despesas",          value: selectedBucket.expense,                             prev: prevBucket.expense,                             good: false, color: "var(--expense)" },
                  { label: "Poupança + Invest.", value: selectedBucket.savings + selectedBucket.investment, prev: prevBucket.savings + prevBucket.investment,     good: true,  color: "var(--accent)" },
                  { label: "Saldo do Mês",      value: selectedBalance,                                    prev: prevBucket.income - prevBucket.expense - prevBucket.savings - prevBucket.investment, good: true, color: selectedBalance >= 0 ? "var(--income)" : "var(--expense)" },
                ].map((k, i) => {
                  const diff = pDiff(k.value, k.prev)
                  const isGood = k.good ? diff >= 0 : diff <= 0
                  const showDiff = k.prev > 50
                  const cappedDiff = Math.min(Math.abs(diff), 300)
                  return (
                    <div key={i} className="rounded-2xl glass-panel p-4 relative overflow-hidden hover-lift"
                      style={{ borderLeft: `3px solid ${k.color}` }}>
                      <div className="flex items-start justify-between mb-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground leading-tight max-w-[80px]">{k.label}</span>
                        {isFutureMonth && <Layers className="h-3.5 w-3.5 flex-shrink-0" style={{ color: "var(--accent)" }} />}
                      </div>
                      <div className="text-2xl font-black font-mono tracking-tight mb-2 truncate" style={{ color: k.color }}>
                        <SensitiveValue>{formatCurrency(k.value)}</SensitiveValue>
                      </div>
                      {showDiff ? (
                        <span className={cn("inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full",
                          isGood ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600")}>
                          {diff >= 0 ? "▲" : "▼"} {cappedDiff >= 300 ? "300+" : cappedDiff.toFixed(0)}% vs mês ant.
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground/50">sem comparação</span>
                      )}
                    </div>
                  )
                })
              })()}
            </div>
          </div>

          {/* ── Gráfico principal: Evolução 12 meses ── */}
          <div className="rounded-2xl glass-panel p-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
              <div>
                <h3 className="font-black text-base">Evolução — 12 Meses</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Receitas vs Despesas por mês, com Saldo em sobreposição · clica num mês para o selecionar
                </p>
              </div>
              <div className="flex items-center gap-5">
                <div className="text-right">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{format(selectedDate, "MMM yyyy", { locale: pt })}</div>
                  <div className="text-base font-black font-mono" style={{ color: selectedBalance >= 0 ? "var(--income)" : "var(--expense)" }}>
                    {formatCurrency(selectedBalance)}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap justify-end">
                  <span className="flex items-center gap-1.5"><span className="w-3 h-1 rounded bg-emerald-500 inline-block"/>Receitas</span>
                  <span className="flex items-center gap-1.5"><span className="w-3 h-1 rounded bg-red-500 inline-block"/>Despesas</span>
                  <span className="flex items-center gap-1.5"><span className="w-4 h-px border-t-2 border-dashed border-indigo-500 inline-block"/>Saldo</span>
                  {isAmortizedMode && (
                    <span className="flex items-center gap-1.5 text-violet-600">
                      <Layers className="h-3 w-3"/>Amortizado
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="h-80">
              <SafeResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthlyData12} barGap={3} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <filter id="glowBal" x="-50%" y="-50%" width="200%" height="200%">
                      <feGaussianBlur stdDeviation="2.5" result="blur"/>
                      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                    </filter>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.08}/>
                  <XAxis dataKey="shortMonth" tick={{ fontSize: 11, fontWeight: 600, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false}/>
                  <YAxis tickCount={4} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false}
                    tickFormatter={(v: number) => v === 0 ? "0" : `${(v/1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`} width={34}/>
                  <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} dedupe />} cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }}/>
                  {monthlyData12.map((m, i) => m.isSelected && (
                    <ReferenceLine key={i} x={m.shortMonth} stroke="#6366f1" strokeOpacity={0.12} strokeWidth={30}/>
                  ))}
                  <Bar dataKey="income" name="Receitas" fill="#10b981" radius={[5,5,0,0]} maxBarSize={18} isAnimationActive={false}/>
                  <Bar dataKey="expense" name="Despesas" fill="#ef4444" radius={[5,5,0,0]} maxBarSize={18} isAnimationActive={false}/>
                  <Line type="monotone" dataKey="balance" name="Saldo" stroke="#a78bfa" strokeWidth={2.5} isAnimationActive={false}
                    dot={{ r: 2, strokeWidth: 0, fill: "#a78bfa" }} activeDot={{ r: 6, strokeWidth: 2, stroke: "var(--card)" }}
                    strokeDasharray="4 3" style={{ filter: "url(#glowBal)" }}/>
                </ComposedChart>
              </SafeResponsiveContainer>
            </div>
          </div>

          {/* ── Diagnóstico + Anomalias ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl glass-panel p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-primary"/>
                  <h3 className="font-bold text-sm">Diagnóstico</h3>
                  {insights.length > 0 && <span className="text-[10px] text-muted-foreground font-mono">{insightIdx + 1}/{insights.length}</span>}
                </div>
                {insights.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button onClick={() => setInsightIdx(i => (i - 1 + insights.length) % insights.length)}
                      className="h-6 w-6 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors">
                      <ChevronLeft className="h-3.5 w-3.5"/>
                    </button>
                    <button onClick={() => setInsightIdx(i => (i + 1) % insights.length)}
                      className="h-6 w-6 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors">
                      <ChevronRight className="h-3.5 w-3.5"/>
                    </button>
                  </div>
                )}
              </div>
              {insights.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">Sem dados suficientes</p>
              ) : (() => {
                const ins = insights[insightIdx % insights.length]
                const cfg = insightColors[ins.type]
                return (
                  <div className={cn("rounded-xl border p-4", cfg.bg)}>
                    <div className="flex items-start gap-2.5">
                      <div className="h-2 w-2 rounded-full mt-1 flex-shrink-0" style={{ background: cfg.dot }}/>
                      <div className="flex-1">
                        <p className="text-sm font-bold leading-snug">{ins.text}</p>
                        {ins.detail && <p className="text-xs text-muted-foreground mt-1">{ins.detail}</p>}
                      </div>
                    </div>
                    {insights.length > 1 && (
                      <div className="flex items-center gap-1 mt-4 pt-3 border-t border-current/10">
                        {insights.map((_, i) => (
                          <button key={i} onClick={() => setInsightIdx(i)}
                            className={cn("h-1.5 rounded-full transition-all", i === insightIdx ? "w-5 bg-current" : "w-1.5 bg-current/25")} />
                        ))}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            <div className={cn("rounded-2xl p-5", anomalies.length > 0 ? "border border-amber-500/20 bg-amber-500/[0.03]" : "glass-panel")}>
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className={cn("h-4 w-4", anomalies.length > 0 ? "text-amber-500" : "text-muted-foreground")}/>
                <h3 className="font-bold text-sm">Gastos Anómalos</h3>
                {anomalies.length > 0 && (
                  <span className="text-xs bg-amber-500/15 text-amber-600 px-2 py-0.5 rounded-full font-semibold ml-auto">
                    {anomalies.length} alertas
                  </span>
                )}
              </div>
              {anomalies.length === 0 ? (
                <div className="text-center py-6">
                  <div className="h-10 w-10 rounded-2xl bg-emerald-500/10 flex items-center justify-center mx-auto mb-2">
                    <TrendingDown className="h-5 w-5 text-emerald-500"/>
                  </div>
                  <p className="text-sm font-semibold text-emerald-600">Tudo normal!</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {anomalies.map((a, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border/30">
                      <div className="h-2 w-2 rounded-full flex-shrink-0" style={{ background: a.color }}/>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold truncate">{a.description}</div>
                        <div className="text-[10px] text-muted-foreground">{a.categoryName} · {format(parseISO(a.date), "d MMM", { locale: pt })}</div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-xs font-black font-mono text-red-500"><SensitiveValue>{formatCurrency(a.amount)}</SensitiveValue></div>
                        <div className="text-[10px] text-amber-600 font-bold">{a.zScore.toFixed(1)}σ</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── Waterfall + Donut, redesenhados para mais impacto ── */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-3 rounded-2xl glass-panel p-5">
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-bold text-sm">Fluxo de Caixa</h3>
                <span className="text-xs text-muted-foreground font-medium">
                  {format(selectedDate, "MMMM yyyy", { locale: pt })}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mb-4">Do rendimento ao saldo disponível</p>

              {/* Chips de valor — sempre visíveis, não dependem de espaço dentro do gráfico */}
              <div className="grid grid-cols-5 gap-1.5 mb-3">
                {waterfallData.map((d, i) => (
                  <div key={i} className="rounded-lg px-1.5 py-1.5 text-center"
                    style={{ background: `color-mix(in srgb, ${d.fill} 12%, transparent)` }}>
                    <div className="text-[9px] font-mono font-black truncate" style={{ color: d.fill }}>
                      {formatCurrency(Math.abs(d.value))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="h-56">
                <SafeResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallData} barCategoryGap="20%" margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.08}/>
                    <XAxis dataKey="name" tick={{ fontSize: 12, fontWeight: 700, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false}/>
                    <YAxis hide/>
                    <Tooltip cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }}
                      content={({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: { name: string; value: number; fill: string } }> }) => {
                        if (!active || !payload?.length) return null
                        const d = payload[0]?.payload
                        if (!d) return null
                        return (
                          <div className="rounded-xl border border-border/50 bg-card/98 backdrop-blur-sm p-3 shadow-2xl text-xs min-w-32">
                            <p className="font-bold mb-1 text-foreground">{d.name}</p>
                            <p className="font-mono font-semibold" style={{ color: d.fill }}>{formatCurrency(Math.abs(d.value))}</p>
                          </div>
                        )
                      }}/>
                    <Bar dataKey="value" maxBarSize={72} isAnimationActive={false}
                      shape={(props: unknown) => {
                        const { x = 0, y = 0, width = 0, height = 0, payload } = props as {
                          x?: number; y?: number; width?: number; height?: number; payload?: { value: number; fill: string }
                        }
                        if (!payload) return <g />
                        const r = 10
                        const isPositive = payload.value >= 0
                        const d = isPositive
                          ? `M${x},${y+height} L${x},${y+r} Q${x},${y} ${x+r},${y} L${x+width-r},${y} Q${x+width},${y} ${x+width},${y+r} L${x+width},${y+height} Z`
                          : `M${x},${y} L${x+width},${y} L${x+width},${y+height-r} Q${x+width},${y+height} ${x+width-r},${y+height} L${x+r},${y+height} Q${x},${y+height} ${x},${y+height-r} Z`
                        return <path d={d} fill={payload.fill}/>
                      }}>
                    </Bar>
                  </BarChart>
                </SafeResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-2 rounded-2xl glass-panel p-5">
              <h3 className="font-bold text-sm mb-0.5">Onde Gastas</h3>
              <p className="text-xs text-muted-foreground mb-3">
                {format(selectedDate, "MMMM yyyy", { locale: pt })}
                {isAmortizedMode ? " · amortizado" : ""}
              </p>
              {categoryData.length === 0 ? (
                <div className="flex items-center justify-center h-32 text-xs text-muted-foreground">
                  {isFutureMonth ? "Sem despesas fixas comprometidas" : "Sem despesas neste mês"}
                </div>
              ) : (
                <>
                  <div className="h-40 mb-3 relative">
                    <SafeResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={categoryData.slice(0,6)} dataKey="amount" cx="50%" cy="50%" outerRadius={70} innerRadius={42}
                          paddingAngle={3} cornerRadius={6} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
                          {categoryData.slice(0,6).map((c, i) => <Cell key={i} fill={c.color}/>)}
                        </Pie>
                        <Tooltip content={<DonutTooltip formatCurrency={formatCurrency}/>}/>
                      </PieChart>
                    </SafeResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-lg font-black font-mono">
                        {formatCurrency(categoryData.reduce((s, c) => s + c.amount, 0))}
                      </span>
                      <span className="text-[9px] text-muted-foreground uppercase tracking-widest">Total</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {categoryData.slice(0,4).map((cat, i) => (
                      <div key={i} className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: cat.color }}/>
                        <span className="text-xs flex-1 truncate font-medium">{cat.name}</span>
                        <span className="text-xs text-muted-foreground font-mono">{formatCurrency(cat.amount)}</span>
                        <span className="text-xs font-black font-mono w-10 text-right" style={{ color: cat.color }}>{cat.pct.toFixed(0)}%</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════
              LABORATÓRIO DE CRISE — redesenhado
          ══════════════════════════════════════════════════════ */}
          <div className={cn(
            "rounded-2xl border p-5 transition-all duration-500",
            stressTest
              ? "border-red-500/30 bg-gradient-to-br from-red-500/4 via-red-500/2 to-amber-500/4"
              : "glass-panel"
          )}>
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <div className={cn("h-8 w-8 rounded-xl flex items-center justify-center transition-colors",
                  stressTest ? "bg-red-500/15" : "bg-secondary")}>
                  <FlaskConical className={cn("h-4 w-4", stressTest ? "text-red-500" : "text-muted-foreground")}/>
                </div>
                <div>
                  <h3 className={cn("font-bold text-sm", stressTest && "text-red-600")}>Laboratório de Crise</h3>
                  <p className="text-[10px] text-muted-foreground">Simulação de risco · cenário hipotético</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs font-bold transition-colors", stressTest ? "text-red-500" : "text-muted-foreground")}>
                  {stressTest ? "ACTIVO" : "Stress Test"}
                </span>
                <button type="button" onClick={() => setStressTest(s => !s)}
                  className={cn("relative w-11 h-6 rounded-full transition-colors",
                    stressTest ? "bg-red-500" : "bg-secondary border border-border/50")}>
                  <div className={cn("absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all",
                    stressTest ? "left-6" : "left-1")}/>
                </button>
              </div>
            </div>

            {/* Comparador antes/depois — barras lado a lado, mais legível de relance */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              {[
                {
                  label: "Inflação +10% Despesas",
                  icon: TrendingUp,
                  iconColor: "text-orange-500",
                  normal: stressTest && stressSnapshot ? stressSnapshot.rawB.expense : selectedBucket.expense,
                  stressed: stressTest && stressSnapshot ? stressSnapshot.stressB.expense : null,
                  direction: "up",
                },
                {
                  label: "Quebra -20% Rendimento",
                  icon: TrendingDown,
                  iconColor: "text-red-500",
                  normal: stressTest && stressSnapshot ? stressSnapshot.rawB.income : selectedBucket.income,
                  stressed: stressTest && stressSnapshot ? stressSnapshot.stressB.income : null,
                  direction: "down",
                },
              ].map((s, i) => {
                const maxVal = Math.max(s.normal, s.stressed || 0, 1)
                const stressColor = s.direction === "up" ? "#ef4444" : "#f59e0b"
                const deltaPct = s.stressed !== null && s.normal > 0 ? ((s.stressed - s.normal) / s.normal) * 100 : 0
                return (
                  <div key={i} className={cn(
                    "rounded-2xl border p-4 transition-all",
                    stressTest ? "border-red-500/15 bg-red-500/4" : "border-border/30 bg-secondary/60"
                  )}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <s.icon className={cn("h-3.5 w-3.5", stressTest ? s.iconColor : "text-muted-foreground")}/>
                        <span className="text-xs font-bold text-muted-foreground">{s.label}</span>
                      </div>
                      {stressTest && s.stressed !== null && (
                        <span className="text-[10px] font-black font-mono" style={{ color: stressColor }}>
                          {deltaPct >= 0 ? "+" : ""}{deltaPct.toFixed(0)}%
                        </span>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                          <span>Normal</span>
                          <span className="font-mono font-bold text-foreground">{formatCurrency(s.normal)}</span>
                        </div>
                        <div className="h-2.5 bg-secondary/60 rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-primary/50 transition-all duration-500" style={{ width: `${(s.normal/maxVal)*100}%` }}/>
                        </div>
                      </div>
                      {stressTest && s.stressed !== null && (
                        <div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                            <span>Em Crise</span>
                            <span className="font-mono font-bold" style={{ color: stressColor }}>{formatCurrency(s.stressed)}</span>
                          </div>
                          <div className="h-2.5 bg-secondary/60 rounded-full overflow-hidden">
                            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(s.stressed/maxVal)*100}%`, background: stressColor }}/>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Veredito */}
            {stressTest && stressSnapshot && (
              <div className={cn(
                "rounded-xl border p-4 mb-5 text-center transition-all",
                stressSnapshot.survives
                  ? "border-emerald-500/30 bg-emerald-500/8"
                  : "border-red-500/30 bg-red-500/8"
              )}>
                <div className={cn("text-3xl font-black mb-1",
                  stressSnapshot.survives ? "text-emerald-500" : "text-red-500")}>
                  {stressSnapshot.survives ? "✓ SOBREVIVES" : "✗ RUPTURA"}
                </div>
                <div className="text-sm text-muted-foreground">
                  Net Flow em crise:{" "}
                  <span className={cn("font-black font-mono", stressSnapshot.netStress >= 0 ? "text-emerald-500" : "text-red-500")}>
                    {formatCurrency(stressSnapshot.netStress)}
                  </span>
                  {" "}vs normal:{" "}
                  <span className="font-bold font-mono">{formatCurrency(stressSnapshot.netNormal)}</span>
                </div>
              </div>
            )}

            {/* ── Número de Sobrevivência ── */}
            <div className="border-t border-border/20 pt-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500"/>
                  <span className="text-xs font-bold">Número de Sobrevivência</span>
                </div>
                <span className="text-[10px] text-muted-foreground font-mono">
                  Custo médio: {formatCurrency(emergencyFund.monthlyCost)}/mês
                </span>
              </div>

              {emergencyFund.target > 0 && (
                <div className="space-y-2">
                  {/* Barra com ticks */}
                  <div className="relative">
                    <div className="h-4 bg-secondary rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all duration-700",
                          emergencyCovered >= emergencyFund.target ? "bg-emerald-500"
                          : emergencyCovered >= emergencyFund.target * 0.5 ? "bg-amber-500" : "bg-red-500"
                        )}
                        style={{ width: `${Math.min((emergencyCovered / emergencyFund.target) * 100, 100)}%` }}
                      />
                    </div>
                    {/* Tick: 3 meses (50%) */}
                    <div className="absolute top-0 h-4 flex flex-col items-center" style={{ left: "50%" }}>
                      <div className="w-0.5 h-4 bg-border/60"/>
                    </div>
                    {/* Tick: 6 meses (100%) */}
                    <div className="absolute top-0 h-4 flex flex-col items-center" style={{ left: "calc(100% - 2px)" }}>
                      <div className="w-0.5 h-4 bg-border/60"/>
                    </div>
                  </div>

                  {/* Labels dos ticks */}
                  <div className="relative text-[10px] text-muted-foreground">
                    <span className="absolute left-0">0</span>
                    <span className="absolute" style={{ left: "calc(50% - 30px)" }}>
                      3m · {formatCurrency(emergencyFund.target * 0.5)}
                    </span>
                    <span className="absolute" style={{ right: 0 }}>
                      6m · {formatCurrency(emergencyFund.target)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 text-xs pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Disponível: <span className="font-black font-mono text-foreground">{formatCurrency(emergencyCovered)}</span>
                      </span>
                      <span className="text-muted-foreground">
                        Alvo (6m): <span className="font-black font-mono text-foreground">{formatCurrency(emergencyFund.target)}</span>
                      </span>
                    </div>
                    <div className={cn("rounded-xl border px-3 py-2 text-center font-bold",
                      emergencyCovered >= emergencyFund.target ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-500"
                      : emergencyCovered >= emergencyFund.target * 0.5 ? "border-amber-500/30 bg-amber-500/8 text-amber-500"
                      : "border-red-500/30 bg-red-500/8 text-red-500")}>
                      {emergencyCovered >= emergencyFund.target
                        ? "✓ Segurança Total"
                        : emergencyCovered >= emergencyFund.target * 0.5
                        ? `Segurança Básica · faltam ${formatCurrency(emergencyFund.target - emergencyCovered)}`
                        : `Em risco · faltam ${formatCurrency(emergencyFund.target - emergencyCovered)}`}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════
              HERANÇA DE DECISÕES — interativa com tooltip
          ══════════════════════════════════════════════════════ */}
          {isAmortizedMode && futureCommitments.some(f => f.committed > 0) && (
            <div className="rounded-2xl border border-violet-500/20 bg-violet-500/4 p-5">
              <div className="flex items-center gap-2 mb-2">
                <Layers className="h-4 w-4 text-violet-500"/>
                <h3 className="font-bold text-sm text-violet-700">Herança de Decisões Passadas</h3>
              </div>
              <p className="text-xs text-muted-foreground mb-5">
                Passa o rato para ver a composição exacta de cada mês comprometido
              </p>

              <div className="space-y-3">
                {futureCommitments.map((fc, i) => {
                  const mk = fc.mk
                  const isHovered = hoveredHeritage === mk
                  const avgIncome = monthlyData12.filter(m => m.income > 0 && !m.isFuture).reduce((s, m, _, a) => s + m.income / a.length, 0)

                  return (
                    <div key={i}
                      onMouseEnter={() => setHoveredHeritage(mk)}
                      onMouseLeave={() => setHoveredHeritage(null)}
                      className={cn(
                        "rounded-xl border transition-all cursor-default",
                        isHovered
                          ? "border-violet-500/40 bg-violet-500/8 shadow-sm"
                          : "border-violet-500/10 bg-transparent"
                      )}>
                      <div className="p-3">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-bold">
                            {format(fc.d, "MMMM yyyy", { locale: pt })}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black font-mono text-violet-700">
                              {formatCurrency(fc.committed)}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              ({fc.pct.toFixed(0)}% rendimento)
                            </span>
                          </div>
                        </div>
                        <div className="h-2 bg-secondary/60 rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-violet-500 transition-all duration-500"
                            style={{ width: `${Math.min(fc.pct, 100)}%` }}/>
                        </div>

                        {/* Tooltip breakdown */}
                        {isHovered && fc.breakdown.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-violet-500/15 space-y-1.5">
                            <p className="text-[10px] font-bold text-violet-500 uppercase tracking-wider mb-2">
                              Composição
                            </p>
                            {[...fc.breakdown]
                              .sort((a, b) => b.amount - a.amount)
                              .map((item, j) => (
                                <div key={j} className="flex items-center gap-2">
                                  <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: item.color }}/>
                                  <span className="text-xs flex-1 truncate text-foreground">{item.description}</span>
                                  <span className="text-xs font-black font-mono text-violet-700">
                                    {formatCurrency(item.amount)}
                                  </span>
                                </div>
                              ))}
                            <div className="flex items-center justify-between pt-1.5 border-t border-violet-500/10">
                              <span className="text-[10px] text-muted-foreground">
                                {avgIncome > 0 ? `${formatCurrency(avgIncome - fc.committed)} livres` : ""}
                              </span>
                              <span className="text-[10px] font-bold text-violet-600">
                                Total: {formatCurrency(fc.committed)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══ PADRÕES ══ */}
      {group === "habitos" && (
        <div className="space-y-4">
          {/* Estatísticas rápidas primeiro */}
          <PatternsPanel
            transactions={transactions}
            categories={categories}
            selectedStart={selectedStart}
            selectedEnd={selectedEnd}
            dayOfMonth={new Date().getDate()}
            daysInMonth={gdim(selectedDate)}
            getCategoryName={getCategoryName}
            formatCurrency={formatCurrency}
          />

          {/* Padrão Semanal + Velocidade, lado a lado */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl glass-panel p-5">
            <div className="flex items-center gap-2 mb-1">
              <Calendar className="h-4 w-4 text-amber-500"/>
              <h3 className="font-bold text-sm">Padrão Semanal de Gastos</h3>
            </div>
            <p className="text-xs text-muted-foreground mb-4">Gasto médio por transação em cada dia da semana — histórico completo</p>
            <div className="h-52">
              <SafeResponsiveContainer width="100%" height="100%">
                <BarChart data={dowData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.08}/>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fontWeight: 700, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false}/>
                  <YAxis hide/>
                  <Tooltip cursor={{ fill: "var(--foreground)", fillOpacity: 0.05 }}
                    content={({ active, payload, label }: { active?: boolean; payload?: ReadonlyArray<{ payload?: { avg: number; count: number } }>; label?: string | number }) => {
                      if (!active || !payload?.length) return null
                      const d = payload[0]?.payload
                      if (!d) return null
                      return (
                        <div className="rounded-xl border p-3 shadow-2xl text-xs min-w-28"
                          style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                          <p className="font-bold mb-1" style={{ color: "var(--foreground)" }}>{label}</p>
                          <p className="font-mono font-semibold text-red-500">
                            {d.count > 0 ? `${formatCurrency(d.avg)} méd. · ${d.count} txs` : "Sem dados"}
                          </p>
                        </div>
                      )
                    }}/>
                  <Bar dataKey="avg" radius={[6,6,0,0]} maxBarSize={40} isAnimationActive={false}>
                    {dowData.map((d, i) => {
                      const maxAvg = Math.max(...dowData.map(x => x.avg), 1)
                      const isMax = d.avg === maxAvg
                      return <Cell key={i} fill={isMax ? "#ef4444" : "rgba(239,68,68,0.4)"}/>
                    })}
                  </Bar>
                </BarChart>
              </SafeResponsiveContainer>
            </div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-secondary/40 text-xs mt-2">
              <Brain className="h-3.5 w-3.5 text-primary flex-shrink-0"/>
              <span className="text-muted-foreground">
                <span className="font-bold text-foreground">
                  {dowData.reduce((m, d) => d.avg > m.avg ? d : m, dowData[0])?.day}
                </span> é o dia de maior gasto médio —{" "}
                <span className="font-semibold font-mono">{formatCurrency(Math.max(...dowData.map(d => d.avg)))}</span>.
              </span>
            </div>
          </div>

          <div className="rounded-2xl glass-panel p-5">
            <div className="flex items-center gap-2 mb-1">
              <Activity className="h-4 w-4 text-blue-500"/>
              <h3 className="font-bold text-sm">Velocidade de Gastos</h3>
            </div>
            <p className="text-xs text-muted-foreground mb-5">
              Despesas acumuladas de {format(selectedDate, "MMMM", { locale: pt })} vs mês anterior
            </p>
            <div className="h-52">
              <SafeResponsiveContainer width="100%" height="100%">
                <AreaChart data={velocityData}>
                  <defs>
                    <linearGradient id="vG1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={0.2}/><stop offset="100%" stopColor="#ef4444" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="vG2" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#94a3b8" stopOpacity={0.12}/><stop offset="100%" stopColor="#94a3b8" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.06}/>
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} className="text-muted-foreground"/>
                  <YAxis hide/>
                  <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} dedupe />} cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.15, strokeWidth: 1.5 }}/>
                  <Area type="monotone" dataKey="mesAnterior" name="Mês Anterior" stroke="#94a3b8" strokeWidth={1.5} fill="url(#vG2)" strokeDasharray="4 2" dot={false} isAnimationActive={false}/>
                  <Area type="monotone" dataKey="esteMes"    name="Este Mês"     stroke="#ef4444" strokeWidth={2.5} fill="url(#vG1)" dot={false} isAnimationActive={false}/>
                </AreaChart>
              </SafeResponsiveContainer>
            </div>
          </div>

          </div>

          {/* Heatmap dia do mês — alinhado ao calendário real, com tooltip próprio */}
          <div className="rounded-2xl glass-panel p-5">
            <div className="flex items-center gap-2 mb-1">
              <Flame className="h-4 w-4 text-orange-500"/>
              <h3 className="font-bold text-sm">Heatmap do Mês</h3>
            </div>
            <p className="text-xs text-muted-foreground mb-5">{format(selectedDate, "MMMM yyyy", { locale: pt })} · intensidade histórica de gastos por dia</p>
            {(() => {
              const buckets: Record<number, number[]> = {}
              transactions.filter(t => t.type === "expense").forEach(t => {
                try { const d = parseISO(t.date).getDate(); if (!buckets[d]) buckets[d] = []; buckets[d].push(t.amount) } catch {}
              })
              const totalDays = getDaysInMonth(selectedDate)
              const leadingBlanks = getDay(startOfMonth(selectedDate)) // 0 = Domingo
              const domData = Array.from({ length: totalDays }, (_, i) => {
                const vals = buckets[i + 1] || []
                return { day: i + 1, avg: vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0, count: vals.length }
              })
              const maxAvg = Math.max(...domData.map(d => d.avg), 1)
              const priciestDay = domData.reduce((m, d) => d.avg > m.avg ? d : m, domData[0])
              return (
                <>
                  <div className="max-w-xs mx-auto">
                  <div className="grid grid-cols-7 gap-1.5 mb-2">
                    {WEEK_DAYS.map(w => (
                      <div key={w} className="text-center text-[9px] font-bold uppercase tracking-wider text-muted-foreground/60 pb-1">{w}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 mb-4">
                    {Array.from({ length: leadingBlanks }, (_, i) => <div key={`blank-${i}`} />)}
                    {domData.map((d, i) => {
                      const intensity = d.avg / maxAvg
                      const isMax = d.day === priciestDay?.day && d.avg > 0
                      return (
                        <div key={i} className="relative group">
                          <div className={cn("aspect-square flex items-center justify-center text-[11px] font-bold transition-all hover:scale-110 cursor-default",
                              isMax && "ring-2 ring-orange-500/60")}
                            style={{
                              borderRadius: "8px",
                              background: d.count > 0 ? `rgba(239,68,68,${0.1 + intensity*0.82})` : "var(--secondary)",
                              color: intensity > 0.5 ? "white" : "var(--muted-foreground)",
                            }}>
                            {d.day}
                          </div>
                          {/* Tooltip próprio — não usa title nativo */}
                          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 hidden group-hover:block z-20 pointer-events-none">
                            <div className="rounded-lg px-2.5 py-1.5 text-[10px] font-semibold whitespace-nowrap shadow-xl"
                              style={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                              {d.count > 0 ? <>{formatCurrency(d.avg)} méd. · {d.count} txs</> : "Sem dados"}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>Menos</span>
                    <div className="flex gap-0.5">{[0.1,0.28,0.48,0.68,0.92].map((o,i)=><div key={i} className="w-6 h-2.5 rounded" style={{background:`rgba(239,68,68,${o})`}}/>)}</div>
                    <span>Mais</span>
                    {priciestDay && priciestDay.avg > 0 && (
                      <span className="ml-auto">
                        dia mais caro: <span className="font-bold text-foreground">dia {priciestDay.day}</span>
                      </span>
                    )}
                  </div>
                </>
              )
            })()}
          </div>

          {/* ── Padrões avançados (streak, burn rate, weekday/weekend, recorrência, histograma) ── */}

        </div>
      )}


      {/* ══ METAS & DÍVIDAS ══ */}
      {group === "metas" && (
        <GoalsDebtsPanel
          goals={goals}
          debts={debts}
          transactions={transactions}
          formatCurrency={formatCurrency}
          sustainabilityRatio={sustainability?.ratio ?? null}
          monthSurplus={selectedBalance}
        />
      )}

      {/* ══ PROJEÇÕES ══ */}
      {group === "projecoes" && (
        <ProjectionsPanel
          rawBucket={rawMonthlyMap.get(selectedMK) ?? { income: 0, expense: 0, savings: 0, investment: 0 }}
          netWorth={netWorth}
          monthlyBalances={monthlyData12.map(m => ({ mk: m.mk, balance: m.balance, income: m.income, expense: m.expense, isFuture: m.isFuture }))}
          currentMonthEstimate={currentMonthEstimate}
          categories={categories}
          transactions={transactions}
          monthKeys={monthlyData12.map(m => m.mk)}
          formatCurrency={formatCurrency}
          getCategoryName={getCategoryName}
        />
      )}

      {/* ══ ANUAL ══ */}
      {group === "anual" && (
        <AnualTab
          transactions={transactions}
          categories={categories}
          formatCurrency={formatCurrency}
          getCategoryName={getCategoryName}
        />
      )}
    </div>
  )
}

