// Parser puro de extratos bancários CSV (formatos PT/EU) e OFX com deteção de duplicados

function stripBom(text) {
  return String(text || "").replace(/^\uFEFF/, "");
}

export function parsePtAmount(raw) {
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

export function normalizeDateISO(raw) {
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

function splitCsvLine(line, delimiter) {
  const out = [];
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

export function parseCsvStatement(content) {
  const clean = stripBom(content);
  const lines = clean.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const semiCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const delimiter = semiCount >= commaCount ? ";" : ",";

  const headers = splitCsvLine(headerLine, delimiter).map(h =>
    h.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  );

  const findIdx = (patterns) => headers.findIndex(h => patterns.some(p => h.includes(p)));
  const dateIdx = findIdx(["data", "date", "movimento", "valorizacao"]);
  const descIdx = findIdx(["desc", "movimento", "memo", "estabelecimento", "nome", "entidade"]);
  const amtIdx = findIdx(["valor", "montante", "amount", "importancia", "eur"]);
  const debitIdx = findIdx(["debito", "saida"]);
  const creditIdx = findIdx(["credito", "entrada"]);

  const transactions = [];
  for (let i = 1; i < lines.length; i++) {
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

export function parseOfxStatement(content) {
  const clean = stripBom(content);
  const blocks = clean.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || [];
  const transactions = [];

  for (const blk of blocks) {
    const getTag = (tag) => {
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

export function dedupeTransactions(incoming = [], existing = []) {
  const makeKey = (tx) => {
    if (tx.fitid) return `fitid:${tx.fitid}`;
    const descNorm = String(tx.description || "").trim().toLowerCase().replace(/\s+/g, " ");
    const amtNorm = Number(tx.amount || 0).toFixed(2);
    return `${tx.date}|${amtNorm}|${descNorm}`;
  };

  const seen = new Set((existing || []).map(makeKey));
  const unique = [];
  const duplicates = [];

  for (const tx of incoming || []) {
    const k = makeKey(tx);
    if (seen.has(k)) {
      duplicates.push(tx);
    } else {
      seen.add(k);
      unique.push(tx);
    }
  }
  return { unique, duplicates };
}
