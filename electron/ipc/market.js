'use strict';

const {
  COINGECKO_MAP,
  COINGECKO_SYMBOL_MAP,
  getKnownGeckoId,
  BINANCE_SYMBOL_MAP,
  isGeckoCoolingDown,
  markGeckoRateLimited,
  geckoThrottled,
  fetchCoinGeckoBatchPrices,
  fetchCoinbaseSpotPrice,
  fetchCryptoCompareBatch,
  getEurUsdRate,
  getFxRateToEur,
  normalizeQuoteToEur,
  getHistoricalEurUsdRate,
  fetchBinanceHistory: fetchBinanceHistoryFallback,
  fetchStooqQuote,
} = require('../market');

function registerMarketHandlers({
  ipcMain,
  assertTrustedSender,
  lerDados,
  guardarDados,
  ficheiroPrincipalEstaEncriptado,
  getCachedKey,
  getMainWindow,
  fetchFn,
}) {
  const fetch = fetchFn || globalThis.fetch;

async function fetchWithTimeout(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function withDeadline(promise, timeoutMs = 4500) {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function fetchCoinGeckoPrice(geckoId, currency = 'eur') {
  if (!geckoId || isGeckoCoolingDown()) return null;
  try {
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(geckoId)}&vs_currencies=${currency}&include_24hr_change=true`;
    const res = await geckoThrottled(() => fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 3200));
    if (res.status === 429) {
      markGeckoRateLimited();
      return null;
    }
    if (!res.ok) return null;
    const json = await res.json();
    const data = json?.[geckoId];
    if (!data || !Number.isFinite(data[currency]) || data[currency] <= 0) return null;
    const price = data[currency];
    const change24 = data[`${currency}_24h_change`] || 0;
    const prevClose = price / (1 + change24 / 100);
    return { price, prevClose, change24, source: 'coingecko', geckoId, time: Math.floor(Date.now() / 1000) };
  } catch (e) {
    console.error(`Erro CoinGecko ${geckoId}:`, e.message);
    return null;
  }
}

async function normalizeQuoteResultToEur(res, eurUsdPromise = null) {
  if (!res || !Number.isFinite(res.price) || res.price <= 0) return res;
  const rawCur = String(res.currency || 'EUR').trim() || 'EUR';
  if (rawCur.toUpperCase() === 'EUR') {
    return {
      ...res,
      moedaCotacao: 'EUR',
      precoActualOriginal: res.price,
    };
  }
  let fxRateToEur;
  if (rawCur.toUpperCase() === 'USD') {
    const eurUsd = eurUsdPromise ? await eurUsdPromise : await getEurUsdRate();
    fxRateToEur = Number.isFinite(eurUsd) && eurUsd > 0 ? (1 / eurUsd) : (1 / 1.08);
  } else {
    fxRateToEur = await getFxRateToEur(rawCur);
  }
  const conv = normalizeQuoteToEur(res.price, rawCur, fxRateToEur);
  const prevRaw = Number.isFinite(res.prevClose) && res.prevClose > 0 ? res.prevClose : res.price;
  const prevConv = normalizeQuoteToEur(prevRaw, rawCur, fxRateToEur);
  return {
    ...res,
    price: conv.priceEur,
    prevClose: prevConv.priceEur,
    currency: 'EUR',
    moedaCotacao: conv.originalCurrency,
    precoActualOriginal: conv.originalPrice,
    fxRateToEur: conv.fxRateToEur,
  };
}

async function fetchBinancePrice(symbol, eurUsdRate, targetCurrency = 'eur') {
  const wantUsd = String(targetCurrency || 'eur').toLowerCase() === 'usd';
  const pairs = wantUsd
    ? [{ pair: `${symbol}USDT`, isEur: false }, { pair: `${symbol}EUR`, isEur: true }]
    : [{ pair: `${symbol}EUR`, isEur: true }, { pair: `${symbol}USDT`, isEur: false }];
  for (const { pair, isEur } of pairs) {
    try {
      const res = await fetchWithTimeout(
        `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`,
        { headers: { 'User-Agent': 'Mozilla/5.0' } },
        2200
      );
      if (!res.ok) continue;
      const json = await res.json();
      if (!json || json.code) continue;
      const closeTime = json.closeTime || 0;
      const ageHours = closeTime > 0 ? (Date.now() - closeTime) / 3600000 : 0;
      if (ageHours > 24) continue;
      const last = parseFloat(json.lastPrice);
      const changePct = parseFloat(json.priceChangePercent) || 0;
      if (!Number.isFinite(last) || last <= 0) continue;
      const priceEur = isEur ? last : last / (eurUsdRate || 1.08);
      const prevCloseEur = priceEur / (1 + changePct / 100);
      return {
        price: priceEur,
        prevClose: prevCloseEur,
        change24: changePct,
        currency: 'EUR',
        moedaCotacao: isEur ? 'EUR' : 'USD',
        precoActualOriginal: last,
        time: Math.floor(Date.now() / 1000),
        source: 'binance',
      };
    } catch {
      // tenta próximo par
    }
  }
  return null;
}

async function fetchYahooPrice(ticker) {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=2d`;
      const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 3000);
      if (!res.ok) continue;
      const json = await res.json();
      const meta = json?.chart?.result?.[0]?.meta;
      if (!meta || !Number.isFinite(meta.regularMarketPrice)) continue;
      const price = meta.regularMarketPrice;
      const prevClose = meta.chartPreviousClose || meta.previousClose || price;
      const change24 = prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;
      const currency = meta.currency || 'EUR';
      return { price, prevClose, change24, currency, time: meta.regularMarketTime || null, source: 'yahoo' };
    } catch {
      // tenta próximo host
    }
  }
  return null;
}

// Cotações de crypto na Yahoo (pares -EUR) por vezes ficam "presas" horas/dias sem
// actualizar (mercado pouco líquido). Consideramos "stale" se a última actualização
// reportada pela própria Yahoo tiver mais de 3 horas.
function isStalePrice(time, maxAgeHours = 3) {
  if (!time) return true;
  return (Date.now() / 1000 - time) > maxAgeHours * 3600;
}

async function fetchPrice(ticker, nome = null, opts = {}) {
  const isCryptoPattern = /-(EUR|USD)$/i.test(ticker);

  // ETFs e ações: Yahoo primeiro (query1/query2) com fallback automático para Stooq,
  // convertendo sempre para EUR quando a bolsa cota em USD, GBP, GBp/GBX ou CHF.
  if (!isCryptoPattern) {
    const yahooResult = await fetchYahooPrice(ticker);
    if (yahooResult) return normalizeQuoteResultToEur(yahooResult, opts.eurUsdPromise);
    const stooq = await fetchStooqQuote(ticker);
    if (stooq && stooq.price > 0) {
      return normalizeQuoteResultToEur({
        price: stooq.price,
        prevClose: stooq.price,
        change24: 0,
        currency: stooq.currency || 'USD',
        time: Math.floor(Date.now() / 1000),
        source: 'stooq',
      }, opts.eurUsdPromise);
    }
    return null;
  }

  const currency = ticker.endsWith('-USD') ? 'usd' : 'eur';
  const rawSymbol = ticker.replace(/-(EUR|USD)$/i, '').toUpperCase();
  const symbol = BINANCE_SYMBOL_MAP[rawSymbol] || rawSymbol;
  const mappedGeckoId = getKnownGeckoId(ticker, opts.geckoId) || null;

  // Em pedidos individuais (fora do batch), tenta CoinGecko primeiro se não estiver em cooldown
  if (mappedGeckoId && !opts.skipBatchGecko && !isGeckoCoolingDown()) {
    const cgRes = await fetchCoinGeckoPrice(mappedGeckoId, 'eur');
    if (cgRes) return normalizeQuoteResultToEur({ ...cgRes, currency: 'EUR' }, opts.eurUsdPromise);
  }

  // 1) Binance (tempo real 24/7, sem rate-limit agressivo)
  const eurUsdRate = opts.eurUsdPromise ? await opts.eurUsdPromise : await getEurUsdRate();
  const binanceResult = await fetchBinancePrice(symbol, eurUsdRate, currency);
  if (binanceResult) return binanceResult;

  // 2) Coinbase Spot (API pública leve, excelente cobertura de altcoins como ONDO, NEAR, RNDR, IO, etc.)
  const coinbaseResult = await fetchCoinbaseSpotPrice(rawSymbol, 'EUR').catch(() => null)
    || await fetchCoinbaseSpotPrice(rawSymbol, 'USD').then((r) => (r ? { ...r, currency: 'USD' } : null)).catch(() => null);
  if (coinbaseResult) return normalizeQuoteResultToEur({ currency: 'EUR', ...coinbaseResult }, opts.eurUsdPromise);

  // 3) CryptoCompare batch (1 único pedido HTTP já em curso para todas as cryptos)
  if (opts.cryptoComparePromise) {
    const ccMap = await opts.cryptoComparePromise;
    const ccEur = ccMap?.[symbol]?.eur || ccMap?.[rawSymbol]?.eur;
    const ccUsd = ccMap?.[symbol]?.usd || ccMap?.[rawSymbol]?.usd;
    const ccEntry = ccEur || ccUsd;
    const ccCur = ccEur ? 'EUR' : 'USD';
    if (ccEntry && Number.isFinite(ccEntry.price) && ccEntry.price > 0) {
      const ccFactor = 1 + (ccEntry.change24 || 0) / 100;
      const prevClose = ccFactor > 0 ? (ccEntry.price / ccFactor) : ccEntry.price;
      return normalizeQuoteResultToEur({
        price: ccEntry.price,
        prevClose,
        change24: ccEntry.change24 || 0,
        currency: ccCur,
        time: Math.floor(Date.now() / 1000),
        source: 'cryptocompare',
      }, opts.eurUsdPromise);
    }
  }

  // 4) Yahoo Finance (ignorar tickers com colisão conhecida como BLOCK-EUR/BLOCK-USD)
  let yahooResult = null;
  if (!/^BLOCK-(EUR|USD)$/i.test(ticker)) {
    yahooResult = await fetchYahooPrice(ticker);
    if (yahooResult && !isStalePrice(yahooResult.time)) {
      return normalizeQuoteResultToEur(yahooResult, opts.eurUsdPromise);
    }
  }

  // 5) CoinGecko dinâmico (apenas se não estiver em cooldown 429)
  if (!isGeckoCoolingDown()) {
    const dynGeckoId = mappedGeckoId || await resolveGeckoId(ticker, nome);
    if (dynGeckoId) {
      const geckoResult = await fetchCoinGeckoPrice(dynGeckoId, 'eur');
      if (geckoResult) return normalizeQuoteResultToEur({ ...geckoResult, currency: 'EUR' }, opts.eurUsdPromise);
    }
  }

  // Fallback determinístico para stablecoins USD (USDC/USDT/DAI) via taxa EUR/USD real
  if (['USDC', 'USDT', 'DAI', 'FDUSD', 'BUSD'].includes(rawSymbol) && Number.isFinite(eurUsdRate) && eurUsdRate > 0) {
    const peggedPriceEur = Number((1 / eurUsdRate).toFixed(4));
    return {
      price: peggedPriceEur,
      prevClose: peggedPriceEur,
      change24: 0,
      currency: 'EUR',
      moedaCotacao: 'USD',
      precoActualOriginal: 1,
      time: Math.floor(Date.now() / 1000),
      source: 'fx-peg',
    };
  }

  // Último recurso: devolve o valor da Yahoo (convertido para EUR) mesmo que esteja desactualizado
  return yahooResult ? normalizeQuoteResultToEur(yahooResult, opts.eurUsdPromise) : null;
}

// Considera os dados "desatualizados" se o ponto mais recente for demasiado
// antigo — evita aceitar histórico de uma fonte que parou de atualizar um
// ticker (ex: após um rebranding de token) só porque tem pontos suficientes.
function estaDesatualizado(data) {
  if (!data || !data.length) return true;
  const ultimo = new Date(data[data.length - 1].date).getTime();
  const limiteDias = 60;
  return (Date.now() - ultimo) > limiteDias * 24 * 60 * 60 * 1000;
}

function recortarPorTempo(data, cfg) {
  if (!data || !data.length) return data;
  if (cfg.sliceHours) {
    const limite = Date.now() - cfg.sliceHours * 60 * 60 * 1000;
    return data.filter(d => new Date(d.date).getTime() >= limite);
  }
  if (cfg.sliceDays) {
    const limite = Date.now() - cfg.sliceDays * 24 * 60 * 60 * 1000;
    return data.filter(d => new Date(d.date).getTime() >= limite);
  }
  return data;
}

async function fetchYahooHistoryRaw(ticker, range, interval = '1d') {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 8000);
    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) return null;
    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    const closes = quote.close || [];
    const opens  = quote.open  || [];
    const highs  = quote.high  || [];
    const lows   = quote.low   || [];
    const data = timestamps
      .map((t, i) => ({
        date: new Date(t * 1000).toISOString(),
        price: closes[i],
        open: opens[i] ?? closes[i],
        high: highs[i] ?? closes[i],
        low:  lows[i]  ?? closes[i],
        close: closes[i],
      }))
      .filter(d => d.price != null);
    return data.length ? data : null;
  } catch (e) {
    console.error(`Erro histórico Yahoo ${ticker}:`, e.message);
    return null;
  }
}

function converterOHLC(d, rate) {
  if (!(rate > 0)) return d;
  return {
    date: d.date,
    price: d.price / rate,
    open: d.open / rate,
    high: d.high / rate,
    low:  d.low  / rate,
    close: d.close / rate,
  };
}

async function fetchYahooHistory(ticker, range = '3mo', interval = '1d') {
  // 1ª tentativa: ticker original (ex: NEAR-EUR)
  let data = await fetchYahooHistoryRaw(ticker, range, interval);
  if (data) return data;

  // Fallback: muitas cryptos só têm histórico Yahoo em -USD, não -EUR.
  // Convertemos para EUR usando a taxa de câmbio histórica real (EURUSD=X)
  // de forma a manter os valores mostrados sempre em euros.
  if (ticker.endsWith('-EUR')) {
    const usdTicker = ticker.replace(/-EUR$/, '-USD');
    const [usdData, fxData] = await Promise.all([
      fetchYahooHistoryRaw(usdTicker, range, interval),
      fetchYahooHistoryRaw('EURUSD=X', range, interval),
    ]);
    if (!usdData) return null;

    if (!fxData || !fxData.length) {
      // Sem taxa de câmbio disponível: devolve em USD como último recurso
      return usdData;
    }

    // Mapa de data -> taxa EURUSD (1 EUR = X USD). Para dados intraday, a
    // chave usa só a parte da data (sem hora) — a taxa de câmbio não muda
    // tão depressa que isso seja um problema para esta finalidade.
    const fxMap = {};
    fxData.forEach(d => { fxMap[d.date.slice(0, 10)] = d.price; });
    const fxRates = fxData.map(d => d.price);
    const fallbackRate = fxRates[fxRates.length - 1];

    return usdData.map(d => {
      const rate = fxMap[d.date.slice(0, 10)] || fallbackRate;
      return converterOHLC(d, rate);
    });
  }

  return null;
}

async function fetchBinanceHistory(symbol, cfg) {
  const interval = cfg.binanceInterval || '1d';
  const limit = Math.min(cfg.binanceLimit || 90, 1000);
  try {
    const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}USDT&interval=${interval}&limit=${limit}`;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 8000);
    if (!res.ok) return null;
    const json = await res.json();
    if (!Array.isArray(json) || json.length === 0) return null;
    // Cada kline: [openTime, open, high, low, close, volume, closeTime, ...]
    const usdData = json.map(k => ({
      date: new Date(k[0]).toISOString(),
      price: parseFloat(k[4]),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low:  parseFloat(k[3]),
      close: parseFloat(k[4]),
    }));

    // Converte para EUR usando a taxa de câmbio histórica real (mesma lógica do fallback Yahoo -USD)
    const fxData = await fetchYahooHistoryRaw('EURUSD=X', cfg.yahooRange || '3mo', '1d');
    if (!fxData || !fxData.length) {
      const rate = await getEurUsdRate();
      return usdData.map(d => converterOHLC(d, rate));
    }
    const fxMap = {};
    fxData.forEach(d => { fxMap[d.date.slice(0, 10)] = d.price; });
    const fxRates = fxData.map(d => d.price);
    const fallbackRate = fxRates[fxRates.length - 1];
    return usdData.map(d => {
      const rate = fxMap[d.date.slice(0, 10)] || fallbackRate;
      return converterOHLC(d, rate);
    });
  } catch (e) {
    console.error(`Erro histórico Binance ${symbol}:`, e.message);
    return null;
  }
}

async function fetchCoinGeckoHistory(geckoId, currency = 'eur', days = 90) {
  try {
    const url = `https://api.coingecko.com/api/v3/coins/${geckoId}/market_chart?vs_currency=${currency}&days=${days}&interval=daily`;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 8000);
    if (!res.ok) return null;
    const json = await res.json();
    const prices = json?.prices || [];
    return prices.map(([t, price]) => ({ date: new Date(t).toISOString().slice(0, 10), price }));
  } catch (e) {
    console.error(`Erro histórico CoinGecko ${geckoId}:`, e.message);
    return null;
  }
}

// Resolve dinamicamente o ID do CoinGecko a partir do símbolo do ticker
// (ex: "RNDR-EUR" -> símbolo "RNDR" -> pesquisa -> "render-token").
// Não depende de mapeamentos manuais — funciona para qualquer ativo novo.
const geckoIdCache = {};
async function resolveGeckoId(ticker, nome) {
  const known = getKnownGeckoId(ticker);
  if (known) return known;
  const symbol = ticker.replace(/-(EUR|USD)$/i, '');
  const cacheKey = symbol.toUpperCase();
  if (geckoIdCache[cacheKey] !== undefined) return geckoIdCache[cacheKey];
  if (isGeckoCoolingDown()) return null;

  try {
    const query = encodeURIComponent(nome || symbol);
    const res = await geckoThrottled(() => fetchWithTimeout(`https://api.coingecko.com/api/v3/search?query=${query}`, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 2500));
    if (res.status === 429) { markGeckoRateLimited(); return null; }
    if (!res.ok) return null;
    const json = await res.json();
    let coins = json?.coins || [];

    // Se a busca pelo nome completo não devolver nada, tenta só o símbolo
    if (coins.length === 0 && nome && !isGeckoCoolingDown()) {
      const res2 = await geckoThrottled(() => fetchWithTimeout(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 2500));
      if (res2.status === 429) { markGeckoRateLimited(); return null; }
      if (res2.ok) {
        const json2 = await res2.json();
        coins = json2?.coins || [];
      }
    }

    // Prioriza match exato de símbolo
    const exact = coins.find(c => c.symbol?.toUpperCase() === cacheKey);
    const id = exact?.id || coins[0]?.id || null;
    if (id) geckoIdCache[cacheKey] = id;
    return id;
  } catch (e) {
    console.error(`Erro a resolver geckoId para ${ticker}:`, e.message);
    return null;
  }
}

// ── Configuração de granularidade por período (#histórico expandido) ───────
// Cada período mapeia para os parâmetros certos em cada fornecedor de dados.
// yahooInterval/binanceInterval controlam a "resolução" dos pontos (ex: velas
// de 2 min para "4h", velas semanais para "5y" — evita pedir milhares de
// pontos diários para períodos longos, o que a Yahoo rejeita ou pagina mal).
const RANGE_CONFIG = {
  '4h':   { yahooRange: '1d',  yahooInterval: '2m',  binanceInterval: '1m',  binanceLimit: 240, geckoDays: 1,    sliceHours: 4 },
  '1d':   { yahooRange: '5d',  yahooInterval: '5m',  binanceInterval: '5m',  binanceLimit: 288, geckoDays: 1 },
  '1sem': { yahooRange: '5d',  yahooInterval: '30m', binanceInterval: '30m', binanceLimit: 336, geckoDays: 7 },
  '2sem': { yahooRange: '1mo', yahooInterval: '60m', binanceInterval: '1h',  binanceLimit: 336, geckoDays: 14,   sliceDays: 14 },
  '1mo':  { yahooRange: '1mo', yahooInterval: '1d',  binanceInterval: '1d',  binanceLimit: 30,  geckoDays: 30 },
  '3mo':  { yahooRange: '3mo', yahooInterval: '1d',  binanceInterval: '1d',  binanceLimit: 90,  geckoDays: 90 },
  '6mo':  { yahooRange: '6mo', yahooInterval: '1d',  binanceInterval: '1d',  binanceLimit: 180, geckoDays: 180 },
  '1y':   { yahooRange: '1y',  yahooInterval: '1d',  binanceInterval: '1d',  binanceLimit: 365, geckoDays: 365 },
  '2y':   { yahooRange: '2y',  yahooInterval: '1wk', binanceInterval: '1w',  binanceLimit: 104, geckoDays: 730 },
  '5y':   { yahooRange: '5y',  yahooInterval: '1wk', binanceInterval: '1w',  binanceLimit: 260, geckoDays: 1825 },
  '10y':  { yahooRange: '10y', yahooInterval: '1mo', binanceInterval: '1M',  binanceLimit: 120, geckoDays: 3650 },
};

async function fetchPriceHistory(ticker, range = '3mo', nome = null) {
  const cfg = RANGE_CONFIG[range] || RANGE_CONFIG['3mo'];

  // 1º: mapeamento manual explícito (casos especiais conhecidos)
  const mappedGeckoId = getKnownGeckoId(ticker);
  if (mappedGeckoId) {
    const currency = ticker.endsWith('-EUR') ? 'eur' : 'usd';
    return fetchCoinGeckoHistory(mappedGeckoId, currency, cfg.geckoDays);
  }

  // 2º: tentar Yahoo Finance (rápido, cobre ETFs e a maioria das cryptos maiores, com OHLC completo)
  const yahooData = await fetchYahooHistory(ticker, cfg.yahooRange, cfg.yahooInterval);
  const yahooOk = yahooData && yahooData.length > 5 && !estaDesatualizado(yahooData);
  if (yahooOk) return recortarPorTempo(yahooData, cfg);

  // 3º: tentar Binance (cobre altcoins que a Yahoo não tem, ex: NEAR, PENDLE, RENDER, IO, ONDO — também com OHLC).
  // Também serve de correção quando a Yahoo tem o ticker mas parou de o atualizar
  // (ex: após um rebranding de token, como aconteceu com RNDR -> RENDER).
  const isCryptoPattern = /-(EUR|USD)$/i.test(ticker);
  if (isCryptoPattern) {
    const rawSymbol = ticker.replace(/-(EUR|USD)$/i, '').toUpperCase();
    const binanceSymbol = BINANCE_SYMBOL_MAP[rawSymbol] || rawSymbol;
    const binanceData = await fetchBinanceHistory(binanceSymbol, cfg);
    const binanceOk = binanceData && binanceData.length > 5 && !estaDesatualizado(binanceData);
    if (binanceOk) return recortarPorTempo(binanceData, cfg);
    // Se a Yahoo tinha dados (mesmo que antigos) mas a Binance falhou/não existe,
    // mais vale mostrar algo do que nada.
    if (yahooData && yahooData.length > 5) return recortarPorTempo(yahooData, cfg);
  } else if (yahooData && yahooData.length > 5) {
    // Ativos não-crypto (ETFs, ações): sem fallback Binance, aceita a Yahoo
    // mesmo desatualizada — é a única fonte disponível.
    return recortarPorTempo(yahooData, cfg);
  }

  // 4º: resolver dinamicamente via CoinGecko — funciona para qualquer ativo,
  // presente ou futuro, sem necessidade de editar código. Nota: este fallback
  // só devolve preço de fecho (sem OHLC), por isso a vista em candlestick não
  // fica disponível quando os dados vêm só daqui.
  const geckoId = await resolveGeckoId(ticker, nome);
  if (geckoId) {
    const currency = ticker.endsWith('-EUR') ? 'eur' : 'usd';
    const geckoData = await fetchCoinGeckoHistory(geckoId, currency, cfg.geckoDays);
    if (geckoData) return recortarPorTempo(geckoData, cfg);
  }

  return yahooData || null;
}

// ── INFLAÇÃO REAL (Eurostat, Portugal — HICP) ────────────────────────────────
// Busca a série histórica de inflação anual real e calcula a média dos últimos
// N anos para usar como projecção futura, onde não há dados reais ainda.
// Cacheado no dados.json — só volta a pedir à API se a cache tiver >30 dias.
async function fetchInflationData() {
  try {
    const url = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_aind?format=JSON&geo=PT&coicop=CP00&unit=RCH_A_AVG&sinceTimePeriod=2000';
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 10000);
    if (!res.ok) return null;
    const json = await res.json();
    const timeIndex = json?.dimension?.time?.category?.index || {};
    const values = json?.value || {};
    const idxToYear = Object.fromEntries(Object.entries(timeIndex).map(([yr, idx]) => [idx, yr]));

    const byYear = {};
    Object.entries(values).forEach(([idxStr, val]) => {
      const yr = idxToYear[Number(idxStr)];
      if (yr != null && val != null) byYear[yr] = val / 100; // vem em %, converter para decimal
    });

    const years = Object.keys(byYear).map(Number).sort((a, b) => a - b);
    if (!years.length) return null;

    // Média dos últimos 10 anos disponíveis, para projecção futura
    const last10 = years.slice(-10);
    const avgLast10 = last10.reduce((s, y) => s + byYear[y], 0) / last10.length;

    return {
      byYear,           // { "2022": 0.081, "2023": 0.053, ... } — taxas reais anuais
      lastYear: years[years.length - 1],
      projectionRate: avgLast10, // taxa a usar para anos futuros sem dados reais
      fetchedAt: new Date().toISOString(),
      source: 'Eurostat HICP (prc_hicp_aind), Portugal',
    };
  } catch (e) {
    console.error('Erro ao buscar dados de inflação:', e.message);
    return null;
  }
}

const INFLATION_CACHE_DAYS = 30;

async function getInflationDataCached() {
  const dados = lerDados();
  const cached = dados.inflationData;
  const isStale = !cached?.fetchedAt ||
    (Date.now() - new Date(cached.fetchedAt).getTime()) > INFLATION_CACHE_DAYS * 86400000;

  if (!isStale) return cached;

  const fresh = await fetchInflationData();
  if (fresh) {
    const latestDados = lerDados();
    latestDados.inflationData = fresh;
    guardarDados(latestDados);
    return fresh;
  }
  return cached || null; // se a busca falhar, usa cache antiga se existir
}


  ipcMain.handle('get-inflation-data', async (event) => {
    assertTrustedSender(event);
    return getInflationDataCached();
  });

ipcMain.handle('fetch-price', async (event, ticker, nome) => {
  assertTrustedSender(event);
  return fetchPrice(ticker, nome);
});

ipcMain.handle('fetch-price-history', async (event, ticker, range, nome) => {
  assertTrustedSender(event);
  const hist = await fetchPriceHistory(ticker, range || '3mo', nome);
  if (Array.isArray(hist) && hist.length > 0) return hist;
  if (hist && Array.isArray(hist.points) && hist.points.length > 0) return hist;
  const binanceHist = await fetchBinanceHistoryFallback(ticker, range || '1y');
  return binanceHist;
});



async function refreshPricesLogic(opts = {}) {
  if (ficheiroPrincipalEstaEncriptado() && !getCachedKey()) {
    return { ok: false, updated: 0, total: 0, locked: true };
  }
  const force = Boolean(opts && opts.force);
  const startedAt = Date.now();
  const dados = lerDados();
  const posicoes = dados.portfolio_posicoes || [];
  let updated = 0;

  // Arranca EUR/USD + CryptoCompare batch + CoinGecko batch todos em paralelo
  const cryptoSymbols = posicoes
    .filter(p => /-(EUR|USD)$/i.test(p.ticker || ''))
    .map(p => String(p.ticker).replace(/-(EUR|USD)$/i, '').toUpperCase());

  // Sempre obter EUR/USD para normalizar ações/ETFs USD (ex: MSFT, AAPL) e cripto -USD para EUR
  const eurUsdPromise = posicoes.length > 0
    ? getEurUsdRate(force).catch(() => 1.08)
    : Promise.resolve(1.08);

  const cryptoComparePromise = cryptoSymbols.length > 0
    ? fetchCryptoCompareBatch(cryptoSymbols).catch(() => ({}))
    : Promise.resolve({});

  const knownGeckoMap = new Map();
  posicoes.forEach((pos, idx) => {
    const sym = String(pos.ticker || '').replace(/-(EUR|USD)$/i, '').toUpperCase();
    const gid = getKnownGeckoId(pos.ticker, pos.geckoId) || geckoIdCache[sym] || null;
    if (gid) knownGeckoMap.set(idx, gid);
  });
  const geckoBatchPromise = (knownGeckoMap.size > 0 && !isGeckoCoolingDown())
    ? fetchCoinGeckoBatchPrices(Array.from(new Set(knownGeckoMap.values()))).catch(() => ({}))
    : Promise.resolve({});

  // Pedidos em paralelo com teto de 5.5s por ativo (1 único batch CoinGecko cobre todas as cryptos mapeadas)
  const results = await Promise.all(
    posicoes.map(async (pos, idx) => {
      const knownGid = knownGeckoMap.get(idx);
      if (knownGid) {
        const batch = await geckoBatchPromise;
        const entry = batch?.[knownGid];
        const origCur = String(pos.ticker || '').endsWith('-USD') ? 'USD' : 'EUR';
        const priceEur = entry?.eur;
        const priceOrig = origCur === 'USD' ? (entry?.usd || priceEur) : priceEur;
        if (Number.isFinite(priceEur) && priceEur > 0) {
          const change24 = entry?.eur_24h_change || entry?.usd_24h_change || 0;
          const prevClose = priceEur / (1 + change24 / 100);
          return {
            price: priceEur,
            prevClose,
            change24,
            currency: 'EUR',
            moedaCotacao: origCur,
            precoActualOriginal: priceOrig,
            source: 'coingecko-batch',
            geckoId: knownGid,
            time: Math.floor(Date.now() / 1000),
          };
        }
      }
      return withDeadline(
        fetchPrice(pos.ticker, pos.nome, { eurUsdPromise, cryptoComparePromise, geckoId: knownGid, skipBatchGecko: !!knownGid })
          .catch(e => { console.error(`FALHA em ${pos.ticker}:`, e.message); return null; }),
        10000
      );
    })
  );

  const priceById = new Map();
  const priceByTicker = new Map();
  const failedTickers = [];
  const nowIso = new Date().toISOString();
  results.forEach((result, i) => {
    const pos = posicoes[i];
    if (result && pos) {
      const patch = {
        precoActual: result.price,
        precoActualOriginal: Number.isFinite(result.precoActualOriginal) ? result.precoActualOriginal : result.price,
        moedaCotacao: result.moedaCotacao || 'EUR',
        change24: result.change24,
        priceSource: result.source || null,
        priceUpdatedAt: nowIso,
        geckoId: result.geckoId || pos.geckoId || null,
      };
      if (pos.id != null) priceById.set(String(pos.id), patch);
      if (pos.ticker) priceByTicker.set(String(pos.ticker).toUpperCase(), patch);
      updated++;
    } else if (pos?.ticker) {
      failedTickers.push(pos.ticker);
    }
  });

  // Re-ler dados frescos antes de gravar para nunca perder ativos/alterações feitos durante o refresh
  const latestDados = lerDados();
  const latestPosicoes = Array.isArray(latestDados.portfolio_posicoes) ? latestDados.portfolio_posicoes : [];
  latestPosicoes.forEach((pos) => {
    const patch = (pos.id != null && priceById.get(String(pos.id)))
      || (pos.ticker && priceByTicker.get(String(pos.ticker).toUpperCase()));
    if (patch) {
      pos.precoAnterior = pos.precoActual;
      pos.precoActual   = patch.precoActual;
      pos.precoActualOriginal = patch.precoActualOriginal;
      pos.moedaCotacao  = patch.moedaCotacao;
      pos.change24      = patch.change24;
      pos.priceSource   = patch.priceSource;
      pos.priceUpdatedAt = patch.priceUpdatedAt;
      if (patch.geckoId && !pos.geckoId) pos.geckoId = patch.geckoId;
    }
  });

  // Sincroniza também portfolio_v2.assets para manter v2 e legacy 100% alinhados
  if (latestDados.portfolio_v2 && Array.isArray(latestDados.portfolio_v2.assets)) {
    latestDados.portfolio_v2.assets.forEach((asset) => {
      const patch = (asset.id != null && priceById.get(String(asset.id)))
        || (asset.ticker && priceByTicker.get(String(asset.ticker).toUpperCase()));
      if (patch) {
        asset.precoAnterior  = asset.precoActual;
        asset.precoActual    = patch.precoActual;
        asset.precoActualOriginal = patch.precoActualOriginal;
        asset.moedaCotacao   = patch.moedaCotacao;
        asset.change24       = patch.change24;
        asset.priceSource    = patch.priceSource;
        asset.priceUpdatedAt = patch.priceUpdatedAt;
        if (patch.geckoId && !asset.geckoId) asset.geckoId = patch.geckoId;
      }
    });
    latestDados.portfolio_v2.updatedAt = nowIso;
  }

  latestDados.portfolio_posicoes = latestPosicoes;
  latestDados.quotes_last_update = nowIso;

  // Snapshot histórico — guarda valor total do dia
  const valorTotal = latestPosicoes.reduce((s, p) => s + (p.precoActual || 0) * (p.quantidade || 0), 0);
  const hoje = nowIso.slice(0, 10);
  const historico = latestDados.portfolio_historico || [];
  const ultimoIdx = historico.findIndex(h => h.data === hoje);
  if (ultimoIdx >= 0) {
    historico[ultimoIdx].valor = Math.round(valorTotal);
  } else {
    historico.push({ data: hoje, valor: Math.round(valorTotal) });
  }
  // Manter apenas os últimos 365 dias
  latestDados.portfolio_historico = historico.slice(-365);

  guardarDados(latestDados);
  if ((win => win && !win.isDestroyed())(getMainWindow())) {
    getMainWindow().webContents.send('data-updated');
  }
  const durationMs = Date.now() - startedAt;
  return { ok: true, updated, total: posicoes.length, durationMs, failedTickers, quotesLastUpdate: nowIso };
}

ipcMain.handle('refresh-prices', async (event, opts) => { assertTrustedSender(event); return refreshPricesLogic(opts || {}); });

  return { getInflationDataCached, refreshPricesLogic, fetchPrice, fetchPriceHistory };
}

module.exports = { registerMarketHandlers };
