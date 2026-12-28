// Mapa canónico por símbolo base -> ID CoinGecko (permite 1 único pedido batch HTTP para toda a carteira)
const COINGECKO_SYMBOL_MAP = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  AVAX: 'avalanche-2',
  DOT: 'polkadot',
  LINK: 'chainlink',
  NEAR: 'near',
  PENDLE: 'pendle',
  RNDR: 'render-token',
  RENDER: 'render-token',
  IO: 'io',
  ONDO: 'ondo-finance',
  BLOCK: 'blockasset',
  SUI: 'sui',
  APT: 'aptos',
  ARB: 'arbitrum',
  OP: 'optimism',
  INJ: 'injective-protocol',
  FET: 'fetch-ai',
  TAO: 'bittensor',
  AAVE: 'aave',
  UNI: 'uniswap',
  ATOM: 'cosmos',
  HBAR: 'hedera-hashgraph',
  KAS: 'kaspa',
  TIA: 'celestia',
  SEI: 'sei-network',
  MATIC: 'matic-network',
  POL: 'polygon-ecosystem-token',
  DOGE: 'dogecoin',
  SHIB: 'shiba-inu',
  PEPE: 'pepe',
  WIF: 'dogwifcoin',
  LTC: 'litecoin',
  BCH: 'bitcoin-cash',
  TON: 'the-open-network',
  TRX: 'tron',
  XLM: 'stellar',
  ALGO: 'algorand',
  FIL: 'filecoin',
  ICP: 'internet-computer',
  VET: 'vechain',
  GRT: 'the-graph',
  LDO: 'lido-dao',
  MKR: 'maker',
  RUNE: 'thorchain',
  STX: 'blockstack',
  IMX: 'immutable-x',
  ENS: 'ethereum-name-service',
  JUP: 'jupiter-exchange-solana',
  PYTH: 'pyth-network',
  WLD: 'worldcoin-wld',
  ENA: 'ethena',
  EIGEN: 'eigenlayer',
  VIRTUAL: 'virtual-protocol',
  HYPE: 'hyperliquid',
};

const COINGECKO_MAP = {
  'BLOCK-EUR': 'blockasset',
  'BLOCK-USD': 'blockasset',
  'NEAR-EUR': 'near',
  'PENDLE-EUR': 'pendle',
  'RNDR-EUR': 'render-token',
  'RENDER-EUR': 'render-token',
  'IO-EUR': 'io',
  'ONDO-EUR': 'ondo-finance',
};

function getKnownGeckoId(ticker) {
  if (!ticker) return null;
  if (COINGECKO_MAP[ticker]) return COINGECKO_MAP[ticker];
  if (/-(EUR|USD)$/i.test(ticker)) {
    const sym = String(ticker).replace(/-(EUR|USD)$/i, '').toUpperCase();
    return COINGECKO_SYMBOL_MAP[sym] || null;
  }
  return null;
}

// Símbolos que mudaram de nome na Binance (ticker antigo -> ticker atual)
const BINANCE_SYMBOL_MAP = {
  'RNDR': 'RENDER',
};

const DEFAULT_FETCH_TIMEOUT_MS = 3500;

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Proteção anti-rate-limit CoinGecko (cooldown automático de 60s se receber HTTP 429)
let geckoBlockedUntil = 0;
function isGeckoCoolingDown() {
  return Date.now() < geckoBlockedUntil;
}
function markGeckoRateLimited(cooldownMs = 60000) {
  geckoBlockedUntil = Date.now() + cooldownMs;
}

// Fila moderada para pedidos individuais à CoinGecko (fallback para tokens não mapeados)
let geckoQueue = Promise.resolve();
function geckoThrottled(fn) {
  const run = geckoQueue.then(() => fn());
  geckoQueue = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 1100)));
  return run;
}

/**
 * Busca cotações de múltiplos IDs CoinGecko num único pedido HTTP (~250ms para toda a carteira cripto).
 * @param {string[]} geckoIds
 */
async function fetchCoinGeckoBatchPrices(geckoIds) {
  if (isGeckoCoolingDown()) return {};
  const cleanIds = Array.from(new Set((geckoIds || []).filter(Boolean)));
  if (!cleanIds.length) return {};
  try {
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(cleanIds.join(','))}&vs_currencies=eur,usd&include_24hr_change=true`;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 8000);
    if (res.status === 429) {
      markGeckoRateLimited(60000);
      return {};
    }
    if (!res.ok) return {};
    const json = await res.json();
    return json && typeof json === 'object' ? json : {};
  } catch (e) {
    console.error('Erro CoinGecko batch:', e.message);
    return {};
  }
}

/**
 * Fallback gratuito Coinbase Spot (sem API key, sem restrições MiCA, muito fiável na Europa).
 * @param {string} symbol - ex: 'NEAR', 'RENDER', 'ONDO'
 * @param {string} currency - 'EUR' ou 'USD'
 */
async function fetchCoinbaseSpotPrice(symbol, currency = 'EUR') {
  const sym = String(symbol || '').toUpperCase();
  const cur = String(currency || 'EUR').toUpperCase();
  const candidates = BINANCE_SYMBOL_MAP[sym] ? [BINANCE_SYMBOL_MAP[sym], sym] : [sym];
  for (const s of candidates) {
    try {
      const res = await fetchWithTimeout(
        `https://api.coinbase.com/v2/prices/${encodeURIComponent(s)}-${encodeURIComponent(cur)}/spot`,
        { headers: { 'User-Agent': 'Mozilla/5.0' } },
        2500
      );
      if (!res.ok) continue;
      const json = await res.json();
      const amount = parseFloat(json?.data?.amount);
      if (Number.isFinite(amount) && amount > 0) {
        return { price: amount, prevClose: amount, change24: 0, time: Math.floor(Date.now() / 1000), source: 'coinbase' };
      }
    } catch {}
  }
  return null;
}

/**
 * Busca cotações em lote de múltiplas criptomoedas via CryptoCompare (1 único pedido HTTP).
 */
async function fetchCryptoCompareBatch(symbols) {
  const expanded = new Set();
  (symbols || []).forEach((s) => {
    const up = String(s || '').trim().toUpperCase();
    if (!up) return;
    expanded.add(up);
    if (BINANCE_SYMBOL_MAP[up]) expanded.add(BINANCE_SYMBOL_MAP[up]);
  });
  const list = Array.from(expanded);
  if (!list.length) return {};
  try {
    const url = `https://min-api.cryptocompare.com/data/pricemultifull?fsyms=${encodeURIComponent(list.join(','))}&tsyms=EUR,USD`;
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 3500);
    if (!res.ok) return {};
    const json = await res.json();
    const raw = json?.RAW;
    if (!raw || typeof raw !== 'object') return {};
    const out = {};
    for (const [sym, curMap] of Object.entries(raw)) {
      const entry = {};
      if (Number.isFinite(curMap?.EUR?.PRICE) && curMap.EUR.PRICE > 0) {
        entry.eur = {
          price: curMap.EUR.PRICE,
          change24: Number.isFinite(curMap.EUR.CHANGEPCT24HOUR) ? curMap.EUR.CHANGEPCT24HOUR : 0,
        };
      }
      if (Number.isFinite(curMap?.USD?.PRICE) && curMap.USD.PRICE > 0) {
        entry.usd = {
          price: curMap.USD.PRICE,
          change24: Number.isFinite(curMap.USD.CHANGEPCT24HOUR) ? curMap.USD.CHANGEPCT24HOUR : 0,
        };
      }
      if (entry.eur || entry.usd) out[sym.toUpperCase()] = entry;
    }
    return out;
  } catch (e) {
    console.error('Erro CryptoCompare batch:', e.message);
    return {};
  }
}

let eurUsdCache = { rate: 1.08, fetchedAt: 0 };
let eurUsdInFlight = null;

async function getEurUsdRate(force = false) {
  const TEN_MIN = 10 * 60 * 1000;
  if (!force && Date.now() - eurUsdCache.fetchedAt < TEN_MIN) return eurUsdCache.rate;
  if (eurUsdInFlight) return eurUsdInFlight;

  eurUsdInFlight = (async () => {
    try {
      try {
        const bRes = await fetchWithTimeout(
          'https://api.binance.com/api/v3/ticker/price?symbol=EURUSDT',
          { headers: { 'User-Agent': 'Mozilla/5.0' } },
          2000
        );
        if (bRes.ok) {
          const bJson = await bRes.json();
          const bRate = parseFloat(bJson?.price);
          if (Number.isFinite(bRate) && bRate > 0.5 && bRate < 2.5) {
            eurUsdCache = { rate: bRate, fetchedAt: Date.now() };
            return eurUsdCache.rate;
          }
        }
      } catch {}

      try {
        const url = 'https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?interval=1d&range=1d';
        const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 2500);
        if (res.ok) {
          const json = await res.json();
          const rate = json?.chart?.result?.[0]?.meta?.regularMarketPrice;
          if (Number.isFinite(rate) && rate > 0) {
            eurUsdCache = { rate, fetchedAt: Date.now() };
          }
        }
      } catch (e) {
        console.error('Erro a obter taxa EUR/USD, a usar cache/fallback:', e.message);
      }
      return eurUsdCache.rate;
    } finally {
      eurUsdInFlight = null;
    }
  })();

  return eurUsdInFlight;
}

let eurUsdDailyCache = { map: null, sortedDates: [], fetchedAt: 0 };
let eurUsdDailyInFlight = null;

function findLatestDateOnOrBefore(sortedDates, targetKey) {
  let lo = 0;
  let hi = sortedDates.length - 1;
  let bestIdx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedDates[mid] <= targetKey) {
      bestIdx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return bestIdx >= 0 ? sortedDates[bestIdx] : null;
}

async function getHistoricalEurUsdRate(dateISO) {
  const ONE_HOUR = 60 * 60 * 1000;
  if (!eurUsdDailyCache.map || Date.now() - eurUsdDailyCache.fetchedAt > ONE_HOUR) {
    if (!eurUsdDailyInFlight) {
      eurUsdDailyInFlight = (async () => {
        try {
          const res = await fetchWithTimeout(
            'https://api.binance.com/api/v3/klines?symbol=EURUSDT&interval=1d&limit=1000',
            {},
            5000
          );
          if (res.ok) {
            const arr = await res.json();
            if (Array.isArray(arr) && arr.length > 0) {
              const map = {};
              for (const k of arr) {
                const dt = new Date(k[0]).toISOString().slice(0, 10);
                const val = parseFloat(k[4]);
                if (Number.isFinite(val) && val > 0) map[dt] = val;
              }
              const sortedDates = Object.keys(map).sort();
              eurUsdDailyCache = { map, sortedDates, fetchedAt: Date.now() };
            }
          }
        } catch {
        } finally {
          eurUsdDailyInFlight = null;
        }
      })();
    }
    await eurUsdDailyInFlight;
  }

  const { map, sortedDates } = eurUsdDailyCache;
  if (map && dateISO) {
    const key = String(dateISO).slice(0, 10);
    if (map[key] > 0) return map[key];
    const bestDate = findLatestDateOnOrBefore(sortedDates, key);
    if (bestDate && map[bestDate] > 0) return map[bestDate];
  }
  return getEurUsdRate();
}

async function fetchBinanceHistory(ticker, range = '1y') {
  if (!ticker || !/-(EUR|USD)$/i.test(ticker)) return [];
  const rawBase = ticker.replace(/-(EUR|USD)$/i, '').toUpperCase();
  const base = BINANCE_SYMBOL_MAP[rawBase] || rawBase;
  const limit = range === '3mo' ? 100 : range === '6mo' ? 200 : 365;

  const candidates = [`${base}EUR`, `${base}USDT`];
  for (const sym of candidates) {
    try {
      const res = await fetchWithTimeout(
        `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(sym)}&interval=1d&limit=${limit}`,
        {},
        5000
      );
      if (!res.ok) continue;
      const arr = await res.json();
      if (!Array.isArray(arr) || arr.length === 0) continue;
      const isUsdt = sym.endsWith('USDT');
      const out = [];
      for (const k of arr) {
        const date = new Date(k[0]).toISOString().slice(0, 10);
        const closeRaw = parseFloat(k[4]);
        if (!Number.isFinite(closeRaw) || closeRaw <= 0) continue;
        const close = isUsdt ? closeRaw / (await getHistoricalEurUsdRate(date)) : closeRaw;
        out.push({ date, close });
      }
      if (out.length > 0) return out;
    } catch {}
  }
  return [];
}


const FX_FALLBACK_TO_EUR = {
  EUR: 1,
  USD: 1 / 1.08,
  GBP: 1.18,
  CHF: 1.05,
};
const fxRateCache = new Map();
const fxInFlight = new Map();

async function getFxRateToEur(currency = 'EUR', force = false) {
  const rawCur = String(currency || 'EUR').trim();
  if (!rawCur || rawCur.toUpperCase() === 'EUR') return 1;
  const isPence = rawCur === 'GBp' || rawCur.toUpperCase() === 'GBX';
  const baseCur = isPence ? 'GBP' : rawCur.toUpperCase();

  if (baseCur === 'USD') {
    const eurUsd = await getEurUsdRate(force);
    return Number.isFinite(eurUsd) && eurUsd > 0 ? (1 / eurUsd) : FX_FALLBACK_TO_EUR.USD;
  }

  const TEN_MIN = 10 * 60 * 1000;
  const cached = fxRateCache.get(baseCur);
  if (!force && cached && Date.now() - cached.fetchedAt < TEN_MIN) {
    return isPence ? cached.rate / 100 : cached.rate;
  }
  if (fxInFlight.has(baseCur)) {
    const r = await fxInFlight.get(baseCur);
    return isPence ? r / 100 : r;
  }

  const promise = (async () => {
    try {
      const pair = `${baseCur}EUR=X`;
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(pair)}?interval=1d&range=1d`;
      const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 2500);
      if (res.ok) {
        const json = await res.json();
        const rate = json?.chart?.result?.[0]?.meta?.regularMarketPrice;
        if (Number.isFinite(rate) && rate > 0) {
          fxRateCache.set(baseCur, { rate, fetchedAt: Date.now() });
          return rate;
        }
      }
    } catch (e) {
      console.error(`Erro a obter taxa ${baseCur}/EUR:`, e.message);
    }
    return cached?.rate || FX_FALLBACK_TO_EUR[baseCur] || 1;
  })().finally(() => {
    fxInFlight.delete(baseCur);
  });

  fxInFlight.set(baseCur, promise);
  const rate = await promise;
  return isPence ? rate / 100 : rate;
}

function normalizeQuoteToEur(rawPrice, rawCurrency = 'EUR', fxRateToEur = null) {
  const priceNum = Number(rawPrice);
  const cur = String(rawCurrency || 'EUR').trim() || 'EUR';
  if (!Number.isFinite(priceNum) || priceNum <= 0) {
    return { priceEur: 0, originalPrice: 0, originalCurrency: cur, fxRateToEur: 1 };
  }
  if (cur.toUpperCase() === 'EUR') {
    return { priceEur: priceNum, originalPrice: priceNum, originalCurrency: 'EUR', fxRateToEur: 1 };
  }
  const isPence = cur === 'GBp' || cur.toUpperCase() === 'GBX';
  let rate = Number(fxRateToEur);
  if (!Number.isFinite(rate) || rate <= 0) {
    const base = isPence ? 'GBP' : cur.toUpperCase();
    const baseFallback = FX_FALLBACK_TO_EUR[base] || 1;
    rate = isPence ? baseFallback / 100 : baseFallback;
  }
  return {
    priceEur: priceNum * rate,
    originalPrice: priceNum,
    originalCurrency: cur,
    fxRateToEur: rate,
  };
}

function inferStooqCurrency(sym) {
  const s = String(sym || '').toLowerCase();
  if (s.endsWith('.us')) return 'USD';
  if (s.endsWith('.uk') || s.endsWith('.l')) return 'GBp';
  if (s.endsWith('.ch') || s.endsWith('.sw')) return 'CHF';
  if (/\.(de|fr|nl|as|pa|mi|es|pt|br|eu)$/.test(s)) return 'EUR';
  return 'USD';
}

async function fetchStooqQuote(ticker) {
  if (!ticker || /-(EUR|USD)$/i.test(ticker)) return null;
  const clean = String(ticker).trim().toLowerCase();
  const candidates = clean.includes('.') ? [clean] : [`${clean}.us`];
  for (const sym of candidates) {
    try {
      const res = await fetchWithTimeout(
        `https://stooq.com/q/l/?s=${encodeURIComponent(sym)}&f=sd2t2ohlcv&h&e=csv`,
        {},
        2800
      );
      if (!res.ok) continue;
      const text = await res.text();
      const lines = text.trim().split(/\r?\n/);
      if (lines.length < 2) continue;
      const cols = lines[1].split(',');
      if (cols.length < 7) continue;
      const close = parseFloat(cols[6]);
      if (Number.isFinite(close) && close > 0) {
        return { price: close, currency: inferStooqCurrency(sym), source: 'stooq' };
      }
    } catch {}
  }
  return null;
}

module.exports = {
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
  fetchBinanceHistory,
  fetchStooqQuote,
};
