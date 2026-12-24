const SYNC_VALUE_KEYS = [
  "sal_real", "d_renda", "d_alimentacao", "d_transporte",
  "d_saude", "d_lazer", "d_outros", "fm", "sp", "car", "cas", "crypto",
];

/**
 * Converte um índice de mês do plano (1-based) para "YYYY-MM".
 */
export function planMonthToYearMonth(planM, planStartYear = 2026, planStartMonth = 4) {
  const pmNum = Number(planM);
  if (!Number.isInteger(pmNum) || pmNum < 1) return null;
  const startY = Number(planStartYear) || 2026;
  const rawM = Number(planStartMonth);
  const startM = Number.isInteger(rawM) && rawM >= 1 && rawM <= 12 ? rawM : 4;
  const absMonth = startY * 12 + (startM - 1) + (pmNum - 1);
  const yr = Math.floor(absMonth / 12);
  const mo = ((absMonth % 12) + 12) % 12 + 1;
  return `${yr}-${String(mo).padStart(2, "0")}`;
}

/**
 * Verifica se um bucket tem movimentos (txCount > 0 ou algum valor não-zero).
 */
export function hasBucketData(bucket) {
  if (!bucket || typeof bucket !== "object") return false;
  if (Number(bucket.txCount) > 0) return true;
  return SYNC_VALUE_KEYS.some((k) => Number(bucket[k] || 0) !== 0);
}

/**
 * Resolve o bucket do CashBoard correspondente a `planM`, preferindo `byYearMonth[targetYm]`
 * (exato para o `planStartYear`/`planStartMonth` do utilizador) e usando `byPlanM[planM]` como fallback.
 */
export function resolveTrackerBucket(res, planM, planStartYear = 2026, planStartMonth = 4) {
  if (!res || typeof res !== "object") return null;
  const targetYm = planMonthToYearMonth(planM, planStartYear, planStartMonth);
  if (!targetYm) return null;
  const ymBucket = res.byYearMonth?.[targetYm];
  if (hasBucketData(ymBucket)) {
    return { bucket: ymBucket, originLabel: targetYm };
  }
  const hasByYearMonth = res.byYearMonth && typeof res.byYearMonth === "object" && Object.keys(res.byYearMonth).length > 0;
  const isDefaultAnchor = (Number(planStartYear) || 2026) === 2026 && (Number(planStartMonth) || 4) === 4;
  if (!hasByYearMonth || isDefaultAnchor) {
    const planBucket = res.byPlanM?.[planM];
    if (hasBucketData(planBucket)) {
      return { bucket: planBucket, originLabel: null };
    }
  }
  return null;
}
