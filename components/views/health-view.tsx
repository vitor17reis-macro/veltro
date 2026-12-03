"use client"

import { useMemo, useState } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { emergencyCoveredBalance } from "@/lib/emergency-fund"
import {
  parseISO, startOfMonth, endOfMonth, isWithinInterval,
  subMonths, addMonths, format,
} from "date-fns"
import { pt } from "date-fns/locale"
import {
  Shield, AlertTriangle, CheckCircle2, Flame, Target, Zap,
  PiggyBank, BarChart2, Wallet, Calculator,
  Brain, Layers, ChevronLeft, ChevronRight, Droplets,
  Lock, Unlock, Home, Coffee, Star,
} from "lucide-react"
import {
  RadialBarChart, RadialBar, PolarAngleAxis,
  AreaChart, Area, XAxis, Tooltip, CartesianGrid, RadarChart,
  Radar, PolarGrid, PolarAngleAxis as PolarAngleAxisRadar,
} from "recharts"
import { SafeResponsiveContainer } from "@/components/ui/safe-chart"
import { cn } from "@/lib/utils"
import {
  computeSustainability, computeAmortizationSlices, toMonthKey,
} from "@/lib/amortization"
import type { AmortizedTransaction } from "@/lib/amortization"
import { ChartTooltip } from "@/components/ui/chart-tooltip"

const TABS = [
  { id: "score",     label: "Score",     icon: Shield },
  { id: "metricas",  label: "Métricas",  icon: BarChart2 },
  { id: "fire",      label: "FIRE",      icon: Flame },
  { id: "simulator", label: "Simulador", icon: Calculator },
]

// ── Seletor de Mês ────────────────────────────────────────────
function MonthSelector({ offset, setOffset }: { offset: number; setOffset: (n: number) => void }) {
  const d = addMonths(new Date(), offset)
  const isFuture = offset > 0
  return (
    <div className="flex items-center gap-1.5">
      <button onClick={() => setOffset(offset - 1)}
        className="h-8 w-8 rounded-xl bg-card/75 backdrop-blur-xl border border-border/50 hover:bg-secondary/80 flex items-center justify-center transition-colors">
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <div className={cn(
        "flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border font-semibold text-sm min-w-36 justify-center capitalize tabular-nums backdrop-blur-xl",
        isFuture ? "border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400"
        : offset === 0 ? "border-primary/30 bg-primary/10 text-primary"
        : "border-border/50 bg-card/75 text-foreground"
      )}>
        {isFuture && <Layers className="h-3 w-3 text-violet-500" />}
        {format(d, "MMMM yyyy", { locale: pt })}
      </div>
      <button onClick={() => setOffset(offset + 1)}
        className="h-8 w-8 rounded-xl bg-card/75 backdrop-blur-xl border border-border/50 hover:bg-secondary/80 flex items-center justify-center transition-colors">
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
      {offset !== 0 && (
        <button onClick={() => setOffset(0)}
          className="text-xs font-medium text-muted-foreground hover:text-foreground px-2.5 py-1.5 rounded-xl bg-card/75 backdrop-blur-xl border border-border/50 transition-colors">
          Hoje
        </button>
      )}
    </div>
  )
}

// ── Gauge Radial mini ─────────────────────────────────────────
function MiniGauge({ value, color, size = 80 }: { value: number; color: string; size?: number }) {
  return (
    <div style={{ width: size, height: size }} className="relative flex-shrink-0">
      <SafeResponsiveContainer width="100%" height="100%">
        <RadialBarChart cx="50%" cy="50%" innerRadius="60%" outerRadius="90%"
          startAngle={220} endAngle={-40} data={[{ value, fill: color }]}>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar background={{ fill: "var(--secondary)" }} dataKey="value" cornerRadius={4} />
        </RadialBarChart>
      </SafeResponsiveContainer>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-xs font-black font-mono tabular-nums" style={{ color }}>{value.toFixed(0)}</span>
      </div>
    </div>
  )
}

export function HealthView() {
  const { transactions, accounts, budgets, categories, isAmortizedMode } = useFinance()
  const { formatCurrency } = useCurrency()
  const [tab,         setTab]         = useState("score")
  const [monthOffset, setMonthOffset] = useState(0)
  const [simExtra,    setSimExtra]    = useState("200")
  const [simYears,    setSimYears]    = useState("20")
  const [simRate,     setSimRate]     = useState("7")

  const selectedDate  = useMemo(() => addMonths(new Date(), monthOffset), [monthOffset])
  const selectedStart = useMemo(() => startOfMonth(selectedDate), [selectedDate])
  const selectedEnd   = useMemo(() => endOfMonth(selectedDate),   [selectedDate])
  const selectedMK    = useMemo(() => toMonthKey(selectedDate),   [selectedDate])
  const isFuture      = monthOffset > 0

  // ── Amortizações ─────────────────────────────────────────────
  const amortizedTxs = useMemo((): AmortizedTransaction[] =>
    transactions.filter(t => t.isAmortized && t.totalUnits && t.unitType).map(t => ({
      id: t.id, date: t.date, description: t.description,
      amount: t.amount, type: t.type, category: t.category,
      isAmortized: true as const,
      amortizationType: t.amortizationType || "linear",
      unitType: t.unitType!, totalUnits: t.totalUnits!,
      amortizationStart: t.amortizationStart || t.date,
    })),
  [transactions])

  // ── Txs do mês seleccionado ───────────────────────────────────
  const monthTxs = useMemo(() =>
    transactions.filter(t => {
      try { return isWithinInterval(parseISO(t.date), { start: selectedStart, end: selectedEnd }) } catch { return false }
    }),
  [transactions, selectedStart, selectedEnd])

  // ── Slices amortizados neste mês ──────────────────────────────
  const amortSlicesThisMonth = useMemo(() => {
    let total = 0
    amortizedTxs.forEach(tx => {
      computeAmortizationSlices({
        startDate: tx.amortizationStart || tx.date,
        totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits,
      }).filter(s => s.monthKey === selectedMK).forEach(s => { total += s.amount })
    })
    return total
  }, [amortizedTxs, selectedMK])

  // ── Valores brutos ────────────────────────────────────────────
  const income     = monthTxs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
  const expenseRaw = monthTxs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
  const savings    = monthTxs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0)
  const investment = monthTxs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0)

  // Despesa efectiva (amortizada ou bruta)
  const expense = useMemo(() => {
    if (!isAmortizedMode) return expenseRaw
    const brutoAmort = monthTxs.filter(t => t.type === "expense" && t.isAmortized).reduce((s, t) => s + t.amount, 0)
    return expenseRaw - brutoAmort + amortSlicesThisMonth
  }, [isAmortizedMode, expenseRaw, monthTxs, amortSlicesThisMonth])

  const netWorth = accounts.reduce((s, a) => s + a.balance, 0)

  // ── Média 6 meses (para score) ────────────────────────────────
  const avg6 = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = subMonths(selectedDate, i + 1)
      const start = startOfMonth(d), end = endOfMonth(d)
      const mk = toMonthKey(d)
      const txs = transactions.filter(t => { try { return isWithinInterval(parseISO(t.date), { start, end }) } catch { return false } })
      let exp = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
      if (isAmortizedMode) {
        let slices = 0
        amortizedTxs.forEach(tx => {
          computeAmortizationSlices({ startDate: tx.amortizationStart || tx.date, totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits })
            .filter(s => s.monthKey === mk).forEach(s => { slices += s.amount })
        })
        const bruto = txs.filter(t => t.type === "expense" && t.isAmortized).reduce((s, t) => s + t.amount, 0)
        exp = exp - bruto + slices
      }
      return {
        income:     txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
        expense:    exp,
        savings:    txs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0),
        investment: txs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0),
      }
    }).filter(m => m.income > 0 || m.expense > 0)
    const n = months.length || 1
    return {
      income:     months.reduce((s, m) => s + m.income, 0) / n,
      expense:    months.reduce((s, m) => s + m.expense, 0) / n,
      savings:    months.reduce((s, m) => s + m.savings, 0) / n,
      investment: months.reduce((s, m) => s + m.investment, 0) / n,
    }
  }, [transactions, selectedDate, isAmortizedMode, amortizedTxs])

  const effectiveExpense = Math.max(expense || avg6.expense, 1)
  // Fundo de emergência: média de 6 meses (não o mês parcial em curso) e só liquidez + poupança
  const emergencyExpense = Math.max(avg6.expense || effectiveExpense, 1)
  const emergencyCovered = emergencyCoveredBalance(accounts)
  const effectiveIncome  = Math.max(income  || avg6.income,  1)

  // ── Score components ──────────────────────────────────────────
  const savingsRate    = effectiveIncome > 0 ? ((savings + investment) / effectiveIncome) * 100 : 0
  const savingsScore   = Math.min(savingsRate / 20 * 100, 100)
  const emergencyMonths = emergencyCovered > 0 ? emergencyCovered / emergencyExpense : 0
  const emergencyScore  = Math.min((emergencyMonths / 6) * 100, 100)
  const expenseRatio   = effectiveIncome > 0 ? (effectiveExpense / effectiveIncome) * 100 : 100
  const expenseScore   = Math.max(0, Math.min(100, ((100 - expenseRatio) / 30) * 100))
  const investRate     = effectiveIncome > 0 ? (investment / effectiveIncome) * 100 : 0
  const investScore    = Math.min(investRate / 10 * 100, 100)

  const budgetScore = useMemo(() => {
    if (budgets.length === 0) return 50
    const within = budgets.filter(b => {
      const spent = monthTxs.filter(t => t.type === "expense" && t.category === b.categoryId).reduce((s, t) => s + t.amount, 0)
      return spent <= b.limit
    }).length
    return (within / budgets.length) * 100
  }, [budgets, monthTxs])

  const { ratio: sustRatio } = computeSustainability(effectiveExpense, effectiveIncome)
  const sustScore = Math.max(0, Math.min(100, (1 - sustRatio) * 100))

  const totalScore = isAmortizedMode
    ? Math.round(savingsScore * 0.2 + emergencyScore * 0.2 + sustScore * 0.25 + investScore * 0.2 + budgetScore * 0.15)
    : Math.round(savingsScore * 0.25 + emergencyScore * 0.25 + expenseScore * 0.2 + investScore * 0.15 + budgetScore * 0.15)

  const getColor = (s: number) => s >= 80 ? "#10b981" : s >= 60 ? "#6366f1" : s >= 40 ? "#f59e0b" : "#ef4444"
  const getLabel = (s: number) => s >= 80 ? "Excelente" : s >= 60 ? "Bom" : s >= 40 ? "Razoável" : "A Melhorar"

  // Score history (6 meses) — usa EXATAMENTE a mesma fórmula e pesos
  // do score atual (totalScore), incluindo reconstrução aproximada do
  // património líquido em cada mês passado, para que o último ponto do
  // gráfico bata sempre certo com o número apresentado no topo.
  const scoreHistory = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(selectedDate, 5 - i)
    const start = startOfMonth(d), end = endOfMonth(d)
    const txs = transactions.filter(t => { try { return isWithinInterval(parseISO(t.date), { start, end }) } catch { return false } })
    const inc = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
    const exp = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
    const sav = txs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0)
    const inv = txs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0)
    const effInc = Math.max(inc, 1)
    const effExp = Math.max(exp, 1)

    const monthSavingsRate  = (sav + inv) / effInc * 100
    const monthSavingsScore = Math.min(monthSavingsRate / 20 * 100, 100)
    const monthExpenseRatio = effExp / effInc * 100
    const monthExpenseScore = Math.max(0, Math.min(100, ((100 - monthExpenseRatio) / 30) * 100))
    const monthInvestRate   = inv / effInc * 100
    const monthInvestScore  = Math.min(monthInvestRate / 10 * 100, 100)

    // Saldos por conta reconstruídos no fim desse mês: reverte os movimentos DESDE então até hoje,
    // com a mesma contabilidade do provider (receita +; despesa/poupança/investimento/transferência − na origem; + no destino).
    const deltaSince = new Map<string, number>()
    const addDelta = (id: string, d: number) => deltaSince.set(id, (deltaSince.get(id) ?? 0) + d)
    transactions.forEach(t => {
      let after = false
      try { after = parseISO(t.date) > end } catch { after = false }
      if (!after) return
      if (t.accountId) {
        if (t.type === "income") addDelta(t.accountId, t.amount)
        else if (["expense", "savings", "investment", "transfer"].includes(t.type)) addDelta(t.accountId, -t.amount)
      }
      if (t.toAccountId) addDelta(t.toAccountId, t.amount)
    })
    const coveredThen = emergencyCoveredBalance(accounts.map(a => ({ ...a, balance: a.balance - (deltaSince.get(a.id) ?? 0) })))
    // Despesa de referência: média dos 6 meses anteriores a este mês (igual ao score atual), com fallback ao próprio mês
    const priorMonths = Array.from({ length: 6 }, (_, k) => {
      const pd = subMonths(d, k + 1), ps = startOfMonth(pd), pe = endOfMonth(pd)
      const ptx = transactions.filter(t => { try { return isWithinInterval(parseISO(t.date), { start: ps, end: pe }) } catch { return false } })
      return {
        inc: ptx.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
        exp: ptx.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
      }
    }).filter(m => m.inc > 0 || m.exp > 0)
    const priorExp = priorMonths.length > 0 ? priorMonths.reduce((s, m) => s + m.exp, 0) / priorMonths.length : 0
    const monthEmergencyMonths = coveredThen > 0 ? coveredThen / Math.max(priorExp || effExp, 1) : 0
    const monthEmergencyScore  = Math.min((monthEmergencyMonths / 6) * 100, 100)

    const monthBudgetScore = budgets.length === 0 ? 50 : (() => {
      const within = budgets.filter(b => {
        const spent = txs.filter(t => t.type === "expense" && t.category === b.categoryId).reduce((s, t) => s + t.amount, 0)
        return spent <= b.limit
      }).length
      return (within / budgets.length) * 100
    })()

    const score = Math.round(
      monthSavingsScore * 0.25 + monthEmergencyScore * 0.25 + monthExpenseScore * 0.2 +
      monthInvestScore * 0.15 + monthBudgetScore * 0.15
    )
    return { month: format(d, "MMM", { locale: pt }), score }
  }), [transactions, selectedDate, budgets, accounts])

  const scoreComponents = [
    { label: "Poupança",      score: savingsScore,   icon: PiggyBank, value: `${savingsRate.toFixed(1)}%`,        target: "≥ 20%" },
    { label: "Emergência",    score: emergencyScore, icon: Shield,    value: `${emergencyMonths.toFixed(1)}m`,    target: "≥ 6m" },
    { label: "Despesas",      score: expenseScore,   icon: Wallet,    value: `${expenseRatio.toFixed(1)}%`,       target: "≤ 70%" },
    { label: "Investimento",  score: investScore,    icon: BarChart2, value: `${investRate.toFixed(1)}%`,         target: "≥ 10%" },
    { label: "Orçamentos",    score: budgetScore,    icon: Target,    value: `${budgetScore.toFixed(0)}%`,        target: "100%" },
    ...(isAmortizedMode ? [{ label: "Sustentabilidade", score: sustScore, icon: Layers, value: `${(sustRatio * 100).toFixed(0)}%`, target: "< 70%" }] : []),
  ]

  // ── Métricas avançadas ────────────────────────────────────────

  // Burn Rate: quantos dias/meses o utilizador sobrevive sem rendimento
  const burnRate = useMemo(() => {
    const dailyCost = emergencyExpense / 30.44
    const totalAssets = Math.max(netWorth, 0)
    const daysLeft   = dailyCost > 0 ? totalAssets / dailyCost : Infinity
    const monthsLeft = daysLeft / 30.44
    return { daysLeft: Math.floor(daysLeft), monthsLeft: parseFloat(monthsLeft.toFixed(1)), dailyCost }
  }, [emergencyExpense, netWorth])

  // Zonas de Estilo de Vida
  const zones = useMemo(() => {
    // Sobrevivência: categorias marcadas como essenciais (isEssential).
    // Fallback por ID (categorias antigas sem o campo definido) para não quebrar sem dados.
    const survivalFallback = new Set(["housing", "food", "utilities", "transport", "health"])
    // Conforto: casado por NOME (as categorias da BD têm UUIDs, não IDs semânticos)
    const comfortNames     = new Set(["subscrições", "educação", "vestuário"])
    const isComfort = (t: (typeof monthTxs)[number]) => comfortNames.has((categories.find(c => c.id === t.category)?.name ?? "").toLowerCase())
    const isSurvival = (t: (typeof monthTxs)[number]) => {
      const cat = categories.find(c => c.id === t.category)
      if (cat?.isEssential !== undefined) return cat.isEssential
      return survivalFallback.has(t.category)
    }

    const txsMonth = monthTxs.filter(t => t.type === "expense")
    const survival  = txsMonth.filter(t => isSurvival(t)).reduce((s, t) => s + t.amount, 0)
    const comfort   = txsMonth.filter(t => !isSurvival(t) && isComfort(t)).reduce((s, t) => s + t.amount, 0)
    const aspire    = txsMonth.filter(t => !isSurvival(t) && !isComfort(t)).reduce((s, t) => s + t.amount, 0)

    const afterSurvival = Math.max(effectiveIncome - survival, 0)
    const afterComfort  = Math.max(afterSurvival - comfort, 0)
    const afterAspire   = Math.max(afterComfort - aspire, 0)

    return { survival, comfort, aspire, afterSurvival, afterComfort, afterAspire }
  }, [monthTxs, effectiveIncome, categories])

  // Índice de Liquidez
  const liquidity = useMemo(() => {
    const liquid   = accounts.filter(a => a.type === "checking" || a.type === "cash").reduce((s, a) => s + a.balance, 0)
    const illiquid = accounts.filter(a => a.type === "investment").reduce((s, a) => s + a.balance, 0)
    const savings  = accounts.filter(a => a.type === "savings").reduce((s, a) => s + a.balance, 0)
    // Comprometido: slices amortizados próximos 3 meses
    let committed = 0
    for (let i = 1; i <= 3; i++) {
      const mk = toMonthKey(addMonths(new Date(), i))
      amortizedTxs.forEach(tx => {
        computeAmortizationSlices({ startDate: tx.amortizationStart || tx.date, totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits })
          .filter(s => s.monthKey === mk).forEach(s => { committed += s.amount })
      })
    }
    const ratio = (liquid + savings) > 0 ? liquid / (liquid + savings) : 0
    const emergencyTarget = emergencyExpense * 6
    const emergencyCoverage = emergencyCovered > 0 ? (emergencyCovered / emergencyTarget) * 100 : 0
    return { liquid, illiquid, savings, committed, ratio, emergencyCoverage, emergencyTarget }
  }, [accounts, amortizedTxs, emergencyExpense, emergencyCovered])

  // Radar data
  const radarData = [
    { metric: "Poupança",     value: savingsScore },
    { metric: "Emergência",   value: emergencyScore },
    { metric: "Despesas",     value: expenseScore },
    { metric: "Investimento", value: investScore },
    { metric: "Orçamento",   value: budgetScore },
  ]

  // FIRE
  const fireData = useMemo(() => {
    const annualExp   = emergencyExpense * 12
    const fireNumber  = annualExp * 25
    const monthlyInv  = avg6.savings + avg6.investment
    const progress    = netWorth > 0 ? Math.min((netWorth / fireNumber) * 100, 100) : 0
    const rate        = 0.07 / 12
    let balance = Math.max(netWorth, 0), months = 0
    while (balance < fireNumber && months < 600 && monthlyInv > 0) {
      balance = balance * (1 + rate) + monthlyInv; months++
    }
    const yearsToFire = months < 600 ? months / 12 : null
    const fireDate    = yearsToFire ? addMonths(new Date(), months) : null
    const chartData   = Array.from({ length: Math.min(months || 240, 361) }, (_, i) => {
      if (i % 12 !== 0 && i !== (months || 240)) return null
      let b = Math.max(netWorth, 0)
      for (let m = 0; m <= i; m++) b = b * (1 + rate) + monthlyInv
      return { year: Math.floor(i / 12), patrimony: Math.round(b), fire: Math.round(fireNumber) }
    }).filter(Boolean)
    return { fireNumber, annualExp, progress, yearsToFire, fireDate, monthlyInv, chartData }
  }, [emergencyExpense, avg6, netWorth])

  // Simulador
  const simResult = useMemo(() => {
    const monthly = parseFloat(simExtra) || 0
    const years   = Math.min(Math.max(Math.floor(parseFloat(simYears) || 0), 0), 100)
    const rate    = (parseFloat(simRate) || 7) / 100 / 12
    const months  = years * 12
    let total = 0, invested = 0
    for (let i = 0; i < months; i++) { total = total * (1 + rate) + monthly; invested += monthly }
    const chartData = Array.from({ length: years + 1 }, (_, i) => {
      let b = 0, inv = 0
      for (let m = 0; m < i * 12; m++) { b = b * (1 + rate) + monthly; inv += monthly }
      return { year: i, total: Math.round(b), invested: Math.round(inv) }
    })
    return { total, invested, interest: total - invested, multiplier: invested > 0 ? total / invested : 0, chartData }
  }, [simExtra, simYears, simRate])

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">

      {/* ── Header ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Saúde Financeira</h2>
          <p className="text-sm text-muted-foreground">Diagnóstico dinâmico e projecções</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {isAmortizedMode && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-500/30 bg-violet-500/8 text-xs font-bold text-violet-600">
              <Layers className="h-3.5 w-3.5" /> Lente amortizada activa
            </div>
          )}
          <MonthSelector offset={monthOffset} setOffset={setMonthOffset} />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-card/75 backdrop-blur-xl border border-border/50 rounded-2xl p-1 w-fit max-w-full overflow-x-auto">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cn("flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold rounded-xl transition-all whitespace-nowrap flex-shrink-0",
              tab === t.id ? "bg-background shadow-sm border border-border/40 text-foreground" : "text-muted-foreground hover:text-foreground")}>
            <t.icon className="h-3.5 w-3.5" />{t.label}
          </button>
        ))}
      </div>

      {/* ══ SCORE ══ */}
      {tab === "score" && (
        <div className="space-y-5">
          {/* Hero gauge — instrumento principal */}
          <div className="hud-corner rounded-2xl border border-border/50 shadow-sm overflow-hidden relative"
            style={{ background: "linear-gradient(135deg, var(--sidebar) 0%, color-mix(in srgb, var(--accent) 22%, var(--sidebar)) 50%, var(--sidebar) 100%)" }}>
            <div className="absolute inset-0 opacity-[0.3]" style={{
              backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 23px, color-mix(in srgb, white 4%, transparent) 23px, color-mix(in srgb, white 4%, transparent) 24px)"
            }} />
            <div className="relative p-8">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-center">
                {/* Gauge principal */}
                <div className="flex flex-col items-center">
                  <div className="relative h-52 w-52">
                    {/* Marcas de escala tipo instrumento */}
                    <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
                      {Array.from({ length: 21 }, (_, i) => {
                        const angle = 225 - (i / 20) * 270
                        const rad = (angle * Math.PI) / 180
                        const isMajor = i % 5 === 0
                        const rOuter = 96
                        const rInner = isMajor ? 88 : 92
                        const x1 = 100 + rOuter * Math.cos(rad), y1 = 100 - rOuter * Math.sin(rad)
                        const x2 = 100 + rInner * Math.cos(rad), y2 = 100 - rInner * Math.sin(rad)
                        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                          stroke={i <= (totalScore / 100) * 20 ? getColor(totalScore) : "rgba(255,255,255,0.12)"}
                          strokeWidth={isMajor ? 2 : 1} strokeLinecap="round" />
                      })}
                    </svg>
                    <SafeResponsiveContainer width="100%" height="100%">
                      <RadialBarChart cx="50%" cy="50%" innerRadius="62%" outerRadius="82%"
                        startAngle={225} endAngle={-45} data={[{ value: totalScore, fill: getColor(totalScore) }]}>
                        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                        <RadialBar background={{ fill: "rgba(255,255,255,0.05)" }} dataKey="value" cornerRadius={8} />
                      </RadialBarChart>
                    </SafeResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <div className="text-5xl font-black text-white font-mono tabular-nums" style={{ filter: `drop-shadow(0 0 12px ${getColor(totalScore)}80)` }}>{totalScore}</div>
                      <div className="text-sm text-white/40 mt-0.5 font-mono tabular-nums">/ 100</div>
                    </div>
                  </div>
                  <div className="mt-2 px-4 py-1.5 rounded-full text-sm font-bold font-mono tracking-wide"
                    style={{ background: getColor(totalScore) + "25", color: getColor(totalScore), border: `1px solid ${getColor(totalScore)}40` }}>
                    {getLabel(totalScore)}
                  </div>
                  {isFuture && (
                    <div className="mt-1.5 text-[10px] text-violet-400/70 flex items-center gap-1">
                      <Layers className="h-3 w-3" /> projecção amortizada
                    </div>
                  )}
                </div>

                {/* Componentes */}
                <div className="lg:col-span-2 space-y-3">
                  <div className="text-white/40 text-xs uppercase tracking-widest mb-4">Componentes</div>
                  {scoreComponents.map(c => (
                    <div key={c.label} className="flex items-center gap-3">
                      <div className="h-7 w-7 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ background: getColor(c.score) + "20" }}>
                        <c.icon className="h-3.5 w-3.5" style={{ color: getColor(c.score) }} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-medium text-white/70">{c.label}</span>
                          <span className="text-xs font-black font-mono tabular-nums" style={{ color: getColor(c.score) }}>{c.value}</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.08)" }}>
                          <div className="h-full rounded-full transition-all duration-700"
                            style={{ width: `${c.score}%`, background: getColor(c.score) }} />
                        </div>
                      </div>
                      <div className="text-xs font-black text-white/40 w-7 text-right font-mono tabular-nums">{c.score.toFixed(0)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Evolução + Radar lado a lado */}
            <div className="px-8 pb-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <div className="text-white/30 text-xs uppercase tracking-widest mb-3">Evolução — 6 meses</div>
                <div className="h-20">
                  <SafeResponsiveContainer width="100%" height="100%">
                    <AreaChart data={scoreHistory}>
                      <defs>
                        <linearGradient id="sG" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6366f1" stopOpacity={0.3} />
                          <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="month" tick={{ fontSize: 10, fill: "rgba(255,255,255,0.3)" }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} renderRows={(rows) => rows.map((p, i) => (
                        <p key={i} className="font-semibold font-mono flex items-center justify-between gap-4" style={{ color: p.color || p.stroke }}>
                          <span>Score</span><span>{p.value}/100</span>
                        </p>
                      ))} />} />
                      <Area type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={2} fill="url(#sG)" dot={false} isAnimationActive={false} />
                    </AreaChart>
                  </SafeResponsiveContainer>
                </div>
              </div>
              <div>
                <div className="text-white/30 text-xs uppercase tracking-widest mb-3">Radar de Equilíbrio</div>
                <div className="h-20">
                  <SafeResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="80%">
                      <PolarGrid stroke="rgba(255,255,255,0.1)" />
                      <PolarAngleAxisRadar dataKey="metric" tick={{ fontSize: 8, fill: "rgba(255,255,255,0.4)" }} />
                      <Radar dataKey="value" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} strokeWidth={1.5} />
                    </RadarChart>
                  </SafeResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* Cards dos componentes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {scoreComponents.map(c => {
              const color  = getColor(c.score)
              const isGood = c.score >= 60
              return (
                <div key={c.label} className={cn(
                  "rounded-2xl border p-5 backdrop-blur-xl transition-all duration-200 hover:shadow-md flex items-start gap-4",
                  c.label === "Sustentabilidade" ? "border-violet-500/25 bg-violet-500/5"
                  : isGood ? "border-border/50 bg-card/75 hover:border-border/80" : "border-red-500/25 bg-red-500/[0.03]"
                )}>
                  <MiniGauge value={c.score} color={color} size={64} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-sm">{c.label}</span>
                      <span className="text-lg font-black font-mono tabular-nums" style={{ color }}>{c.value}</span>
                    </div>
                    <div className="text-xs text-muted-foreground mb-2">objectivo: {c.target}</div>
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${c.score}%`, background: color }} />
                    </div>
                    <div className={cn("flex items-center gap-1.5 mt-2 text-xs",
                      isGood ? "text-emerald-600" : "text-amber-600")}>
                      {isGood
                        ? <CheckCircle2 className="h-3 w-3" />
                        : <AlertTriangle className="h-3 w-3" />}
                      <span>{isGood ? "Dentro do objectivo" : "Precisa de atenção"}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Próximos Passos */}
          {scoreComponents.some(c => c.score < 80) && (
            <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5">
              <div className="flex items-center gap-2 mb-4">
                <Zap className="h-4 w-4 text-amber-500" />
                <h3 className="font-bold text-sm">Próximos Passos</h3>
              </div>
              <div className="space-y-2">
                {scoreComponents.filter(c => c.score < 80).sort((a, b) => a.score - b.score).slice(0, 3).map((c, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/40 transition-all">
                    <div className="h-6 w-6 rounded-lg flex items-center justify-center text-xs font-black text-white flex-shrink-0 tabular-nums"
                      style={{ background: getColor(c.score) }}>{i + 1}</div>
                    <div className="flex-1">
                      <div className="text-sm font-semibold">{c.label}</div>
                      <div className="text-xs text-muted-foreground">Actualmente {c.value} · objectivo {c.target}</div>
                    </div>
                    <div className="text-xs font-black font-mono tabular-nums" style={{ color: getColor(c.score) }}>{c.score.toFixed(0)}/100</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══ MÉTRICAS ══ */}
      {tab === "metricas" && (
        <div className="space-y-4">

          {/* Burn Rate */}
          <div className={cn("hud-corner rounded-2xl border border-border/50 shadow-sm p-6 text-white relative overflow-hidden")}
            style={{ background: burnRate.monthsLeft < 3
              ? "linear-gradient(135deg, #7f1d1d, #991b1b)"
              : burnRate.monthsLeft < 6
              ? "linear-gradient(135deg, #78350f, #92400e)"
              : "linear-gradient(120deg, var(--primary) 0%, #0d9488 55%, var(--accent) 140%)" }}>
            <div className="absolute inset-0 opacity-[0.04]"
              style={{ backgroundImage: "radial-gradient(circle,white 1px,transparent 1px)", backgroundSize: "20px 20px" }} />
            <div className="relative">
              <div className="flex items-center gap-2 mb-4">
                <Droplets className={cn("h-5 w-5", burnRate.monthsLeft < 3 ? "text-red-300" : burnRate.monthsLeft < 6 ? "text-amber-300" : "text-slate-300")} />
                <span className="text-white/50 text-xs uppercase tracking-widest">Burn Rate Real</span>
                {isAmortizedMode && <span className="text-[10px] bg-white/10 text-violet-200 px-2 py-0.5 rounded-full font-bold ml-auto">amortizado</span>}
              </div>
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <div className="text-white/40 text-xs uppercase tracking-wider mb-1">Sem Rendimento</div>
                  <div className="text-4xl font-black font-mono tabular-nums">
                    {burnRate.monthsLeft === Infinity ? "∞" : `${burnRate.monthsLeft}m`}
                  </div>
                  <div className="text-white/50 text-sm mt-1 tabular-nums">{burnRate.daysLeft === Infinity ? "—" : `${burnRate.daysLeft} dias`}</div>
                </div>
                <div>
                  <div className="text-white/40 text-xs uppercase tracking-wider mb-1">Custo Diário</div>
                  <div className="text-2xl font-black font-mono tabular-nums">{formatCurrency(burnRate.dailyCost)}</div>
                  <div className="text-white/50 text-sm mt-1">por dia</div>
                </div>
                <div>
                  <div className="text-white/40 text-xs uppercase tracking-wider mb-1">Património</div>
                  <div className="text-2xl font-black font-mono tabular-nums"><SensitiveValue>{formatCurrency(Math.max(netWorth, 0))}</SensitiveValue></div>
                  <div className={cn("text-sm mt-1", burnRate.monthsLeft >= 6 ? "text-emerald-400" : burnRate.monthsLeft >= 3 ? "text-amber-400" : "text-red-400")}>
                    {burnRate.monthsLeft >= 6 ? "✓ Seguro" : burnRate.monthsLeft >= 3 ? "⚠ Atenção" : "✗ Crítico"}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Zonas de Estilo de Vida */}
          <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5">
            <div className="flex items-center gap-2 mb-5">
              <Brain className="h-4 w-4 text-primary" />
              <h3 className="font-bold text-sm">Zonas de Estilo de Vida</h3>
              <span className="text-xs text-muted-foreground ml-auto">Rendimento: <span className="font-mono font-bold tabular-nums">{formatCurrency(effectiveIncome)}</span></span>
            </div>
            <div className="space-y-4">
              {[
                {
                  label: "Sobrevivência",
                  icon: Home,
                  amount: zones.survival,
                  remaining: zones.afterSurvival,
                  color: "#6366f1",
                  desc: "Habitação, alimentação, transporte, saúde",
                  bg: "bg-indigo-500/8 border-indigo-500/20",
                },
                {
                  label: "Conforto",
                  icon: Coffee,
                  amount: zones.comfort,
                  remaining: zones.afterComfort,
                  color: "#f59e0b",
                  desc: "Subscrições, educação, compras",
                  bg: "bg-amber-500/8 border-amber-500/20",
                },
                {
                  label: "Aspiração",
                  icon: Star,
                  amount: zones.aspire,
                  remaining: zones.afterAspire,
                  color: "#10b981",
                  desc: "Lazer, luxo, experiências",
                  bg: "bg-emerald-500/8 border-emerald-500/20",
                },
              ].map((zone, i) => {
                const pct = effectiveIncome > 0 ? Math.min((zone.amount / effectiveIncome) * 100, 100) : 0
                return (
                  <div key={i} className={cn("rounded-xl border p-4", zone.bg)}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="h-8 w-8 rounded-xl flex items-center justify-center" style={{ background: zone.color + "20" }}>
                        <zone.icon className="h-4 w-4" style={{ color: zone.color }} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm">{zone.label}</span>
                          <span className="font-black font-mono" style={{ color: zone.color }}>{formatCurrency(zone.amount)}</span>
                        </div>
                        <span className="text-xs text-muted-foreground">{zone.desc}</span>
                      </div>
                    </div>
                    <div className="h-2 bg-black/10 rounded-full overflow-hidden mb-2">
                      <div className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${pct}%`, background: zone.color }} />
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{pct.toFixed(0)}% do rendimento</span>
                      <span>Sobra: <span className="font-mono font-bold text-foreground">{formatCurrency(zone.remaining)}</span></span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Índice de Liquidez */}
          <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5">
            <div className="flex items-center gap-2 mb-5">
              <Droplets className="h-4 w-4 text-blue-500" />
              <h3 className="font-bold text-sm">Índice de Liquidez</h3>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
              {[
                { label: "Activos Imediatos", value: liquidity.liquid,   icon: Unlock, color: "#10b981", desc: "Conta corrente e cash" },
                { label: "Poupança",          value: liquidity.savings,  icon: PiggyBank, color: "#6366f1", desc: "Contas poupança" },
                { label: "Investimentos",     value: liquidity.illiquid, icon: Lock,   color: "#f59e0b", desc: "Activos não imediatos" },
              ].map((a, i) => (
                <div key={i} className="rounded-2xl border border-border/50 bg-card/50 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <a.icon className="h-3.5 w-3.5" style={{ color: a.color }} />
                    <span className="text-xs font-bold text-muted-foreground">{a.label}</span>
                  </div>
                  <div className="text-xl font-black font-mono tabular-nums" style={{ color: a.color }}>
                    <SensitiveValue>{formatCurrency(a.value)}</SensitiveValue>
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{a.desc}</div>
                </div>
              ))}
            </div>

            {/* Cobertura do fundo de emergência */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Cobertura do fundo de emergência (6 meses)</span>
                <span className="font-mono font-bold text-foreground">{liquidity.emergencyCoverage.toFixed(0)}%</span>
              </div>
              <div className="relative h-3 bg-secondary rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${Math.min(liquidity.emergencyCoverage, 100)}%`,
                    background: liquidity.emergencyCoverage >= 100 ? "#10b981" : liquidity.emergencyCoverage >= 50 ? "#f59e0b" : "#ef4444",
                  }} />
                {/* Tick 50% */}
                <div className="absolute top-0 h-3 w-0.5 bg-border/60" style={{ left: "50%" }} />
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>0</span>
                <span>3 meses · {formatCurrency(liquidity.emergencyTarget * 0.5)}</span>
                <span>6 meses · {formatCurrency(liquidity.emergencyTarget)}</span>
              </div>

              {/* Alerta comprometido amortizado */}
              {isAmortizedMode && liquidity.committed > 0 && (
                <div className="flex items-start gap-2 p-3 rounded-xl border border-violet-500/20 bg-violet-500/6 mt-2">
                  <Layers className="h-3.5 w-3.5 text-violet-500 flex-shrink-0 mt-0.5" />
                  <div className="text-xs text-violet-700">
                    <span className="font-bold">{formatCurrency(liquidity.committed)}</span> dos teus activos líquidos estão comprometidos em amortizações nos próximos 3 meses.
                    Activos efectivamente livres: <span className="font-bold font-mono">{formatCurrency(Math.max(emergencyCovered - liquidity.committed, 0))}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══ FIRE ══ */}
      {tab === "fire" && (
        <div className="space-y-5">
          {/* ── Faixa de instrumento única: 3 métricas hero + 4 auxiliares ── */}
          <div className="hud-corner rounded-2xl border border-border/50 shadow-sm overflow-hidden relative text-white"
            style={{ background: "linear-gradient(120deg, #ea580c 0%, #c2410c 45%, var(--accent) 140%)" }}>
            <div className="relative p-6 pb-4">
              <div className="flex items-center gap-2 mb-4">
                <Flame className="h-4 w-4 text-orange-200" />
                <span className="text-orange-100/70 text-[10px] uppercase tracking-widest font-mono">Financial Independence, Retire Early</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div>
                  <div className="text-orange-100/50 text-[10px] uppercase tracking-wider mb-1 font-mono">Número FIRE</div>
                  <div className="text-3xl font-black font-mono"><SensitiveValue>{formatCurrency(fireData.fireNumber)}</SensitiveValue></div>
                  <div className="text-orange-100/50 text-xs mt-1">25× despesas anuais</div>
                </div>
                <div>
                  <div className="text-orange-100/50 text-[10px] uppercase tracking-wider mb-1 font-mono">Progresso</div>
                  <div className="text-3xl font-black font-mono">{fireData.progress.toFixed(1)}%</div>
                  <div className="h-1.5 bg-white/15 rounded-full overflow-hidden mt-2">
                    <div className="h-full bg-white rounded-full transition-all" style={{ width: `${fireData.progress}%` }} />
                  </div>
                </div>
                <div>
                  <div className="text-orange-100/50 text-[10px] uppercase tracking-wider mb-1 font-mono">Estimativa</div>
                  {fireData.yearsToFire ? (
                    <>
                      <div className="text-3xl font-black font-mono">{fireData.yearsToFire.toFixed(1)}a</div>
                      <div className="text-orange-100/50 text-xs mt-1">
                        {fireData.fireDate ? format(fireData.fireDate, "MMMM yyyy", { locale: pt }) : ""}
                      </div>
                    </>
                  ) : (
                    <div className="text-lg font-black">Aumenta investimentos</div>
                  )}
                </div>
              </div>
            </div>
            <div className="relative flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-white/15 border-t border-white/15">
              {[
                { label: "Investimento/mês", value: formatCurrency(fireData.monthlyInv) },
                { label: "Investimento/ano", value: formatCurrency(fireData.monthlyInv * 12) },
                { label: "Património",       value: formatCurrency(Math.max(netWorth, 0)) },
                { label: "Regra dos 4%",     value: `${formatCurrency(fireData.fireNumber * 0.04)}/a` },
              ].map((k, i) => (
                <div key={i} className="flex-1 p-4">
                  <div className="text-white/50 text-[9px] font-bold uppercase tracking-[0.15em] mb-1 font-mono">{k.label}</div>
                  <div className="text-sm font-black font-mono">{k.value}</div>
                </div>
              ))}
            </div>
          </div>

          {fireData.chartData.length > 1 && (
            <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5">
              <h3 className="font-bold text-sm mb-1">Crescimento do Património</h3>
              <p className="text-xs text-muted-foreground mb-4">Projecção até FIRE (7% retorno)</p>
              <div className="h-56">
                <SafeResponsiveContainer width="100%" height="100%">
                  <AreaChart data={fireData.chartData}>
                    <defs>
                      <linearGradient id="pG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f97316" stopOpacity={0.2} />
                        <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.06} />
                    <XAxis dataKey="year" tickFormatter={v => `A${v}`} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} className="text-muted-foreground" />
                    <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />} />
                    <Area type="monotone" dataKey="patrimony" name="Património" stroke="#f97316" strokeWidth={2.5} fill="url(#pG)" dot={false} isAnimationActive={false} />
                    <Area type="monotone" dataKey="fire" name="Número FIRE" stroke="#ef4444" strokeWidth={1.5} strokeDasharray="5 3" fill="none" dot={false} isAnimationActive={false} />
                  </AreaChart>
                </SafeResponsiveContainer>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5">
            <h3 className="font-bold text-sm mb-4">Variantes FIRE</h3>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {[
                { name: "🥗 Lean FIRE", desc: "Estilo minimalista", multiple: 20, color: "#10b981" },
                { name: "🔥 FIRE Normal", desc: "Manter estilo actual", multiple: 25, color: "#f97316" },
                { name: "💰 Fat FIRE",  desc: "Vida confortável",    multiple: 33, color: "#6366f1" },
              ].map((t, i) => (
                <div key={i} className="p-4 rounded-2xl bg-card/50 border border-border/50">
                  <div className="font-bold text-sm mb-0.5">{t.name}</div>
                  <div className="text-xs text-muted-foreground mb-2">{t.desc}</div>
                  <div className="text-lg font-black font-mono tabular-nums" style={{ color: t.color }}>
                    <SensitiveValue>{formatCurrency(fireData.annualExp * t.multiple)}</SensitiveValue>
                  </div>
                  <div className="text-[10px] text-muted-foreground">{t.multiple}× despesas anuais</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ══ SIMULADOR ══ */}
      {tab === "simulator" && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-6">
            <div className="flex items-center gap-2 mb-5">
              <Calculator className="h-5 w-5 text-primary" />
              <h3 className="font-bold">Simulador de Juros Compostos</h3>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
              {[
                { label: "Investimento Mensal (€)", value: simExtra, setter: setSimExtra },
                { label: "Duração (anos)",          value: simYears, setter: setSimYears },
                { label: "Retorno Anual (%)",       value: simRate,  setter: setSimRate },
              ].map((f, i) => (
                <div key={i}>
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">{f.label}</label>
                  <input type="number" value={f.value} onChange={e => f.setter(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 font-mono" />
                </div>
              ))}
            </div>
            <div className="rounded-2xl p-6 text-white mb-5" style={{ background: "linear-gradient(135deg,#1e1b4b,#312e81)" }}>
              <div className="grid grid-cols-3 gap-4 mb-3">
                {[
                  { label: "Valor Final",     value: formatCurrency(simResult.total),    color: "#a5b4fc", large: true },
                  { label: "Total Investido", value: formatCurrency(simResult.invested), color: "#c7d2fe" },
                  { label: "Juros Ganhos",    value: formatCurrency(simResult.interest), color: "#86efac" },
                ].map((s, i) => (
                  <div key={i} className="text-center">
                    <div className="text-indigo-300/50 text-[10px] uppercase tracking-wider mb-1">{s.label}</div>
                    <div className={cn("font-black font-mono", s.large ? "text-3xl" : "text-xl")} style={{ color: s.color }}>
                      <SensitiveValue>{s.value}</SensitiveValue>
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-center text-indigo-300/60 text-sm">
                Multiplicador: <span className="font-black font-mono text-indigo-300">{simResult.multiplier.toFixed(1)}×</span>
              </div>
            </div>
            <div className="h-52">
              <SafeResponsiveContainer width="100%" height="100%">
                <AreaChart data={simResult.chartData}>
                  <defs>
                    <linearGradient id="tG" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={0.2} /><stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="iG" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a5b4fc" stopOpacity={0.2} /><stop offset="100%" stopColor="#a5b4fc" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.06} />
                  <XAxis dataKey="year" tickFormatter={v => `A${v}`} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} className="text-muted-foreground" />
                  <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />} />
                  <Area type="monotone" dataKey="total"    name="Total"    stroke="#6366f1" strokeWidth={2.5} fill="url(#tG)" dot={false} isAnimationActive={false} />
                  <Area type="monotone" dataKey="invested" name="Investido" stroke="#a5b4fc" strokeWidth={1.5} fill="url(#iG)" dot={false} isAnimationActive={false} />
                </AreaChart>
              </SafeResponsiveContainer>
            </div>
          </div>
          <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5">
            <h3 className="font-bold text-sm mb-4">Cenários Rápidos</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Conservador",    monthly: 50,  years: 30, rate: 4 },
                { label: "Moderado",       monthly: 100, years: 20, rate: 7 },
                { label: "Agressivo",      monthly: 300, years: 15, rate: 10 },
                { label: "FIRE Acelerado", monthly: 600, years: 10, rate: 8 },
              ].map((s, i) => (
                <button key={i}
                  onClick={() => { setSimExtra(s.monthly.toString()); setSimYears(s.years.toString()); setSimRate(s.rate.toString()) }}
                  className="p-3 rounded-2xl border border-border/50 bg-card/50 hover:border-primary/50 hover:bg-primary/5 transition-all text-left">
                  <div className="font-bold text-sm mb-1">{s.label}</div>
                  <div className="text-xs text-muted-foreground font-mono tabular-nums">{s.monthly}€/mês · {s.years}a · {s.rate}%</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
