const COINGECKO_MAP = {
  'BLOCK-EUR': 'blockasset',
};

// Símbolos que mudaram de nome na Binance (ticker antigo -> ticker atual)
const BINANCE_SYMBOL_MAP = {
  'RNDR': 'RENDER',
};

const DEFAULT_FETCH_TIMEOUT_MS = 8000;

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Fila simples para espaçar pedidos à CoinGecko (evita "Throttled" no free tier)
let geckoQueue = Promise.resolve();
function geckoThrottled(fn) {
  const run = geckoQueue.then(() => fn());
  geckoQueue = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 1500)));
  return run;
}

// Taxa EUR/USD (1 EUR em USD) em tempo real, com cache de 10 minutos (fallback 1.08 se a Yahoo falhar)
let eurUsdCache = { rate: 1.08, fetchedAt: 0 };
let eurUsdInFlight = null;

async function getEurUsdRate() {
  const TEN_MIN = 10 * 60 * 1000;
  if (Date.now() - eurUsdCache.fetchedAt < TEN_MIN) return eurUsdCache.rate;
  if (eurUsdInFlight) return eurUsdInFlight;

  eurUsdInFlight = (async () => {
    try {
      const url = 'https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?interval=1d&range=1d';
      const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (res.ok) {
        const json = await res.json();
        const rate = json?.chart?.result?.[0]?.meta?.regularMarketPrice;
        if (Number.isFinite(rate) && rate > 0) {
          eurUsdCache = { rate, fetchedAt: Date.now() };
        }
      }
    } catch (e) {
      console.error('Erro a obter taxa EUR/USD, a usar cache/fallback:', e.message);
    } finally {
      eurUsdInFlight = null;
    }
    return eurUsdCache.rate;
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

/**
 * Obtém a taxa histórica EUR/USD (1 EUR em USD) para uma data ISO (YYYY-MM-DD),
 * com cache de 1h da série diária da Binance (`EURUSDT`) e fallback para `getEurUsdRate()`.
 * @param {string} dateISO
 * @returns {Promise<number>}
 */
async function getHistoricalEurUsdRate(dateISO) {
  const ONE_HOUR = 60 * 60 * 1000;
  if (!eurUsdDailyCache.map || Date.now() - eurUsdDailyCache.fetchedAt > ONE_HOUR) {
    if (!eurUsdDailyInFlight) {
      eurUsdDailyInFlight = (async () => {
        try {
          const res = await fetchWithTimeout(
            'https://api.binance.com/api/v3/klines?symbol=EURUSDT&interval=1d&limit=1000'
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
          // Mantém cache anterior ou cai para getEurUsdRate()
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

/**
 * Fallback automático da Binance para histórico diário de Crypto quando o Yahoo Finance não devolve dados.
 * Converte pares USDT para EUR usando a taxa histórica diária EURUSDT.
 * @param {string} ticker - ex: "NEAR-EUR", "PENDLE-EUR", "RNDR-EUR"
 * @param {string} [range='1y']
 * @returns {Promise<Array<{ date: string, close: number }>>}
 */
async function fetchBinanceHistory(ticker, range = '1y') {
  if (!ticker || !/-(EUR|USD)$/i.test(ticker)) return [];
  const rawBase = ticker.replace(/-(EUR|USD)$/i, '').toUpperCase();
  const base = BINANCE_SYMBOL_MAP[rawBase] || rawBase;
  const limit = range === '3mo' ? 100 : range === '6mo' ? 200 : 365;

  const candidates = [`${base}EUR`, `${base}USDT`];
  for (const sym of candidates) {
    try {
      const res = await fetchWithTimeout(
        `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(sym)}&interval=1d&limit=${limit}`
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

/**
 * Fallback gratuito via Stooq CSV quando o Yahoo Finance falha ou aplica rate-limit.
 * Suporta tickers de ações/ETFs europeus e US (ex.: SXR8.DE -> sxr8.de, AAPL -> aapl.us).
 * @param {string} ticker
 * @returns {Promise<{ price: number, source: string } | null>}
 */
async function fetchStooqQuote(ticker) {
  if (!ticker || /-(EUR|USD)$/i.test(ticker)) return null;
  const clean = String(ticker).trim().toLowerCase();
  const candidates = clean.includes('.') ? [clean] : [`${clean}.us`, clean];
  for (const sym of candidates) {
    try {
      const res = await fetchWithTimeout(
        `https://stooq.com/q/l/?s=${encodeURIComponent(sym)}&f=sd2t2ohlcv&h&e=csv`
      );
      if (!res.ok) continue;
      const text = await res.text();
      const lines = text.trim().split(/\r?\n/);
      if (lines.length < 2) continue;
      const cols = lines[1].split(',');
      if (cols.length < 7) continue;
      const close = parseFloat(cols[6]);
      if (Number.isFinite(close) && close > 0) {
        return { price: close, source: 'stooq' };
      }
    } catch {}
  }
  return null;
}

module.exports = {
  COINGECKO_MAP,
  BINANCE_SYMBOL_MAP,
  geckoThrottled,
  getEurUsdRate,
  getHistoricalEurUsdRate,
  fetchBinanceHistory,
  fetchStooqQuote,
};
