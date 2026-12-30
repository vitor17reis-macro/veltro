import { normalizePT, levenshtein } from "../semanticEngine.js";

export function getDefaultCheckingAccount(accounts = []) {
  const byName = accounts.find(a => {
    const n = normalizePT(a.name || "");
    return n.includes("conta a ordem") || n.includes("ordem");
  });
  if (byName) return byName;
  const nonSA = accounts.find(a => a.type === "checking" && !normalizePT(a.name || "").includes("cartao sa"));
  if (nonSA) return nonSA;
  return accounts.find(a => a.type === "checking") || accounts[0] || null;
}

export function toISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function fuzzyMatchText(haystackNorm, needleNorm) {
  if (!needleNorm) return false;
  if (haystackNorm.includes(needleNorm)) return true;
  const needleWords = needleNorm.split(/\s+/).filter(w => w.length >= 3);
  const hayWords = haystackNorm.split(/\s+/).filter(w => w.length >= 3);
  if (!needleWords.length || !hayWords.length) return false;
  return needleWords.every(nw => {
    if (haystackNorm.includes(nw)) return true;
    const maxDist = nw.length >= 6 ? 2 : 1;
    return hayWords.some(hw => Math.abs(hw.length - nw.length) <= maxDist && levenshtein(nw, hw) <= maxDist);
  });
}

export function findSP500OrAsset(positions, ticker, normQuery = "") {
  const tUp = String(ticker || "").toUpperCase();
  const isSP500 = tUp === "SP500" || tUp === "VUAA" || /\b(sp500|s&p\s*500|s&p)\b/i.test(normQuery);
  if (tUp && !isSP500) {
    return positions.find(p => String(p.ticker || "").toUpperCase() === tUp);
  }
  const exact = tUp ? positions.find(p => String(p.ticker || "").toUpperCase() === tUp) : null;
  if (exact) return exact;
  const spRegex = /(s&p|500|sxr8|srx8|vuaa|vwce)/i;
  return positions.find(p => spRegex.test(String(p.ticker || "")) || spRegex.test(String(p.nome || "")));
}

export function filterTxsByPeriod(txs, cmd) {
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const curYm = `${curY}-${String(curM).padStart(2, "0")}`;
  const prevDate = new Date(curY, curM - 2, 1);
  const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;

  if (!cmd.period) return { list: txs, label: "Todo o histórico" };
  if (cmd.period === "day") return { list: txs.filter(t => (t.date || "").startsWith(cmd.dateISO)), label: cmd.dateISO };
  if (cmd.period === "this_month") return { list: txs.filter(t => (t.date || "").startsWith(curYm)), label: `Este mês (${curYm})` };
  if (cmd.period === "last_month") return { list: txs.filter(t => (t.date || "").startsWith(prevYm)), label: `Mês passado (${prevYm})` };
  if (cmd.period === "this_year") return { list: txs.filter(t => (t.date || "").startsWith(String(curY))), label: `Este ano (${curY})` };
  if (cmd.period === "last_year") return { list: txs.filter(t => (t.date || "").startsWith(String(curY - 1))), label: `Ano passado (${curY - 1})` };
  if (cmd.period.startsWith("last_n_months:")) {
    const n = Math.max(1, parseInt(cmd.period.split(":")[1], 10) || 1);
    const cutoff = toISODate(new Date(now.getFullYear(), now.getMonth() - n, now.getDate()));
    return { list: txs.filter(t => (t.date || "") >= cutoff), label: `Últimos ${n} meses` };
  }
  if (cmd.period.startsWith("last_n_days:")) {
    const n = Math.max(1, parseInt(cmd.period.split(":")[1], 10) || 1);
    const cutoff = toISODate(new Date(now.getTime() - n * 86400000));
    return { list: txs.filter(t => (t.date || "") >= cutoff), label: `Últimos ${n} dias` };
  }
  if (cmd.period.startsWith("ym:")) {
    const ym = cmd.period.slice(3);
    return { list: txs.filter(t => (t.date || "").startsWith(ym)), label: ym };
  }
  return { list: txs, label: "Todo o histórico" };
}

export function findMatchingTx(txs, cmd, memory) {
  // 1. Se mencionou algo que bate com o último registo criado na conversa
  if (memory?.lastCreatedTx) {
    const exists = txs.find(t => t.id === memory.lastCreatedTx.id);
    if (exists) {
      const catMatches = !cmd.category_explicit || exists.category === cmd.category_id;
      const descMatches = !cmd.description || normalizePT(exists.description || "").includes(normalizePT(cmd.description));
      if (catMatches || descMatches || cmd.norm.includes("fizemos") || cmd.norm.includes("essa") || cmd.norm.includes("ultim")) {
        return exists;
      }
    }
  }
  // 2. Procurar por categoria explícita (ex: "anula a transação de educação")
  if (cmd.category_explicit && cmd.category_id) {
    const byCat = txs.find(t => t.category === cmd.category_id && (!cmd.amount || Math.abs(Number(t.amount) - cmd.amount) < 0.05));
    if (byCat) return byCat;
  }
  // 3. Procurar por descrição / palavra-chave
  if (cmd.description) {
    const needle = normalizePT(cmd.description);
    const byDesc = txs.find(t => normalizePT(t.description || "").includes(needle));
    if (byDesc) return byDesc;
  }
  // 4. Procurar por montante exato
  if (cmd.amount) {
    const byAmt = txs.find(t => Math.abs(Number(t.amount) - cmd.amount) < 0.05);
    if (byAmt) return byAmt;
  }
  // 5. Fallback: movimento mais recente
  return txs[0] || null;
}
