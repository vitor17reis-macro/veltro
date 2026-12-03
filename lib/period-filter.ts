import { addMonths, startOfMonth } from "date-fns"
import { computeAmortizationSlices, toMonthKey, type AmortizationInput } from "@/lib/amortization"
import type { Transaction } from "@/lib/types"

/** Chaves "YYYY-MM" de todos os meses que o intervalo [start, end] toca. */
function monthKeysInRange(start: Date, end: Date): Set<string> {
  const keys = new Set<string>()
  let cursor = startOfMonth(start)
  while (cursor.getTime() <= end.getTime()) {
    keys.add(toMonthKey(cursor))
    cursor = addMonths(cursor, 1)
  }
  return keys
}

/**
 * Devolve as transações que contam para o intervalo [start, end].
 * Em modo amortizado, cada despesa amortizada entra com a SOMA das suas fatias mensais
 * (computeAmortizationSlices, o mesmo motor da página Análise) nos meses que o intervalo toca;
 * as restantes entram só se a data cair dentro do intervalo.
 * Fonte única desta lógica: usada pelo finance-provider (período atual) e pela Visão Geral (período anterior).
 */
export function filterTransactionsInRange(
  transactions: Transaction[],
  start: Date,
  end: Date,
  amortized: boolean
): Transaction[] {
  const startTime = start.getTime()
  const endTime = end.getTime()
  const keys = amortized ? monthKeysInRange(start, end) : null

  return transactions.reduce((acc, t) => {
    if (keys && t.isAmortized && t.totalUnits && t.unitType && t.amortizationStart) {
      const amount = computeAmortizationSlices({
        startDate: t.amortizationStart,
        totalAmount: t.amount,
        unitType: t.unitType as AmortizationInput["unitType"],
        totalUnits: t.totalUnits,
      })
        .filter(s => keys.has(s.monthKey))
        .reduce((sum, s) => sum + s.amount, 0)
      if (amount > 0) acc.push({ ...t, amount })
    } else {
      const txTime = new Date(t.date).getTime()
      if (txTime >= startTime && txTime <= endTime) acc.push(t)
    }
    return acc
  }, [] as Transaction[])
}
