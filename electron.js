const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, systemPreferences, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const USER_DATA_DIR = process.env.VELTRO_USER_DATA_DIR || (app?.isPackaged ? app.getPath('userData') : __dirname);
if ((process.env.VELTRO_USER_DATA_DIR || app?.isPackaged) && !fs.existsSync(USER_DATA_DIR)) {
  fs.mkdirSync(USER_DATA_DIR, { recursive: true });
}
const DATA_PATH = path.join(USER_DATA_DIR, 'dados.json');

function writeFileAtomicSync(targetPath, content) {
  const tmpPath = targetPath + ".tmp";
  if (Buffer.isBuffer(content)) {
    fs.writeFileSync(tmpPath, content);
  } else {
    fs.writeFileSync(tmpPath, content, "utf8");
  }
  fs.renameSync(tmpPath, targetPath);
}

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
} = require('./electron/market');

// ── Encriptação em repouso (#56) ────────────────────────────────────────────
// AES-256-GCM nativo do Node (sem dependências externas). A chave nunca é
// guardada em disco — é derivada do PIN via scrypt e mantida só em memória
// (cachedKey), enquanto a app estiver desbloqueada nesta sessão. Sem chave em
// memória, ficheiros encriptados não podem ser lidos nem sobrescritos —
// nunca há um fallback que apague dados encriptados por engano.
let cachedKey = null;
let cachedSalt = null; // salt usado para derivar cachedKey — tem de viajar com o ficheiro encriptado

const { deriveKey, encryptJSON, decryptJSON } = require('./electron/crypto');
const {
  sqlStr,
  mapCategoryToTrackerBucket,
  mapInvestmentToTrackerBucket,
  computeCashboardAggregates,
  readKvStateFromDb,
  writeKvStateToDb,
  migrateJsonFileToKvStore,
} = require('./electron/sqlite');

function lerDados() {
  const encriptado = ficheiroPrincipalEstaEncriptado();
  if (encriptado) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
      if (!cachedKey) return { portfolio_posicoes: [] }; // ainda bloqueado nesta sessão
      return decryptJSON(parsed, cachedKey);
    } catch { return { portfolio_posicoes: [] }; }
  }

  // Fonte única de verdade em SQLite (kv_store) quando disponível
  if (DatabaseSync) {
    const dbFile = getActiveSqlitePath();
    if (dbFile) {
      let db;
      try {
        db = openSqliteDb(dbFile);
        const mig = migrateJsonFileToKvStore(db, DATA_PATH, fs);
        if (mig.migrated) {
          db.close();
          db = null;
          syncEncryptedSqlite();
          return mig.data;
        }
        if (mig.data) return mig.data;
      } catch (e) {
        console.error('Erro ao ler kv_store SQLite:', e.message);
      } finally {
        try { db?.close(); } catch {}
      }
    }
  }

  try {
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  } catch { return { portfolio_posicoes: [] }; }
}

// ── Log de Auditoria (#57) ──────────────────────────────────────────────────
// Compara o estado anterior com o novo antes de gravar e regista, de forma
// resumida (nunca valores sensíveis como hash de PIN), o que mudou. Campos
// muito "ruidosos" (preços, cache de inflação, posição do bento grid) ficam
// de fora para o log não ficar poluído com alterações automáticas.
const AUDIT_LOG_MAX = 300;

function deepEqualShallow(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqualShallow(a[k], b[k])) return false;
  }
  return true;
}

function gerarEntradasAuditoria(anterior, novo) {
  const entradas = [];
  const agora = new Date().toISOString();

  const realAntes = anterior.realData || {};
  const realDepois = novo.realData || {};
  const nMesesAntes = Object.keys(realAntes).length;
  const nMesesDepois = Object.keys(realDepois).length;
  if (nMesesAntes !== nMesesDepois || !deepEqualShallow(realAntes, realDepois)) {
    entradas.push({ ts: agora, campo: 'Histórico Mensal', resumo: `${nMesesAntes} → ${nMesesDepois} meses registados` });
  }

  const nPosAntes = (anterior.portfolio_posicoes || []).length;
  const nPosDepois = (novo.portfolio_posicoes || []).length;
  if (nPosAntes !== nPosDepois) {
    entradas.push({ ts: agora, campo: 'Portfólio', resumo: `${nPosAntes} → ${nPosDepois} posições` });
  }

  const nRegimesAntes = (anterior.paramHistory || []).length;
  const nRegimesDepois = (novo.paramHistory || []).length;
  if (nRegimesDepois > nRegimesAntes) {
    const novoRegime = (novo.paramHistory || [])[nRegimesDepois - 1];
    entradas.push({ ts: agora, campo: 'Estratégia', resumo: `Novo regime: "${novoRegime?.label || 'sem nome'}"` });
  }

  const nEventosAntes = (anterior.eventos || []).length;
  const nEventosDepois = (novo.eventos || []).length;
  if (nEventosDepois > nEventosAntes) {
    const novoEvento = (novo.eventos || [])[nEventosDepois - 1];
    entradas.push({ ts: agora, campo: 'Eventos', resumo: `Novo evento: "${novoEvento?.texto || ''}"` });
  }

  const prefsAntes = anterior.preferencias || {};
  const prefsDepois = novo.preferencias || {};
  ['tema', 'moeda', 'formatoData', 'densidade'].forEach(campo => {
    if (prefsAntes[campo] !== undefined && prefsAntes[campo] !== prefsDepois[campo]) {
      entradas.push({ ts: agora, campo: 'Preferências', resumo: `${campo}: "${prefsAntes[campo]}" → "${prefsDepois[campo]}"` });
    }
  });

  const segAntes = !!(anterior.seguranca || {}).enabled;
  const segDepois = !!(novo.seguranca || {}).enabled;
  if (segAntes !== segDepois) {
    entradas.push({ ts: agora, campo: 'Segurança', resumo: segDepois ? 'Bloqueio com PIN ativado' : 'Bloqueio com PIN desativado' });
  }

  return entradas;
}

function ficheiroPrincipalEstaEncriptado() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    return !!parsed.__encrypted;
  } catch { return false; }
}

function guardarDados(dados) {
  const encriptado = ficheiroPrincipalEstaEncriptado();

  // ── Guarda de segurança crítica ─────────────────────────────────────────
  // Se o ficheiro está encriptado mas não há chave em memória (app ainda não
  // desbloqueada nesta sessão), RECUSA gravar — nunca sobrescreve dados
  // encriptados com algo que não conseguimos re-encriptar correctamente.
  if (encriptado && !cachedKey) {
    console.error('Gravação recusada: dados encriptados sem chave em memória.');
    return false;
  }

  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    console.error('Gravação recusada: payload inválido.');
    return false;
  }

  let anterior = null;
  try {
    anterior = lerDados();
  } catch {}

  if (!dados._allowEmptyPortfolio && anterior && typeof anterior === 'object') {
    if ((!Array.isArray(dados.portfolio_posicoes) || dados.portfolio_posicoes.length === 0) && Array.isArray(anterior.portfolio_posicoes) && anterior.portfolio_posicoes.length > 0) {
      dados = { ...dados, portfolio_posicoes: anterior.portfolio_posicoes };
    }
    if ((!dados.realData || Object.keys(dados.realData).length === 0) && anterior.realData && Object.keys(anterior.realData).length > 0) {
      dados = { ...anterior, ...dados, realData: anterior.realData, portfolio_posicoes: dados.portfolio_posicoes || anterior.portfolio_posicoes };
    }
    if (!dados.seguranca && anterior.seguranca) {
      dados = { ...dados, seguranca: anterior.seguranca };
    }
  }

  try {
    const baseAnterior = anterior || {};
    const novasEntradas = gerarEntradasAuditoria(baseAnterior, dados);
    if (novasEntradas.length > 0) {
      const logExistente = baseAnterior.auditLog || [];
      dados.auditLog = [...logExistente, ...novasEntradas].slice(-AUDIT_LOG_MAX);
    } else if (baseAnterior.auditLog && !dados.auditLog) {
      dados.auditLog = baseAnterior.auditLog;
    }
  } catch (e) {
    console.error('Erro ao gerar log de auditoria:', e.message);
  }

  if (!encriptado && DatabaseSync) {
    const dbFile = getActiveSqlitePath();
    if (dbFile) {
      let db;
      try {
        db = openSqliteDb(dbFile);
        writeKvStateToDb(db, dados, 'app_state');
        db.close();
        db = null;
        syncEncryptedSqlite();
        fazerBackupDiario(dados, false);
        return true;
      } catch (e) {
        console.error('Erro ao gravar kv_store SQLite (fallback para dados.json):', e.message);
      } finally {
        try { db?.close(); } catch {}
      }
    }
  }

  const conteudo = encriptado
    ? JSON.stringify(encryptJSON(dados, cachedKey, cachedSalt))
    : JSON.stringify(dados, null, 2);

  writeFileAtomicSync(DATA_PATH, conteudo);
  fazerBackupDiario(dados, encriptado);
  return true;
}

// ── Backup automático diário (#38) ──────────────────────────────────────────
// A cada gravação, verifica se já existe um backup de hoje na pasta backups/;
// se não existir, cria um. Mantém só os últimos 30 dias — backups mais antigos
// são apagados automaticamente para não acumular ficheiros indefinidamente.
const BACKUP_DIR = path.join(USER_DATA_DIR, 'backups');
const BACKUP_RETENTION_DAYS = 30;

function fazerBackupDiario(dados, encriptado) {
  try {
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });

    const hoje = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const backupPath = path.join(BACKUP_DIR, `dados_${hoje}.json`);

    const shouldWrite = !fs.existsSync(backupPath) || (() => {
      if (!(encriptado && cachedKey)) return false;
      try { return !JSON.parse(fs.readFileSync(backupPath, 'utf8')).__encrypted; } catch { return true; }
    })();

    if (shouldWrite) {
      // Se os dados estão encriptados, o backup TEM de estar também —
      // caso contrário um backup em texto simples anularia a encriptação
      // do ficheiro principal (bastaria abrir o backup para ler tudo).
      const conteudo = (encriptado && cachedKey)
        ? JSON.stringify(encryptJSON(dados, cachedKey, cachedSalt))
        : JSON.stringify(dados, null, 2);
      writeFileAtomicSync(backupPath, conteudo);
    }

    limparBackupsAntigos();
  } catch (e) {
    console.error('Erro ao criar backup diário:', e.message);
  }
}

function limparBackupsAntigos() {
  try {
    const ficheiros = fs.readdirSync(BACKUP_DIR).filter(f => f.startsWith('dados_') && f.endsWith('.json'));
    const limite = Date.now() - BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    ficheiros.forEach(f => {
      const fPath = path.join(BACKUP_DIR, f);
      const stat = fs.statSync(fPath);
      if (stat.mtimeMs < limite) fs.unlinkSync(fPath);
    });
  } catch (e) {
    console.error('Erro ao limpar backups antigos:', e.message);
  }
}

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
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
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
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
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
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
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
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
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

let mainWindow = null;
let tray = null;

function isAllowedAppUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'file:') return true;
    if (u.protocol === 'http:' && u.hostname === 'localhost' && !u.username && !u.password) return true;
    return false;
  } catch {
    return false;
  }
}

function attachNavigationGuards(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedAppUrl(url)) event.preventDefault();
  });
  win.webContents.on('will-redirect', (event, url) => {
    if (!isAllowedAppUrl(url)) event.preventDefault();
  });
}

function assertTrustedSender(event) {
  if (!event || !event.senderFrame) {
    throw new Error('Untrusted IPC sender frame');
  }
  const url = event.senderFrame.url || '';
  if (!isAllowedAppUrl(url)) {
    throw new Error('Untrusted IPC sender frame');
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900,
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 14 } } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  attachNavigationGuards(win);

  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    win.loadURL('http://localhost:3000');
  } else {
    win.loadFile(path.join(__dirname, 'build', 'index.html'));
  }

  mainWindow = win;
}

// ── Widget na barra de menu do macOS (#37) ──────────────────────────────────
// Mostra o património líquido atual como texto (sem ícone, só o valor —
// padrão comum em apps financeiras de menu bar). O valor é enviado pelo
// frontend via IPC (canal 'update-tray') sempre que o património muda.
// Ícone monocromático 16x16 (moeda) gerado sem dependências externas — usado
// como "template image" no macOS, que o adapta automaticamente a modo
// claro/escuro da barra de menu.
const TRAY_ICON_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAASUlEQVR4nGNgoBH4jwNTpJkoQ9AVEeLj1IxN0X8s6ojWTNAQkgIJnwHEGIJVLdUMIBbgNYCsQCTGELyacTmNpISErogm+YH6AACF1VOtv6xCswAAAABJRU5ErkJggg==';

function abrirJanelaPrincipal() {
  if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
}

function navegarPara(path, tab) {
  abrirJanelaPrincipal();
  if (mainWindow) mainWindow.webContents.send('navigate-to', { path, tab });
}

function buildTrayMenu(info) {
  const infoItems = [];
  if (info?.locked) {
    infoItems.push({ label: 'Sessão bloqueada', enabled: false });
  } else if (info?.hidden) {
    infoItems.push({ label: 'Modo privacidade ativo', enabled: false });
  } else if (info?.patrimonio != null) {
    infoItems.push({ label: `Património: ${info.patrimonio}`, enabled: false });
  } else {
    infoItems.push({ label: 'A carregar...', enabled: false });
  }
  if (!info?.locked && !info?.hidden && info?.momPct != null) {
    const seta = info.momPct >= 0 ? '▲' : '▼';
    infoItems.push({ label: `Variação mensal: ${seta} ${Math.abs(info.momPct).toFixed(1)}%`, enabled: false });
  }
  if (!info?.locked && !info?.hidden && info?.fireProgressPct != null) {
    infoItems.push({ label: `Progresso FIRE: ${info.fireProgressPct.toFixed(1)}%`, enabled: false });
  }

  return Menu.buildFromTemplate([
    ...infoItems,
    { type: 'separator' },
    { label: 'Abrir Veltro Pro', click: () => abrirJanelaPrincipal() },
    { label: 'Abrir Ledger Operacional', click: () => navegarPara('/plano', 'tracker') },
    { label: 'Atualizar Preços', click: async () => {
        try { await refreshPricesLogic(); if (mainWindow) mainWindow.webContents.send('data-updated'); }
        catch (e) { console.error('Erro ao atualizar precos a partir da tray:', e.message); }
      } },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]);
}

function createTray() {
  const icon = nativeImage.createFromDataURL(`data:image/png;base64,${TRAY_ICON_BASE64}`);
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setTitle('Veltro Pro');
  tray.setContextMenu(buildTrayMenu(null));
}

function lockSession(notifyRenderer = true) {
  try { cleanupTempSqlite(); } catch {}
  cachedKey = null;
  cachedSalt = null;
  if (tray) {
    try { tray.setContextMenu(buildTrayMenu({ locked: true })); } catch {}
  }
  if (notifyRenderer && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('auth-locked');
  }
}

app.whenReady().then(() => {
  if (powerMonitor && typeof powerMonitor.on === 'function') {
    powerMonitor.on('suspend', () => lockSession(true));
    powerMonitor.on('lock-screen', () => lockSession(true));
  }
  createWindow();
  createTray();
  // Actualiza a inflação em background ao arrancar — não bloqueia o arranque da UI
  getInflationDataCached().catch(e => console.error('Erro inflação no arranque:', e.message));
});

ipcMain.on('update-tray', (event, info) => {
  try { assertTrustedSender(event); } catch { return; }
  if (tray) tray.setContextMenu(buildTrayMenu(info));
});

ipcMain.handle('load-data', async (event) => { assertTrustedSender(event); return lerDados(); });

ipcMain.handle('get-inflation-data', async (event) => { assertTrustedSender(event); return getInflationDataCached(); });

ipcMain.handle('save-data', async (event, dados) => {
  assertTrustedSender(event);
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    console.error('Gravação recusada: payload inválido.');
    return { ok: false, error: 'Payload inválido' };
  }
  const saved = guardarDados(dados);
  if (saved === false) return { ok: false, error: 'Gravação recusada (sessão bloqueada ou payload inválido)' };
  return { ok: true };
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
  if (ficheiroPrincipalEstaEncriptado() && !cachedKey) {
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
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('data-updated');
  }
  const durationMs = Date.now() - startedAt;
  return { ok: true, updated, total: posicoes.length, durationMs, failedTickers, quotesLastUpdate: nowIso };
}

ipcMain.handle('refresh-prices', async (event, opts) => { assertTrustedSender(event); return refreshPricesLogic(opts || {}); });

// ── Bloqueio da app: PIN + Touch ID (#54) ───────────────────────────────────
// O PIN nunca é guardado em texto simples — só um hash (scrypt) + salt
// aleatório, ambos no dados.json. Sem mecanismo de recuperação automático:
// se o PIN for esquecido, a única forma de desbloquear é editar o dados.json
// directamente e remover o campo "seguranca" (decisão consciente, aceite
// para uma app local de uso pessoal).
function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

ipcMain.handle('security-status', async (event) => {
  assertTrustedSender(event);
  // Peek directo ao ficheiro, sem depender de lerDados() (que devolve vazio
  // se ainda estiver bloqueado) — senão o ecrã de bloqueio seria saltado
  // indevidamente logo a seguir a activar a encriptação.
  let enabled = false;
  let encryptionEnabled = false;
  try {
    if (fs.existsSync(DATA_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
      if (parsed.__encrypted) {
        enabled = !!parsed.authPinHash;
        encryptionEnabled = true;
      } else {
        enabled = !!(parsed.seguranca || {}).enabled;
      }
    }
  } catch {}
  if (!encryptionEnabled) {
    try {
      const dados = lerDados();
      if (dados && dados.seguranca && typeof dados.seguranca.enabled === 'boolean') {
        enabled = dados.seguranca.enabled;
      }
    } catch {}
  }
  // Nota: Touch ID via Electron só funciona fiavelmente numa app empacotada e
  // assinada digitalmente — não no processo genérico "Electron" usado em
  // desenvolvimento. Por isso, sinalizamos sempre canTouchID=false aqui e o
  // ecrã de bloqueio usa só PIN, mantendo o fluxo de trabalho rápido actual.
  return { enabled, canTouchID: false, encryptionEnabled };
});

ipcMain.handle('security-lock', async (event) => {
  assertTrustedSender(event);
  lockSession(false);
  return { ok: true };
});

ipcMain.handle('security-set-pin', async (event, pin) => {
  assertTrustedSender(event);
  if (!pin || String(pin).length < 4) return { ok: false, error: 'PIN deve ter pelo menos 4 dígitos' };
  const jaEncriptado = ficheiroPrincipalEstaEncriptado();
  if (jaEncriptado && !cachedKey) {
    return { ok: false, error: 'Desbloqueia a app antes de alterar o PIN' };
  }
  const dados = lerDados();
  const salt = crypto.randomBytes(16).toString('hex');
  const pinHash = hashPin(String(pin), salt);
  dados.seguranca = { enabled: true, pinHash, salt };
  if (jaEncriptado) {
    // Mudar o PIN implica uma chave de encriptação nova — nunca reutilizar a
    // chave antiga derivada do PIN anterior. Só confirma após re-encriptação bem-sucedida.
    const prevKey = cachedKey;
    const prevSalt = cachedSalt;
    const novoEncKeySalt = crypto.randomBytes(16).toString('hex');
    const novaKey = deriveKey(pin, novoEncKeySalt);
    if (fs.existsSync(CASHBOARD_ENC_PATH)) {
      const activeTmp = getActiveSqlitePath();
      if (!activeTmp || !fs.existsSync(activeTmp)) {
        return { ok: false, error: 'Base de dados SQLite encriptada inacessível para re-encriptação' };
      }
      try {
        if (DatabaseSync) {
          let db;
          try {
            db = openSqliteDb(activeTmp);
            db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
          } finally {
            try { db?.close(); } catch {}
          }
        }
        const sqlitePlainBuf = fs.readFileSync(activeTmp);
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', novaKey, iv);
        const encData = Buffer.concat([cipher.update(sqlitePlainBuf), cipher.final()]);
        const authTag = cipher.getAuthTag();
        writeFileAtomicSync(CASHBOARD_ENC_PATH, JSON.stringify({
          __encrypted: true,
          format: 'sqlite-aes-256-gcm',
          salt: novoEncKeySalt,
          iv: iv.toString('hex'),
          authTag: authTag.toString('hex'),
          data: encData.toString('base64'),
          authPinHash: pinHash,
          authPinSalt: salt,
        }));
      } catch (e) {
        console.error('Erro ao re-encriptar SQLite ao alterar PIN:', e.message);
        return { ok: false, error: 'Falha ao re-encriptar a base de dados SQLite; PIN não alterado' };
      }
    }
    try {
      cachedKey = novaKey;
      cachedSalt = novoEncKeySalt;
      guardarDados(dados);
    } catch (e) {
      cachedKey = prevKey;
      cachedSalt = prevSalt;
      console.error('Erro ao gravar dados com o novo PIN:', e.message);
      return { ok: false, error: 'Falha ao gravar dados com o novo PIN' };
    }
    return { ok: true };
  }
  guardarDados(dados);
  return { ok: true };
});

ipcMain.handle('security-disable', async (event) => {
  assertTrustedSender(event);
  if (ficheiroPrincipalEstaEncriptado()) {
    return { ok: false, error: 'Desativa primeiro a encriptação, depois o PIN' };
  }
  const dados = lerDados();
  dados.seguranca = { enabled: false };
  guardarDados(dados);
  return { ok: true };
});

const PIN_LOCKOUT_PATH = path.join(USER_DATA_DIR, '.veltro-lockout.json');
function loadPinLockoutState() {
  try {
    if (fs.existsSync(PIN_LOCKOUT_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PIN_LOCKOUT_PATH, 'utf8'));
      return {
        attempts: Math.max(0, Number(parsed?.attempts) || 0),
        lockUntil: Math.max(0, Number(parsed?.lockUntil) || 0),
      };
    }
  } catch {}
  return { attempts: 0, lockUntil: 0 };
}
function savePinLockoutState(attempts, lockUntil) {
  try {
    writeFileAtomicSync(PIN_LOCKOUT_PATH, JSON.stringify({ attempts, lockUntil }));
  } catch {}
}
const _initLockout = loadPinLockoutState();
let pinFailedAttempts = _initLockout.attempts;
let pinLockUntil = _initLockout.lockUntil;

ipcMain.handle('security-enable-encryption', async (event, pin) => {
  assertTrustedSender(event);
  if (ficheiroPrincipalEstaEncriptado()) return { ok: false, error: 'Já está encriptado' };
  const dados = lerDados();
  const seg = dados.seguranca || {};
  if (!seg.enabled || !seg.pinHash || !seg.salt) return { ok: false, error: 'Define um PIN primeiro' };
  const attempt = hashPin(String(pin || ''), seg.salt);
  let match = false;
  try { match = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(seg.pinHash, 'hex')); } catch {}
  if (!match) return { ok: false, error: 'PIN incorreto' };

  const encKeySalt = crypto.randomBytes(16).toString('hex');
  cachedKey = deriveKey(pin, encKeySalt);
  cachedSalt = encKeySalt;

  const payload = encryptJSON(dados, cachedKey, cachedSalt);
  writeFileAtomicSync(DATA_PATH, JSON.stringify(payload));

  // Encriptar base de dados SQLite real (~/.cashboard/cashboard.db -> .db.enc)
  if (fs.existsSync(CASHBOARD_DB_PATH)) {
    try {
      closeSharedSqliteDb();
      if (DatabaseSync) {
        let db;
        try {
          db = openSqliteDb(CASHBOARD_DB_PATH);
          db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        } finally {
          try { db?.close(); } catch {}
        }
      }
      const dbBuf = fs.readFileSync(CASHBOARD_DB_PATH);
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', cachedKey, iv);
      const encBuf = Buffer.concat([cipher.update(dbBuf), cipher.final()]);
      writeFileAtomicSync(CASHBOARD_ENC_PATH, JSON.stringify({
        __encrypted: true,
        format: 'sqlite-aes-256-gcm',
        salt: cachedSalt,
        iv: iv.toString('hex'),
        authTag: cipher.getAuthTag().toString('hex'),
        data: encBuf.toString('base64'),
        authPinHash: seg.pinHash,
        authPinSalt: seg.salt,
      }));
      for (const suffix of ['', '-wal', '-shm']) {
        const p = `${CASHBOARD_DB_PATH}${suffix}`;
        if (fs.existsSync(p)) {
          try { fs.unlinkSync(p); } catch {}
        }
      }
    } catch (e) {
      console.error('Erro ao encriptar SQLite:', e.message);
      return { ok: false, error: 'Falha ao encriptar a base de dados SQLite' };
    }
  }

  // Remover backup pré-SQLite em texto simples (dados.json.pre-sqlite.bak)
  try {
    const preSqliteBak = `${DATA_PATH}.pre-sqlite.bak`;
    if (fs.existsSync(preSqliteBak)) fs.unlinkSync(preSqliteBak);
    const dataDir = path.dirname(DATA_PATH);
    const baseName = `${path.basename(DATA_PATH)}.pre-sqlite.bak.`;
    if (fs.existsSync(dataDir)) {
      for (const f of fs.readdirSync(dataDir)) {
        if (f.startsWith(baseName)) {
          try { fs.unlinkSync(path.join(dataDir, f)); } catch {}
        }
      }
    }
  } catch {}

  // Re-encriptar backups em texto simples existentes na pasta backups/
  try {
    if (fs.existsSync(BACKUP_DIR)) {
      const files = fs.readdirSync(BACKUP_DIR).filter(f => f.startsWith('dados_') && f.endsWith('.json'));
      for (const f of files) {
        const bPath = path.join(BACKUP_DIR, f);
        try {
          const parsedB = JSON.parse(fs.readFileSync(bPath, 'utf8'));
          if (!parsedB.__encrypted) {
            writeFileAtomicSync(bPath, JSON.stringify(encryptJSON(parsedB, cachedKey, cachedSalt)));
          }
        } catch {}
      }
    }
  } catch {}

  return { ok: true };
});

ipcMain.handle('security-disable-encryption', async (event, pin) => {
  assertTrustedSender(event);
  if (!ficheiroPrincipalEstaEncriptado()) return { ok: false, error: 'Não está encriptado' };
  if (!cachedKey) return { ok: false, error: 'Desbloqueia a app antes' };

  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')); } catch { return { ok: false, error: 'Erro ao ler ficheiro' }; }
  const attempt = hashPin(String(pin || ''), parsed.authPinSalt);
  let match = false;
  try { match = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(parsed.authPinHash, 'hex')); } catch {}
  if (!match) return { ok: false, error: 'PIN incorreto' };

  const dados = decryptJSON(parsed, cachedKey);

  // Restaurar SQLite decifrado de forma atómica antes de remover CASHBOARD_ENC_PATH
  if (fs.existsSync(CASHBOARD_ENC_PATH)) {
    try {
      closeSharedSqliteDb();
      syncEncryptedSqlite();
      const encPayload = JSON.parse(fs.readFileSync(CASHBOARD_ENC_PATH, 'utf8'));
      const decipher = crypto.createDecipheriv('aes-256-gcm', cachedKey, Buffer.from(encPayload.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(encPayload.authTag, 'hex'));
      const plainBuf = Buffer.concat([decipher.update(Buffer.from(encPayload.data, 'base64')), decipher.final()]);
      const dbDir = path.dirname(CASHBOARD_DB_PATH);
      if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
      writeFileAtomicSync(CASHBOARD_DB_PATH, plainBuf);
      fs.unlinkSync(CASHBOARD_ENC_PATH);
      if (unlockedSqliteTmpPath) {
        for (const suffix of ['', '-wal', '-shm']) {
          const p = `${unlockedSqliteTmpPath}${suffix}`;
          if (fs.existsSync(p)) {
            try { fs.unlinkSync(p); } catch {}
          }
        }
        unlockedSqliteTmpPath = null;
      }
      initializedPortfolioHistoryPaths.clear();
  initializedFitidPaths.clear();
    } catch (e) {
      console.error('Erro ao decifrar SQLite ao desativar encriptação:', e.message);
      return { ok: false, error: 'Falha ao restaurar a base de dados SQLite' };
    }
  }

  writeFileAtomicSync(DATA_PATH, JSON.stringify(dados, null, 2));
  cachedKey = null;
  cachedSalt = null;
  return { ok: true };
});

ipcMain.handle('security-verify-pin', async (event, pin) => {
  assertTrustedSender(event);
  if (Date.now() < pinLockUntil) {
    return { ok: false, locked: true, retryAfterMs: pinLockUntil - Date.now() };
  }

  let pinHash, pinSalt, encriptado = false, encKeySalt = null;
  try {
    if (fs.existsSync(DATA_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
      if (parsed.__encrypted) {
        encriptado = true;
        pinHash = parsed.authPinHash;
        pinSalt = parsed.authPinSalt;
        encKeySalt = parsed.salt;
      } else {
        const seg = parsed.seguranca || {};
        pinHash = seg.pinHash;
        pinSalt = seg.salt;
      }
    }
  } catch {}
  if (!encriptado) {
    try {
      const dados = lerDados();
      const seg = dados?.seguranca || {};
      if (seg.pinHash && seg.salt) {
        pinHash = seg.pinHash;
        pinSalt = seg.salt;
      }
    } catch {}
  }

  if (!pinHash || !pinSalt) return { ok: false };
  const attempt = hashPin(String(pin || ''), pinSalt);
  let ok = false;
  try {
    ok = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(pinHash, 'hex'));
  } catch {
    ok = false;
  }

  if (!ok) {
    pinFailedAttempts++;
    if (pinFailedAttempts >= 5) {
      pinLockUntil = Date.now() + 30000;
    }
    savePinLockoutState(pinFailedAttempts, pinLockUntil);
    return { ok: false };
  }

  pinFailedAttempts = 0;
  pinLockUntil = 0;
  savePinLockoutState(0, 0);
  if (encriptado && encKeySalt) {
    cachedKey = deriveKey(pin, encKeySalt);
    cachedSalt = encKeySalt;
  }

  return { ok };
});

ipcMain.handle('security-touch-id', async (event, reason) => {
  assertTrustedSender(event);
  try {
    await systemPreferences.promptTouchID(reason || 'Desbloquear o Veltro Pro');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ── Exportar Relatório Mensal em PDF (#36) ─────────────────────────────────
// Abre uma janela invisível a carregar a página "/relatorio" (estilizada
// especificamente para impressão), espera que renderize, e usa a API nativa
// do Electron para converter em PDF — sem dependências externas.
ipcMain.handle('export-pdf', async (event) => {
  assertTrustedSender(event);
  const isDev = process.env.NODE_ENV === 'development';
  const printWin = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  attachNavigationGuards(printWin);

  try {
    if (isDev) {
      await printWin.loadURL('http://localhost:3000/#/relatorio');
    } else {
      await printWin.loadFile(path.join(__dirname, 'build', 'index.html'), { hash: '/relatorio' });
    }

    // Dá tempo à página React para calcular e renderizar os dados antes do print
    await new Promise(resolve => setTimeout(resolve, 1200));

    const pdfBuffer = await printWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });

    const hoje = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar Relatório Mensal',
      defaultPath: path.join(app.getPath('documents'), `VeltroPro-Relatorio-${hoje}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });

    if (canceled || !filePath) {
      return { ok: false, cancelled: true };
    }

    fs.writeFileSync(filePath, pdfBuffer);
    return { ok: true, path: filePath };
  } catch (e) {
    console.error('Erro ao exportar PDF:', e.message);
    return { ok: false, error: e.message };
  } finally {
    printWin.destroy();
  }
});

ipcMain.handle('export-encrypted-backup', async (event) => {
  assertTrustedSender(event);
  try {
    try { syncEncryptedSqlite(); } catch {}
    const encPath = CASHBOARD_ENC_PATH;
    if (!fs.existsSync(encPath)) {
      return { ok: false, error: 'Base de dados encriptada não encontrada' };
    }
    const hoje = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar Cópia de Segurança Encriptada',
      defaultPath: path.join(app.getPath('documents'), `VeltroPro-Backup-Encriptado-${hoje}.enc`),
      filters: [
        { name: 'Cópia Encriptada Veltro', extensions: ['enc'] },
        { name: 'Todos os ficheiros', extensions: ['*'] }
      ],
    });

    if (canceled || !filePath) {
      return { ok: false, cancelled: true };
    }

    // Garante que o ficheiro mais recente em memória está sincronizado
    try { syncEncryptedSqlite(); } catch {}

    fs.copyFileSync(encPath, filePath);
    return { ok: true, path: filePath };
  } catch (e) {
    console.error('Erro ao exportar backup encriptado:', e.message);
    return { ok: false, error: e.message };
  }
});

// ── INTEGRAÇÃO CASHBOARD SQLite (~/.cashboard/cashboard.db) ─────────────────
const { execFileSync } = require('child_process');
const os = require('os');
const CASHBOARD_DB_PATH = process.env.CASHBOARD_DB_PATH || path.join(os.homedir(), '.cashboard', 'cashboard.db');
const CASHBOARD_ENC_PATH = process.env.CASHBOARD_ENC_PATH || `${CASHBOARD_DB_PATH}.enc`;
let unlockedSqliteTmpPath = null;

function isSqliteLocked() {
  return (fs.existsSync(CASHBOARD_ENC_PATH) || ficheiroPrincipalEstaEncriptado()) && !cachedKey;
}

function getActiveSqlitePath() {
  if (isSqliteLocked()) return null;
  if (fs.existsSync(CASHBOARD_ENC_PATH)) {
    if (!cachedKey) return null;
    if (!unlockedSqliteTmpPath || !fs.existsSync(unlockedSqliteTmpPath)) {
      const payload = JSON.parse(fs.readFileSync(CASHBOARD_ENC_PATH, 'utf8'));
      const decipher = crypto.createDecipheriv('aes-256-gcm', cachedKey, Buffer.from(payload.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(payload.authTag, 'hex'));
      const buf = Buffer.concat([decipher.update(Buffer.from(payload.data, 'base64')), decipher.final()]);
      const tmp = path.join(os.tmpdir(), `veltro_cashboard_${process.pid}.db`);
      fs.writeFileSync(tmp, buf, { mode: 0o600 });
      unlockedSqliteTmpPath = tmp;
    }
    return unlockedSqliteTmpPath;
  }
  return fs.existsSync(CASHBOARD_DB_PATH) ? CASHBOARD_DB_PATH : null;
}

function syncEncryptedSqlite() {
  if (!cachedKey || !unlockedSqliteTmpPath || !fs.existsSync(unlockedSqliteTmpPath) || !fs.existsSync(CASHBOARD_ENC_PATH)) return;
  const oldPayload = JSON.parse(fs.readFileSync(CASHBOARD_ENC_PATH, 'utf8'));
  const dbBuf = fs.readFileSync(unlockedSqliteTmpPath);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', cachedKey, iv);
  const enc = Buffer.concat([cipher.update(dbBuf), cipher.final()]);
  writeFileAtomicSync(CASHBOARD_ENC_PATH, JSON.stringify({
    __encrypted: true,
    format: 'sqlite-aes-256-gcm',
    salt: oldPayload.salt,
    iv: iv.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
    data: enc.toString('base64'),
    authPinHash: oldPayload.authPinHash || null,
    authPinSalt: oldPayload.authPinSalt || null,
  }));
}

let sharedSqliteDb = null;
let sharedSqliteDbPath = null;
const initializedPortfolioHistoryPaths = new Set();

function closeSharedSqliteDb() {
  if (sharedSqliteDb) {
    try { sharedSqliteDb.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch {}
    try { sharedSqliteDb.close(); } catch {}
    sharedSqliteDb = null;
    sharedSqliteDbPath = null;
  }
}

function cleanupTempSqlite() {
  closeSharedSqliteDb();
  initializedPortfolioHistoryPaths.clear();
  try {
    syncEncryptedSqlite();
  } catch (e) {
    console.error('Erro ao sincronizar SQLite encriptado antes de limpar ficheiro temporário:', e.message);
    return;
  }
  try {
    if (unlockedSqliteTmpPath) {
      for (const suffix of ['', '-wal', '-shm']) {
        const p = `${unlockedSqliteTmpPath}${suffix}`;
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      unlockedSqliteTmpPath = null;
    }
  } catch {}
}

// Limpa ficheiros temporários órfãos de sessões anteriores (ex: crash ou kill -9)
try {
  for (const f of fs.readdirSync(os.tmpdir())) {
    if (f.startsWith('veltro_cashboard_') && (f.endsWith('.db') || f.endsWith('.db-wal') || f.endsWith('.db-shm'))) {
      try { fs.unlinkSync(path.join(os.tmpdir(), f)); } catch {}
    }
  }
} catch {}

app.on('will-quit', cleanupTempSqlite);
if (typeof process?.on === 'function') {
  process.on('exit', cleanupTempSqlite);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => { cleanupTempSqlite(); process.exit(0); });
  }
}

let DatabaseSync = null;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch {}

const SQLITE_BIN = process.platform === 'win32' ? 'sqlite3.exe' : (fs.existsSync('/usr/bin/sqlite3') ? '/usr/bin/sqlite3' : 'sqlite3');

function openSqliteDb(dbFile) {
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  return db;
}

function getSharedSqliteDb(dbFile) {
  if (sharedSqliteDb && sharedSqliteDbPath === dbFile) {
    return sharedSqliteDb;
  }
  closeSharedSqliteDb();
  sharedSqliteDb = openSqliteDb(dbFile);
  sharedSqliteDbPath = dbFile;
  return sharedSqliteDb;
}

function sqliteQueryJson(sql) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) return [];
  if (DatabaseSync) {
    try {
      const db = getSharedSqliteDb(dbFile);
      const rows = db.prepare(sql).all();
      return rows.map((r) => ({ ...r }));
    } catch (e) {
      console.error('Erro sqliteQueryJson (node:sqlite):', e.message);
      closeSharedSqliteDb();
      return [];
    }
  }
  try {
    const out = execFileSync(SQLITE_BIN, ['-json', dbFile, sql], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    const trimmed = (out || '').trim();
    return trimmed ? JSON.parse(trimmed) : [];
  } catch (e) {
    console.error('Erro sqliteQueryJson:', e.message);
    return [];
  }
}

function sqliteExec(sql) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) throw new Error('Base de dados bloqueada ou inexistente');
  if (DatabaseSync) {
    try {
      const db = getSharedSqliteDb(dbFile);
      db.exec(sql);
      // Consolida o WAL no ficheiro .db antes de encriptar em AES-256-GCM
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {
      closeSharedSqliteDb();
      throw e;
    }
  } else {
    execFileSync(SQLITE_BIN, [dbFile, `PRAGMA busy_timeout=5000;\n${sql}`], { encoding: 'utf8' });
  }
  syncEncryptedSqlite();
}

function formatSqlParam(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  return sqlStr(val);
}

function interpolateSqlParams(sql, params = []) {
  let i = 0;
  return sql.replace(/\?/g, () => {
    if (i >= params.length) throw new Error('Parâmetro SQL em falta');
    return formatSqlParam(params[i++]);
  });
}

function sqliteQueryParams(sql, params = []) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) return [];
  if (DatabaseSync) {
    try {
      const db = getSharedSqliteDb(dbFile);
      const rows = db.prepare(sql).all(...params);
      return rows.map((r) => ({ ...r }));
    } catch (e) {
      console.error('Erro sqliteQueryParams (node:sqlite):', e.message);
      closeSharedSqliteDb();
      return [];
    }
  }
  return sqliteQueryJson(interpolateSqlParams(sql, params));
}

function sqliteRunTx(statements) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) throw new Error('Base de dados bloqueada ou inexistente');
  if (DatabaseSync) {
    const db = getSharedSqliteDb(dbFile);
    db.exec('BEGIN TRANSACTION;');
    try {
      for (const stmt of statements) {
        if (stmt.params && stmt.params.length > 0) {
          db.prepare(stmt.sql).run(...stmt.params);
        } else {
          db.exec(stmt.sql);
        }
      }
      db.exec('COMMIT;');
      // Consolida o WAL no ficheiro .db antes de encriptar em AES-256-GCM
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {
      try { db.exec('ROLLBACK;'); } catch {}
      closeSharedSqliteDb();
      throw e;
    }
  } else {
    const body = statements.map((s) => `${interpolateSqlParams(s.sql, s.params || [])};`).join('\n');
    execFileSync(SQLITE_BIN, [dbFile, `PRAGMA busy_timeout=5000;\nBEGIN TRANSACTION;\n${body}\nCOMMIT;`], { encoding: 'utf8' });
  }
  syncEncryptedSqlite();
}

const CASHBOARD_DEBIT_TYPES = new Set(['expense', 'savings', 'investment', 'transfer']);

const initializedFitidPaths = new Set();

function ensurePortfolioHistoryTableOnce() {
  const dbFile = getActiveSqlitePath();
  if (!dbFile || initializedPortfolioHistoryPaths.has(dbFile)) return;
  const existing = sqliteQueryParams("SELECT name FROM sqlite_master WHERE type='table' AND name=?", ['portfolio_history']);
  if (!existing.length) {
    sqliteExec('CREATE TABLE IF NOT EXISTS portfolio_history (date TEXT PRIMARY KEY, valor REAL NOT NULL, investido REAL NOT NULL, updated_at TEXT NOT NULL);');
  }
  initializedPortfolioHistoryPaths.add(dbFile);
}

function ensureTransactionsFitidColumnOnce() {
  const dbFile = getActiveSqlitePath();
  if (!dbFile || initializedFitidPaths.has(dbFile)) return;
  try {
    const cols = sqliteQueryJson('PRAGMA table_info(transactions)');
    if (Array.isArray(cols) && cols.length > 0 && !cols.some((c) => c.name === 'fitid')) {
      sqliteExec('ALTER TABLE transactions ADD COLUMN fitid TEXT;');
    }
    initializedFitidPaths.add(dbFile);
  } catch (e) {
    console.error('Erro ao garantir coluna fitid em transactions:', e.message);
  }
}

ipcMain.handle('cashboard-load', async (event) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) {
    return {
      ok: false,
      locked: true,
      error: 'Sessão bloqueada — desbloqueia a app com o PIN primeiro',
      dbPath: CASHBOARD_DB_PATH,
      accounts: [],
      categories: [],
      goals: [],
      transactions: [],
      rules: [],
      byPlanM: {},
      byYearMonth: {},
      netWorthHistory: [],
      portfolioHistory: [],
    };
  }
  const accounts = sqliteQueryJson('SELECT * FROM accounts ORDER BY name ASC');
  const categories = sqliteQueryJson('SELECT * FROM categories ORDER BY name ASC');
  const goals = sqliteQueryJson('SELECT * FROM goals ORDER BY created_at DESC');
  ensureTransactionsFitidColumnOnce();
  const transactions = sqliteQueryJson('SELECT * FROM transactions ORDER BY date DESC, created_at DESC');
  const rules = sqliteQueryJson('SELECT * FROM rules ORDER BY created_at DESC');
  let netWorthHistory = [];
  try {
    netWorthHistory = sqliteQueryJson('SELECT * FROM net_worth_history ORDER BY ym ASC');
  } catch {}
  let portfolioHistory = [];
  try {
    ensurePortfolioHistoryTableOnce();
    portfolioHistory = sqliteQueryJson('SELECT * FROM portfolio_history ORDER BY date ASC');
  } catch {}
  let planStartYear = 2026;
  let planStartMonth = 4;
  try {
    const appData = lerDados();
    if (Number.isFinite(Number(appData?.planStartYear))) planStartYear = Number(appData.planStartYear);
    if (Number.isInteger(Number(appData?.planStartMonth)) && Number(appData.planStartMonth) >= 1 && Number(appData.planStartMonth) <= 12) {
      planStartMonth = Number(appData.planStartMonth);
    }
  } catch {}
  const { byPlanM, byYearMonth } = computeCashboardAggregates(accounts, categories, transactions, { planStartYear, planStartMonth });
  return {
    dbPath: CASHBOARD_DB_PATH,
    accounts,
    categories,
    goals,
    transactions,
    rules,
    byPlanM,
    byYearMonth,
    netWorthHistory,
    portfolioHistory,
  };
});

ipcMain.handle('cashboard-save-networth-snapshot', async (event, row) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    if (!row || !row.ym) return { ok: false, error: 'ym obrigatório' };
    const now = new Date().toISOString();
    sqliteRunTx([
      {
        sql: `CREATE TABLE IF NOT EXISTS net_worth_history (
          ym TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          ordem REAL NOT NULL,
          fm REAL NOT NULL,
          carro REAL NOT NULL,
          casa REAL NOT NULL,
          tradicional REAL NOT NULL,
          crypto REAL NOT NULL,
          total REAL NOT NULL,
          updated_at TEXT NOT NULL
        )`,
      },
      {
        sql: `INSERT OR REPLACE INTO net_worth_history (ym, label, ordem, fm, carro, casa, tradicional, crypto, total, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          String(row.ym),
          String(row.label || row.ym),
          Number(row.ordem) || 0,
          Number(row.fm) || 0,
          Number(row.carro) || 0,
          Number(row.casa) || 0,
          Number(row.tradicional) || 0,
          Number(row.crypto) || 0,
          Number(row.total) || 0,
          String(row.updated_at || now),
        ],
      },
    ]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-portfolio-history', async (event, rows) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const list = Array.isArray(rows) ? rows : (rows ? [rows] : []);
    const now = new Date().toISOString();
    const stmts = [
      {
        sql: `CREATE TABLE IF NOT EXISTS portfolio_history (
          date TEXT PRIMARY KEY,
          valor REAL NOT NULL,
          investido REAL NOT NULL,
          updated_at TEXT NOT NULL
        )`,
      },
    ];
    for (const r of list) {
      if (!r || !(r.date || r.data)) continue;
      stmts.push({
        sql: `INSERT OR REPLACE INTO portfolio_history (date, valor, investido, updated_at) VALUES (?, ?, ?, ?)`,
        params: [
          String(r.date || r.data).slice(0, 10),
          Number(r.valor ?? r.total) || 0,
          Number(r.investido ?? r.invested ?? r.custo) || 0,
          String(r.updated_at || now),
        ],
      });
    }
    sqliteRunTx(stmts);
    return { ok: true, count: list.length };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

function notifyCashboardChange() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('cashboard-updated');
  }
}

function buildInsertTxStatements(tx) {
  const id = tx.id || crypto.randomUUID();
  const userId = '00000000-0000-0000-0000-000000000000';
  const amt = Math.round((Number(tx.amount) || 0) * 100) / 100;
  const type = tx.type || 'expense';
  const accId = tx.account_id || null;
  const toAccId = tx.to_account_id || null;
  const stmts = [
    {
      sql: `INSERT INTO transactions (id, user_id, account_id, amount, type, category, description, date, is_recurring, recurring_interval, to_account_id, notes, tags, is_amortized, total_units, unit_type, amortization_start, fitid)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        id,
        userId,
        accId,
        amt,
        type,
        tx.category ?? null,
        tx.description ?? null,
        tx.date ?? null,
        tx.is_recurring ? 1 : 0,
        tx.recurring_interval ?? null,
        toAccId,
        tx.notes ?? null,
        tx.tags ?? null,
        tx.is_amortized ? 1 : 0,
        tx.total_units ? Number(tx.total_units) : null,
        tx.unit_type ?? null,
        tx.amortization_start ?? null,
        tx.fitid ?? null,
      ],
    },
  ];
  if (accId && amt !== 0) {
    if (type === 'income') {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [amt, accId] });
    } else if (CASHBOARD_DEBIT_TYPES.has(type)) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [amt, accId] });
    }
  }
  if (toAccId && amt !== 0 && type !== 'income' && toAccId !== accId) {
    stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [amt, toAccId] });
  }
  return { id, stmts };
}

ipcMain.handle('cashboard-add-tx', async (event, tx) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    ensureTransactionsFitidColumnOnce();
    const { id, stmts } = buildInsertTxStatements(tx);
    sqliteRunTx(stmts);
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    console.error('Erro cashboard-add-tx:', e.message);
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-add-tx-batch', async (event, txList) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const list = Array.isArray(txList) ? txList : [];
    if (list.length === 0) return { ok: true, count: 0, ids: [] };
    ensureTransactionsFitidColumnOnce();
    const allStmts = [];
    const ids = [];
    for (const tx of list) {
      const { id, stmts } = buildInsertTxStatements(tx);
      ids.push(id);
      allStmts.push(...stmts);
    }
    // 1 única transação SQLite + 1 checkpoint WAL + 1 syncEncryptedSqlite + 1 evento IPC
    sqliteRunTx(allStmts);
    notifyCashboardChange();
    return { ok: true, count: ids.length, ids };
  } catch (e) {
    console.error('Erro cashboard-add-tx-batch:', e.message);
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-tx', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const rows = sqliteQueryParams('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!rows.length) return { ok: false, error: 'Transação não encontrada' };
    const tx = rows[0];
    const amt = Number(tx.amount) || 0;
    const stmts = [];
    if (tx.account_id && amt !== 0) {
      if (tx.type === 'income') {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [amt, tx.account_id] });
      } else if (CASHBOARD_DEBIT_TYPES.has(tx.type)) {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [amt, tx.account_id] });
      }
    }
    if (tx.to_account_id && amt !== 0) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [amt, tx.to_account_id] });
    }
    stmts.push({ sql: 'DELETE FROM transactions WHERE id = ?', params: [id] });
    sqliteRunTx(stmts);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    console.error('Erro cashboard-delete-tx:', e.message);
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-update-budget', async (event, { id, budget }) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const b = Math.max(0, Math.round((Number(budget) || 0) * 100) / 100);
    sqliteRunTx([{ sql: 'UPDATE categories SET budget = ? WHERE id = ?', params: [b, id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-update-tx', async (event, tx) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const oldRows = sqliteQueryParams('SELECT * FROM transactions WHERE id = ?', [tx.id]);
    if (!oldRows.length) return { ok: false, error: 'Movimento não encontrado' };
    const old = oldRows[0];
    const oldAmt = Number(old.amount) || 0;
    const newAmt = Math.round((Number(tx.amount) || 0) * 100) / 100;
    const type = tx.type || old.type || 'expense';
    const accId = tx.account_id || old.account_id || null;
    const toAccId = tx.to_account_id !== undefined ? tx.to_account_id : old.to_account_id;

    const stmts = [];
    // Reverter impacto antigo
    if (old.account_id && oldAmt !== 0) {
      if (old.type === 'income') {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [oldAmt, old.account_id] });
      } else if (CASHBOARD_DEBIT_TYPES.has(old.type)) {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [oldAmt, old.account_id] });
      }
    }
    if (old.to_account_id && oldAmt !== 0 && old.type !== 'income' && old.to_account_id !== old.account_id) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [oldAmt, old.to_account_id] });
    }
    // Atualizar linha
    stmts.push({
      sql: `UPDATE transactions
            SET account_id = ?, amount = ?, type = ?, category = ?, description = ?, date = ?, is_recurring = ?, to_account_id = ?, notes = ?, tags = ?, is_amortized = ?, total_units = ?, unit_type = ?, amortization_start = ?
            WHERE id = ?`,
      params: [
        accId,
        newAmt,
        type,
        tx.category ?? null,
        tx.description ?? null,
        tx.date ?? null,
        tx.is_recurring ? 1 : 0,
        toAccId ?? null,
        tx.notes ?? null,
        tx.tags ?? null,
        tx.is_amortized ? 1 : 0,
        tx.total_units ? Number(tx.total_units) : null,
        tx.unit_type ?? null,
        tx.amortization_start ?? null,
        tx.id,
      ],
    });
    // Aplicar impacto novo
    if (accId && newAmt !== 0) {
      if (type === 'income') {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [newAmt, accId] });
      } else if (CASHBOARD_DEBIT_TYPES.has(type)) {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [newAmt, accId] });
      }
    }
    if (toAccId && newAmt !== 0 && type !== 'income' && toAccId !== accId) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [newAmt, toAccId] });
    }
    sqliteRunTx(stmts);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-account', async (event, acc) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const id = acc.id || crypto.randomUUID();
    const userId = '00000000-0000-0000-0000-000000000000';
    const bal = Math.round((Number(acc.balance) || 0) * 100) / 100;
    if (acc.id) {
      sqliteRunTx([{
        sql: 'UPDATE accounts SET name = ?, type = ?, balance = ?, color = ? WHERE id = ?',
        params: [acc.name ?? null, acc.type || 'checking', bal, acc.color || '#10b981', id],
      }]);
    } else {
      sqliteRunTx([{
        sql: 'INSERT INTO accounts (id, user_id, name, type, balance, color) VALUES (?, ?, ?, ?, ?, ?)',
        params: [id, userId, acc.name ?? null, acc.type || 'checking', bal, acc.color || '#10b981'],
      }]);
    }
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-account', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    if (!id) return { ok: false, error: 'ID inválido' };
    const linked = sqliteQueryParams(
      'SELECT COUNT(*) AS cnt FROM transactions WHERE account_id = ? OR to_account_id = ?',
      [id, id]
    )[0];
    if (linked && Number(linked.cnt) > 0) {
      return {
        ok: false,
        error: `Não é possível apagar esta conta: existem ${linked.cnt} movimento(s) associados. Apaga ou transfere os movimentos primeiro.`,
      };
    }
    sqliteRunTx([{ sql: 'DELETE FROM accounts WHERE id = ?', params: [id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-goal', async (event, g) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const id = g.id || crypto.randomUUID();
    const userId = '00000000-0000-0000-0000-000000000000';
    const target = Math.round((Number(g.target_amount) || 0) * 100) / 100;
    const current = Math.round((Number(g.current_amount) || 0) * 100) / 100;
    if (g.id) {
      sqliteRunTx([{
        sql: 'UPDATE goals SET name = ?, target_amount = ?, current_amount = ?, deadline = ?, color = ? WHERE id = ?',
        params: [g.name ?? null, target, current, g.deadline ?? null, g.color || '#10b981', id],
      }]);
    } else {
      sqliteRunTx([{
        sql: 'INSERT INTO goals (id, user_id, name, target_amount, current_amount, deadline, color) VALUES (?, ?, ?, ?, ?, ?, ?)',
        params: [id, userId, g.name ?? null, target, current, g.deadline ?? null, g.color || '#10b981'],
      }]);
    }
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-goal', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    if (!id) return { ok: false, error: 'ID inválido' };
    sqliteRunTx([{ sql: 'DELETE FROM goals WHERE id = ?', params: [id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-rule', async (event, r) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const id = r.id || crypto.randomUUID();
    const userId = '00000000-0000-0000-0000-000000000000';
    const existingRule = r.id ? sqliteQueryParams('SELECT id FROM rules WHERE id = ?', [r.id])[0] : null;
    if (existingRule) {
      sqliteRunTx([{
        sql: `UPDATE rules SET name = ?, condition_value = ?, action_value = ? WHERE id = ?`,
        params: [r.name || 'Regra', r.keyword ?? null, r.categoryId ?? null, id],
      }]);
    } else {
      sqliteRunTx([{
        sql: `INSERT INTO rules (id, user_id, name, condition_field, condition_operator, condition_value, action_type, action_value, is_active)
              VALUES (?, ?, ?, 'description', 'contains', ?, 'category', ?, 1)`,
        params: [id, userId, r.name || 'Regra', r.keyword ?? null, r.categoryId ?? null],
      }]);
    }
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-rule', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    sqliteRunTx([{ sql: 'DELETE FROM rules WHERE id = ?', params: [id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
