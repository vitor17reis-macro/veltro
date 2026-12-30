// ── Formatadores ─────────────────────────────────────────────────────────────
// Símbolo de moeda cosmético (não converte valores, só troca o símbolo apresentado).
let CURRENCY_SYMBOL = "€";
export function setCurrencySymbol(sym) { CURRENCY_SYMBOL = sym || "€"; }
export const ff  = n => n == null || isNaN(n) ? "—" : `${CURRENCY_SYMBOL}${Math.round(n).toLocaleString("pt-PT")}`;
export const ff2 = n => n == null || isNaN(n) ? "—" : `${CURRENCY_SYMBOL}${Number(n).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmt = n => n >= 1e6 ? `${CURRENCY_SYMBOL}${(n/1e6).toFixed(1)}M` : n >= 1000 ? `${CURRENCY_SYMBOL}${Math.round(n/1000)}k` : `${CURRENCY_SYMBOL}${Math.round(n)}`;
let DATE_FORMAT = "DD/MM/AAAA";
export function setDateFormatPref(fmt) { DATE_FORMAT = fmt || "DD/MM/AAAA"; }
// Formata uma data ISO ("AAAA-MM-DD" ou objeto Date) de acordo com a preferência guardada.
export const fData = (dataISO) => {
  if (!dataISO) return "—";
  const d = typeof dataISO === "string" ? dataISO.slice(0, 10).split("-") : null;
  if (!d || d.length !== 3) return String(dataISO);
  const [aaaa, mm, dd] = d;
  return DATE_FORMAT === "MM/DD/AAAA" ? `${mm}/${dd}/${aaaa}` : `${dd}/${mm}/${aaaa}`;
};
export const pp  = v => `${(v*100).toFixed(1)}%`;
export const ppI = v => `${(v*100).toFixed(0)}%`;
export const f3  = n => n == null || isNaN(n) ? "—" : n.toFixed(3);
export const MO  = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

let PLAN_START_YEAR = 2026;
let PLAN_START_MONTH = 4; // 1 = Jan, 4 = Abr
export function setPlanStartPref(year, month) {
  if (year && !isNaN(year)) PLAN_START_YEAR = Number(year);
  if (month && !isNaN(month) && month >= 1 && month <= 12) PLAN_START_MONTH = Number(month);
}
export const mLabel = (m, startYear = PLAN_START_YEAR, startMonth = PLAN_START_MONTH) => {
  const t = startYear * 12 + (startMonth - 1) + (m - 1);
  return `${MO[((t % 12) + 12) % 12]} ${Math.floor(t / 12)}`;
};

// ── Motor Principal ───────────────────────────────────────────────────────────
// Idade no fim do mês m do plano. Nascimento predefinido: 17/08/2001,
// configurável no Onboarding/Preferências para qualquer utilizador.
let USER_BIRTH_YEAR = 1995;
let USER_BIRTH_MONTH = 8;
export function setBirthDatePref(year, month) {
  if (year && !isNaN(year)) USER_BIRTH_YEAR = Number(year);
  if (month && !isNaN(month)) USER_BIRTH_MONTH = Number(month);
}
export function idadeNoMes(m, birthYear = USER_BIRTH_YEAR, birthMonth = USER_BIRTH_MONTH, startYear = PLAN_START_YEAR, startMonth = PLAN_START_MONTH) {
  const t = startYear * 12 + (startMonth - 1) + m - 1;
  return Math.floor(t / 12) - birthYear - ((((t % 12) + 12) % 12) < (birthMonth - 1) ? 1 : 0);
}


export function getPlanStartYear() { return PLAN_START_YEAR; }
export function getPlanStartMonth() { return PLAN_START_MONTH; }
export function getUserBirthYear() { return USER_BIRTH_YEAR; }
export function getUserBirthMonth() { return USER_BIRTH_MONTH; }
