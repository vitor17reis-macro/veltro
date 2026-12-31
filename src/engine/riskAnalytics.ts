// Análise de Risco, Diversificação & Posições do Portfólio — Veltro Pro

export interface RiskTransaction {
  data?: string;
  tipo?: string;
  quantidade?: number | string;
  preco?: number | string;
  nota?: string;
}

export interface RiskPosition {
  nome: string;
  ticker?: string;
  categoria: string;
  classe?: string;
  quantidade: number;
  precoMedio: number;
  precoActual: number;
  change24?: number | null;
  transacoes?: RiskTransaction[];
}

export interface PortfolioHistoryPoint {
  data: string;
  valor: number;
  twrIndex?: number | null;
}

export interface ShadowPortfolioResult {
  totalInvested: number;
  totalCurrent: number;
  cryptoPL: number;
  cryptoPLPct: number;
  etfHypothetical: number;
  opportunityCost: number;
  cryptoConcentration: number;
  monthsHeld: number;
  worstAsset: {
    nome: string;
    pl: number;
    pct: number;
  };
}

export function calcShadowPortfolio(
  portfolio_posicoes: RiskPosition[] | null | undefined,
  sp_ret: number,
): ShadowPortfolioResult | null {
  if (!portfolio_posicoes?.length) return null;

  const cryptos = portfolio_posicoes.filter((p) => p.categoria === "Crypto");
  if (!cryptos.length) return null;

  const totalInvested = cryptos.reduce((s, p) => s + p.precoMedio * p.quantidade, 0);
  const totalCurrent = cryptos.reduce((s, p) => s + p.precoActual * p.quantidade, 0);
  const cryptoPL = totalCurrent - totalInvested;
  const cryptoPLPct = totalInvested > 0 ? (cryptoPL / totalInvested) * 100 : 0;

  const monthsHeld = 14;
  const etfReturn = Math.pow(1 + sp_ret, monthsHeld / 12) - 1;
  const etfHypothetical = totalInvested * (1 + etfReturn);
  const opportunityCost = etfHypothetical - totalCurrent;

  const totalPortfolio = portfolio_posicoes.reduce((s, p) => s + p.precoActual * p.quantidade, 0);
  const cryptoConcentration = totalPortfolio > 0 ? (totalCurrent / totalPortfolio) * 100 : 0;

  return {
    totalInvested,
    totalCurrent,
    cryptoPL,
    cryptoPLPct,
    etfHypothetical,
    opportunityCost,
    cryptoConcentration,
    monthsHeld,
    worstAsset: cryptos
      .map((p) => ({
        nome: p.nome,
        pl: (p.precoActual - p.precoMedio) * p.quantidade,
        pct: p.precoMedio > 0 ? ((p.precoActual - p.precoMedio) / p.precoMedio) * 100 : 0,
      }))
      .sort((a, b) => a.pct - b.pct)[0],
  };
}

// ── MAX DRAWDOWN ──────────────────────────────────────────────────────────────

export interface MaxDrawdownResult {
  maxDD: number;
  peakValue: number;
  troughValue: number;
  peakDate: string | undefined;
  troughDate: string | undefined;
  currentValue: number;
  volatility: number;
  daysToRecovery: number | null;
  isInDrawdown: boolean;
}

function extractHomogeneousSeries(portfolio_historico: PortfolioHistoryPoint[]): number[] {
  const allValidTwr = portfolio_historico.every(
    (h) => Number.isFinite(Number(h.twrIndex)) && Number(h.twrIndex) > 0,
  );
  return allValidTwr
    ? portfolio_historico.map((h) => Number(h.twrIndex))
    : portfolio_historico.map((h) => Number(h.valor) || 0);
}

export function calcMaxDrawdown(
  portfolio_historico: PortfolioHistoryPoint[] | null | undefined,
): MaxDrawdownResult | null {
  if (!portfolio_historico?.length || portfolio_historico.length < 2) return null;

  const vals = extractHomogeneousSeries(portfolio_historico);
  let maxDD = 0;
  let peak = vals[0];
  let peakIdx = 0;
  let ddStart = 0;
  let ddEnd = 0;

  for (let i = 1; i < vals.length; i++) {
    if (vals[i] > peak) {
      peak = vals[i];
      peakIdx = i;
    }
    const dd = peak > 0 ? ((vals[i] - peak) / peak) * 100 : 0;
    if (dd < maxDD) {
      maxDD = dd;
      ddStart = peakIdx;
      ddEnd = i;
    }
  }

  const returns: number[] = [];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i - 1] > 0) returns.push((vals[i] - vals[i - 1]) / vals[i - 1]);
  }
  const meanR = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const variance = returns.length > 0 ? returns.reduce((s, r) => s + Math.pow(r - meanR, 2), 0) / returns.length : 0;
  const volatility = Math.sqrt(variance) * 100;

  const current = vals[vals.length - 1];
  const peakVal = vals[ddStart];
  const daysToRecovery =
    current < peakVal
      ? meanR > 0
        ? Math.round(Math.log(peakVal / current) / Math.log(1 + meanR))
        : null
      : 0;

  return {
    maxDD: +maxDD.toFixed(2),
    peakValue: peakVal,
    troughValue: vals[ddEnd],
    peakDate: portfolio_historico[ddStart]?.data,
    troughDate: portfolio_historico[ddEnd]?.data,
    currentValue: current,
    volatility: +volatility.toFixed(2),
    daysToRecovery,
    isInDrawdown: current < peakVal,
  };
}

// ── VALUE AT RISK ────────────────────────────────────────────────────────────

export interface VaRResult {
  dailyVol: number;
  var30dPct: number;
  var30dEur: number;
  confidence: number;
}

export function calcVaR(
  portfolio_historico: PortfolioHistoryPoint[] | null | undefined,
  totalCurrent: number,
): VaRResult | null {
  if (!portfolio_historico?.length || portfolio_historico.length < 5) return null;

  const vals = extractHomogeneousSeries(portfolio_historico);
  const returns: number[] = [];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i - 1] > 0) returns.push((vals[i] - vals[i - 1]) / vals[i - 1]);
  }
  if (returns.length < 4) return null;

  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / returns.length;
  const dailyVol = Math.sqrt(variance);

  // VaR 95% (z=1.645), escalado para 30 dias e limitado a 100% do capital (perda máxima física)
  const z = 1.645;
  const var30dPct = Math.min(1, z * dailyVol * Math.sqrt(30));
  const var30dEur = Math.min(totalCurrent, totalCurrent * var30dPct);

  return {
    dailyVol: +(dailyVol * 100).toFixed(2),
    var30dPct: +(var30dPct * 100).toFixed(2),
    var30dEur: Math.round(var30dEur),
    confidence: 95,
  };
}

// ── TEMPO DE RECUPERAÇÃO HISTÓRICO ────────────────────────────────────────────

export interface RecoveryTimeResult {
  maxDDPct: number;
  peakDate: string | undefined;
  troughDate: string | undefined;
  recoveryDate: string | null;
  daysToRecover: number | null;
  daysSinceTrough: number | null;
  stillRecovering: boolean;
}

export function calcRecoveryTime(
  portfolio_historico: PortfolioHistoryPoint[] | null | undefined,
): RecoveryTimeResult | null {
  if (!portfolio_historico?.length || portfolio_historico.length < 3) return null;

  const vals = portfolio_historico.map((h) => h.valor);
  let peak = vals[0];
  let peakIdx = 0;
  let troughIdx = 0;
  let maxDD = 0;

  for (let i = 1; i < vals.length; i++) {
    if (vals[i] > peak) {
      peak = vals[i];
      peakIdx = i;
    }
    const dd = peak > 0 ? (vals[i] - peak) / peak : 0;
    if (dd < maxDD) {
      maxDD = dd;
      troughIdx = i;
    }
  }

  const peakVal = vals[peakIdx];
  let recoveryIdx: number | null = null;
  for (let i = troughIdx + 1; i < vals.length; i++) {
    if (vals[i] >= peakVal) {
      recoveryIdx = i;
      break;
    }
  }

  const troughDate = portfolio_historico[troughIdx]?.data;
  const peakDate = portfolio_historico[peakIdx]?.data;
  const recoveryDate = recoveryIdx != null ? (portfolio_historico[recoveryIdx]?.data ?? null) : null;

  const daysToRecover =
    recoveryDate && troughDate
      ? Math.round((new Date(recoveryDate).getTime() - new Date(troughDate).getTime()) / 86400000)
      : null;

  const daysSinceTrough =
    !recoveryDate && troughDate
      ? Math.round(
          (new Date(portfolio_historico[portfolio_historico.length - 1].data).getTime() -
            new Date(troughDate).getTime()) /
            86400000,
        )
      : null;

  return {
    maxDDPct: +(maxDD * 100).toFixed(2),
    peakDate,
    troughDate,
    recoveryDate,
    daysToRecover,
    daysSinceTrough,
    stillRecovering: !recoveryDate && vals[vals.length - 1] < peakVal,
  };
}

// ── CORRELAÇÃO CRYPTO-A-CRYPTO ────────────────────────────────────────────────

export interface CorrelationMatrixResult {
  matrix: Array<{ nome: string; correlations: number[] }>;
  names: string[];
  avgCorrelation: number;
  diversificationIllusion: boolean;
}

export function calcCorrelationMatrix(
  portfolio_posicoes: RiskPosition[] | null | undefined,
): CorrelationMatrixResult | null {
  const cryptos = (portfolio_posicoes || []).filter(
    (p): p is RiskPosition & { change24: number } => p.categoria === "Crypto" && p.change24 != null,
  );
  if (cryptos.length < 2) return null;

  const matrix = cryptos.map((a) => ({
    nome: a.nome,
    correlations: cryptos.map((b) => {
      if (a.nome === b.nome) return 1;
      const sameDirection = (a.change24 >= 0) === (b.change24 >= 0);
      const magDiff = Math.abs(Math.abs(a.change24) - Math.abs(b.change24));
      const corr = sameDirection ? 1 - Math.min(magDiff / 20, 0.8) : -1 + Math.min(magDiff / 20, 0.8);
      return +corr.toFixed(2);
    }),
  }));

  let sum = 0;
  let count = 0;
  matrix.forEach((row, i) =>
    row.correlations.forEach((c, j) => {
      if (i !== j) {
        sum += c;
        count++;
      }
    }),
  );
  const avgCorrelation = count > 0 ? sum / count : 0;

  return {
    matrix,
    names: cryptos.map((c) => c.nome),
    avgCorrelation: +avgCorrelation.toFixed(2),
    diversificationIllusion: avgCorrelation > 0.6,
  };
}

// ── FIRE CONTRIBUTION SCORE POR ATIVO ────────────────────────────────────────

export interface FireContributionItem {
  nome: string;
  ticker: string | undefined;
  categoria: string;
  invested: number;
  current: number;
  pl: number;
  etfHypothetical: number;
  fireContribution: number;
  fireMonthsImpact: number;
  isHelping: boolean;
}

export function calcFIREContribution(
  portfolio_posicoes: RiskPosition[] | null | undefined,
  sp_ret: number,
  fire_n1: number,
): FireContributionItem[] | null {
  if (!portfolio_posicoes?.length) return null;

  const monthsHeld = 14;
  const etfReturn = Math.pow(1 + sp_ret, monthsHeld / 12) - 1;

  return portfolio_posicoes
    .map((p) => {
      const invested = p.precoMedio * p.quantidade;
      const current = p.precoActual * p.quantidade;
      const pl = current - invested;

      const etfHypothetical = invested * (1 + etfReturn);
      const fireContribution = current - etfHypothetical;
      const fireMonthsImpact = fire_n1 > 0 ? (fireContribution / fire_n1) * 417 : 0;

      return {
        nome: p.nome,
        ticker: p.ticker,
        categoria: p.categoria,
        invested,
        current,
        pl,
        etfHypothetical,
        fireContribution,
        fireMonthsImpact: +fireMonthsImpact.toFixed(1),
        isHelping: fireContribution >= 0,
      };
    })
    .sort((a, b) => a.fireContribution - b.fireContribution);
}

// ── CORE vs SATÉLITE ──────────────────────────────────────────────────────────

export interface CoreVsSatelliteResult {
  coreVal: number;
  satelliteVal: number;
  total: number;
  corePct: number;
  satellitePct: number;
  isOverSatellite: boolean;
  excessPct: number;
  excessEur: number;
  recommendedMax: number;
}

export function calcCoreVsSatellite(
  portfolio_posicoes: RiskPosition[] | null | undefined,
): CoreVsSatelliteResult | null {
  if (!portfolio_posicoes?.length) return null;

  const CORE_CATS = ["ETF", "Acoes"];
  let coreVal = 0;
  let satelliteVal = 0;

  portfolio_posicoes.forEach((p) => {
    const val = p.precoActual * p.quantidade;
    if (CORE_CATS.includes(p.categoria)) coreVal += val;
    else satelliteVal += val;
  });

  const total = coreVal + satelliteVal;
  const satellitePct = total > 0 ? (satelliteVal / total) * 100 : 0;
  const corePct = total > 0 ? (coreVal / total) * 100 : 0;

  const RECOMMENDED_MAX_SATELLITE = 30;
  const isOverSatellite = satellitePct > RECOMMENDED_MAX_SATELLITE;
  const excessPct = isOverSatellite ? satellitePct - RECOMMENDED_MAX_SATELLITE : 0;
  const excessEur = total * (excessPct / 100);

  return {
    coreVal,
    satelliteVal,
    total,
    corePct: +corePct.toFixed(1),
    satellitePct: +satellitePct.toFixed(1),
    isOverSatellite,
    excessPct: +excessPct.toFixed(1),
    excessEur: Math.round(excessEur),
    recommendedMax: RECOMMENDED_MAX_SATELLITE,
  };
}

export function calcPosicaoFromTransacoes(
  transacoes: RiskTransaction[] | null | undefined,
): { quantidade: number; precoMedio: number } {
  if (!transacoes?.length) return { quantidade: 0, precoMedio: 0 };
  const ordenadas = [...transacoes].sort((a, b) => (a.data || "").localeCompare(b.data || ""));
  let qtd = 0;
  let custoTotal = 0;
  ordenadas.forEach((t) => {
    const q = Number(t.quantidade) || 0;
    const p = Number(t.preco) || 0;
    if (t.tipo === "venda") {
      const custoMedioAtual = qtd > 0 ? custoTotal / qtd : 0;
      qtd = Math.max(0, qtd - q);
      custoTotal = Math.max(0, custoTotal - custoMedioAtual * q);
    } else if (t.tipo === "ajuste") {
      qtd = Math.max(0, qtd + q);
    } else if (t.tipo === "dividendo" || t.tipo === "dividend") {
      // Dividendos são rendimentos de capitais (Cat. E) e não alteram quantidade nem custo de aquisição.
    } else {
      qtd += q;
      custoTotal += q * p;
    }
  });
  return { quantidade: qtd, precoMedio: qtd > 0 ? custoTotal / qtd : 0 };
}

// ── MAIS-VALIAS REALIZADAS (para IRS) ──────────────────────────────────────

export interface MaisValiaRealizadaItem {
  data: string | undefined;
  nome: string;
  ticker: string | undefined;
  quantidade: number;
  custoMedio: number;
  precoVenda: number;
  ganho: number;
}

export function calcMaisValiasRealizadas(
  portfolio_posicoes: RiskPosition[] | null | undefined,
  ano: number | string,
): MaisValiaRealizadaItem[] {
  const resultado: MaisValiaRealizadaItem[] = [];
  (portfolio_posicoes || []).forEach((pos) => {
    const txs = [...(pos.transacoes || [])].sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    let qtd = 0;
    let custoTotal = 0;
    txs.forEach((t) => {
      const q = Number(t.quantidade) || 0;
      const p = Number(t.preco) || 0;
      if (t.tipo === "venda") {
        const custoMedio = qtd > 0 ? custoTotal / qtd : 0;
        const ganho = (p - custoMedio) * q;
        const isTrocaCrypto = (t.nota || "").toLowerCase().startsWith("troca");
        if ((t.data || "").slice(0, 4) === String(ano) && !isTrocaCrypto) {
          resultado.push({
            data: t.data,
            nome: pos.nome,
            ticker: pos.ticker,
            quantidade: q,
            custoMedio,
            precoVenda: p,
            ganho,
          });
        }
        qtd = Math.max(0, qtd - q);
        custoTotal = Math.max(0, custoTotal - custoMedio * q);
      } else if (t.tipo === "ajuste") {
        qtd = Math.max(0, qtd + q);
      } else if (t.tipo === "dividendo" || t.tipo === "dividend") {
        // Dividendos são rendimentos Cat. E e não alteram quantidade nem custo de aquisição.
      } else {
        qtd += q;
        custoTotal += q * p;
      }
    });
  });
  return resultado.sort((a, b) => (a.data || "").localeCompare(b.data || ""));
}

// ── REBALANCEAMENTO SUGERIDO ───────────────────────────────────────────────

export interface RebalanceamentoLinha {
  categoria: string;
  atualVal: number;
  alvoVal: number;
  delta: number;
  atualPct: number;
  alvoPct: number;
  deltaPct: number;
}

export interface RebalanceamentoResult {
  total: number;
  linhas: RebalanceamentoLinha[];
  somaAlvo: number;
  somaAlvoValida: boolean;
}

export function calcRebalanceamento(
  portfolio_posicoes: RiskPosition[] | null | undefined,
  alvos: Record<string, number | string> | null | undefined,
): RebalanceamentoResult | null {
  if (!portfolio_posicoes?.length || !alvos) return null;

  const total = portfolio_posicoes.reduce((s, p) => s + p.precoActual * p.quantidade, 0);
  if (total <= 0) return null;

  const porCategoria: Record<string, number> = {};
  portfolio_posicoes.forEach((p) => {
    const val = p.precoActual * p.quantidade;
    porCategoria[p.categoria] = (porCategoria[p.categoria] || 0) + val;
  });

  const categorias = [...new Set([...Object.keys(porCategoria), ...Object.keys(alvos)])];

  const linhas = categorias
    .map((cat) => {
      const atualVal = porCategoria[cat] || 0;
      const atualPct = (atualVal / total) * 100;
      const alvoPct = Number(alvos[cat]) || 0;
      const alvoVal = total * (alvoPct / 100);
      const delta = alvoVal - atualVal;
      return {
        categoria: cat,
        atualVal,
        alvoVal,
        delta,
        atualPct: +atualPct.toFixed(1),
        alvoPct: +alvoPct.toFixed(1),
        deltaPct: +(alvoPct - atualPct).toFixed(1),
      };
    })
    .sort((a, b) => b.atualVal - a.atualVal);

  const somaAlvo = Object.values(alvos).reduce<number>((s, v) => s + (Number(v) || 0), 0);

  return { total, linhas, somaAlvo: +somaAlvo.toFixed(1), somaAlvoValida: Math.abs(somaAlvo - 100) < 0.5 };
}

// ── BREAKEVEN PONDERADO PELO TEMPO ────────────────────────────────────────────

export interface BreakevenTimelineResult {
  alreadyPositive: boolean;
  gap: number;
  monthsToBreakeven: number | null;
  totalInvested?: number;
  totalCurrent?: number;
}

export function calcBreakevenTimeline(
  portfolio_posicoes: RiskPosition[] | null | undefined,
  monthlyContribution: number,
): BreakevenTimelineResult | null {
  if (!portfolio_posicoes?.length) return null;

  const totalInvested = portfolio_posicoes.reduce((s, p) => s + p.precoMedio * p.quantidade, 0);
  const totalCurrent = portfolio_posicoes.reduce((s, p) => s + p.precoActual * p.quantidade, 0);
  const gap = totalInvested - totalCurrent;

  if (gap <= 0) return { alreadyPositive: true, gap: 0, monthsToBreakeven: 0 };
  if (!monthlyContribution || monthlyContribution <= 0) {
    return { alreadyPositive: false, gap: Math.round(gap), monthsToBreakeven: null };
  }

  const monthsToBreakeven = Math.ceil(gap / monthlyContribution);

  return {
    alreadyPositive: false,
    gap: Math.round(gap),
    monthsToBreakeven,
    totalInvested,
    totalCurrent,
  };
}

// ── SKEWNESS / DISTRIBUIÇÃO DE P&L ───────────────────────────────────────────

export interface PLItem {
  nome: string;
  pl: number;
  pct: number;
  current: number;
}

export interface PLDistributionResult {
  nWinners: number;
  nLosers: number;
  totalWinnersPL: number;
  totalLosersPL: number;
  topLosers: PLItem[];
  topWinners: PLItem[];
  worstOutweighsBest: boolean;
  worstLoser: PLItem | null;
  bestWinner: PLItem | null;
}

export function calcPLDistribution(
  portfolio_posicoes: RiskPosition[] | null | undefined,
): PLDistributionResult | null {
  if (!portfolio_posicoes?.length) return null;

  const withPL: PLItem[] = portfolio_posicoes.map((p) => {
    const invested = p.precoMedio * p.quantidade;
    const current = p.precoActual * p.quantidade;
    return { nome: p.nome, pl: current - invested, pct: invested > 0 ? ((current - invested) / invested) * 100 : 0, current };
  });

  const winners = withPL.filter((p) => p.pl >= 0).sort((a, b) => b.pl - a.pl);
  const losers = withPL.filter((p) => p.pl < 0).sort((a, b) => a.pl - b.pl);

  const totalWinnersPL = winners.reduce((s, p) => s + p.pl, 0);
  const totalLosersPL = losers.reduce((s, p) => s + p.pl, 0);

  const topLosers = losers.slice(0, 3);
  const topWinners = winners.slice(0, 3);
  const topWinnersWeight = topWinners.reduce((s, p) => s + p.pl, 0);

  return {
    nWinners: winners.length,
    nLosers: losers.length,
    totalWinnersPL,
    totalLosersPL,
    topLosers,
    topWinners,
    worstOutweighsBest: losers.length > 0 && winners.length > 0 && Math.abs(losers[0].pl) > topWinnersWeight,
    worstLoser: losers[0] || null,
    bestWinner: winners[0] || null,
  };
}

// ── EFFICIENT FRONTIER SIMPLIFICADO ──────────────────────────────────────────

export interface EfficientFrontierPoint {
  label: string;
  risk: number;
  return: number;
  color: string;
  isCurrent?: boolean;
}

export interface EfficientFrontierResult {
  points: EfficientFrontierPoint[];
  cryptoPct: number;
  etfPct: number;
  acoesPct: number;
  obrigPct: number;
}

export function calcEfficientFrontier(
  portfolio_posicoes: RiskPosition[] | null | undefined,
  portfolio_historico: PortfolioHistoryPoint[] | null | undefined,
  sp_ret: number,
): EfficientFrontierResult | null {
  if (!portfolio_posicoes?.length) return null;

  let cryptoVal = 0;
  let etfVal = 0;
  let acoesVal = 0;
  let obrigVal = 0;
  let outroVal = 0;
  for (const p of portfolio_posicoes) {
    const v = Math.max(0, (Number(p.precoActual) || 0) * (Number(p.quantidade) || 0));
    const cat = String(p.classe || p.categoria || "Outro")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (cat.includes("crypto") || cat.includes("cripto")) cryptoVal += v;
    else if (cat.includes("etf")) etfVal += v;
    else if (cat.includes("acao") || cat.includes("acoes") || cat.includes("stock")) acoesVal += v;
    else if (cat.includes("obrig") || cat.includes("bond") || cat.includes("certific")) obrigVal += v;
    else outroVal += v;
  }
  const total = cryptoVal + etfVal + acoesVal + obrigVal + outroVal;
  const etfReturn = Number.isFinite(Number(sp_ret)) ? Number(sp_ret) : 0.08;

  const etfVol = 0.15;
  const acoesVol = 0.22;
  const obrigVol = 0.06;
  const outroVol = 0.12;
  let cryptoVol = 0.65;
  if (total > 0 && cryptoVal / total >= 0.7 && portfolio_historico && portfolio_historico.length > 5) {
    const vals = extractHomogeneousSeries(portfolio_historico);
    const returns: number[] = [];
    for (let i = 1; i < vals.length; i++) if (vals[i - 1] > 0) returns.push((vals[i] - vals[i - 1]) / vals[i - 1]);
    if (returns.length > 0) {
      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / returns.length;
      const calcVol = Math.sqrt(variance) * Math.sqrt(252);
      if (Number.isFinite(calcVol) && calcVol >= 0.35 && calcVol <= 1.5) cryptoVol = calcVol;
    }
  }

  const currentRisk =
    total > 0
      ? (cryptoVal * cryptoVol + etfVal * etfVol + acoesVal * acoesVol + obrigVal * obrigVol + outroVal * outroVol) / total
      : 0;
  const currentRet =
    total > 0
      ? (cryptoVal * 0.15 + etfVal * etfReturn + acoesVal * (etfReturn + 0.01) + obrigVal * 0.035 + outroVal * 0.04) / total
      : 0;

  const points: EfficientFrontierPoint[] = [
    { label: "100% ETF", risk: etfVol, return: etfReturn, color: "var(--v-violet)" },
    { label: "100% Crypto", risk: cryptoVol, return: 0.15, color: "var(--v-orange)" },
    { label: "50/50", risk: ((etfVol + cryptoVol) / 2) * 0.85, return: (etfReturn + 0.15) / 2, color: "var(--v-amber)" },
    { label: "Atual", risk: currentRisk, return: currentRet, color: "var(--v-teal)", isCurrent: true },
  ];

  return {
    points,
    cryptoPct: total > 0 ? (cryptoVal / total) * 100 : 0,
    etfPct: total > 0 ? (etfVal / total) * 100 : 0,
    acoesPct: total > 0 ? (acoesVal / total) * 100 : 0,
    obrigPct: total > 0 ? (obrigVal / total) * 100 : 0,
  };
}
