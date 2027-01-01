export interface TrackerSyncBucket {
  txCount?: number;
  sal_real?: number;
  d_renda?: number;
  d_alimentacao?: number;
  d_transporte?: number;
  d_saude?: number;
  d_lazer?: number;
  d_outros?: number;
  fm?: number;
  sp?: number;
  car?: number;
  cas?: number;
  crypto?: number;
  [key: string]: number | string | boolean | null | undefined;
}

export interface TrackerSyncResponse {
  byYearMonth?: Record<string, TrackerSyncBucket | undefined>;
  byPlanM?: Record<number | string, TrackerSyncBucket | undefined>;
}

export interface ResolvedTrackerBucket {
  bucket: TrackerSyncBucket;
  originLabel: string | null;
}

const SYNC_VALUE_KEYS: ReadonlyArray<keyof TrackerSyncBucket> = [
  "sal_real", "d_renda", "d_alimentacao", "d_transporte",
  "d_saude", "d_lazer", "d_outros", "fm", "sp", "car", "cas", "crypto",
];

/**
 * Converte um índice de mês do plano (1-based) para "YYYY-MM".
 */
export function planMonthToYearMonth(
  planM: number | string,
  planStartYear: number | string = 2026,
  planStartMonth: number | string = 4,
): string | null {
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
export function hasBucketData(bucket: TrackerSyncBucket | null | undefined): bucket is TrackerSyncBucket {
  if (!bucket || typeof bucket !== "object") return false;
  if (Number(bucket.txCount) > 0) return true;
  return SYNC_VALUE_KEYS.some((k) => Number(bucket[k] || 0) !== 0);
}

/**
 * Resolve o bucket do CashBoard correspondente a `planM`, preferindo `byYearMonth[targetYm]`
 * (exato para o `planStartYear`/`planStartMonth` do utilizador) e usando `byPlanM[planM]` como fallback.
 */
export function resolveTrackerBucket(
  res: TrackerSyncResponse | null | undefined,
  planM: number | string,
  planStartYear: number | string = 2026,
  planStartMonth: number | string = 4,
): ResolvedTrackerBucket | null {
  if (!res || typeof res !== "object") return null;
  const targetYm = planMonthToYearMonth(planM, planStartYear, planStartMonth);
  if (!targetYm) return null;
  const ymBucket = res.byYearMonth?.[targetYm];
  if (hasBucketData(ymBucket)) {
    return { bucket: ymBucket, originLabel: targetYm };
  }
  const hasByYearMonth = Boolean(res.byYearMonth && typeof res.byYearMonth === "object" && Object.keys(res.byYearMonth).length > 0);
  const isDefaultAnchor = (Number(planStartYear) || 2026) === 2026 && (Number(planStartMonth) || 4) === 4;
  if (!hasByYearMonth || isDefaultAnchor) {
    const planBucket = res.byPlanM?.[planM];
    if (hasBucketData(planBucket)) {
      return { bucket: planBucket, originLabel: null };
    }
  }
  return null;
}

export interface AccumMetasRow {
  fm?: number | null;
  sp?: number | null;
  car?: number | null;
  cas?: number | null;
  crypto?: number | null;
}

/**
 * Calcula a variação MoM (%) sobre base homogénea de metas CashBoard
 * (fm + sp + car + cas + crypto) entre dois meses de accumRealData,
 * evitando saltos falsos causados por liquidez à ordem ou ativos extra.
 */
export function calcHomogeneousMoMPct(
  curr: AccumMetasRow | null | undefined,
  prev: AccumMetasRow | null | undefined,
): number | null {
  if (!curr || !prev) return null;
  const prevBase =
    (Number(prev.fm) || 0) +
    (Number(prev.sp) || 0) +
    (Number(prev.car) || 0) +
    (Number(prev.cas) || 0) +
    (Number(prev.crypto) || 0);
  if (prevBase <= 0) return null;
  const currBase =
    (Number(curr.fm) || 0) +
    (Number(curr.sp) || 0) +
    (Number(curr.car) || 0) +
    (Number(curr.cas) || 0) +
    (Number(curr.crypto) || 0);
  return ((currBase - prevBase) / prevBase) * 100;
}
