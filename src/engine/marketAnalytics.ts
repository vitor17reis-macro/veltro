// Motor de Análise Técnica e Quantitativa para o Radar de Mercado e Detalhe de Ativos

export interface PricePoint {
  date?: string;
  price?: number | string;
}

export interface MarketTx {
  tipo?: string;
  type?: string;
  data?: string;
  date?: string;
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

  const meanR = dailyRets.reduce((s, r) => s + r, 0) / Math.max(1, dailyRets.length);
  const variance = dailyRets.reduce((s, r) => s + Math.pow(r - meanR, 2), 0) / Math.max(1, dailyRets.length);
  const dailyStd = Math.sqrt(variance);
  const volAnnualPct = dailyStd * Math.sqrt(252) * 100;
  const annRet = meanR * 252;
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

// 3. Contador de Isenção Fiscal Crypto PT (365 dias)
export function calcCryptoTaxExemption(transacoes: MarketTx[] = [], nowDate = new Date()) {
  const buys = (transacoes || []).filter(t => (t.tipo || t.type) === "compra" || (t.tipo || t.type) === "buy");
  if (!buys.length) return null;
  const nowMs = nowDate.getTime();
  const DAY_MS = 86400000;
  let exemptLots = 0;
  let pendingLots = 0;
  let minDaysLeft = Infinity;
  for (const b of buys) {
    const d = new Date(b.data || b.date || "");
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

export function analyzePortfolioHealth(
  posicoes: PortfolioHealthInput[] = [],
  alvos: Record<string, number> = {}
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

  // Score composto (0-100): diversificação + disciplina de alvos + risco satélite
  let score = 100;
  if (maxWeightPct > 50) score -= 22;
  else if (maxWeightPct > 35) score -= 12;
  else if (maxWeightPct > 25) score -= 5;

  if (effectivePositions < 2) score -= 18;
  else if (effectivePositions < 3.5) score -= 8;

  if (maxDriftPct > 20) score -= 18;
  else if (maxDriftPct > 10) score -= 10;
  else if (maxDriftPct > 5) score -= 4;

  const cryptoPct = ((byCat["Crypto"] || 0) / totalCurrent) * 100;
  if (cryptoPct > 40) score -= 18;
  else if (cryptoPct > 25) score -= 10;

  score = Math.max(15, Math.min(100, Math.round(score)));
  let grade = "Excelente";
  if (score < 50) grade = "Risco Elevado";
  else if (score < 70) grade = "Atenção";
  else if (score < 85) grade = "Sólida";

  const actions: string[] = [];
  if (maxWeightPct > 35) {
    actions.push(`Concentração alta em ${maxWeightTicker} (${maxWeightPct.toFixed(1)}%): direciona novos aportes para ativos subponderados.`);
  }
  if (maxDriftPct > 8 && maxDriftCat !== "—") {
    actions.push(`Desvio de ${maxDriftPct.toFixed(1)}pp na categoria ${maxDriftCat}: usa o Smart Rebalance por aporte para corrigir sem gerar IRS.`);
  }
  if (cryptoPct > 25) {
    actions.push(`Exposição a Crypto em ${cryptoPct.toFixed(1)}% (>25%): protege lucros em lotes com ≥ 365 dias (0% IRS em Portugal).`);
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

export function calcTaxOpportunitiesPT(posicoes: PortfolioHealthInput[] = [], nowDate = new Date()) {
  const nowMs = nowDate.getTime();
  const DAY_MS = 86400000;
  const harvesting: Array<{ ticker: string; nome: string; categoria: string; perdaLatente: number; poupancaIrs28: number }> = [];
  const upcomingWindows: Array<{ ticker: string; nome: string; categoria: string; diasRestantes: number; marco: string; valorAtual: number }> = [];

  for (const p of posicoes || []) {
    if (!p || p.ticker === "USDC-EUR") continue;
    const cur = Number(p.current) || 0;
    const inv = Number(p.invested) || 0;
    const pl = cur - inv;
    const isCrypto = String(p.categoria || "").toLowerCase() === "crypto";

    if (pl < -25) {
      harvesting.push({
        ticker: p.ticker || "?",
        nome: p.nome || p.ticker || "?",
        categoria: p.categoria || "Outro",
        perdaLatente: Math.abs(pl),
        poupancaIrs28: Math.abs(pl) * 0.28,
      });
    }

    const prAct = Number(p.precoActual) || 0;
    for (const tx of p.transacoes || []) {
      const tipo = tx.tipo || tx.type;
      if (tipo !== "compra" && tipo !== "buy") continue;
      const d = new Date(tx.data || tx.date || "");
      if (isNaN(d.getTime())) continue;
      const dias = Math.floor((nowMs - d.getTime()) / DAY_MS);
      const valAtual = (Number(tx.quantidade) || 0) * prAct;

      if (isCrypto && dias >= 0 && dias < 365) {
        const left = 365 - dias;
        if (left <= 180) {
          upcomingWindows.push({
            ticker: p.ticker || "?",
            nome: p.nome || p.ticker || "?",
            categoria: "Crypto",
            diasRestantes: left,
            marco: "Isenção 0% IRS (365 dias)",
            valorAtual: valAtual,
          });
        }
      } else if (!isCrypto && dias >= 0) {
        const milestones = [
          { days: 731, label: "Lei 31/2024 · 25,2% (>2 anos)" },
          { days: 1826, label: "Lei 31/2024 · 22,4% (≥5 anos)" },
          { days: 2922, label: "Lei 31/2024 · 19,6% (≥8 anos)" },
        ];
        const nextM = milestones.find(m => dias < m.days && m.days - dias <= 180);
        if (nextM) {
          upcomingWindows.push({
            ticker: p.ticker || "?",
            nome: p.nome || p.ticker || "?",
            categoria: p.categoria || "ETF/Ação",
            diasRestantes: nextM.days - dias,
            marco: nextM.label,
            valorAtual: valAtual,
          });
        }
      }
    }
  }

  harvesting.sort((a, b) => b.perdaLatente - a.perdaLatente);
  upcomingWindows.sort((a, b) => a.diasRestantes - b.diasRestantes);
  return {
    harvesting: harvesting.slice(0, 5),
    upcomingWindows: upcomingWindows.slice(0, 5),
    totalHarvestableLoss: harvesting.reduce((s, h) => s + h.perdaLatente, 0),
    totalPotentialTaxOffset: harvesting.reduce((s, h) => s + h.poupancaIrs28, 0),
  };
}
