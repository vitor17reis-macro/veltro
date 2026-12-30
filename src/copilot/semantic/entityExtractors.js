import { normalizePT, tokenizeWords } from "./textNormalization.js";

// ── Extrator Cirúrgico de Entidades PT-PT ────────────────────────────────────
export const MONTHS_MAP = {
  janeiro: "01", jan: "01",
  fevereiro: "02", fev: "02",
  marco: "03", mar: "03",
  abril: "04", abr: "04",
  maio: "05", mai: "05",
  junho: "06", jun: "06",
  julho: "07", jul: "07",
  agosto: "08", ago: "08",
  setembro: "09", set: "09",
  outubro: "10", out: "10",
  novembro: "11", nov: "11",
  dezembro: "12", dez: "12",
};

export function extractMoneyValues(input = "") {
  const text = String(input);
  // 1. Valores com símbolo monetário explícito (SEM \b após €, corrigindo o bug do print 1!)
  const explicitMatches = [
    ...text.matchAll(/€\s*(\d+(?:[.,]\d+)?)/gi),
    ...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:€|euros?(?![a-z])|eur(?![a-z]))/gi),
  ];

  const parseNum = (raw) => {
    const clean = raw.includes(",") && raw.includes(".")
      ? raw.replace(/\./g, "").replace(",", ".")
      : raw.replace(",", ".");
    const n = Number(clean);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const explicit = explicitMatches.map(m => parseNum(m[1])).filter(Boolean);
  if (explicit.length > 0) {
    return { nums: explicit, hasCurrency: true };
  }

  // 2. Se não há símbolo €, remover quantificadores comuns ("1 despesa", "2 testes", "5 vezes", "3 meses", "2026")
  const stripped = normalizePT(text)
    .replace(/\b\d+\s*(?:despes\w*|receit\w*|moviment\w*|transac\w*|test\w*|vez\w*|mes\w*|ano\w*|dia\w*|top|ultim\w*|fase\w*)\b/g, " ")
    .replace(/\b(?:top|ultim\w*|fase)\s*\d+\b/g, " ")
    .replace(/\b20[2-3]\d\b/g, " ");

  const fallbackMatches = stripped.match(/\d+(?:[.,]\d+)?/g) || [];
  const nums = fallbackMatches.map(parseNum).filter(Boolean);
  return { nums, hasCurrency: false };
}

export function extractPeriodAndDate(input = "") {
  const norm = normalizePT(input);
  const now = new Date();
  const curY = now.getFullYear();
  const curM = String(now.getMonth() + 1).padStart(2, "0");

  // Data explícita DD/MM/AAAA ou DD/MM
  const dmy = norm.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const mon = dmy[2].padStart(2, "0");
    const yr = dmy[3] ? (dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]) : String(curY);
    return { dateISO: `${yr}-${mon}-${day}`, yearMonth: `${yr}-${mon}`, period: `ym:${yr}-${mon}` };
  }

  if (norm.includes("anteontem")) {
    const d = new Date(now); d.setDate(d.getDate() - 2);
    const iso = d.toISOString().slice(0, 10);
    return { dateISO: iso, yearMonth: iso.slice(0, 7), period: "day" };
  }
  if (norm.includes("ontem")) {
    const d = new Date(now); d.setDate(d.getDate() - 1);
    const iso = d.toISOString().slice(0, 10);
    return { dateISO: iso, yearMonth: iso.slice(0, 7), period: "day" };
  }
  if (norm.includes("hoje")) {
    const iso = now.toISOString().slice(0, 10);
    return { dateISO: iso, yearMonth: iso.slice(0, 7), period: "day" };
  }

  // Ano explícito
  const yearMatch = norm.match(/\b(202[0-9])\b/);
  const targetYear = yearMatch ? yearMatch[1] : String(curY);

  // Nome de mês explícito ("novembro", "outubro", etc.)
  const words = tokenizeWords(norm);
  for (const w of words) {
    if (MONTHS_MAP[w]) {
      const mNum = MONTHS_MAP[w];
      return {
        dateISO: now.toISOString().slice(0, 10),
        yearMonth: `${targetYear}-${mNum}`,
        period: `ym:${targetYear}-${mNum}`,
        monthName: w,
      };
    }
  }

  // Períodos relativos ("últimos 3 meses", "ultimos 30 dias", "últimos 2 anos")
  const relMonths = norm.match(/\bultim[oa]s?\s+(\d+)\s+mes(?:es)?\b/);
  if (relMonths) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: `last_n_months:${relMonths[1]}` };
  }
  const relDays = norm.match(/\bultim[oa]s?\s+(\d+)\s+dias?\b/);
  if (relDays) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: `last_n_days:${relDays[1]}` };
  }
  const relYears = norm.match(/\bultim[oa]s?\s+(\d+)\s+anos?\b/);
  if (relYears) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: `last_n_months:${Number(relYears[1]) * 12}` };
  }

  if (norm.includes("mes passado") || norm.includes("ultimo mes")) {
    const d = new Date(curY, now.getMonth() - 1, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: ym, period: "last_month" };
  }
  if (norm.includes("este mes") || norm.includes("mes atual") || norm.includes("deste mes")) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: "this_month" };
  }
  if (norm.includes("ano passado") || norm.includes("ultimo ano")) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY - 1}-${curM}`, period: "last_year" };
  }
  if (norm.includes("este ano") || norm.includes("ano atual") || norm.includes("deste ano")) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: "this_year" };
  }

  return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: null };
}
