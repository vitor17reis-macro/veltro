// Motor de Análise Técnica e Quantitativa para o Radar de Mercado e Detalhe de Ativos
import type { TaxLotPT, RealizedDisposalPT } from "./portfolioStore";

function normalizeAssetClass(catOrClass?: string): "ETF" | "Acoes" | "Obrigacoes" | "Crypto" | "Liquidez" | "Outro" {
  const s = String(catOrClass || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (s.includes("crypto") || s.includes("cripto") || s.includes("stablecoin")) return "Crypto";
  if (s.includes("etf") || s.includes("indice")) return "ETF";
  if (s.includes("acao") || s.includes("acoes") || s.includes("stock") || s.includes("equity")) return "Acoes";
  if (s.includes("obrig") || s.includes("bond") || s.includes("certific") || s.includes("ppr")) return "Obrigacoes";
  if (s.includes("cash") || s.includes("liquid") || s.includes("deposito")) return "Liquidez";
  return "Outro";
}

function isCertificadoAforroOrCatE(classe?: string, nome?: string, ticker?: string): boolean {
  const text = `${classe || ""} ${nome || ""} ${ticker || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return /certificado.*aforro|certificado.*tesouro|deposito.*prazo|cat\.?\s*e|juros/.test(text);
}

function addCalendarYearsUtc(isoDate: string, years: number): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ""));
  if (!m) return null;
  const y = Number(m[1]) + years;
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (dt.getUTCMonth() !== mo) return Date.UTC(y, mo + 1, 0);
  return dt.getTime();
}

interface FifoAssetInput {
  id?: string;
  ticker?: string;
  nome?: string;
  classe?: string;
  categoria?: string;
  precoActual?: number;
  transacoes?: ReadonlyArray<MarketTx>;
}

function buildFifoTaxLots(assets: ReadonlyArray<FifoAssetInput>, refDate: Date = new Date()): { openLots: TaxLotPT[]; realizedDisposals: RealizedDisposalPT[] } {
  const openLots: TaxLotPT[] = [];
  for (const a of assets || []) {
    const classe = normalizeAssetClass(a.classe || a.categoria);
    const txs = Array.isArray(a.transacoes) ? [...a.transacoes] : [];
    const queue: Array<{ data: string; qty: number; preco: number }> = [];
    txs
      .sort((x, y) => String(x.data || x.date || "").localeCompare(String(y.data || y.date || "")))
      .forEach((tx) => {
        const tipo = String(tx.tipo || tx.type || "").toLowerCase();
        const q = Number(tx.quantidade ?? tx.qty) || 0;
        const pr = Number(tx.preco ?? tx.price) || 0;
        if (q <= 0) return;
        if (tipo === "compra" || tipo === "buy") {
          queue.push({ data: String(tx.data || tx.date || "").slice(0, 10), qty: q, preco: pr });
        } else if (tipo === "venda" || tipo === "sell") {
          let rem = q;
          while (rem > 1e-12 && queue.length > 0) {
            const head = queue[0];
            const take = Math.min(head.qty, rem);
            head.qty -= take;
            rem -= take;
            if (head.qty <= 1e-12) queue.shift();
          }
        }
      });
    const precoActual = Number(a.precoActual) || 0;
    for (let idx = 0; idx < queue.length; idx++) {
      const lot = queue[idx];
      if (lot.qty <= 1e-12) continue;
      const dt = new Date(lot.data);
      const diasDetidos = Number.isNaN(dt.getTime()) ? 0 : Math.max(0, Math.floor((refDate.getTime() - dt.getTime()) / 86400000));
      const isento365d = classe === "Crypto" && diasDetidos >= 365;
      const valorAtual = lot.qty * precoActual;
      const custoBase = lot.qty * lot.preco;
      const maisValiaLatente = valorAtual - custoBase;
      const taxaIrsAplicavel = isento365d ? 0 : 0.28;
      openLots.push({
        lotId: `${a.ticker || a.id}_${idx}`,
        assetId: String(a.id || a.ticker || idx),
        ticker: String(a.ticker || ""),
        nome: String(a.nome || a.ticker || ""),
        classe,
        dataCompra: lot.data,
        quantidadeInicial: lot.qty,
        quantidadeRemanescente: lot.qty,
        precoUnitario: lot.preco,
        custos: 0,
        custoRemanescente: custoBase,
        valorAtual,
        maisValiaLatente,
        diasDetencao: diasDetidos,
        taxaIrsAplicavel,
        regimeLabel: isento365d ? "Isento 365d" : "28%",
        isento365d,
        impostoEstimado: maisValiaLatente > 0 ? maisValiaLatente * taxaIrsAplicavel : 0,
      });
    }
  }
  return { openLots, realizedDisposals: [] };
}

export interface PricePoint {
  date?: string;
  price?: number | string;
}

export interface MarketTx {
  tipo?: string;
  type?: string;
  data?: string;
  date?: string;
  quantidade?: number;
  qty?: number;
  preco?: number;
  price?: number;
}

export interface MarketPosition {
  ticker?: string;
  nome?: string;
  categoria?: string;
  quantidade?: number;
  precoMedio?: number;
  precoActual?: number;
  current?: number;
}

export function calcSMA(values: number[], period = 20): Array<number | null> {
  return values.map((_, i) => {
    if (i < period - 1) return null;
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += values[j];
    return sum / period;
  });
}

export function calcEMA(values: number[], period = 50): Array<number | null> {
  if (!values.length) return [];
  const k = 2 / (period + 1);
  const out = [];
  let ema = values[0];
  for (let i = 0; i < values.length; i++) {
    ema = i === 0 ? values[0] : values[i] * k + ema * (1 - k);
    out.push(i >= Math.min(period - 1, Math.floor(values.length / 2)) ? ema : null);
  }
  return out;
}

export function calcBollinger(values: number[], period = 20, mult = 2) {
  const sma = calcSMA(values, period);
  return values.map((_, i) => {
    const mid = sma[i];
    if (mid == null) return { upper: null, lower: null };
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = values[j] - mid;
      sq += diff * diff;
    }
    const std = Math.sqrt(sq / period);
    return { upper: mid + mult * std, lower: mid - mult * std };
  });
}

export function calcRSI(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + (diff > 0 ? diff : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (diff < 0 ? -diff : 0)) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export function analyzePriceSeries(historico: PricePoint[] = []) {
  const valid = historico
    .map(d => ({ date: d.date || "", price: Number(d.price) }))
    .filter(d => Number.isFinite(d.price) && d.price > 0);

  if (valid.length < 2) return null;

  const prices = valid.map(d => d.price);
  const first = prices[0];
  const last = prices[prices.length - 1];
  const retPct = ((last - first) / first) * 100;
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const rangePosPct = maxP > minP ? ((last - minP) / (maxP - minP)) * 100 : 50;
  const distFromHighPct = maxP > 0 ? ((last - maxP) / maxP) * 100 : 0;

  let peak = prices[0];
  let maxDd = 0;
  const dailyRets = [];
  for (let i = 0; i < prices.length; i++) {
    if (prices[i] > peak) peak = prices[i];
    const dd = ((prices[i] - peak) / peak) * 100;
    if (dd < maxDd) maxDd = dd;
    if (i > 0) dailyRets.push((prices[i] - prices[i - 1]) / prices[i - 1]);
  }

  // Derivar frequência real (periodsPerYear) a partir do delta mediano entre timestamps
  let periodsPerYear = 252;
  const deltasMs: number[] = [];
  for (let i = 1; i < valid.length; i++) {
    const t0 = Date.parse(valid[i - 1].date);
    const t1 = Date.parse(valid[i].date);
    if (Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0) {
      deltasMs.push(t1 - t0);
    }
  }
  if (deltasMs.length > 0) {
    deltasMs.sort((a, b) => a - b);
    const medMs = deltasMs[Math.floor(deltasMs.length / 2)];
    const medHours = medMs / 3600000;
    if (medHours <= 2) periodsPerYear = 365 * 24;
    else if (medHours <= 8) periodsPerYear = Math.round((365 * 24) / Math.max(1, medHours));
    else if (medHours <= 36) periodsPerYear = 252;
    else if (medHours <= 200) periodsPerYear = 52;
    else periodsPerYear = 12;
  }

  const meanR = dailyRets.reduce((s, r) => s + r, 0) / Math.max(1, dailyRets.length);
  const variance = dailyRets.reduce((s, r) => s + Math.pow(r - meanR, 2), 0) / Math.max(1, dailyRets.length);
  const periodStd = Math.sqrt(variance);
  const volAnnualPct = periodStd * Math.sqrt(periodsPerYear) * 100;
  const annRet = meanR * periodsPerYear;
  const sharpe = volAnnualPct > 0 ? (annRet - 0.03) / (volAnnualPct / 100) : 0;

  const sma20 = calcSMA(prices, Math.min(20, Math.max(5, Math.floor(prices.length / 3))));
  const ema50 = calcEMA(prices, Math.min(50, Math.max(10, Math.floor(prices.length / 2))));
  const bb = calcBollinger(prices, Math.min(20, Math.max(5, Math.floor(prices.length / 3))), 2);
  const rsi14 = calcRSI(prices, Math.min(14, prices.length - 1));

  // Suporte e Resistência (percentis 10% e 90%)
  const sorted = [...prices].sort((a, b) => a - b);
  const support = sorted[Math.floor(sorted.length * 0.1)];
  const resistance = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))];

  // Tendência & Veredito Técnico Sintético (0-100)
  const lastSma = sma20[sma20.length - 1];
  const aboveSma = lastSma != null ? last >= lastSma : retPct >= 0;
  let score = 50;
  if (aboveSma) score += 15;
  else score -= 15;
  if (rsi14 != null) {
    if (rsi14 < 30) score += 20; // Sobrevendido (oportunidade)
    else if (rsi14 < 45) score += 10;
    else if (rsi14 > 75) score -= 20; // Sobrecomprado (cautela)
    else if (rsi14 > 65) score -= 8;
  }
  if (distFromHighPct < -15) score += 10;
  score = Math.max(0, Math.min(100, Math.round(score)));

  let signal = "Neutro";
  if (score >= 70) signal = "Acumulação / Forte";
  else if (score >= 58) signal = "Tendência Positiva";
  else if (score <= 32) signal = "Cautela / Esticado";
  else if (score <= 44) signal = "Pressão Vendedora";

  const chartData = valid.map((d, i) => {
    const iso = d.date.slice(0, 10);
    const parts = iso.split("-");
    return {
      label: parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso,
      fullDate: parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso,
      price: d.price,
      sma20: sma20[i] != null ? Number((sma20[i] as number).toFixed(4)) : null,
      ema50: ema50[i] != null ? Number((ema50[i] as number).toFixed(4)) : null,
      bbUpper: bb[i].upper != null ? Number((bb[i].upper as number).toFixed(4)) : null,
      bbLower: bb[i].lower != null ? Number((bb[i].lower as number).toFixed(4)) : null,
    };
  });

  return {
    first,
    last,
    retPct,
    minP,
    maxP,
    rangePosPct,
    distFromHighPct,
    maxDd,
    volAnnualPct,
    sharpe,
    rsi14,
    support,
    resistance,
    aboveSma,
    score,
    signal,
    chartData,
  };
}

// 1. Backtest DCA ("E se eu tivesse investido X€/mês neste período?")
export function calcDCABacktest(historico: PricePoint[] = [], monthlyAmount = 100) {
  const valid = historico
    .map(d => ({ date: (d.date || "").slice(0, 10), price: Number(d.price) }))
    .filter(d => d.date && Number.isFinite(d.price) && d.price > 0);
  if (valid.length < 2 || monthlyAmount <= 0) return null;

  const seenMonths = new Set();
  let totalInvested = 0;
  let totalUnits = 0;
  for (const pt of valid) {
    const ym = pt.date.slice(0, 7);
    if (!seenMonths.has(ym)) {
      seenMonths.add(ym);
      totalInvested += monthlyAmount;
      totalUnits += monthlyAmount / pt.price;
    }
  }
  const lastPrice = valid[valid.length - 1].price;
  const currentValue = totalUnits * lastPrice;
  const profit = currentValue - totalInvested;
  const profitPct = totalInvested > 0 ? (profit / totalInvested) * 100 : 0;
  return {
    months: seenMonths.size,
    totalInvested,
    currentValue,
    profit,
    profitPct,
    avgBuyPrice: totalUnits > 0 ? totalInvested / totalUnits : lastPrice,
  };
}

// 2. Averaging Down Reverso ("Quanto investir hoje para baixar PM para €X?")
export function calcReverseAverageDown(qtdAtual: number, pmAtual: number, precoAtual: number, targetPM: number) {
  const q = Number(qtdAtual) || 0;
  const pm = Number(pmAtual) || 0;
  const p = Number(precoAtual) || 0;
  const t = Number(targetPM) || 0;
  if (q <= 0 || p <= 0 || t <= 0 || pm <= 0) return null;
  if (t <= p || t >= pm) return { impossible: true, reason: t <= p ? "Alvo tem de ser superior ao preço atual" : "Alvo já é igual ou superior ao teu PM atual" };
  // (q * pm + extraUnits * p) / (q + extraUnits) = t  =>  extraUnits = q * (pm - t) / (t - p)
  const extraUnits = (q * (pm - t)) / (t - p);
  const extraEur = extraUnits * p;
  return { impossible: false, extraUnits, extraEur, newQtd: q + extraUnits };
}

// 3. Contador de Isenção Fiscal Crypto PT (365 dias) — apenas sobre lotes FIFO abertos
export function calcCryptoTaxExemption(transacoes: MarketTx[] = [], nowDate = new Date(), openLots?: TaxLotPT[]) {
  const nowMs = nowDate.getTime();
  const DAY_MS = 86400000;
  let lotDates: string[] = [];

  if (Array.isArray(openLots)) {
    lotDates = openLots.filter(l => l.quantidadeRemanescente > 1e-9).map(l => l.dataCompra);
  } else {
    const sorted = [...(transacoes || [])].sort((a, b) =>
      String(a.data || a.date || "").localeCompare(String(b.data || b.date || ""))
    );
    const queue: Array<{ data: string; q: number }> = [];
    for (const tx of sorted) {
      const tipo = String(tx.tipo || tx.type || "").toLowerCase();
      const q = tx.quantidade != null ? Number(tx.quantidade) : 1;
      const dt = String(tx.data || tx.date || "").slice(0, 10);
      if (tipo === "compra" || tipo === "buy") {
        if (q > 0 && dt) queue.push({ data: dt, q });
      } else if (tipo === "venda" || tipo === "sell") {
        let toSell = Math.max(0, q);
        while (toSell > 1e-10 && queue.length > 0) {
          if (queue[0].q <= toSell + 1e-10) {
            toSell -= queue[0].q;
            queue.shift();
          } else {
            queue[0].q -= toSell;
            toSell = 0;
          }
        }
      }
    }
    lotDates = queue.filter(l => l.q > 1e-9).map(l => l.data);
  }

  if (!lotDates.length) return null;
  let exemptLots = 0;
  let pendingLots = 0;
  let minDaysLeft = Infinity;
  for (const dt of lotDates) {
    const d = new Date(dt);
    if (isNaN(d.getTime())) continue;
    const daysHeld = Math.floor((nowMs - d.getTime()) / DAY_MS);
    if (daysHeld >= 365) {
      exemptLots++;
    } else {
      pendingLots++;
      const left = 365 - daysHeld;
      if (left < minDaysLeft) minDaysLeft = left;
    }
  }
  return {
    totalLots: exemptLots + pendingLots,
    exemptLots,
    pendingLots,
    nextExemptDays: pendingLots > 0 ? minDaysLeft : 0,
  };
}

// 4. Impacto na Alocação & Detector de Sobreposição com ETFs (ex: SXR8 / S&P 500)
const SP500_TOP_WEIGHTS = {
  AAPL: 7.1, MSFT: 6.5, NVDA: 6.2, AMZN: 3.8, META: 2.5,
  GOOGL: 2.1, GOOG: 1.8, TSLA: 1.7, BRK: 1.6, AVGO: 1.5,
  JPM: 1.3, LLY: 1.3, V: 1.1, ADBE: 0.5, AMD: 0.5, NFLX: 0.7,
};

export function detectETFOverlap(ticker: string, portfolioPosicoes: MarketPosition[] = []) {
  const t = String(ticker || "").toUpperCase().replace(/\..*$/, "");
  const weight = (SP500_TOP_WEIGHTS as Record<string, number>)[t];
  if (!weight) return null;
  const spEtf = (portfolioPosicoes || []).find(p =>
    /SXR8|CSPX|VUAA|SPY|VOO|IWDA|VWCE|S&P\s*500/i.test(`${p.ticker || ""} ${p.nome || ""}`)
  );
  if (!spEtf) return null;
  return { etfName: spEtf.nome || spEtf.ticker, weightPct: weight };
}

export function calcPortfolioAllocationImpact(categoria: string, addAmount: number, portfolioPosicoes: MarketPosition[] = []) {
  const extra = Math.max(0, Number(addAmount) || 0);
  const totalBefore = (portfolioPosicoes || []).reduce((s, p) => s + (Number(p.current) || (Number(p.quantidade) || 0) * (Number(p.precoActual) || Number(p.precoMedio) || 0)), 0);
  const catBefore = (portfolioPosicoes || [])
    .filter(p => p.categoria === categoria)
    .reduce((s, p) => s + (Number(p.current) || (Number(p.quantidade) || 0) * (Number(p.precoActual) || Number(p.precoMedio) || 0)), 0);
  const pctBefore = totalBefore > 0 ? (catBefore / totalBefore) * 100 : 0;
  const totalAfter = totalBefore + extra;
  const pctAfter = totalAfter > 0 ? ((catBefore + extra) / totalAfter) * 100 : 0;
  return { pctBefore, pctAfter, deltaPct: pctAfter - pctBefore };
}


export interface PortfolioHealthInput {
  id?: string | number;
  ticker?: string;
  nome?: string;
  categoria?: string;
  current?: number;
  invested?: number;
  pl?: number;
  pct?: number;
  moeda?: string;
  transacoes?: Array<{ tipo?: string; type?: string; data?: string; date?: string; quantidade?: number; preco?: number }>;
  precoActual?: number;
}

const BROAD_INDEX_ETF_RE = /^(VWCE|IWDA|SWDA|FWRA|ACWI|VT|SXR8|VUAA|CSPX|VOO|SPY|EUNL|ISAC|VTI|WEBN|SPYI)(\.|$)/i;
const BROAD_INDEX_NAME_RE = /all[-\s]?world|msci\s*world|s&p\s*500|ftse\s*all|acwi|global\s*ucits/i;

function isBroadIndexETF(ticker?: string, nome?: string, categoria?: string): boolean {
  const cat = normalizeAssetClass(categoria);
  if (cat !== "ETF") return false;
  return BROAD_INDEX_ETF_RE.test(String(ticker || "").trim()) || BROAD_INDEX_NAME_RE.test(String(nome || ""));
}

export function analyzePortfolioHealth(
  posicoes: PortfolioHealthInput[] = [],
  alvos: Record<string, number> = {},
  opts?: { capAtivoPct?: number; capCryptoPct?: number }
) {
  const valid = (posicoes || []).filter(p => Number(p.current) > 0);
  const totalCurrent = valid.reduce((s, p) => s + (Number(p.current) || 0), 0);
  const totalInvested = valid.reduce((s, p) => s + (Number(p.invested) || 0), 0);

  if (valid.length === 0 || totalCurrent <= 0) {
    return {
      score: 0,
      grade: "Sem Dados",
      hhi: 0,
      effectivePositions: 0,
      maxWeightPct: 0,
      maxWeightTicker: "—",
      top3Pct: 0,
      winRatePct: 0,
      winners: 0,
      losers: 0,
      eurExposurePct: 0,
      usdExposurePct: 0,
      maxDriftPct: 0,
      maxDriftCat: "—",
      actions: ["Adiciona a tua primeira posição ou explora o Radar de Mercado para começar a construir a carteira."],
    };
  }

  const weights = valid
    .map(p => ({
      ticker: p.ticker || p.nome || "?",
      nome: p.nome || p.ticker || "?",
      categoria: p.categoria || "Outro",
      w: (Number(p.current) || 0) / totalCurrent,
      pl: Number(p.pl) || ((Number(p.current) || 0) - (Number(p.invested) || 0)),
      current: Number(p.current) || 0,
    }))
    .sort((a, b) => b.w - a.w);

  const hhi = weights.reduce((s, x) => s + x.w * x.w, 0);
  const effectivePositions = hhi > 0 ? 1 / hhi : 0;
  const maxWeightPct = weights[0].w * 100;
  const maxWeightTicker = weights[0].ticker;
  const top3Pct = weights.slice(0, 3).reduce((s, x) => s + x.w * 100, 0);

  const winners = weights.filter(x => x.pl > 0).length;
  const losers = weights.filter(x => x.pl < 0).length;
  const winRatePct = valid.length > 0 ? (winners / valid.length) * 100 : 0;

  // Exposição cambial estimada: ativos com sufixo -EUR / UCITS EUR vs USD / Crypto / Ações US
  let eurVal = 0;
  let usdVal = 0;
  for (const p of valid) {
    const t = String(p.ticker || "").toUpperCase();
    const cat = String(p.categoria || "").toLowerCase();
    const val = Number(p.current) || 0;
    if (cat === "crypto" || t.endsWith("-USD") || (!t.includes(".") && !t.endsWith("-EUR"))) {
      usdVal += val;
    } else if (t.endsWith(".DE") || t.endsWith(".AS") || t.endsWith(".PA") || t.endsWith(".MI") || t.endsWith(".LS") || t.endsWith("-EUR")) {
      // ETFs UCITS globais/US cotados em EUR continuam com exposição económica USD parcial; assumimos base EUR de cotação
      eurVal += val;
    } else {
      usdVal += val;
    }
  }
  const eurExposurePct = (eurVal / totalCurrent) * 100;
  const usdExposurePct = (usdVal / totalCurrent) * 100;

  // Drift máximo face aos alvos por categoria
  const byCat: Record<string, number> = {};
  for (const p of valid) {
    const c = p.categoria || "Outro";
    byCat[c] = (byCat[c] || 0) + (Number(p.current) || 0);
  }
  let maxDriftPct = 0;
  let maxDriftCat = "—";
  const allCats = new Set([...Object.keys(byCat), ...Object.keys(alvos || {})]);
  for (const c of allCats) {
    const actualPct = ((byCat[c] || 0) / totalCurrent) * 100;
    const targetPct = Number(alvos?.[c]) || 0;
    const drift = Math.abs(actualPct - targetPct);
    if (drift > maxDriftPct) {
      maxDriftPct = drift;
      maxDriftCat = c;
    }
  }

  const capAtivoPct = Math.max(10, Math.min(100, Number(opts?.capAtivoPct) || 35));
  const capCryptoPct = Math.max(0, Math.min(100, Number(opts?.capCryptoPct) || 25));
  const topIsBroadEtf = isBroadIndexETF(weights[0].ticker, weights[0].nome, weights[0].categoria);
  const nonBroadWeights = weights.filter(w => !isBroadIndexETF(w.ticker, w.nome, w.categoria));
  const maxSingleNonEtfPct = nonBroadWeights.length > 0 ? nonBroadWeights[0].w * 100 : 0;

  // Score composto (0-100): diversificação + disciplina de alvos + risco satélite
  // ETFs globais/índices amplos (ex: VWCE, IWDA, VUAA) são inerentemente diversificados e isentos de penalização single-stock
  let score = 100;
  const concPctToPenalize = topIsBroadEtf ? maxSingleNonEtfPct : maxWeightPct;
  if (concPctToPenalize > Math.max(50, capAtivoPct + 15)) score -= 22;
  else if (concPctToPenalize > capAtivoPct) score -= 12;
  else if (concPctToPenalize > Math.min(25, capAtivoPct)) score -= 5;

  if (!topIsBroadEtf) {
    if (effectivePositions < 2) score -= 18;
    else if (effectivePositions < 3.5) score -= 8;
  }

  if (maxDriftPct > 20) score -= 18;
  else if (maxDriftPct > 10) score -= 10;
  else if (maxDriftPct > 5) score -= 4;

  const cryptoPct = ((byCat["Crypto"] || 0) / totalCurrent) * 100;
  if (cryptoPct > capCryptoPct + 15) score -= 18;
  else if (cryptoPct > capCryptoPct) score -= 10;

  score = Math.max(15, Math.min(100, Math.round(score)));
  let grade = "Excelente";
  if (score < 50) grade = "Risco Elevado";
  else if (score < 70) grade = "Atenção";
  else if (score < 85) grade = "Sólida";

  const actions: string[] = [];
  if (!topIsBroadEtf && maxWeightPct > capAtivoPct) {
    actions.push(`Concentração alta em ${maxWeightTicker} (${maxWeightPct.toFixed(1)}% > teto ${capAtivoPct}%): direciona novos aportes para ativos subponderados.`);
  }
  if (maxDriftPct > 8 && maxDriftCat !== "—") {
    actions.push(`Desvio de ${maxDriftPct.toFixed(1)}pp na categoria ${maxDriftCat}: usa o Smart Rebalance por aporte para corrigir sem gerar IRS.`);
  }
  if (cryptoPct > capCryptoPct) {
    actions.push(`Exposição a Crypto em ${cryptoPct.toFixed(1)}% (>${capCryptoPct}%): protege lucros em lotes com ≥ 365 dias (0% IRS em Portugal).`);
  }
  if (actions.length === 0) {
    actions.push("Carteira bem equilibrada: mantém a cadência de DCA mensal e revê os alvos semestralmente.");
  }

  return {
    score,
    grade,
    hhi: Number(hhi.toFixed(3)),
    effectivePositions: Number(effectivePositions.toFixed(2)),
    maxWeightPct: Number(maxWeightPct.toFixed(1)),
    maxWeightTicker,
    top3Pct: Number(top3Pct.toFixed(1)),
    winRatePct: Number(winRatePct.toFixed(1)),
    winners,
    losers,
    eurExposurePct: Number(eurExposurePct.toFixed(1)),
    usdExposurePct: Number(usdExposurePct.toFixed(1)),
    maxDriftPct: Number(maxDriftPct.toFixed(1)),
    maxDriftCat,
    totalCurrent,
    totalInvested,
    actions: actions.slice(0, 3),
  };
}

export function calcTaxOpportunitiesPT(
  posicoes: PortfolioHealthInput[] = [],
  nowDate = new Date(),
  opts?: { taxLots?: TaxLotPT[]; realizedDisposals?: RealizedDisposalPT[]; anoFiscal?: number }
) {
  const DAY_MS = 86400000;
  const nowUtcMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
  const anoFiscal = opts?.anoFiscal ?? nowDate.getUTCFullYear();

  let openLots: TaxLotPT[];
  let realizedDisposals: RealizedDisposalPT[];
  if (opts && Array.isArray(opts.taxLots)) {
    openLots = opts.taxLots;
    realizedDisposals = Array.isArray(opts.realizedDisposals) ? opts.realizedDisposals : [];
  } else {
    const normalized = (posicoes || []).filter(Boolean).map((p, i) => ({
      id: p.ticker || `pos_${i}`,
      ticker: p.ticker || "?",
      nome: p.nome || p.ticker || "?",
      categoria: p.categoria || "Outro",
      classe: normalizeAssetClass(p.categoria),
      moeda: "EUR",
      isin: "",
      geografia: "",
      setor: "",
      alvoPct: null,
      tese: "",
      quantidade: p.precoActual && p.precoActual > 0 ? (Number(p.current) || 0) / p.precoActual : 0,
      precoMedio: p.precoActual && p.precoActual > 0 && Number(p.current) > 0
        ? (Number(p.invested) || 0) / ((Number(p.current) || 0) / p.precoActual)
        : 0,
      precoActual: Number(p.precoActual) || 0,
      transacoes: Array.isArray(p.transacoes) ? p.transacoes : [],
    }));
    const fifo = buildFifoTaxLots(normalized, nowDate);
    openLots = fifo.openLots;
    realizedDisposals = opts && Array.isArray(opts.realizedDisposals) ? opts.realizedDisposals : fifo.realizedDisposals;
  }

  // Ring-fencing (Art. 55.º, n.º 1, al. d) CIRS): perdas cripto só abatem mais-valias cripto tributáveis (<365d)
  const realizedInYear = realizedDisposals.filter(d => d.anoFiscal === anoFiscal && !d.deferred && d.anexo === "G");
  const realizedCryptoTaxableGains = Math.max(
    0,
    realizedInYear.filter(d => d.classe === "Crypto").reduce((s, d) => s + d.ganho, 0)
  );
  const realizedMobiliarioTaxableGains = Math.max(
    0,
    realizedInYear.filter(d => d.classe !== "Crypto").reduce((s, d) => s + d.ganho, 0)
  );

  // Agregar perdas elegíveis por ticker apenas a partir de lotes FIFO abertos
  const lossByTicker = new Map<string, { ticker: string; nome: string; categoria: string; isCrypto: boolean; perdaLatente: number }>();
  const upcomingWindows: Array<{ ticker: string; nome: string; categoria: string; diasRestantes: number; marco: string; valorAtual: number }> = [];

  for (const lot of openLots) {
    if (!lot || lot.quantidadeRemanescente <= 1e-9) continue;
    const isCrypto = lot.classe === "Crypto";

    // Excluir lotes cripto com ≥ 365 dias (isentos pelo Art. 10.º n.º 22: perdas não dedutíveis)
    const eligibleForHarvest = !(isCrypto && lot.diasDetencao >= 365) && !isCertificadoAforroOrCatE(lot.classe, lot.nome, lot.ticker);
    if (eligibleForHarvest && lot.maisValiaLatente < 0) {
      const prev = lossByTicker.get(lot.ticker) || {
        ticker: lot.ticker,
        nome: lot.nome,
        categoria: lot.classe,
        isCrypto,
        perdaLatente: 0,
      };
      prev.perdaLatente += Math.abs(lot.maisValiaLatente);
      lossByTicker.set(lot.ticker, prev);
    }

    // Próximas janelas fiscais (≤ 180 dias) apenas sobre lotes abertos e com contagem data-a-data
    if (isCrypto && lot.diasDetencao >= 0 && lot.diasDetencao < 365) {
      const left = 365 - lot.diasDetencao;
      if (left <= 180) {
        upcomingWindows.push({
          ticker: lot.ticker,
          nome: lot.nome,
          categoria: "Crypto",
          diasRestantes: left,
          marco: "Isenção 0% IRS (365 dias)",
          valorAtual: lot.valorAtual,
        });
      }
    } else if (!isCrypto && !isCertificadoAforroOrCatE(lot.classe, lot.nome, lot.ticker) && lot.dataCompra) {
      const m2 = addCalendarYearsUtc(lot.dataCompra, 2);
      const m5 = addCalendarYearsUtc(lot.dataCompra, 5);
      const m8 = addCalendarYearsUtc(lot.dataCompra, 8);
      const milestones = [
        // >2 anos exige 2 anos + 1 dia data-a-data
        ...(m2 != null ? [{ targetMs: m2 + DAY_MS, label: "Lei 31/2024 · 25,2% (>2 anos)" }] : []),
        ...(m5 != null ? [{ targetMs: m5, label: "Lei 31/2024 · 22,4% (≥5 anos)" }] : []),
        ...(m8 != null ? [{ targetMs: m8, label: "Lei 31/2024 · 19,6% (≥8 anos)" }] : []),
      ];
      const nextM = milestones.find(m => {
        const diffDays = Math.ceil((m.targetMs - nowUtcMs) / DAY_MS);
        return diffDays > 0 && diffDays <= 180;
      });
      if (nextM) {
        upcomingWindows.push({
          ticker: lot.ticker,
          nome: lot.nome,
          categoria: lot.classe || "ETF/Ação",
          diasRestantes: Math.ceil((nextM.targetMs - nowUtcMs) / DAY_MS),
          marco: nextM.label,
          valorAtual: lot.valorAtual,
        });
      }
    }
  }

  let remCryptoGains = realizedCryptoTaxableGains;
  let remMobGains = realizedMobiliarioTaxableGains;
  const harvesting: Array<{
    ticker: string;
    nome: string;
    categoria: string;
    bolsaFiscal: "Crypto" | "Mobiliário";
    perdaLatente: number;
    perdaCompensavelImediata: number;
    poupancaIrs28: number;
    poupancaReporte5Anos: number;
  }> = [];

  const sortedLosses = [...lossByTicker.values()]
    .filter(x => x.perdaLatente > 25)
    .sort((a, b) => b.perdaLatente - a.perdaLatente);

  for (const item of sortedLosses) {
    const availGains = item.isCrypto ? remCryptoGains : remMobGains;
    const immediateOffsetLoss = Math.min(item.perdaLatente, availGains);
    if (item.isCrypto) remCryptoGains = Math.max(0, remCryptoGains - immediateOffsetLoss);
    else remMobGains = Math.max(0, remMobGains - immediateOffsetLoss);
    const carryLoss = Math.max(0, item.perdaLatente - immediateOffsetLoss);
    harvesting.push({
      ticker: item.ticker,
      nome: item.nome,
      categoria: item.categoria,
      bolsaFiscal: item.isCrypto ? "Crypto" : "Mobiliário",
      perdaLatente: Number(item.perdaLatente.toFixed(2)),
      perdaCompensavelImediata: Number(immediateOffsetLoss.toFixed(2)),
      poupancaIrs28: Number((immediateOffsetLoss * 0.28).toFixed(2)),
      poupancaReporte5Anos: Number((carryLoss * 0.28).toFixed(2)),
    });
  }

  upcomingWindows.sort((a, b) => a.diasRestantes - b.diasRestantes);
  const totalHarvestableLoss = Number(harvesting.reduce((s, h) => s + h.perdaLatente, 0).toFixed(2));
  const totalPotentialTaxOffset = Number(harvesting.reduce((s, h) => s + h.poupancaIrs28, 0).toFixed(2));
  const totalCarryforwardLoss = Number(harvesting.reduce((s, h) => s + Math.max(0, h.perdaLatente - h.perdaCompensavelImediata), 0).toFixed(2));

  return {
    harvesting: harvesting.slice(0, 5),
    upcomingWindows: upcomingWindows.slice(0, 5),
    totalHarvestableLoss,
    totalPotentialTaxOffset,
    totalCarryforwardLoss,
    realizedCryptoTaxableGains: Number(realizedCryptoTaxableGains.toFixed(2)),
    realizedMobiliarioTaxableGains: Number(realizedMobiliarioTaxableGains.toFixed(2)),
    avisoEnglobamento: "Ring-fencing (Art. 55.º, n.º 1, al. d) CIRS): menos-valias de criptoativos só abatem mais-valias de criptoativos (<365d). O reporte de perdas remanescentes nos 5 anos seguintes exige opção pelo englobamento obrigatório.",
  };
}

// ── ANEXO J (IRS PT — Quadro 8: Rendimentos de Capitais Obtidos no Estrangeiro) ──
export interface AnexoJDividendInput {
  tipo?: string; type?: string; data?: string; date?: string;
  ticker?: string; isin?: string; nome?: string; paisOrigem?: string; moeda?: string;
  valorBrutoEur?: number; valorBruto?: number; preco?: number; quantidade?: number;
  retencaoFonteEur?: number; retencaoFonte?: number; taxaCambio?: number;
}
export interface AnexoJTickerResumo {
  ticker: string; isin: string; paisCodigo: string; paisNome: string; codigoPaisAT: string;
  numPagamentos: number; rendimentoBrutoEur: number; impostoRetidoEur: number;
  rendimentoLiquidoEur: number; taxaRetencaoEfetivaPct: number;
}
export interface AnexoJPaisResumo {
  paisCodigo: string; paisNome: string; codigoPaisAT: string; codigoRendimentoAT: string;
  numPagamentos: number; rendimentoBrutoEur: number; impostoRetidoEur: number;
  rendimentoLiquidoEur: number; taxaRetencaoEfetivaPct: number; tickers: AnexoJTickerResumo[];
}
export interface AnexoJResumoResult {
  ano: number; codigoRendimentoAT: string; totalPagamentos: number;
  totalBrutoEur: number; totalRetidoEur: number; totalLiquidoEur: number;
  taxaRetencaoMediaPct: number; excluidosDomesticosPT: number;
  porPais: AnexoJPaisResumo[]; porTicker: AnexoJTickerResumo[];
}

const AT_COUNTRY_META: Readonly<Record<string, { nome: string; codigoAT: string }>> = {
  US: { nome: "Estados Unidos", codigoAT: "840" }, IE: { nome: "Irlanda", codigoAT: "372" },
  DE: { nome: "Alemanha", codigoAT: "276" },       FR: { nome: "França", codigoAT: "250" },
  NL: { nome: "Países Baixos", codigoAT: "528" },  GB: { nome: "Reino Unido", codigoAT: "826" },
  CH: { nome: "Suíça", codigoAT: "756" },          ES: { nome: "Espanha", codigoAT: "724" },
  LU: { nome: "Luxemburgo", codigoAT: "442" },     CA: { nome: "Canadá", codigoAT: "124" },
  JP: { nome: "Japão", codigoAT: "392" },          DK: { nome: "Dinamarca", codigoAT: "208" },
  SE: { nome: "Suécia", codigoAT: "752" },         BE: { nome: "Bélgica", codigoAT: "056" },
  IT: { nome: "Itália", codigoAT: "380" },         AU: { nome: "Austrália", codigoAT: "036" },
};

const roundCents = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

function inferCountryCode(tx: AnexoJDividendInput): string {
  const explicit = String(tx.paisOrigem || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(explicit)) return explicit;
  const isin = String(tx.isin || "").trim().toUpperCase();
  return /^[A-Z]{2}[A-Z0-9]{10}$/.test(isin) ? isin.slice(0, 2) : "XX";
}

/**
 * Agrupa dividendos estrangeiros por país da fonte e por ticker para o Quadro 8 do Anexo J (IRS PT — Código E11).
 * Precisão ao cêntimo via acumulação inteira.
 */
export function calcAnexoJResumo(
  transacoes: ReadonlyArray<AnexoJDividendInput> | null | undefined,
  ano: number | string,
): AnexoJResumoResult {
  const targetYear = Number(ano);
  const targetYearStr = String(targetYear);
  const CODIGO_RENDIMENTO_AT = "E11";
  const byTickerKey = new Map<string, { ticker: string; isin: string; paisCodigo: string; numPagamentos: number; brutoCents: number; retidoCents: number }>();
  let excluidosDomesticosPT = 0;

  for (const tx of transacoes || []) {
    const tipo = String(tx.tipo || tx.type || "").trim().toLowerCase();
    if (tipo !== "dividendo" && tipo !== "dividend") continue;
    const data = String(tx.data || tx.date || "").slice(0, 10);
    if (!data || data.slice(0, 4) !== targetYearStr) continue;
    const paisCodigo = inferCountryCode(tx);
    if (paisCodigo === "PT") { excluidosDomesticosPT++; continue; }

    const brutoEur =
      tx.valorBrutoEur != null && Number.isFinite(Number(tx.valorBrutoEur)) ? Math.max(0, Number(tx.valorBrutoEur))
      : tx.valorBruto != null && Number.isFinite(Number(tx.valorBruto)) ? Math.max(0, Number(tx.valorBruto))
      : Math.max(0, (Number(tx.preco) || 0) * (Number(tx.quantidade) || 1));
    const retidoEur =
      tx.retencaoFonteEur != null && Number.isFinite(Number(tx.retencaoFonteEur)) ? Math.max(0, Number(tx.retencaoFonteEur))
      : Math.max(0, Number(tx.retencaoFonte) || 0);
    if (brutoEur <= 0 && retidoEur <= 0) continue;

    const ticker = String(tx.ticker || tx.isin || tx.nome || "OUTRO").trim().toUpperCase();
    const isin = String(tx.isin || "").trim().toUpperCase();
    const key = `${paisCodigo}|${ticker}`;
    const prev = byTickerKey.get(key) || { ticker, isin, paisCodigo, numPagamentos: 0, brutoCents: 0, retidoCents: 0 };
    if (brutoEur > 0) {
      prev.numPagamentos += 1;
    }
    prev.brutoCents += Math.round(brutoEur * 100);
    prev.retidoCents += Math.round(retidoEur * 100);
    if (!prev.isin && isin) prev.isin = isin;
    byTickerKey.set(key, prev);
  }

  const porTicker: AnexoJTickerResumo[] = [...byTickerKey.values()]
    .map((acc) => {
      const meta = AT_COUNTRY_META[acc.paisCodigo] || { nome: acc.paisCodigo, codigoAT: "999" };
      return {
        ticker: acc.ticker, isin: acc.isin, paisCodigo: acc.paisCodigo, paisNome: meta.nome, codigoPaisAT: meta.codigoAT,
        numPagamentos: acc.numPagamentos,
        rendimentoBrutoEur: roundCents(acc.brutoCents / 100),
        impostoRetidoEur: roundCents(acc.retidoCents / 100),
        rendimentoLiquidoEur: roundCents((acc.brutoCents - acc.retidoCents) / 100),
        taxaRetencaoEfetivaPct: acc.brutoCents > 0 ? roundCents((acc.retidoCents / acc.brutoCents) * 100) : 0,
      };
    })
    .sort((a, b) => b.rendimentoBrutoEur - a.rendimentoBrutoEur || a.ticker.localeCompare(b.ticker));

  const byPaisMap = new Map<string, { brutoCents: number; retidoCents: number; numPagamentos: number; tickers: AnexoJTickerResumo[] }>();
  for (const t of porTicker) {
    const cur = byPaisMap.get(t.paisCodigo) || { brutoCents: 0, retidoCents: 0, numPagamentos: 0, tickers: [] };
    cur.brutoCents += Math.round(t.rendimentoBrutoEur * 100);
    cur.retidoCents += Math.round(t.impostoRetidoEur * 100);
    cur.numPagamentos += t.numPagamentos;
    cur.tickers.push(t);
    byPaisMap.set(t.paisCodigo, cur);
  }

  let totalBrutoCents = 0, totalRetidoCents = 0, totalPagamentos = 0;
  const porPais: AnexoJPaisResumo[] = [...byPaisMap.entries()]
    .map(([paisCodigo, agg]) => {
      const meta = AT_COUNTRY_META[paisCodigo] || { nome: paisCodigo, codigoAT: "999" };
      totalBrutoCents += agg.brutoCents; totalRetidoCents += agg.retidoCents; totalPagamentos += agg.numPagamentos;
      return {
        paisCodigo, paisNome: meta.nome, codigoPaisAT: meta.codigoAT, codigoRendimentoAT: CODIGO_RENDIMENTO_AT,
        numPagamentos: agg.numPagamentos,
        rendimentoBrutoEur: roundCents(agg.brutoCents / 100),
        impostoRetidoEur: roundCents(agg.retidoCents / 100),
        rendimentoLiquidoEur: roundCents((agg.brutoCents - agg.retidoCents) / 100),
        taxaRetencaoEfetivaPct: agg.brutoCents > 0 ? roundCents((agg.retidoCents / agg.brutoCents) * 100) : 0,
        tickers: agg.tickers,
      };
    })
    .sort((a, b) => b.rendimentoBrutoEur - a.rendimentoBrutoEur || a.paisCodigo.localeCompare(b.paisCodigo));

  return {
    ano: targetYear, codigoRendimentoAT: CODIGO_RENDIMENTO_AT, totalPagamentos,
    totalBrutoEur: roundCents(totalBrutoCents / 100),
    totalRetidoEur: roundCents(totalRetidoCents / 100),
    totalLiquidoEur: roundCents((totalBrutoCents - totalRetidoCents) / 100),
    taxaRetencaoMediaPct: totalBrutoCents > 0 ? roundCents((totalRetidoCents / totalBrutoCents) * 100) : 0,
    excluidosDomesticosPT, porPais, porTicker,
  };
}
