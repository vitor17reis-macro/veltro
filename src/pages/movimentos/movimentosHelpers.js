import { computeAmortizationSlices, unitsToDurationMonths } from "../../../lib/amortization";

export const TYPE_META = {
  income:     { label: "Receita",      colorKey: "green" },
  expense:    { label: "Despesa",      colorKey: "rose" },
  savings:    { label: "Poupança",     colorKey: "cyan" },
  investment: { label: "Investimento", colorKey: "violet" },
};

export const QUICK_AMOUNTS = [5, 10, 20, 50, 100, 200, 500];

export const UNIT_OPTIONS = [
  { value: "months",     label: "Meses",     factor: 1 },
  { value: "years",      label: "Anos",      factor: 12 },
  { value: "weeks",      label: "Semanas",   factor: 12 / 52 },
  { value: "fortnights", label: "Quinzenas", factor: 12 / 26 },
  { value: "days",       label: "Dias",      factor: 1 / 30 },
];

export function unitsToMonths(units, unitType) {
  return Math.max(0.5, unitsToDurationMonths(Number(units) || 1, unitType || "months"));
}

export function calcFV(pv, rate, years) {
  return pv * Math.pow(1 + rate, years);
}

// Calcula fatias mensais de uma transação amortizada via motor canónico lib/amortization.ts
export function getAmortizedSliceForYm(tx, targetYm) {
  if (!tx.is_amortized || !tx.total_units || Number(tx.total_units) <= 0) return 0;
  const startDate = tx.amortization_start || tx.date;
  if (!startDate || !targetYm) return 0;
  const slices = computeAmortizationSlices({
    startDate,
    totalAmount: Number(tx.amount) || 0,
    unitType: tx.unit_type || "months",
    totalUnits: Number(tx.total_units) || 1,
  });
  const match = slices.find(s => s.monthKey === targetYm);
  return match ? match.amount : 0;
}
