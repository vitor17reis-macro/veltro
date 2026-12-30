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

// Estatísticas agregadas do período (com suporte a Lente Amortizada)
export function computeMonthStats({ filteredTxs, allTransactions, selectedYm, ymOptions, isAmortizedMode }) {
  let inc = 0, expRaw = 0, sav = 0, inv = 0;
  filteredTxs.forEach(t => {
    const a = Number(t.amount) || 0;
    if (t.type === "income") inc += a;
    else if (t.type === "expense") expRaw += a;
    else if (t.type === "savings") sav += a;
    else if (t.type === "investment") inv += a;
  });

  let expAmort = expRaw;
  if (selectedYm && selectedYm !== "all") {
    let targetYms = [];
    if (selectedYm.startsWith("year:")) {
      const y = selectedYm.slice(5);
      if (/^\d{4}$/.test(y)) {
        targetYms = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);
      }
    } else if (selectedYm === "last3" || selectedYm === "last6") {
      const n = selectedYm === "last3" ? 3 : 6;
      targetYms = ymOptions.slice(0, n);
    } else if (/^\d{4}-\d{2}$/.test(selectedYm)) {
      targetYms = [selectedYm];
    }
    if (targetYms.length > 0) {
      const nonAmortExp = filteredTxs
        .filter(t => t.type === "expense" && !t.is_amortized)
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const slices = (allTransactions || [])
        .filter(t => t.type === "expense" && t.is_amortized)
        .reduce((s, t) => s + targetYms.reduce((accM, ym) => accM + getAmortizedSliceForYm(t, ym), 0), 0);
      expAmort = nonAmortExp + slices;
    }
  }

  const expEffective = isAmortizedMode ? expAmort : expRaw;
  return {
    inc,
    expRaw,
    expAmort,
    exp: expEffective,
    sav,
    inv,
    net: inc - expEffective - sav - inv,
  };
}
