/**
 * CashBoard — Motor de Analytics
 * Funções puras, sem side-effects, para métricas avançadas de /analise.
 * Consomem Transaction[] / Category[] já carregados pelo FinanceProvider.
 */
import { parseISO, getDay, isWithinInterval, differenceInCalendarDays } from "date-fns"
import type { Transaction, Category, Goal, Debt } from "./types"
import { toMonthKey, type MonthlyBucket } from "./amortization"

/** Mês corrente real (não confundir com o mês que o utilizador está a navegar na UI) — está sempre incompleto e nunca deve entrar em médias/tendências históricas */
function getCurrentRealMonthKey(): string {
  return toMonthKey(new Date())
}

// ── Stress Test Customizável ──────────────────────────────────
export interface StressTestParams {
  incomeDropPct: number   // ex: 20 = -20%
  expenseRisePct: number  // ex: 10 = +10%
}

export function applyCustomStressTest(bucket: MonthlyBucket, params: StressTestParams): MonthlyBucket {
  return {
    income: parseFloat((bucket.income * (1 - params.incomeDropPct / 100)).toFixed(2)),
    expense: parseFloat((bucket.expense * (1 + params.expenseRisePct / 100)).toFixed(2)),
    savings: bucket.savings,
    investment: bucket.investment,
  }
}

// ── Streaks sem gastos discricionários ────────────────────────
export function computeNoSpendStreak(transactions: Transaction[], categories: Category[]): { currentStreak: number; longestStreak: number } {
  const discretionaryCatIds = new Set(categories.filter(c => c.type === "expense" && !c.isEssential).map(c => c.id))
  const daysWithSpend = new Set<string>()
  transactions
    .filter(t => t.type === "expense" && discretionaryCatIds.has(t.category))
    .forEach(t => { try { daysWithSpend.add(t.date.slice(0, 10)) } catch {} })

  // NOTA: daysWithSpend guarda datas locais (t.date.slice(0,10), sem conversão).
  // Usar toISOString() aqui converteria para UTC e desalinharia a chave por um dia
  // perto da meia-noite em fusos horários positivos (ex: Portugal no horário de verão).
  const toLocalDateKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

  const today = new Date()
  let currentStreak = 0
  for (let i = 0; i < 365; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const key = toLocalDateKey(d)
    if (daysWithSpend.has(key)) break
    currentStreak++
  }

  // longest streak histórico (varre datas ordenadas)
  const sortedDates = Array.from(daysWithSpend).sort()
  let longestStreak = 0
  if (sortedDates.length > 0) {
    let gapMax = 0
    for (let i = 1; i < sortedDates.length; i++) {
      const gap = differenceInCalendarDays(parseISO(sortedDates[i]), parseISO(sortedDates[i - 1])) - 1
      if (gap > gapMax) gapMax = gap
    }
    longestStreak = Math.max(gapMax, currentStreak)
  }

  return { currentStreak, longestStreak }
}

// ── Burn Rate por categoria (projeção de estouro no mês) ──────
export interface BurnRateResult {
  categoryId: string
  spent: number
  budget: number
  dailyRate: number
  projectedTotal: number
  willExceed: boolean
  exceedDay: number | null // dia do mês em que estoura, se aplicável
}

export function computeBurnRates(
  transactions: Transaction[],
  categories: Category[],
  selectedStart: Date,
  selectedEnd: Date,
  dayOfMonth: number,
  daysInMonth: number
): BurnRateResult[] {
  const budgetedCats = categories.filter(c => c.budget && c.budget > 0)
  return budgetedCats.map(cat => {
    const spent = transactions
      .filter(t => t.type === "expense" && t.category === cat.id && (() => {
        try { return isWithinInterval(parseISO(t.date), { start: selectedStart, end: selectedEnd }) } catch { return false }
      })())
      .reduce((s, t) => s + t.amount, 0)
    const dailyRate = dayOfMonth > 0 ? spent / dayOfMonth : 0
    const projectedTotal = dailyRate * daysInMonth
    const budget = cat.budget || 0
    const willExceed = budget > 0 && projectedTotal > budget
    const exceedDay = willExceed && dailyRate > 0 ? Math.ceil(budget / dailyRate) : null
    return { categoryId: cat.id, spent, budget, dailyRate, projectedTotal, willExceed, exceedDay }
  })
}

// ── Histograma de valores por transação ───────────────────────
export function computeTransactionHistogram(transactions: Transaction[], type: Transaction["type"] = "expense", bucketCount = 8) {
  const values = transactions.filter(t => t.type === type).map(t => t.amount)
  if (values.length === 0) return []
  const max = Math.max(...values)
  const bucketSize = max / bucketCount || 1
  const buckets = Array.from({ length: bucketCount }, (_, i) => ({
    rangeStart: i * bucketSize,
    rangeEnd: (i + 1) * bucketSize,
    count: 0,
  }))
  values.forEach(v => {
    const idx = Math.min(Math.floor(v / bucketSize), bucketCount - 1)
    buckets[idx].count++
  })
  return buckets
}

// ── Deteção de recorrência não-declarada ──────────────────────
export interface UndeclaredRecurring {
  description: string
  categoryId: string
  occurrences: number
  avgAmount: number
  avgIntervalDays: number
}

export function detectUndeclaredRecurring(transactions: Transaction[]): UndeclaredRecurring[] {
  const groups: Record<string, Transaction[]> = {}
  transactions
    .filter(t => t.type === "expense" && !t.isRecurring)
    .forEach(t => {
      const key = `${t.description.trim().toLowerCase()}__${t.category}`
      if (!groups[key]) groups[key] = []
      groups[key].push(t)
    })

  const results: UndeclaredRecurring[] = []
  Object.values(groups).forEach((txs) => {
    if (txs.length < 3) return
    const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date))
    const intervals: number[] = []
    for (let i = 1; i < sorted.length; i++) {
      try { intervals.push(differenceInCalendarDays(parseISO(sorted[i].date), parseISO(sorted[i - 1].date))) } catch {}
    }
    if (intervals.length === 0) return
    const avgInterval = intervals.reduce((s, v) => s + v, 0) / intervals.length
    const stdInterval = Math.sqrt(intervals.map(v => (v - avgInterval) ** 2).reduce((s, v) => s + v, 0) / intervals.length)
    // regularidade: desvio padrão baixo relativo à média = provável recorrência
    if (stdInterval / avgInterval < 0.35 && avgInterval >= 5 && avgInterval <= 95) {
      const avgAmount = txs.reduce((s, t) => s + t.amount, 0) / txs.length
      results.push({
        description: sorted[0].description,
        categoryId: sorted[0].category,
        occurrences: txs.length,
        avgAmount,
        avgIntervalDays: avgInterval,
      })
    }
  })
  return results.sort((a, b) => b.occurrences - a.occurrences)
}

// ── Weekday vs Weekend split ───────────────────────────────────
export function computeWeekdayWeekendSplit(transactions: Transaction[]) {
  let weekday = 0, weekend = 0, weekdayCount = 0, weekendCount = 0
  transactions.filter(t => t.type === "expense").forEach(t => {
    try {
      const dow = getDay(parseISO(t.date)) // 0=domingo, 6=sábado
      if (dow === 0 || dow === 6) { weekend += t.amount; weekendCount++ }
      else { weekday += t.amount; weekdayCount++ }
    } catch {}
  })
  return {
    weekday, weekend, weekdayCount, weekendCount,
    weekdayAvgPerDay: weekday / 5,
    weekendAvgPerDay: weekend / 2,
  }
}

// ── Progresso de Metas: ritmo atual vs necessário ─────────────
export interface GoalPace {
  goalId: string
  progressPct: number
  monthsRemaining: number | null
  requiredMonthlyPace: number | null
  currentMonthlyPace: number
  onTrack: boolean | null
}

export function computeGoalPace(goal: Goal, transactions: Transaction[]): GoalPace {
  const progressPct = goal.targetAmount > 0 ? (goal.currentAmount / goal.targetAmount) * 100 : 0
  const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0)

  // ritmo atual: média de contribuições dos últimos 3 meses ligadas a esta meta
  const now = new Date()
  const contributions = transactions.filter(t => t.goalId === goal.id)
  const last3MonthsContribs = contributions.filter(t => {
    try { return differenceInCalendarDays(now, parseISO(t.date)) <= 90 } catch { return false }
  })
  const currentMonthlyPace = last3MonthsContribs.reduce((s, t) => s + t.amount, 0) / 3

  let monthsRemaining: number | null = null
  let requiredMonthlyPace: number | null = null
  let onTrack: boolean | null = null

  if (goal.deadline) {
    try {
      const deadline = parseISO(goal.deadline)
      const monthsLeft = Math.max(
        (deadline.getFullYear() - now.getFullYear()) * 12 + (deadline.getMonth() - now.getMonth()),
        0
      )
      monthsRemaining = monthsLeft
      requiredMonthlyPace = monthsLeft > 0 ? remaining / monthsLeft : remaining
      onTrack = currentMonthlyPace >= requiredMonthlyPace
    } catch {}
  }

  return { goalId: goal.id, progressPct, monthsRemaining, requiredMonthlyPace, currentMonthlyPace, onTrack }
}

// ── Painel de Dívidas ───────────────────────────────────────────
export interface DebtSummary {
  totalOwed: number       // devo a outros
  totalOwedToMe: number   // devem-me
  netDebtPosition: number
  estimatedMonthlyInterest: number
  byType: Record<string, number>
}

export function computeDebtSummary(debts: Debt[]): DebtSummary {
  const owed = debts.filter(d => !d.isOwedToMe)
  const owedToMe = debts.filter(d => d.isOwedToMe)
  const totalOwed = owed.reduce((s, d) => s + d.remaining, 0)
  const totalOwedToMe = owedToMe.reduce((s, d) => s + d.remaining, 0)
  const estimatedMonthlyInterest = owed.reduce((s, d) => s + (d.remaining * (d.interestRate / 100) / 12), 0)
  const byType: Record<string, number> = {}
  owed.forEach(d => { byType[d.type] = (byType[d.type] || 0) + d.remaining })
  return {
    totalOwed, totalOwedToMe,
    netDebtPosition: totalOwedToMe - totalOwed,
    estimatedMonthlyInterest,
    byType,
  }
}

// ── What-If: simular corte percentual numa categoria ──────────
export function simulateCategoryCut(monthlyAvgSpend: number, cutPct: number, months = 12) {
  const monthlySaving = monthlyAvgSpend * (cutPct / 100)
  return {
    monthlySaving,
    annualSaving: monthlySaving * 12,
    projectedSaving: monthlySaving * months,
  }
}

// ── Projeção de Património Líquido ─────────────────────────────
export function projectNetWorth(currentNetWorth: number, avgMonthlySavingsRate: number, months: number) {
  const projection: { month: number; value: number }[] = []
  let value = currentNetWorth
  for (let i = 1; i <= months; i++) {
    value += avgMonthlySavingsRate
    projection.push({ month: i, value: parseFloat(value.toFixed(2)) })
  }
  return projection
}

// ── Cumprimento histórico de orçamento (taxa de sucesso) ──────
export function computeBudgetComplianceHistory(
  transactions: Transaction[],
  categories: Category[],
  monthKeys: string[]
) {
  const budgeted = categories.filter(c => c.budget && c.budget > 0)
  return monthKeys.map(mk => {
    let withinBudget = 0
    budgeted.forEach(cat => {
      const spent = transactions
        .filter(t => t.type === "expense" && t.category === cat.id && toMonthKey(parseISO(t.date)) === mk)
        .reduce((s, t) => s + t.amount, 0)
      if (spent <= (cat.budget || 0)) withinBudget++
    })
    return {
      mk,
      compliancePct: budgeted.length > 0 ? (withinBudget / budgeted.length) * 100 : 100,
    }
  })
}

// ─────────────────────────────────────────────────────────────
// ── Motor Inteligente de Projeção ────────────────────────────
// Aprende com o histórico real: tendência, volatilidade, outliers.
// ─────────────────────────────────────────────────────────────

/** Regressão linear simples (mínimos quadrados). Devolve slope (por unidade de x) e intercept. */
export function linearRegression(values: number[]): { slope: number; intercept: number } {
  const n = values.length
  if (n < 2) return { slope: 0, intercept: values[0] || 0 }
  const xs = values.map((_, i) => i)
  const sumX = xs.reduce((s, x) => s + x, 0)
  const sumY = values.reduce((s, y) => s + y, 0)
  const sumXY = xs.reduce((s, x, i) => s + x * values[i], 0)
  const sumXX = xs.reduce((s, x) => s + x * x, 0)
  const denom = n * sumXX - sumX * sumX
  if (denom === 0) return { slope: 0, intercept: sumY / n }
  const slope = (n * sumXY - sumX * sumY) / denom
  const intercept = (sumY - slope * sumX) / n
  return { slope, intercept }
}

/** Desvio padrão amostral */
export function stdDev(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((s, v) => s + v, 0) / values.length
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1)
  return Math.sqrt(variance)
}

/** Remove outliers usando IQR (Interquartile Range) — evita que um mês atípico (ex: compra grande) distorça a baseline */
export function trimOutliers(values: number[]): number[] {
  if (values.length < 4) return values
  const sorted = [...values].sort((a, b) => a - b)
  const q1 = sorted[Math.floor(sorted.length * 0.25)]
  const q3 = sorted[Math.floor(sorted.length * 0.75)]
  const iqr = q3 - q1
  const lower = q1 - 1.5 * iqr
  const upper = q3 + 1.5 * iqr
  const filtered = values.filter(v => v >= lower && v <= upper)
  return filtered.length >= 3 ? filtered : values // salvaguarda: não filtrar demasiado com poucos dados
}

/** Média móvel ponderada: meses recentes pesam mais (peso linear crescente) */
export function weightedRecentAverage(values: number[]): number {
  if (values.length === 0) return 0
  const weights = values.map((_, i) => i + 1) // 1, 2, 3... mais recente = maior peso
  const totalWeight = weights.reduce((s, w) => s + w, 0)
  const weightedSum = values.reduce((s, v, i) => s + v * weights[i], 0)
  return weightedSum / totalWeight
}

export interface MonthlyBalancePoint {
  mk: string
  balance: number
  income: number
  expense: number
  isFuture: boolean
}

export interface SmartProjectionResult {
  months: {
    month: number
    likely: number
    optimistic: number
    pessimistic: number
  }[]
  trendPerMonth: number       // tendência real (€/mês) detetada
  volatility: number          // desvio padrão mensal do saldo histórico
  confidence: "alta" | "media" | "baixa" // baseado em quantos meses de dados válidos existem
  baselineMonthly: number     // média ponderada usada como ponto de partida
}

/**
 * Completa o mês corrente com base no ritmo real: separa despesas fixas (já pagas)
 * de variáveis (extrapoladas ao ritmo diário atual). Para receitas/poupança/investimento,
 * assume que se ainda não atingiste a tua média histórica, o resto ainda está para chegar
 * (ex: salário em lump-sum a meio do mês) — nunca assume que já recebeste tudo o que vais receber.
 */
export interface CurrentMonthEstimate {
  actualIncome: number
  actualExpense: number
  actualSavings: number
  actualInvestment: number
  projectedIncome: number
  projectedExpense: number
  projectedSavings: number
  projectedInvestment: number
  projectedNet: number
  actualNetSoFar: number
  dayOfMonth: number
  daysInMonth: number
  /** true se o rendimento está atrasado face ao padrão habitual — sinal de risco real */
  incomeDelayed: boolean
  incomeDelayedDetail: string | null
  pendingRecurringTotal: number
  pendingRecurringItems: PendingRecurringExpense[]
  /** true se o ritmo de despesa deste mês já está claramente acima do normal — sinal de risco real, não ruído */
  paceAlert: boolean
  naiveProjectedExpense: number
}

export function estimateCurrentMonthCompletion(
  transactions: Transaction[],
  monthStart: Date,
  monthEnd: Date,
  today: Date,
  avgHistoricalIncome: number,
  avgHistoricalSavings: number,
  avgHistoricalInvestment: number,
  incomePattern: IncomeArrivalPattern,
  pendingRecurring: PendingRecurringExpense[],
  avgHistoricalExpense: number = 0
): CurrentMonthEstimate {
  const dayOfMonth = today.getDate()
  const daysInMonth = monthEnd.getDate()

  const monthTxs = transactions.filter(t => {
    try { return isWithinInterval(parseISO(t.date), { start: monthStart, end: monthEnd }) } catch { return false }
  })

  const actualIncome = monthTxs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
  const actualExpense = monthTxs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
  const actualSavings = monthTxs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0)
  const actualInvestment = monthTxs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0)

  // ── Despesas: fixas (recorrentes já pagas) + variáveis extrapoladas ao ritmo diário
  //    + compromissos recorrentes conhecidos que ainda não foram pagos este mês (quase certos)
  const expenseTxs = monthTxs.filter(t => t.type === "expense")
  const fixedSpentAlready = expenseTxs.filter(t => t.isRecurring).reduce((s, t) => s + t.amount, 0)
  const variableTxs = expenseTxs.filter(t => !t.isRecurring)
  const variableSpent = variableTxs.reduce((s, t) => s + t.amount, 0)

  // O que já foi gasto (incluindo imprevistos/outliers) é um FACTO — já aconteceu, não se "revalida".
  // Só o que falta prever (dias restantes) deve excluir outliers deste mês, porque não há razão
  // para assumir que despesas pontuais se repetem no resto do mês.
  const normalVariableAmounts = trimOutliers(variableTxs.map(t => t.amount))
  const normalVariableSpent = normalVariableAmounts.reduce((s, v) => s + v, 0)
  const normalDailyRateThisMonth = dayOfMonth > 0 ? normalVariableSpent / dayOfMonth : 0

  // Ritmo diário histórico "normal" (média total do mês / dias do mês) como referência de calibração
  const historicalDailyRate = daysInMonth > 0 ? avgHistoricalExpense / daysInMonth : 0

  // Combina o ritmo normal já observado este mês com o ritmo histórico — dá mais peso ao histórico
  // quando ainda há poucos dias de dados este mês (evita ruído no início do mês)
  const daysWeight = daysInMonth > 0 ? Math.min(dayOfMonth / 10, 1) : 0 // estabiliza após ~10 dias
  const blendedDailyRate = historicalDailyRate > 0
    ? daysWeight * normalDailyRateThisMonth + (1 - daysWeight) * historicalDailyRate
    : normalDailyRateThisMonth

  const remainingDays = Math.max(daysInMonth - dayOfMonth, 0)
  const pendingRecurringTotal = pendingRecurring.reduce((s, p) => s + p.expectedAmount, 0)

  // Extrapolação ingénua (para referência/comparação): ritmo total real × dias restantes
  const naiveDailyRate = dayOfMonth > 0 ? variableSpent / dayOfMonth : 0
  const naiveProjectedExpense = fixedSpentAlready + naiveDailyRate * daysInMonth + pendingRecurringTotal

  // Projeção real: o que já foi gasto (facto) + o que falta ao ritmo normal (sem outliers) + compromissos pendentes
  const projectedExpense = actualExpense + blendedDailyRate * remainingDays + pendingRecurringTotal

  // Sinal de risco: se o ritmo NORMAL (sem outliers) já está acima do histórico, é um alerta real
  // (distingue de um mês só com um imprevisto pontual, que não deve gerar alarme)
  const paceAlert = normalDailyRateThisMonth > historicalDailyRate * 1.3 && historicalDailyRate > 0

  // ── Receita: assume-se sempre que a média histórica ainda vai chegar este mês
  //    (a projeção nunca deve "desistir" do rendimento esperado a meio do mês).
  //    "incomeDelayed" é só um AVISO informativo — não desconta a projeção.
  const projectedIncome = Math.max(actualIncome, avgHistoricalIncome)

  let incomeDelayed = false
  let incomeDelayedDetail: string | null = null
  if (actualIncome < avgHistoricalIncome * 0.9 && incomePattern.hasPattern && incomePattern.typicalDay !== null) {
    const deadline = incomePattern.typicalDay + incomePattern.toleranceDays
    if (dayOfMonth > deadline) {
      incomeDelayed = true
      incomeDelayedDetail = `Costumas receber por volta do dia ${incomePattern.typicalDay}, já é dia ${dayOfMonth} e só entraram ${actualIncome.toFixed(0)}€. A projeção assume que ainda vai chegar, mas vale a pena confirmar.`
    }
  }

  const projectedSavings = Math.max(actualSavings, avgHistoricalSavings)
  const projectedInvestment = Math.max(actualInvestment, avgHistoricalInvestment)

  // Poupança/investimento NÃO reduzem o património — ficam lá, só mudam de forma.
  // O crescimento real do património é receita - despesa.
  const projectedNet = projectedIncome - projectedExpense
  const actualNetSoFar = actualIncome - actualExpense

  return {
    actualIncome, actualExpense, actualSavings, actualInvestment,
    projectedIncome, projectedExpense, projectedSavings, projectedInvestment,
    projectedNet, actualNetSoFar, dayOfMonth, daysInMonth,
    incomeDelayed, incomeDelayedDetail, pendingRecurringTotal, pendingRecurringItems: pendingRecurring,
    paceAlert, naiveProjectedExpense,
  }
}

/**
 * Projeção inteligente de património — ancorada no fim do mês corrente (não em "hoje").
 *
 * Mês 1 do gráfico = fim do mês corrente, calculado com estimateCurrentMonthCompletion
 * (ritmo real de gastos + expectativa de receita ainda não recebida).
 * Meses seguintes = tendência real dos últimos meses FECHADOS (regressão + média ponderada),
 * com banda de confiança que alarga com o tempo (incerteza cresce).
 */
export function projectNetWorthSmart(
  currentNetWorth: number,
  monthlyBalances: MonthlyBalancePoint[],
  monthsAhead: number,
  currentMonthEstimate: CurrentMonthEstimate | null
): SmartProjectionResult {
  const currentMk = getCurrentRealMonthKey()
  const validMonths = monthlyBalances.filter(m => !m.isFuture && m.mk !== currentMk && (m.income > 0 || m.expense > 0))
  // IMPORTANTE: usamos receita-despesa (não "balance"), porque poupança/investimento
  // não saem do património — só mudam de forma dentro dele. Subtraí-los duplicava a perda.
  const rawBalances = validMonths.map(m => m.income - m.expense)

  const confidence: SmartProjectionResult["confidence"] =
    validMonths.length >= 8 ? "alta" : validMonths.length >= 4 ? "media" : "baixa"

  const trimmed = rawBalances.length > 0 ? trimOutliers(rawBalances) : []
  const { slope } = trimmed.length > 0 ? linearRegression(trimmed) : { slope: 0 }
  const weightedAvg = trimmed.length > 0 ? weightedRecentAverage(trimmed) : 0
  const historicalVolatility = trimmed.length > 0 ? stdDev(trimmed) : 0
  const baselineMonthly = weightedAvg * 0.6 + (weightedAvg + slope) * 0.4

  // Âncora: fim do mês corrente calculado com o ritmo real, não o património de hoje estático
  const remainingThisMonth = currentMonthEstimate
    ? currentMonthEstimate.projectedNet - currentMonthEstimate.actualNetSoFar
    : 0
  const endOfCurrentMonth = currentNetWorth + remainingThisMonth

  const months: SmartProjectionResult["months"] = []

  // Mês 1: fim do mês corrente — sem banda (é uma extrapolação de curto prazo, dias, não meses)
  const monthOneBand = historicalVolatility * 0.3
  months.push({
    month: 1,
    likely: parseFloat(endOfCurrentMonth.toFixed(2)),
    optimistic: parseFloat((endOfCurrentMonth + monthOneBand).toFixed(2)),
    pessimistic: parseFloat((endOfCurrentMonth - monthOneBand).toFixed(2)),
  })

  // Meses seguintes: partem do fim do mês corrente, com a tendência histórica real
  for (let i = 2; i <= monthsAhead; i++) {
    const monthsFromAnchor = i - 1
    const band = historicalVolatility * Math.sqrt(monthsFromAnchor) * 0.8
    const likely = endOfCurrentMonth + baselineMonthly * monthsFromAnchor
    months.push({
      month: i,
      likely: parseFloat(likely.toFixed(2)),
      optimistic: parseFloat((likely + band).toFixed(2)),
      pessimistic: parseFloat((likely - band).toFixed(2)),
    })
  }

  return {
    months,
    trendPerMonth: parseFloat(baselineMonthly.toFixed(2)),
    volatility: parseFloat(historicalVolatility.toFixed(2)),
    confidence,
    baselineMonthly,
  }
}

/** Volatilidade real de income/expense — usada para calibrar o stress test a algo realista para o utilizador */
export function computeHistoricalVolatility(monthlyBuckets: { mk?: string; income: number; expense: number }[]) {
  const currentMk = getCurrentRealMonthKey()
  const completedBuckets = monthlyBuckets.filter(b => b.mk !== currentMk)
  const incomes = completedBuckets.map(b => b.income).filter(v => v > 0)
  const expenses = completedBuckets.map(b => b.expense).filter(v => v > 0)
  const incomeStd = stdDev(incomes)
  const expenseStd = stdDev(expenses)
  const incomeMean = incomes.reduce((s, v) => s + v, 0) / (incomes.length || 1)
  const expenseMean = expenses.reduce((s, v) => s + v, 0) / (expenses.length || 1)
  return {
    incomeVolatilityPct: incomeMean > 0 ? Math.round((incomeStd / incomeMean) * 100) : 0,
    expenseVolatilityPct: expenseMean > 0 ? Math.round((expenseStd / expenseMean) * 100) : 0,
    // sugestão de stress calibrada: pelo menos 1 desvio-padrão histórico, com mínimo de 10%
    suggestedIncomeDropPct: incomeMean > 0 ? Math.max(10, Math.round((incomeStd / incomeMean) * 100)) : 20,
    suggestedExpenseRisePct: expenseMean > 0 ? Math.max(5, Math.round((expenseStd / expenseMean) * 100)) : 10,
  }
}

/**
 * Tendência da taxa de poupança e investimento (% do rendimento) ao longo dos meses fechados.
 * Mais informativo que olhar só para valores absolutos — revela se estás a melhorar
 * a tua disciplina financeira independentemente de flutuações no rendimento.
 */
export function computeSavingsInvestmentTrend(monthlyBalances: MonthlyBalancePoint[]) {
  const currentMk = getCurrentRealMonthKey()
  const completed = monthlyBalances.filter(m => !m.isFuture && m.mk !== currentMk && m.income > 0)
  if (completed.length < 2) return { savingsRateTrend: 0, avgSavingsRate: 0, sampleSize: completed.length }

  const savingsRates = completed.map(m => ((m.income - m.expense) / m.income) * 100)
  const { slope } = linearRegression(savingsRates)
  const avgSavingsRate = savingsRates.reduce((s, v) => s + v, 0) / savingsRates.length

  return {
    savingsRateTrend: parseFloat(slope.toFixed(2)), // pontos percentuais por mês
    avgSavingsRate: parseFloat(avgSavingsRate.toFixed(1)),
    sampleSize: completed.length,
  }
}

// ─────────────────────────────────────────────────────────────
// ── Padrão de Chegada de Rendimento ──────────────────────────
// Aprende QUANDO costumas receber, para distinguir "ainda não
// chegou" de "pode não vir este mês" — isto é um sinal de risco
// real, não só um detalhe estatístico.
// ─────────────────────────────────────────────────────────────

export interface IncomeArrivalPattern {
  hasPattern: boolean
  typicalDay: number | null
  consistency: "alta" | "media" | "baixa"
  toleranceDays: number
}

export function detectIncomeArrivalPattern(transactions: Transaction[]): IncomeArrivalPattern {
  const currentMk = getCurrentRealMonthKey()
  const incomeDays: number[] = []
  transactions
    .filter(t => t.type === "income" && toMonthKey(parseISO(t.date)) !== currentMk) // exclui mês corrente (incompleto)
    .forEach(t => { try { incomeDays.push(parseISO(t.date).getDate()) } catch {} })

  if (incomeDays.length < 3) {
    return { hasPattern: false, typicalDay: null, consistency: "baixa", toleranceDays: 5 }
  }

  const sorted = [...incomeDays].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  const sd = stdDev(incomeDays)

  const consistency: IncomeArrivalPattern["consistency"] = sd <= 3 ? "alta" : sd <= 7 ? "media" : "baixa"
  const hasPattern = sd <= 10
  const toleranceDays = Math.max(3, Math.round(sd))

  return { hasPattern, typicalDay: median, consistency, toleranceDays }
}

/**
 * Deteta despesas recorrentes que historicamente acontecem todos os meses
 * numa dada categoria, mas que AINDA NÃO ocorreram este mês.
 * Estes são "compromissos conhecidos" — não são estatística, são factos
 * quase certos (ex: renda que ainda não foi paga este mês).
 */
export interface PendingRecurringExpense {
  categoryId: string
  expectedAmount: number
  monthsObserved: number
}

export function detectPendingRecurringExpenses(
  transactions: Transaction[],
  monthKeys: string[] // meses fechados a considerar como histórico
): PendingRecurringExpense[] {
  const currentMk = getCurrentRealMonthKey()
  const historicalMonths = monthKeys.filter(mk => mk !== currentMk)

  // Para cada categoria com transações recorrentes, calcular em quantos meses históricos apareceu e o valor médio
  const catMonthAmounts: Record<string, Record<string, number>> = {}
  transactions
    .filter(t => t.type === "expense" && t.isRecurring)
    .forEach(t => {
      try {
        const mk = toMonthKey(parseISO(t.date))
        if (!historicalMonths.includes(mk)) return
        if (!catMonthAmounts[t.category]) catMonthAmounts[t.category] = {}
        catMonthAmounts[t.category][mk] = (catMonthAmounts[t.category][mk] || 0) + t.amount
      } catch {}
    })

  // Categorias já pagas este mês (não estão pendentes)
  const paidThisMonthCats = new Set(
    transactions
      .filter(t => t.type === "expense" && t.isRecurring && (() => { try { return toMonthKey(parseISO(t.date)) === currentMk } catch { return false } })())
      .map(t => t.category)
  )

  const results: PendingRecurringExpense[] = []
  Object.entries(catMonthAmounts).forEach(([catId, monthMap]) => {
    const monthsObserved = Object.keys(monthMap).length
    // só considerar "recorrente confiável" se apareceu em pelo menos metade dos meses históricos observados (mín. 2)
    if (monthsObserved < 2 || monthsObserved < historicalMonths.length * 0.5) return
    if (paidThisMonthCats.has(catId)) return // já foi pago este mês
    const avgAmount = Object.values(monthMap).reduce((s, v) => s + v, 0) / monthsObserved
    results.push({ categoryId: catId, expectedAmount: parseFloat(avgAmount.toFixed(2)), monthsObserved })
  })

  return results
}
