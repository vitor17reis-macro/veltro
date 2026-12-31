// ── Formatadores ─────────────────────────────────────────────────────────────
// Símbolo de moeda cosmético (não converte valores, só troca o símbolo apresentado).
let CURRENCY_SYMBOL = "€";

export function setCurrencySymbol(sym?: string | null): void {
  CURRENCY_SYMBOL = sym || "€";
}

export const ff = (n: number | null | undefined): string =>
  n == null || Number.isNaN(n) ? "—" : `${CURRENCY_SYMBOL}${Math.round(n).toLocaleString("pt-PT")}`;

export const ff2 = (n: number | null | undefined): string =>
  n == null || Number.isNaN(n)
    ? "—"
    : `${CURRENCY_SYMBOL}${Number(n).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const fmt = (n: number): string =>
  n >= 1e6
    ? `${CURRENCY_SYMBOL}${(n / 1e6).toFixed(1)}M`
    : n >= 1000
      ? `${CURRENCY_SYMBOL}${Math.round(n / 1000)}k`
      : `${CURRENCY_SYMBOL}${Math.round(n)}`;

let DATE_FORMAT = "DD/MM/AAAA";

export function setDateFormatPref(fmtPref?: string | null): void {
  DATE_FORMAT = fmtPref || "DD/MM/AAAA";
}

// Formata uma data ISO ("AAAA-MM-DD" ou objeto Date) de acordo com a preferência guardada.
export const fData = (dataISO: string | Date | null | undefined): string => {
  if (!dataISO) return "—";
  const d = typeof dataISO === "string" ? dataISO.slice(0, 10).split("-") : null;
  if (!d || d.length !== 3) return String(dataISO);
  const [aaaa, mm, dd] = d;
  return DATE_FORMAT === "MM/DD/AAAA" ? `${mm}/${dd}/${aaaa}` : `${dd}/${mm}/${aaaa}`;
};

export const pp = (v: number): string => `${(v * 100).toFixed(1)}%`;
export const ppI = (v: number): string => `${(v * 100).toFixed(0)}%`;
export const f3 = (n: number | null | undefined): string =>
  n == null || Number.isNaN(n) ? "—" : n.toFixed(3);

export const MO: readonly string[] = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

let PLAN_START_YEAR = 2026;
let PLAN_START_MONTH = 4; // 1 = Jan, 4 = Abr

export function setPlanStartPref(year?: number | string | null, month?: number | string | null): void {
  if (year && !Number.isNaN(Number(year))) PLAN_START_YEAR = Number(year);
  if (month && !Number.isNaN(Number(month)) && Number(month) >= 1 && Number(month) <= 12) {
    PLAN_START_MONTH = Number(month);
  }
}

export const mLabel = (
  m: number,
  startYear: number = PLAN_START_YEAR,
  startMonth: number = PLAN_START_MONTH,
): string => {
  const t = startYear * 12 + (startMonth - 1) + (m - 1);
  return `${MO[((t % 12) + 12) % 12]} ${Math.floor(t / 12)}`;
};

// ── Motor Principal ───────────────────────────────────────────────────────────
// Idade no fim do mês m do plano. Nascimento predefinido configurável no
// Onboarding/Preferências para qualquer utilizador.
let USER_BIRTH_YEAR = 1995;
let USER_BIRTH_MONTH = 8;

export function setBirthDatePref(year?: number | string | null, month?: number | string | null): void {
  if (year && !Number.isNaN(Number(year))) USER_BIRTH_YEAR = Number(year);
  if (month && !Number.isNaN(Number(month))) USER_BIRTH_MONTH = Number(month);
}

export function idadeNoMes(
  m: number,
  birthYear: number = USER_BIRTH_YEAR,
  birthMonth: number = USER_BIRTH_MONTH,
  startYear: number = PLAN_START_YEAR,
  startMonth: number = PLAN_START_MONTH,
): number {
  const t = startYear * 12 + (startMonth - 1) + m - 1;
  return Math.floor(t / 12) - birthYear - ((((t % 12) + 12) % 12) < (birthMonth - 1) ? 1 : 0);
}

export function getPlanStartYear(): number {
  return PLAN_START_YEAR;
}

export function getPlanStartMonth(): number {
  return PLAN_START_MONTH;
}

export function getUserBirthYear(): number {
  return USER_BIRTH_YEAR;
}

export function getUserBirthMonth(): number {
  return USER_BIRTH_MONTH;
}
