/**
 * CashBoard — Motor de Amortização Híbrida
 * Camada Virtual de Projeção: nunca altera dados bancários reais.
 * Toda a lógica é pura (sem side-effects) e testável isoladamente.
 */

export interface AmortizationSlice {
  /** Mês no formato "YYYY-MM" */
  monthKey: string
  /** Valor imputado a este mês (pro-rata ou cheio) */
  amount: number
  /** true se é o primeiro slice (mês de desembolso original) */
  isOrigin: boolean
  /** true se é o último slice do ciclo */
  isLast: boolean
  /** Índice do slice (0-based) */
  index: number
  /** Total de slices neste ciclo */
  totalSlices: number
}

export interface AmortizationInput {
  /** Data de início do ciclo (ISO string ou Date) */
  startDate: string | Date
  /** Valor total pago */
  totalAmount: number
  /**
   * Tipo de unidade:
   * - "months"    → totalUnits já são meses comerciais
   * - "weeks"     → semanas (7 dias)
   * - "fortnights"→ quinzenas (15 dias)
   * - "days"      → dias exactos
   * - "years"     → anos
   */
  unitType: "months" | "weeks" | "fortnights" | "days" | "years"
  /** Número de unidades da promoção/contrato */
  totalUnits: number
}

const COMMERCIAL_MONTH = 30.44 // dias por mês comercial

/** Converte unidades para duração em meses comerciais */
export function unitsToDurationMonths(units: number, unitType: AmortizationInput["unitType"]): number {
  switch (unitType) {
    case "months":     return units
    case "years":      return units * 12
    case "weeks":      return (units * 7) / COMMERCIAL_MONTH
    case "fortnights": return (units * 15) / COMMERCIAL_MONTH
    case "days":       return units / COMMERCIAL_MONTH
  }
}

/** Formata uma Date para "YYYY-MM" */
export function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

/** Devolve o primeiro dia do mês seguinte */
function nextMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 1)
}

/**
 * Calcula a série de slices de amortização pro-rata.
 *
 * Exemplo: Seguro anual 1200€ começa a 15 de Março
 *   → Março:  50€  (15 dias em 30.44 ≈ 0.493 × 100€)
 *   → Abr–Fev: 100€/mês (11 meses cheios)
 *   → Março seguinte: 50€ (resto)
 */
export function computeAmortizationSlices(input: AmortizationInput): AmortizationSlice[] {
  const { startDate, totalAmount, unitType, totalUnits } = input
  const start = typeof startDate === "string" ? new Date(startDate) : startDate

  // Duração total em dias
  const durationMonths = unitsToDurationMonths(totalUnits, unitType)
  const durationDays = (durationMonths * COMMERCIAL_MONTH) || COMMERCIAL_MONTH

  // Custo diário
  const dailyRate = totalAmount / durationDays

  const slices: AmortizationSlice[] = []
  let cursor = new Date(start)
  let daysRemaining = durationDays

  while (daysRemaining > 0.01) {
    // Dias até ao fim deste mês
    const firstOfNext = nextMonth(cursor)
    const daysUntilEndOfMonth =
      (firstOfNext.getTime() - cursor.getTime()) / (1000 * 60 * 60 * 24)

    const daysInThisSlice = Math.min(daysUntilEndOfMonth, daysRemaining)
    const sliceAmount = parseFloat((dailyRate * daysInThisSlice).toFixed(2))

    slices.push({
      monthKey: toMonthKey(cursor),
      amount: sliceAmount,
      isOrigin: slices.length === 0,
      isLast: false, // será marcado abaixo
      index: slices.length,
      totalSlices: 0, // será preenchido abaixo
    })

    daysRemaining -= daysInThisSlice
    cursor = firstOfNext
  }

  // Corrigir arredondamentos no último slice
  if (slices.length > 0) {
    const sumSoFar = slices.reduce((s, sl) => s + sl.amount, 0)
    const diff = parseFloat((totalAmount - sumSoFar).toFixed(2))
    slices[slices.length - 1].amount = parseFloat(
      (slices[slices.length - 1].amount + diff).toFixed(2)
    )
    slices[slices.length - 1].isLast = true
  }

  // Preencher totalSlices em todos
  const total = slices.length
  return slices.map(s => ({ ...s, totalSlices: total }))
}

/**
 * Aplica a máscara de amortização sobre os dados mensais brutos.
 *
 * Para cada transação amortizada:
 *   1. Remove o seu valor total do mês de origem
 *   2. Injeta os slices nos meses correspondentes
 *
 * Retorna um Map<"YYYY-MM", { expense, income, savings, investment }> com os valores corrigidos.
 */
export interface MonthlyBucket {
  income: number
  expense: number
  savings: number
  investment: number
}

export interface AmortizedTransaction {
  id: string
  date: string
  description: string
  amount: number
  type: string
  category: string
  isAmortized: true
  amortizationType: string
  unitType: AmortizationInput["unitType"]
  totalUnits: number
  amortizationStart: string
}

export function buildAmortizedMonthlyMap(
  rawMonthlyMap: Map<string, MonthlyBucket>,
  amortizedTxs: AmortizedTransaction[]
): Map<string, MonthlyBucket> {
  // Deep clone
  const result = new Map<string, MonthlyBucket>()
  rawMonthlyMap.forEach((v, k) => result.set(k, { ...v }))

  for (const tx of amortizedTxs) {
    const originKey = toMonthKey(new Date(tx.date))
    const slices = computeAmortizationSlices({
      startDate: tx.amortizationStart || tx.date,
      totalAmount: tx.amount,
      unitType: tx.unitType,
      totalUnits: tx.totalUnits,
    })

    // 1. Remover o valor total do mês de origem
    const origin = result.get(originKey)
    if (origin) {
      const field = tx.type as keyof MonthlyBucket
      if (field in origin) {
        origin[field] = Math.max(0, origin[field] - tx.amount)
        result.set(originKey, origin)
      }
    }

    // 2. Injectar slices
    for (const slice of slices) {
      const bucket = result.get(slice.monthKey) ?? { income: 0, expense: 0, savings: 0, investment: 0 }
      const field = tx.type as keyof MonthlyBucket
      if (field in bucket) {
        bucket[field] = parseFloat((bucket[field] + slice.amount).toFixed(2))
      }
      result.set(slice.monthKey, bucket)
    }
  }

  return result
}

/**
 * Stress test: aplica máscaras matemáticas hipotéticas.
 * +10% em despesas variáveis (não-housing), -20% no rendimento.
 */
export function applyStressTest(bucket: MonthlyBucket): MonthlyBucket {
  return {
    income:     parseFloat((bucket.income * 0.8).toFixed(2)),   // -20%
    expense:    parseFloat((bucket.expense * 1.1).toFixed(2)),  // +10%
    savings:    bucket.savings,
    investment: bucket.investment,
  }
}

/**
 * Cálculo do Custo de Oportunidade (Juros Compostos)
 * FV = P × (1 + r)^n
 */
export function futureValue(principal: number, annualRate: number, years: number): number {
  return parseFloat((principal * Math.pow(1 + annualRate, years)).toFixed(2))
}

/**
 * Fundo de Emergência: soma média dos últimos N meses × meses de reserva
 * Usa os valores amortizados se disponíveis.
 */
export function computeEmergencyFund(
  monthlyBuckets: Map<string, MonthlyBucket>,
  lookbackMonths = 6,
  reserveMonths = 6
): { monthlyCost: number; target: number } {
  const now = new Date()
  const keys: string[] = []
  for (let i = lookbackMonths - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    keys.push(toMonthKey(d))
  }

  const validBuckets = keys
    .map(k => monthlyBuckets.get(k))
    .filter((b): b is MonthlyBucket => !!b && b.expense > 0)

  if (validBuckets.length === 0) return { monthlyCost: 0, target: 0 }

  const totalCost = validBuckets.reduce((s, b) => s + b.expense, 0)
  const monthlyCost = parseFloat((totalCost / validBuckets.length).toFixed(2))
  return { monthlyCost, target: parseFloat((monthlyCost * reserveMonths).toFixed(2)) }
}

/**
 * Semáforo de Sustentabilidade
 * Rácio = custoVida / rendimentoMédio
 * Verde < 0.7, Amarelo 0.7–0.9, Vermelho > 0.9
 */
export type SustainabilityStatus = "green" | "yellow" | "red"

export function computeSustainability(
  avgMonthlyExpense: number,
  avgMonthlyIncome: number
): { ratio: number; status: SustainabilityStatus } {
  if (avgMonthlyIncome <= 0) return { ratio: 1, status: "red" }
  const ratio = avgMonthlyExpense / avgMonthlyIncome
  const status: SustainabilityStatus = ratio < 0.7 ? "green" : ratio < 0.9 ? "yellow" : "red"
  return { ratio: parseFloat(ratio.toFixed(4)), status }
}
