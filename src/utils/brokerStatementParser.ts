// Parser puro multi-corretora EU/PT (DEGIRO, Trading 212, Interactive Brokers)
// Zero dependências externas. Normaliza transações para o formato compatível com portfolioStore.ts.

export type BrokerId = "degiro" | "trading212" | "ibkr";
export type NormalizedTxType = "compra" | "venda" | "dividendo";

export interface BrokerNormalizedTransaction {
  id: string;
  dedupeKey: string;
  corretora: BrokerId;
  tipo: NormalizedTxType;
  data: string; // YYYY-MM-DD
  ticker: string;
  isin: string;
  nome: string;
  quantidade: number;
  preco: number;
  comissao: number;
  custos: number; // alias compatível com portfolioStore.RawTransaction
  moeda: string; // EUR, USD, GBP (GBX normalizado para GBP com preço ÷ 100)
  moedaOriginal?: string;
  valorBruto: number;
  valorBrutoEur: number;
  retencaoFonte: number;
  retencaoFonteEur: number;
  paisOrigem: string; // ISO-2 inferido do ISIN ou explicitado (ex: US, IE, GB, DE)
  taxaCambio?: number;
  notas: string;
  nota: string; // alias compatível com portfolioStore.RawTransaction
}

export interface BrokerParseResult {
  broker: BrokerId | "unknown";
  transacoes: BrokerNormalizedTransaction[];
  duplicadasIgnoradas: number;
  linhasIgnoradas: number;
  avisos: string[];
}

export interface BrokerParseOptions {
  broker?: BrokerId;
  existingTransactions?: ReadonlyArray<Partial<BrokerNormalizedTransaction>>;
  fxRatesToEur?: Record<string, number>;
}

const DEFAULT_FX_TO_EUR: Readonly<Record<string, number>> = {
  EUR: 1,
  USD: 0.92,
  GBP: 1.17,
  CHF: 1.05,
  CAD: 0.67,
  SEK: 0.088,
  DKK: 0.134,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round6(n: number): number {
  return Math.round((n + Number.EPSILON) * 1e6) / 1e6;
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function detectDelimiter(headerLine: string): string {
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === ";") semis++;
    }
  }
  return semis > commas ? ";" : ",";
}

function parseCsvRows(rawCsv: string): string[][] {
  const clean = stripBom(String(rawCsv || "")).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = clean.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const delimiter = detectDelimiter(lines[0]);
  const rows: string[][] = [];

  for (const line of lines) {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    rows.push(cells);
  }
  return rows;
}

export function parseLocalizedNumber(raw: string | number | null | undefined): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? "").trim().replace(/\s+/g, "").replace(/[€$£]/g, "");
  if (!s || s === "-" || s === "—") return 0;

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  let normalized = s;
  if (hasComma && hasDot) {
    // O último separador indica o decimal (ex: 1.234,56 vs 1,234.56)
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      normalized = s.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = s.split(",");
    if (parts.length === 2 && parts[1].length <= 6) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = s.replace(/,/g, "");
    }
  }

  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

export function normalizeBrokerDate(raw: string | null | undefined): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";

  // ISO: YYYY-MM-DD (com ou sem hora / vírgula)
  const isoMatch = /^(\d{4})[-/](\d{2})[-/](\d{2})/.exec(s);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  // EU/PT: DD-MM-YYYY ou DD/MM/YYYY
  const euMatch = /^(\d{2})[-/](\d{2})[-/](\d{4})/.exec(s);
  if (euMatch) return `${euMatch[3]}-${euMatch[2]}-${euMatch[1]}`;

  return "";
}

function inferCountryFromIsin(isin: string): string {
  const clean = String(isin || "").trim().toUpperCase();
  if (/^[A-Z]{2}[A-Z0-9]{10}$/.test(clean)) return clean.slice(0, 2);
  return "";
}

function normalizeHeader(h: string): string {
  return String(h || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function normalizeCurrencyAndScale(
  rawCurrency: string | undefined,
  rawPrice: number,
): { moeda: string; moedaOriginal: string; preco: number; scaleDivisor: number } {
  const orig = String(rawCurrency || "EUR").trim();
  const upper = orig.toUpperCase();
  // GBX / GBp (pence esterlina) -> converter para GBP (÷ 100)
  if (upper === "GBX" || orig === "GBp") {
    return {
      moeda: "GBP",
      moedaOriginal: "GBX",
      preco: round6(rawPrice / 100),
      scaleDivisor: 100,
    };
  }
  return {
    moeda: upper || "EUR",
    moedaOriginal: upper || "EUR",
    preco: round6(rawPrice),
    scaleDivisor: 1,
  };
}

function toEur(amount: number, currency: string, fxMap: Record<string, number>, explicitFx?: number): number {
  const cur = currency.toUpperCase();
  if (cur === "EUR") return round2(amount);
  if (explicitFx && Number.isFinite(explicitFx) && explicitFx > 0) {
    return round2(amount / explicitFx);
  }
  const rate = fxMap[cur] ?? DEFAULT_FX_TO_EUR[cur] ?? 1;
  return round2(amount * rate);
}

export function buildBrokerDedupeKey(tx: {
  corretora?: string;
  data?: string;
  tipo?: string;
  ticker?: string;
  isin?: string;
  quantidade?: number;
  preco?: number;
  valorBruto?: number;
}): string {
  const broker = String(tx.corretora || "").toLowerCase();
  const data = String(tx.data || "").slice(0, 10);
  const tipo = String(tx.tipo || "").toLowerCase();
  const asset = String(tx.isin || tx.ticker || "").trim().toUpperCase();
  const qty = Number(tx.quantidade || 0).toFixed(6);
  const ref = tipo === "dividendo"
    ? Number(tx.valorBruto || tx.preco || 0).toFixed(2)
    : Number(tx.preco || 0).toFixed(4);
  return `${broker}|${data}|${tipo}|${asset}|${qty}|${ref}`;
}

export function dedupeBrokerTransactions(
  incoming: ReadonlyArray<BrokerNormalizedTransaction>,
  existing: ReadonlyArray<Partial<BrokerNormalizedTransaction>> = [],
): { unique: BrokerNormalizedTransaction[]; duplicadasIgnoradas: number } {
  const seen = new Set<string>();
  for (const ex of existing) {
    const key = ex.dedupeKey || buildBrokerDedupeKey(ex);
    if (key) seen.add(key);
  }
  const unique: BrokerNormalizedTransaction[] = [];
  let duplicadasIgnoradas = 0;

  for (const tx of incoming) {
    const key = tx.dedupeKey || buildBrokerDedupeKey(tx);
    if (seen.has(key)) {
      duplicadasIgnoradas++;
      continue;
    }
    seen.add(key);
    unique.push(tx);
  }
  return { unique, duplicadasIgnoradas };
}

export function detectBrokerFromHeaders(headers: string[]): BrokerId | "unknown" {
  const norm = headers.map(normalizeHeader);
  const joined = norm.join("|");

  // Trading 212
  if (norm.includes("action") && norm.includes("time") && (norm.includes("isin") || norm.includes("ticker"))) {
    return "trading212";
  }

  // Interactive Brokers (Activity Statement ou Flex Query)
  if (
    (norm.includes("statement") && norm.includes("header")) ||
    (norm.includes("symbol") && (norm.includes("t. price") || norm.includes("comm/fee") || norm.includes("proceeds"))) ||
    (norm.includes("clientaccountid") && norm.includes("symbol"))
  ) {
    return "ibkr";
  }

  // DEGIRO (PT, EN, ES, NL)
  if (
    (norm.includes("produto") || norm.includes("product")) &&
    norm.includes("isin") &&
    (joined.includes("bolsa") || joined.includes("exchange") || joined.includes("taxa de cambio") || joined.includes("custos") || joined.includes("transaction"))
  ) {
    return "degiro";
  }

  return "unknown";
}

function findCol(headers: string[], candidates: string[]): number {
  const norm = headers.map(normalizeHeader);
  for (const cand of candidates) {
    const idx = norm.indexOf(cand);
    if (idx !== -1) return idx;
  }
  for (const cand of candidates) {
    const idx = norm.findIndex((h) => h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseDegiro(rows: string[][], fxMap: Record<string, number>): { txs: BrokerNormalizedTransaction[]; ignored: number } {
  const headers = rows[0];
  const idxDate = findCol(headers, ["data", "date"]);
  const idxProduct = findCol(headers, ["produto", "product"]);
  const idxIsin = findCol(headers, ["isin"]);
  const idxQty = findCol(headers, ["quantidade", "quantity"]);
  const idxPrice = findCol(headers, ["preco", "price"]);
  const idxCurrency = findCol(headers, ["moeda", "currency"]);
  const idxTotalEur = findCol(headers, ["total eur", "total", "valor local", "value"]);
  const idxFee = findCol(headers, ["custos de transacao", "transaction and/or third party fees", "comissao", "fees", "custos"]);
  const idxFx = findCol(headers, ["taxa de cambio", "exchange rate"]);
  const idxOrderId = findCol(headers, ["id da ordem", "order id"]);
  const idxDesc = findCol(headers, ["descricao", "description"]);

  const txs: BrokerNormalizedTransaction[] = [];
  const pendingDivTaxes: Array<{
    rowIdx: number;
    data: string;
    isin: string;
    ticker: string;
    nome: string;
    moeda: string;
    moedaOriginal: string;
    taxAmt: number;
    taxAmtEur: number;
    paisOrigem: string;
    rawFx: number;
    notas: string;
  }> = [];
  let ignored = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const data = normalizeBrokerDate(r[idxDate]);
    if (!data) {
      ignored++;
      continue;
    }

    const nome = (r[idxProduct] || "").trim();
    const isin = (r[idxIsin] || "").trim().toUpperCase();
    const desc = idxDesc >= 0 ? (r[idxDesc] || "").trim() : "";
    const descLower = desc.toLowerCase();

    const rawQty = idxQty >= 0 ? parseLocalizedNumber(r[idxQty]) : 0;
    const rawPrice = idxPrice >= 0 ? parseLocalizedNumber(r[idxPrice]) : 0;
    const rawCurrency = idxCurrency >= 0 ? r[idxCurrency] : (idxPrice >= 0 && headers[idxPrice + 1] === "" ? r[idxPrice + 1] : "EUR");
    const rawFee = idxFee >= 0 ? Math.abs(parseLocalizedNumber(r[idxFee])) : 0;
    const rawFx = idxFx >= 0 ? parseLocalizedNumber(r[idxFx]) : 0;
    const rawTotal = idxTotalEur >= 0 ? parseLocalizedNumber(r[idxTotalEur]) : 0;

    let tipo: NormalizedTxType | null = null;
    let quantidade = Math.abs(rawQty);
    const ticker = (isin || nome.split(/\s+/)[0] || "ATIVO").toUpperCase();
    const paisOrigem = inferCountryFromIsin(isin) || "XX";
    const orderId = idxOrderId >= 0 ? (r[idxOrderId] || "").trim() : "";
    const { moeda, moedaOriginal, preco } = normalizeCurrencyAndScale(rawCurrency, Math.abs(rawPrice));

    if (descLower.includes("dividendo") || descLower.includes("dividend")) {
      const isDivTax = descLower.includes("imposto") || descLower.includes("tax");
      if (isDivTax) {
        const taxAmt = round2(Math.abs(rawTotal || rawPrice));
        const taxAmtEur = toEur(taxAmt, moeda, fxMap, rawFx > 0 ? rawFx : undefined);
        const notas = [desc || "DEGIRO imposto dividendo", orderId ? `Ref: ${orderId}` : ""].filter(Boolean).join(" · ");
        if (taxAmt > 0) {
          pendingDivTaxes.push({
            rowIdx: i,
            data,
            isin,
            ticker,
            nome: nome || ticker,
            moeda,
            moedaOriginal,
            taxAmt,
            taxAmtEur,
            paisOrigem,
            rawFx,
            notas,
          });
        } else {
          ignored++;
        }
        continue;
      }
      tipo = "dividendo";
      quantidade = 0;
    } else if (rawQty > 0) {
      tipo = "compra";
    } else if (rawQty < 0) {
      tipo = "venda";
    } else {
      ignored++;
      continue;
    }

    const valorBruto = tipo === "dividendo"
      ? round2(Math.abs(rawTotal || rawPrice))
      : round2(quantidade * preco);
    const valorBrutoEur = toEur(valorBruto, moeda, fxMap, rawFx > 0 ? rawFx : undefined);
    const notas = [desc || `DEGIRO ${tipo}`, orderId ? `Ref: ${orderId}` : ""].filter(Boolean).join(" · ");

    const dedupeKey = buildBrokerDedupeKey({
      corretora: "degiro",
      data,
      tipo,
      ticker,
      isin,
      quantidade,
      preco,
      valorBruto,
    });

    txs.push({
      id: `degiro_${data}_${i}_${ticker}`,
      dedupeKey,
      corretora: "degiro",
      tipo,
      data,
      ticker,
      isin,
      nome: nome || ticker,
      quantidade: round6(quantidade),
      preco,
      comissao: round2(rawFee),
      custos: round2(rawFee),
      moeda,
      moedaOriginal,
      valorBruto,
      valorBrutoEur,
      retencaoFonte: 0,
      retencaoFonteEur: 0,
      paisOrigem,
      taxaCambio: rawFx > 0 ? rawFx : undefined,
      notas,
      nota: notas,
    });
  }

  const daysBetweenIso = (a: string, b: string): number => {
    const ta = Date.parse(`${a}T00:00:00Z`);
    const tb = Date.parse(`${b}T00:00:00Z`);
    if (!Number.isFinite(ta) || !Number.isFinite(tb)) return Number.POSITIVE_INFINITY;
    return Math.round(Math.abs(ta - tb) / 86400000);
  };

  for (const tax of pendingDivTaxes) {
    const candidates = txs
      .filter(
        (t) =>
          t.tipo === "dividendo" &&
          t.valorBruto > 0 &&
          ((tax.isin && t.isin === tax.isin) || t.ticker === tax.ticker),
      )
      .map((t) => ({ tx: t, dist: daysBetweenIso(t.data, tax.data) }))
      .filter((c) => c.dist <= 3)
      .sort((a, b) => {
        if (a.dist !== b.dist) return a.dist - b.dist;
        const aUnmatched = a.tx.retencaoFonte === 0 ? 0 : 1;
        const bUnmatched = b.tx.retencaoFonte === 0 ? 0 : 1;
        return aUnmatched - bUnmatched;
      });
    const match = candidates[0]?.tx;
    if (match) {
      match.retencaoFonte = round2(match.retencaoFonte + tax.taxAmt);
      match.retencaoFonteEur = round2(match.retencaoFonteEur + tax.taxAmtEur);
    } else {
      txs.push({
        id: `degiro_tax_${tax.data}_${tax.rowIdx}_${tax.ticker}`,
        dedupeKey: buildBrokerDedupeKey({
          corretora: "degiro",
          data: tax.data,
          tipo: "dividendo",
          ticker: tax.ticker,
          isin: tax.isin,
          quantidade: 0,
          preco: 0,
          valorBruto: 0,
        }) + `|tax:${tax.taxAmt.toFixed(2)}`,
        corretora: "degiro",
        tipo: "dividendo",
        data: tax.data,
        ticker: tax.ticker,
        isin: tax.isin,
        nome: tax.nome,
        quantidade: 0,
        preco: 0,
        comissao: 0,
        custos: 0,
        moeda: tax.moeda,
        moedaOriginal: tax.moedaOriginal,
        valorBruto: 0,
        valorBrutoEur: 0,
        retencaoFonte: tax.taxAmt,
        retencaoFonteEur: tax.taxAmtEur,
        paisOrigem: tax.paisOrigem,
        taxaCambio: tax.rawFx > 0 ? tax.rawFx : undefined,
        notas: tax.notas,
        nota: tax.notas,
      });
    }
  }
  return { txs, ignored };
}

function parseTrading212(rows: string[][], fxMap: Record<string, number>): { txs: BrokerNormalizedTransaction[]; ignored: number } {
  const headers = rows[0];
  const idxAction = findCol(headers, ["action"]);
  const idxTime = findCol(headers, ["time"]);
  const idxIsin = findCol(headers, ["isin"]);
  const idxTicker = findCol(headers, ["ticker"]);
  const idxName = findCol(headers, ["name"]);
  const idxShares = findCol(headers, ["no. of shares", "shares"]);
  const idxPrice = findCol(headers, ["price / share", "price"]);
  const idxPriceCur = findCol(headers, ["currency (price / share)"]);
  const idxFx = findCol(headers, ["exchange rate"]);
  const idxTotal = findCol(headers, ["total (eur)", "total"]);
  const idxWithholding = findCol(headers, ["withholding tax"]);
  const idxWithholdingCur = findCol(headers, ["currency (withholding tax)"]);
  const idxFee = findCol(headers, ["currency conversion fee", "stamp duty reserve tax", "french transaction tax"]);
  const idxNotes = findCol(headers, ["notes"]);
  const idxId = findCol(headers, ["id"]);

  const txs: BrokerNormalizedTransaction[] = [];
  let ignored = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const action = (r[idxAction] || "").trim().toLowerCase();
    const data = normalizeBrokerDate(r[idxTime]);
    if (!data || !action) {
      ignored++;
      continue;
    }

    let tipo: NormalizedTxType | null = null;
    if (action.includes("buy")) tipo = "compra";
    else if (action.includes("sell")) tipo = "venda";
    else if (action.includes("dividend")) tipo = "dividendo";
    else {
      ignored++;
      continue;
    }

    const isin = idxIsin >= 0 ? (r[idxIsin] || "").trim().toUpperCase() : "";
    const ticker = (idxTicker >= 0 ? r[idxTicker] : "").trim().toUpperCase() || isin;
    const nome = (idxName >= 0 ? r[idxName] : "").trim() || ticker;
    const rawQty = idxShares >= 0 ? Math.abs(parseLocalizedNumber(r[idxShares])) : 0;
    const rawPrice = idxPrice >= 0 ? Math.abs(parseLocalizedNumber(r[idxPrice])) : 0;
    const rawCur = idxPriceCur >= 0 ? r[idxPriceCur] : "EUR";
    const rawFx = idxFx >= 0 ? parseLocalizedNumber(r[idxFx]) : 0;
    const rawTotal = idxTotal >= 0 ? Math.abs(parseLocalizedNumber(r[idxTotal])) : 0;
    const rawWithholding = idxWithholding >= 0 ? Math.abs(parseLocalizedNumber(r[idxWithholding])) : 0;
    const whCur = idxWithholdingCur >= 0 && r[idxWithholdingCur] ? r[idxWithholdingCur] : rawCur;
    const rawFee = idxFee >= 0 ? Math.abs(parseLocalizedNumber(r[idxFee])) : 0;

    const { moeda, moedaOriginal, preco } = normalizeCurrencyAndScale(rawCur, rawPrice);
    const quantidade = tipo === "dividendo" ? round6(rawQty) : round6(rawQty);

    const whNorm = normalizeCurrencyAndScale(whCur, rawWithholding);
    const retencaoFonte = round2(whNorm.preco);
    const sameWhCurrency = whNorm.moedaOriginal === moedaOriginal;
    const retencaoFonteEur = toEur(
      whNorm.preco,
      whNorm.moeda,
      fxMap,
      sameWhCurrency && rawFx > 0 ? rawFx : undefined,
    );

    // Em Trading 212, Total (EUR) nos dividendos já vem líquido de withholding tax -> bruto = líquido + retido
    const valorBruto = tipo === "dividendo"
      ? round2(rawQty > 0 && preco > 0 ? rawQty * preco : rawTotal + retencaoFonte)
      : round2(quantidade * preco);
    const valorBrutoEur = tipo === "dividendo" && rawTotal > 0
      ? round2(rawTotal + retencaoFonteEur)
      : toEur(valorBruto, moeda, fxMap, rawFx > 0 ? rawFx : undefined);

    const paisOrigem = inferCountryFromIsin(isin) || "XX";
    const extId = idxId >= 0 ? (r[idxId] || "").trim() : "";
    const rawNote = idxNotes >= 0 ? (r[idxNotes] || "").trim() : "";
    const notas = [rawNote || `Trading 212 ${action}`, extId ? `ID: ${extId}` : ""].filter(Boolean).join(" · ");

    const dedupeKey = buildBrokerDedupeKey({
      corretora: "trading212",
      data,
      tipo,
      ticker,
      isin,
      quantidade,
      preco,
      valorBruto,
    });

    txs.push({
      id: extId || `t212_${data}_${i}_${ticker}`,
      dedupeKey,
      corretora: "trading212",
      tipo,
      data,
      ticker,
      isin,
      nome,
      quantidade,
      preco,
      comissao: round2(rawFee),
      custos: round2(rawFee),
      moeda,
      moedaOriginal,
      valorBruto,
      valorBrutoEur,
      retencaoFonte,
      retencaoFonteEur,
      paisOrigem,
      taxaCambio: rawFx > 0 ? rawFx : undefined,
      notas,
      nota: notas,
    });
  }
  return { txs, ignored };
}

function parseIbkr(rows: string[][], fxMap: Record<string, number>): { txs: BrokerNormalizedTransaction[]; ignored: number } {
  const txs: BrokerNormalizedTransaction[] = [];
  let ignored = 0;

  // Suporta tanto Activity Statement multi-secção (Trades / Dividends / Withholding Tax)
  // como CSV tabular simples de Trades/Flex Query.
  const firstNorm = rows[0].map(normalizeHeader);
  const isMultiSection = firstNorm[0] === "statement" || firstNorm[1] === "header";

  if (!isMultiSection) {
    const headers = rows[0];
    const idxDate = findCol(headers, ["date/time", "trade date", "date", "data"]);
    const idxSym = findCol(headers, ["symbol", "ticker"]);
    const idxIsin = findCol(headers, ["isin"]);
    const idxCur = findCol(headers, ["currency", "moeda"]);
    const idxQty = findCol(headers, ["quantity", "quantidade"]);
    const idxPrice = findCol(headers, ["t. price", "tradeprice", "price", "preco"]);
    const idxFee = findCol(headers, ["comm/fee", "ibcommission", "commission", "fee"]);
    const idxType = findCol(headers, ["type", "tipo", "code"]);
    const idxTax = findCol(headers, ["withholding tax", "tax", "retencao"]);
    const idxDesc = findCol(headers, ["description", "descricao"]);

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const data = normalizeBrokerDate(r[idxDate]);
      const ticker = (idxSym >= 0 ? r[idxSym] : "").trim().toUpperCase();
      if (!data || !ticker) {
        ignored++;
        continue;
      }

      const isin = idxIsin >= 0 ? (r[idxIsin] || "").trim().toUpperCase() : "";
      const rawType = idxType >= 0 ? (r[idxType] || "").trim().toLowerCase() : "";
      const rawQty = idxQty >= 0 ? parseLocalizedNumber(r[idxQty]) : 0;
      const rawPrice = idxPrice >= 0 ? parseLocalizedNumber(r[idxPrice]) : 0;
      const rawFee = idxFee >= 0 ? Math.abs(parseLocalizedNumber(r[idxFee])) : 0;
      const rawTax = idxTax >= 0 ? Math.abs(parseLocalizedNumber(r[idxTax])) : 0;
      const rawCur = idxCur >= 0 ? r[idxCur] : "USD";
      const desc = idxDesc >= 0 ? (r[idxDesc] || "").trim() : "";

      let tipo: NormalizedTxType | null = null;
      if (rawType.includes("div") || desc.toLowerCase().includes("dividend")) tipo = "dividendo";
      else if (rawQty > 0) tipo = "compra";
      else if (rawQty < 0) tipo = "venda";
      else {
        ignored++;
        continue;
      }

      const { moeda, moedaOriginal, preco } = normalizeCurrencyAndScale(rawCur, Math.abs(rawPrice));
      const quantidade = round6(Math.abs(rawQty));
      const valorBruto = tipo === "dividendo" ? round2(Math.abs(rawPrice)) : round2(quantidade * preco);
      const valorBrutoEur = toEur(valorBruto, moeda, fxMap);
      const retencaoFonteEur = toEur(rawTax, moeda, fxMap);
      const paisOrigem = inferCountryFromIsin(isin) || (moeda === "GBP" ? "GB" : moeda === "USD" ? "US" : "XX");
      const notas = desc || `IBKR ${tipo} ${ticker}`;

      const dedupeKey = buildBrokerDedupeKey({
        corretora: "ibkr",
        data,
        tipo,
        ticker,
        isin,
        quantidade,
        preco,
        valorBruto,
      });

      txs.push({
        id: `ibkr_${data}_${i}_${ticker}`,
        dedupeKey,
        corretora: "ibkr",
        tipo,
        data,
        ticker,
        isin,
        nome: ticker,
        quantidade,
        preco,
        comissao: round2(rawFee),
        custos: round2(rawFee),
        moeda,
        moedaOriginal,
        valorBruto,
        valorBrutoEur,
        retencaoFonte: round2(rawTax),
        retencaoFonteEur,
        paisOrigem,
        notas,
        nota: notas,
      });
    }
    return { txs, ignored };
  }

  // Activity Statement multi-secção IBKR
  let tradesHeaders: string[] = [];
  let divHeaders: string[] = [];
  let whHeaders: string[] = [];
  const whByKey = new Map<string, number>();
  const pendingDivs: BrokerNormalizedTransaction[] = [];

  for (const r of rows) {
    const section = normalizeHeader(r[0] || "");
    const kind = normalizeHeader(r[1] || "");

    if (section === "trades" && kind === "header") {
      tradesHeaders = r;
      continue;
    }
    if (section === "dividends" && kind === "header") {
      divHeaders = r;
      continue;
    }
    if (section === "withholding tax" && kind === "header") {
      whHeaders = r;
      continue;
    }

    if (section === "trades" && kind === "data" && tradesHeaders.length > 0) {
      const idxCur = findCol(tradesHeaders, ["currency"]);
      const idxSym = findCol(tradesHeaders, ["symbol"]);
      const idxDate = findCol(tradesHeaders, ["date/time", "date"]);
      const idxQty = findCol(tradesHeaders, ["quantity"]);
      const idxPrice = findCol(tradesHeaders, ["t. price", "price"]);
      const idxFee = findCol(tradesHeaders, ["comm/fee"]);

      const data = normalizeBrokerDate(r[idxDate]);
      const ticker = (r[idxSym] || "").trim().toUpperCase();
      const rawQty = parseLocalizedNumber(r[idxQty]);
      if (!data || !ticker || rawQty === 0) {
        ignored++;
        continue;
      }

      const tipo: NormalizedTxType = rawQty > 0 ? "compra" : "venda";
      const { moeda, moedaOriginal, preco } = normalizeCurrencyAndScale(r[idxCur], Math.abs(parseLocalizedNumber(r[idxPrice])));
      const quantidade = round6(Math.abs(rawQty));
      const comissao = round2(Math.abs(parseLocalizedNumber(r[idxFee])));
      const valorBruto = round2(quantidade * preco);
      const valorBrutoEur = toEur(valorBruto, moeda, fxMap);
      const notas = `IBKR ${tipo} ${ticker}`;
      const dedupeKey = buildBrokerDedupeKey({ corretora: "ibkr", data, tipo, ticker, quantidade, preco, valorBruto });

      txs.push({
        id: `ibkr_tr_${data}_${txs.length}_${ticker}`,
        dedupeKey,
        corretora: "ibkr",
        tipo,
        data,
        ticker,
        isin: "",
        nome: ticker,
        quantidade,
        preco,
        comissao,
        custos: comissao,
        moeda,
        moedaOriginal,
        valorBruto,
        valorBrutoEur,
        retencaoFonte: 0,
        retencaoFonteEur: 0,
        paisOrigem: moeda === "GBP" ? "GB" : moeda === "USD" ? "US" : "XX",
        notas,
        nota: notas,
      });
    } else if (section === "dividends" && kind === "data" && divHeaders.length > 0) {
      const idxCur = findCol(divHeaders, ["currency"]);
      const idxDate = findCol(divHeaders, ["date"]);
      const idxDesc = findCol(divHeaders, ["description"]);
      const idxAmt = findCol(divHeaders, ["amount"]);
      const data = normalizeBrokerDate(r[idxDate]);
      const desc = (r[idxDesc] || "").trim();
      const amt = parseLocalizedNumber(r[idxAmt]);
      if (!data || amt <= 0) {
        ignored++;
        continue;
      }

      const symMatch = /^([A-Z0-9._-]+)\s*\(([A-Z]{2}[A-Z0-9]{10})\)/.exec(desc);
      const ticker = symMatch ? symMatch[1] : (desc.split(/\s+/)[0] || "DIV").toUpperCase();
      const isin = symMatch ? symMatch[2] : "";
      const { moeda, moedaOriginal } = normalizeCurrencyAndScale(r[idxCur], 1);
      const valorBruto = round2(amt);
      const valorBrutoEur = toEur(valorBruto, moeda, fxMap);
      const paisOrigem = inferCountryFromIsin(isin) || (moeda === "USD" ? "US" : "XX");

      pendingDivs.push({
        id: `ibkr_div_${data}_${pendingDivs.length}_${ticker}`,
        dedupeKey: buildBrokerDedupeKey({ corretora: "ibkr", data, tipo: "dividendo", ticker, isin, quantidade: 0, preco: valorBruto, valorBruto }),
        corretora: "ibkr",
        tipo: "dividendo",
        data,
        ticker,
        isin,
        nome: ticker,
        quantidade: 0,
        preco: valorBruto,
        comissao: 0,
        custos: 0,
        moeda,
        moedaOriginal,
        valorBruto,
        valorBrutoEur,
        retencaoFonte: 0,
        retencaoFonteEur: 0,
        paisOrigem,
        notas: desc,
        nota: desc,
      });
    } else if (section === "withholding tax" && kind === "data") {
      const idxWhDate = whHeaders.length > 0 ? findCol(whHeaders, ["date"]) : 3;
      const idxWhDesc = whHeaders.length > 0 ? findCol(whHeaders, ["description"]) : 4;
      const idxWhAmt = whHeaders.length > 0 ? findCol(whHeaders, ["amount"]) : 5;
      const data = normalizeBrokerDate(r[idxWhDate >= 0 ? idxWhDate : 3]);
      const desc = (r[idxWhDesc >= 0 ? idxWhDesc : 4] || "").trim();
      const rawAmt = parseLocalizedNumber(r[idxWhAmt >= 0 ? idxWhAmt : 5]);
      // Em IBKR, retenções na fonte são negativas (-4.50) e estornos/reembolsos são positivos (+1.50).
      const taxDelta = -rawAmt;
      const symMatch = /^([A-Z0-9._-]+)\s*\(([A-Z]{2}[A-Z0-9]{10})\)/.exec(desc);
      const ticker = symMatch ? symMatch[1] : (desc.split(/\s+/)[0] || "").toUpperCase();
      if (data && ticker && taxDelta !== 0) {
        const k = `${data}|${ticker}`;
        whByKey.set(k, round2((whByKey.get(k) || 0) + taxDelta));
      }
    }
  }

  for (const d of pendingDivs) {
    const wh = Math.max(0, round2(whByKey.get(`${d.data}|${d.ticker}`) || 0));
    if (wh > 0) {
      d.retencaoFonte = wh;
      d.retencaoFonteEur = toEur(wh, d.moeda, fxMap);
    }
    txs.push(d);
  }

  return { txs, ignored };
}

export function parseBrokerStatement(
  csvText: string,
  options: BrokerParseOptions = {},
): BrokerParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      broker: options.broker || "unknown",
      transacoes: [],
      duplicadasIgnoradas: 0,
      linhasIgnoradas: rows.length,
      avisos: ["Ficheiro CSV vazio ou sem linhas de transações."],
    };
  }

  const broker = options.broker || detectBrokerFromHeaders(rows[0]);
  const fxMap: Record<string, number> = { ...DEFAULT_FX_TO_EUR, ...(options.fxRatesToEur || {}) };
  const avisos: string[] = [];

  if (broker === "unknown") {
    return {
      broker: "unknown",
      transacoes: [],
      duplicadasIgnoradas: 0,
      linhasIgnoradas: rows.length - 1,
      avisos: ["Formato de corretora não reconhecido (suportado: DEGIRO, Trading 212, Interactive Brokers)."],
    };
  }

  const parsed =
    broker === "degiro"
      ? parseDegiro(rows, fxMap)
      : broker === "trading212"
        ? parseTrading212(rows, fxMap)
        : parseIbkr(rows, fxMap);

  const { unique, duplicadasIgnoradas } = dedupeBrokerTransactions(
    parsed.txs,
    options.existingTransactions || [],
  );

  return {
    broker,
    transacoes: unique,
    duplicadasIgnoradas,
    linhasIgnoradas: parsed.ignored,
    avisos,
  };
}
