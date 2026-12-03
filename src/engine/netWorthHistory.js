// Motor puro de reconstrução mensal de Património Líquido (Veltro Operacional SQLite + Portfólio)
// Cobre as 6 contas reais: Conta à Ordem (+ Cartão SA), Fundo de Maneio, Poupança Carro,
// Poupança Casa, Investimentos Tradicional (ETFs/Ações) e Investimentos Crypto.

/**
 * @typedef {Object} NetWorthMonthlyPoint
 * @property {string} label - Abreviatura do mês (ex: "Jan")
 * @property {string} ym - Ano-mês ISO (ex: "2026-01")
 * @property {number} Ordem
 * @property {number} FM
 * @property {number} Carro
 * @property {number} Casa
 * @property {number} Tradicional
 * @property {number} Crypto
 * @property {number} Total
 */

/**
 * @typedef {Object} PortfolioPosition
 * @property {string} ticker
 * @property {string} [nome]
 * @property {string} categoria - "Crypto" | "ETF" | "Ações" | "Outro"
 * @property {number} quantidade
 * @property {number} [precoMedio]
 * @property {number} [precoActual]
 * @property {Array<{ data?: string, date?: string, tipo?: string, type?: string, quantidade?: number, qty?: number }>} [transacoes]
 */

const MONTH_NAMES_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const OUTFLOW_TYPES = new Set(["expense", "savings", "saving", "investment", "transfer"]);

function lastDayISO(ym) {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${ym}-${String(lastDay).padStart(2, "0")}`;
}

function getTxDeltaForGroup(tx, groupIds) {
  const amt = Number(tx.amount) || 0;
  if (amt === 0) return 0;
  const fromIn = Boolean(tx.account_id) && groupIds.includes(tx.account_id);
  const toIn = Boolean(tx.to_account_id) && groupIds.includes(tx.to_account_id);

  // Transferência interna dentro do mesmo grupo (ex: Cartão SA -> Conta à Ordem) não altera o total do grupo
  if (fromIn && toIn) return 0;

  let delta = 0;
  if (fromIn) {
    if (tx.type === "income") delta += amt;
    else if (OUTFLOW_TYPES.has(tx.type)) delta -= amt;
  }
  if (toIn) {
    delta += amt;
  }
  return delta;
}

export function buildSqlAccountMonthlySeries({
  months,
  curYm,
  accounts = [],
  transactions = [],
  byYearMonth = {},
  realByYm = {},
  accFallback = {},
}) {
  const accList = Array.isArray(accounts) ? accounts : [];
  const txList = Array.isArray(transactions) ? transactions : [];

  const getIds = (rx, typeFilter) =>
    accList
      .filter(a => rx.test(a.name || "") || (typeFilter && typeFilter(a)))
      .map(a => a.id);

  const ordemIds = getIds(/ordem|cart[aã]o\s*sa|\bsa\b/i, a => a.type === "checking" || a.type === "cash");
  const fmIds = getIds(/maneio|emerg[eê]ncia|reserva/i);
  const carroIds = getIds(/carro|ve[ií]culo/i);
  const casaIds = getIds(/casa|im[oó]vel|habita/i);

  const getGroupBalance = (ids, fallbackVal) => {
    if (!ids.length) return Number(fallbackVal) || 0;
    const sum = accList
      .filter(a => ids.includes(a.id))
      .reduce((s, a) => s + (Number(a.current_balance ?? a.balance ?? a.initial_balance) || 0), 0);
    return sum > 0 || accList.some(a => ids.includes(a.id)) ? sum : (Number(fallbackVal) || 0);
  };

  // Acumulação direta a partir de Janeiro (forward accumulation):
  // - Se a conta tiver movimentos próprios no SQLite (account_id / to_account_id), acumula-os mês a mês desde Jan.
  // - Caso contrário (ex: metas sem to_account_id), acumula os fluxos mensais de byYearMonth[ym][bucketKey].
  // - Assim, meses anteriores ao início (Jan-Mar para FM/Carro/Casa) ficam a €0 e Jan da Ordem reflete o fluxo livre real.
  const buildSeries = (ids, currentBal, bucketKey = null) => {
    const flowByYm = {};
    let matchedTxCount = 0;

    for (const t of txList) {
      const ym = (t.date || "").slice(0, 7);
      if (!ym || ym > curYm) continue;
      const delta = getTxDeltaForGroup(t, ids);
      if (delta === 0) continue;
      matchedTxCount++;
      flowByYm[ym] = (flowByYm[ym] || 0) + delta;
    }

    if (matchedTxCount === 0 && bucketKey && byYearMonth) {
      for (const [ym, b] of Object.entries(byYearMonth)) {
        if (ym > curYm) continue;
        const amt = Number(b?.[bucketKey]) || 0;
        if (amt !== 0) flowByYm[ym] = (flowByYm[ym] || 0) + amt;
      }
    }

    const res = {};
    let running = 0;
    for (let i = 0; i < months.length; i++) {
      const ym = months[i];
      running += (flowByYm[ym] || 0);
      res[ym] = Math.round(running * 100) / 100;
    }
    // Se não houve nenhum fluxo registado mas existe realByYm (accumRealData), usa-o diretamente
    if (matchedTxCount === 0 && Object.keys(flowByYm).length === 0 && bucketKey && realByYm && bucketKey !== "livre") {
      for (const ym of months) {
        if (realByYm[ym]?.[bucketKey] != null) {
          res[ym] = Math.max(0, Math.round(Number(realByYm[ym][bucketKey]) * 100) / 100);
        }
      }
    }
    // Se ainda não houve nenhum fluxo registado mas existe saldo atual, mantém o saldo apenas no mês atual
    if (matchedTxCount === 0 && Object.keys(flowByYm).length === 0 && currentBal > 0 && months.length > 0 && res[months[months.length - 1]] === 0) {
      res[months[months.length - 1]] = Math.max(0, Math.round(currentBal * 100) / 100);
    }
    return res;
  };

  // Conta à Ordem (+ SA): retro-cálculo exato a partir do saldo atual real (revertendo transações futuras ym > curYm),
  // garantindo que o mês atual bate 100% com o banco e que meses anteriores preservam o saldo inicial real.
  const buildOrdemRetroSeries = (ids, currentBal) => {
    const flowByYm = {};
    let futureDelta = 0;

    for (const t of txList) {
      const ym = (t.date || "").slice(0, 7);
      if (!ym) continue;
      const delta = getTxDeltaForGroup(t, ids);
      if (delta === 0) continue;
      if (ym > curYm) futureDelta += delta;
      else flowByYm[ym] = (flowByYm[ym] || 0) + delta;
    }

    const res = {};
    let running = currentBal - futureDelta;
    for (let i = months.length - 1; i >= 0; i--) {
      const ym = months[i];
      res[ym] = Math.round(running * 100) / 100;
      running -= (flowByYm[ym] || 0);
    }
    return res;
  };

  return {
    Ordem: buildOrdemRetroSeries(ordemIds, getGroupBalance(ordemIds, accFallback.liq)),
    FM: buildSeries(fmIds, getGroupBalance(fmIds, accFallback.fm), "fm"),
    Carro: buildSeries(carroIds, getGroupBalance(carroIds, accFallback.car), "car"),
    Casa: buildSeries(casaIds, getGroupBalance(casaIds, accFallback.cas), "cas"),
  };
}

export function calcPositionQtyAtMonthEnd(pos, ym, year, has2026CryptoSqlBuys = false) {
  const curQty = Math.max(0, Number(pos?.quantidade) || 0);
  if (curQty === 0) return 0;

  const isCrypto = pos?.categoria === "Crypto";
  const txs = Array.isArray(pos?.transacoes) ? pos.transacoes : [];
  const cutoff = lastDayISO(ym);
  const yearStart = `${year}-01-01`;

  if (txs.length === 0) {
    // Sem histórico de transações detalhado: posições antigas Crypto entram desde Janeiro;
    // outras posições também assumem existência se não há registo de data posterior.
    return curQty;
  }

  // Soma líquida de todas as transações registadas dentro do ano atual (>= YYYY-01-01)
  let netYearTotal = 0;
  let netYearUntilCutoff = 0;
  let preYearTxsNet = 0;
  let hasPreYearTx = false;

  for (const t of txs) {
    const d = (t.data || t.date || "").slice(0, 10);
    const q = Math.abs(Number(t.quantidade ?? t.qty) || 0);
    if (!q) continue;
    const isSell = (t.tipo || t.type) === "venda" || (t.tipo || t.type) === "sell";
    const signed = isSell ? -q : q;

    if (!d || d < yearStart) {
      hasPreYearTx = true;
      preYearTxsNet += signed;
    } else {
      netYearTotal += signed;
      if (d <= cutoff) netYearUntilCutoff += signed;
    }
  }

  // Caso especial aprovado pelo utilizador:
  // Posição Crypto antiga cuja data foi introduzida em 2026 mas sem compras reais no SQLite em 2026
  // -> considera-se existente desde Janeiro.
  if (isCrypto && !hasPreYearTx && !has2026CryptoSqlBuys) {
    return curQty;
  }

  // Quantidade que já existia antes de YYYY-01-01 (conciliada com curQty)
  const inferredPreYear = Math.max(0, curQty - netYearTotal);
  const baseJanQty = hasPreYearTx ? Math.max(preYearTxsNet, inferredPreYear) : (isCrypto ? inferredPreYear : 0);

  return Math.max(0, baseJanQty + netYearUntilCutoff);
}

export function getMonthEndPrice(pos, ym, isCurrent, priceHistoryByTicker = {}) {
  const curPrice = Number(pos?.precoActual) || Number(pos?.precoMedio) || 0;
  if (isCurrent) return curPrice;

  const hist = priceHistoryByTicker?.[pos?.ticker];
  const cutoff = lastDayISO(ym);

  if (Array.isArray(hist) && hist.length > 0) {
    // Procura o último ponto com data <= cutoff
    let best = null;
    for (const pt of hist) {
      const d = (pt.date || pt.data || "").slice(0, 10);
      const p = Number(pt.price ?? pt.close ?? pt.valor);
      if (!d || !Number.isFinite(p) || p <= 0) continue;
      if (d <= cutoff) {
        if (!best || d >= best.date) best = { date: d, price: p };
      }
    }
    if (best) return best.price;
    // Se a série histórica começar logo após cutoff (ex: início de Jan), usa o 1.º ponto disponível
    const firstValid = hist.find(pt => Number(pt.price ?? pt.close) > 0);
    if (firstValid) return Number(firstValid.price ?? firstValid.close);
  }

  // Fallback seguro: último preço de transação até cutoff, ou precoMedio
  const txs = Array.isArray(pos?.transacoes) ? pos.transacoes : [];
  let txPrice = null;
  let txDate = "";
  for (const t of txs) {
    const d = (t.data || t.date || "").slice(0, 10);
    const p = Number(t.preco ?? t.price);
    if (d && d <= cutoff && p > 0 && d >= txDate) {
      txDate = d;
      txPrice = p;
    }
  }
  return txPrice || Number(pos?.precoMedio) || curPrice;
}

export function calcNetWorthMonthlyHistory({
  year = new Date().getFullYear(),
  currentMonth = new Date().getMonth() + 1,
  accounts = [],
  transactions = [],
  byYearMonth = {},
  realByYm = {},
  accFallback = {},
  portfolioPosicoes = [],
  priceHistoryByTicker = {},
} = {}) {
  const curM = Math.max(1, Math.min(12, Number(currentMonth) || 1));
  const months = Array.from({ length: curM }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const curYm = months[months.length - 1];

  const sqlSeries = buildSqlAccountMonthlySeries({
    months,
    curYm,
    accounts,
    transactions,
    byYearMonth,
    realByYm,
    accFallback,
  });

  // Verifica se houve compras de Crypto registadas no SQLite em `year`
  const has2026CryptoSqlBuys = Object.entries(byYearMonth || {}).some(
    ([ym, b]) => ym.startsWith(`${year}-`) && (Number(b?.crypto) || 0) > 0
  );

  // Acumulado de aportes em Inv. Tradicional no Veltro Operacional (SQLite), caso o Portfólio tenha datas editadas
  const tradAccIds = (accounts || [])
    .filter(a => /tradicional|etf|a[cç][oõ]es/i.test(a.name || ""))
    .map(a => a.id);
  const tradSqlAccumByYm = {};
  let tradSqlRun = 0;
  for (const ym of months) {
    let mFlow = 0;
    for (const t of (transactions || [])) {
      if ((t.date || "").slice(0, 7) !== ym) continue;
      if (tradAccIds.includes(t.to_account_id) || (t.type === "investment" && /tradicional|sp\s*500|sxr8|etf/i.test(`${t.category || ""} ${t.description || ""}`))) {
        mFlow += Number(t.amount) || 0;
      }
    }
    if (mFlow === 0 && byYearMonth?.[ym]?.sp) mFlow = Number(byYearMonth[ym].sp) || 0;
    tradSqlRun += mFlow;
    tradSqlAccumByYm[ym] = Math.round(tradSqlRun);
  }

  const posList = Array.isArray(portfolioPosicoes) ? portfolioPosicoes : [];

  return months.map((ym, idx) => {
    const mIdx = Number(ym.slice(5, 7)) - 1;
    const isCurrent = idx === months.length - 1;

    let tradRaw = 0;
    let cryptoRaw = 0;

    for (const pos of posList) {
      const qty = calcPositionQtyAtMonthEnd(pos, ym, year, has2026CryptoSqlBuys);
      if (qty <= 0) continue;
      const price = getMonthEndPrice(pos, ym, isCurrent, priceHistoryByTicker);
      const val = qty * price;
      if (!Number.isFinite(val) || val <= 0) continue;
      if (pos.categoria === "Crypto") cryptoRaw += val;
      else tradRaw += val;
    }

    const Ordem = Math.round(sqlSeries.Ordem[ym] || 0);
    const FM = Math.round(sqlSeries.FM[ym] || 0);
    const Carro = Math.round(sqlSeries.Carro[ym] || 0);
    const Casa = Math.round(sqlSeries.Casa[ym] || 0);
    const Tradicional = Math.round(tradRaw > 0 ? tradRaw : (tradSqlAccumByYm[ym] || 0));
    const Crypto = Math.round(cryptoRaw);
    const Total = Ordem + FM + Carro + Casa + Tradicional + Crypto;

    return {
      label: MONTH_NAMES_PT[mIdx] || ym,
      ym,
      Ordem,
      FM,
      Carro,
      Casa,
      Tradicional,
      Crypto,
      Total,
    };
  });
}
