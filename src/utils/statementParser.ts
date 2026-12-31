// Parser puro de extratos bancários CSV (formatos PT/EU) e OFX com deteção de duplicados

export type ParsedStatementTxType = "despesa" | "receita";
export type ParsedStatementSource = "csv" | "ofx";

export interface ParsedStatementTransaction {
  date: string;
  description: string;
  amount: number;
  type: ParsedStatementTxType;
  fitid?: string;
  source: ParsedStatementSource;
  account_id?: string | number;
}

export interface DedupeTransactionInput {
  date?: string;
  description?: string;
  amount?: number | string;
  fitid?: string;
  account_id?: string | number;
  type?: string;
  source?: string;
}

export interface DedupeOptions {
  accountId?: string | number | null;
}

export interface DedupeResult<T extends DedupeTransactionInput> {
  unique: T[];
  duplicates: T[];
}

function stripBom(text: unknown): string {
  return String(text || "").replace(/^\uFEFF/, "");
}

export function parsePtAmount(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  let s = String(raw ?? "").trim();
  if (!s) return NaN;
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/[€$£\s\u00A0]/g, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  if (hasComma && hasDot) {
    // Determinar qual é o separador decimal pelo último símbolo
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (hasComma) {
    s = s.replace(",", ".");
  }
  const num = Number(s);
  if (!Number.isFinite(num)) return NaN;
  return negative ? -Math.abs(num) : num;
}

export function normalizeDateISO(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  // YYYY-MM-DD ou YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) {
    const [, y, mo, d] = m;
    const yi = Number(y), mi = Number(mo), di = Number(d);
    if (mi >= 1 && mi <= 12 && di >= 1 && di <= 31) {
      return `${yi}-${String(mi).padStart(2, "0")}-${String(di).padStart(2, "0")}`;
    }
    return null;
  }
  // DD/MM/YYYY ou DD-MM-YYYY (formato PT)
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.exec(s);
  if (m) {
    const [, d, mo, y] = m;
    const yi = Number(y), mi = Number(mo), di = Number(d);
    if (mi >= 1 && mi <= 12 && di >= 1 && di <= 31) {
      return `${yi}-${String(mi).padStart(2, "0")}-${String(di).padStart(2, "0")}`;
    }
    return null;
  }
  // OFX YYYYMMDD...
  m = /^(\d{4})(\d{2})(\d{2})/.exec(s);
  if (m) {
    const [, y, mo, d] = m;
    const yi = Number(y), mi = Number(mo), di = Number(d);
    if (mi >= 1 && mi <= 12 && di >= 1 && di <= 31) {
      return `${yi}-${String(mi).padStart(2, "0")}-${String(di).padStart(2, "0")}`;
    }
  }
  return null;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeHeaderToken(h: unknown): string {
  return String(h || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function detectCsvDelimiter(line: string): string {
  const semiCount = (line.match(/;/g) || []).length;
  const tabCount = (line.match(/\t/g) || []).length;
  const commaCount = (line.match(/,/g) || []).length;
  if (tabCount > semiCount && tabCount > commaCount) return "\t";
  return semiCount >= commaCount ? ";" : ",";
}

export function parseCsvStatement(content: string): ParsedStatementTransaction[] {
  const clean = stripBom(content);
  const lines = clean.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const DATE_PATTERNS = ["data", "date", "valorizacao"];
  const DESC_PATTERNS = ["descritivo", "descricao", "desc", "historico", "operacao", "memo", "estabelecimento", "beneficiario", "entidade", "nome", "movimento"];
  const AMT_PATTERNS = ["valor", "montante", "amount", "importancia", "eur"];
  const DEBIT_PATTERNS = ["debito", "saida"];
  const CREDIT_PATTERNS = ["credito", "entrada"];

  // Procura a linha real de cabeçalho nas primeiras 25 linhas (salta preâmbulos de bancos PT: CGD, Millennium, ActivoBank, Santander)
  let headerRowIdx = 0;
  let delimiter = detectCsvDelimiter(lines[0]);
  let headers: string[] = [];
  const scanLimit = Math.min(lines.length, 25);

  for (let r = 0; r < scanLimit; r++) {
    const delim = detectCsvDelimiter(lines[r]);
    const cols = splitCsvLine(lines[r], delim).map(normalizeHeaderToken);
    if (cols.length < 2) continue;
    const hasDate = cols.some(h => DATE_PATTERNS.some(p => h.includes(p)));
    const hasAmtOrDC = cols.some(h =>
      AMT_PATTERNS.some(p => h.includes(p))
      || DEBIT_PATTERNS.some(p => h.includes(p))
      || CREDIT_PATTERNS.some(p => h.includes(p))
    );
    if (hasDate && hasAmtOrDC) {
      headerRowIdx = r;
      delimiter = delim;
      headers = cols;
      break;
    }
  }
  if (!headers.length) {
    headers = splitCsvLine(lines[0], delimiter).map(normalizeHeaderToken);
  }

  const findIdx = (patterns: ReadonlyArray<string>, excludeSet: Set<number> | null = null): number =>
    headers.findIndex((h, idx) => (!excludeSet || !excludeSet.has(idx)) && patterns.some(p => h.includes(p)));

  const dateIdx = findIdx(["data mov", "data lanc", "data", "date", "valorizacao"]);
  // Exclui todas as colunas de data ao procurar a coluna de descrição (evita colisão "Data mov." -> "movimento")
  const dateCols = new Set<number>();
  headers.forEach((h, idx) => {
    if (idx === dateIdx || DATE_PATTERNS.some(p => h.includes(p))) dateCols.add(idx);
  });

  const debitIdx = findIdx(DEBIT_PATTERNS, dateCols);
  const creditIdx = findIdx(CREDIT_PATTERNS, dateCols);
  const amountExclude = new Set<number>(dateCols);
  if (debitIdx >= 0) amountExclude.add(debitIdx);
  if (creditIdx >= 0) amountExclude.add(creditIdx);
  const amtIdx = findIdx(AMT_PATTERNS, amountExclude);

  const descExclude = new Set<number>(amountExclude);
  if (amtIdx >= 0) descExclude.add(amtIdx);
  const descIdx = findIdx(DESC_PATTERNS, descExclude);

  const transactions: ParsedStatementTransaction[] = [];
  for (let i = headerRowIdx + 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const date = normalizeDateISO(cols[dateIdx >= 0 ? dateIdx : 0]);
    if (!date) continue;

    let amount = NaN;
    if (amtIdx >= 0 && cols[amtIdx] !== undefined && cols[amtIdx] !== "") {
      amount = parsePtAmount(cols[amtIdx]);
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const deb = debitIdx >= 0 ? parsePtAmount(cols[debitIdx]) : NaN;
      const cred = creditIdx >= 0 ? parsePtAmount(cols[creditIdx]) : NaN;
      if (Number.isFinite(cred) && cred !== 0) amount = Math.abs(cred);
      else if (Number.isFinite(deb) && deb !== 0) amount = -Math.abs(deb);
    }
    if (!Number.isFinite(amount)) continue;

    const description = (descIdx >= 0 && cols[descIdx]) ? cols[descIdx].trim() : "Movimento CSV";
    transactions.push({
      date,
      description,
      amount: Math.round(amount * 100) / 100,
      type: amount < 0 ? "despesa" : "receita",
      source: "csv",
    });
  }
  return transactions;
}

export function parseOfxStatement(content: string): ParsedStatementTransaction[] {
  const clean = stripBom(content);
  const blocks = clean.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || [];
  const transactions: ParsedStatementTransaction[] = [];

  for (const blk of blocks) {
    const getTag = (tag: string): string => {
      const m = new RegExp(`<${tag}>([^<\\r\\n]+)`, "i").exec(blk);
      return m ? m[1].trim() : "";
    };
    const date = normalizeDateISO(getTag("DTPOSTED"));
    const amount = parsePtAmount(getTag("TRNAMT"));
    if (!date || !Number.isFinite(amount)) continue;
    const name = getTag("NAME");
    const memo = getTag("MEMO");
    const fitid = getTag("FITID");
    const description = [name, memo].filter(Boolean).join(" — ") || "Movimento OFX";
    transactions.push({
      date,
      description,
      amount: Math.round(amount * 100) / 100,
      type: amount < 0 ? "despesa" : "receita",
      fitid: fitid || undefined,
      source: "ofx",
    });
  }
  return transactions;
}

export function dedupeTransactions<T extends DedupeTransactionInput>(
  incoming: ReadonlyArray<T> = [],
  existing: ReadonlyArray<DedupeTransactionInput> = [],
  opts: DedupeOptions = {},
): DedupeResult<T> {
  const targetAccountId = opts && opts.accountId ? String(opts.accountId) : null;
  const makeCompositeKey = (tx: DedupeTransactionInput): string => {
    const descNorm = String(tx.description || "").trim().toLowerCase().replace(/\s+/g, " ");
    const amtNorm = Number(tx.amount || 0).toFixed(2);
    return `${String(tx.date || "").slice(0, 10)}|${amtNorm}|${descNorm}`;
  };

  const scopedExisting = (existing || []).filter((tx) => {
    if (!targetAccountId || !tx?.account_id) return true;
    return String(tx.account_id) === targetAccountId;
  });

  const existingFitids = new Set<string>();
  const existingCounts = new Map<string, number>();
  for (const tx of scopedExisting) {
    if (tx?.fitid) {
      existingFitids.add(String(tx.fitid));
    }
    const k = makeCompositeKey(tx);
    existingCounts.set(k, (existingCounts.get(k) || 0) + 1);
  }

  const seenIncomingFitids = new Set<string>();
  const unique: T[] = [];
  const duplicates: T[] = [];

  for (const tx of incoming || []) {
    if (tx?.fitid) {
      const fid = String(tx.fitid);
      if (existingFitids.has(fid) || seenIncomingFitids.has(fid)) {
        duplicates.push(tx);
      } else {
        seenIncomingFitids.add(fid);
        unique.push(tx);
      }
      continue;
    }

    // Multiset por contador de ocorrências existentes: permite 2 compras legítimas idênticas
    // no mesmo dia dentro do mesmo CSV (ex: 2 cafés de €1,20) sem auto-descartar a 2.ª.
    const k = makeCompositeKey(tx);
    const remaining = existingCounts.get(k) || 0;
    if (remaining > 0) {
      existingCounts.set(k, remaining - 1);
      duplicates.push(tx);
    } else {
      unique.push(tx);
    }
  }
  return { unique, duplicates };
}
