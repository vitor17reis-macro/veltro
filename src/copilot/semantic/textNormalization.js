export const STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas", "para", "por", "com",
  "um", "uma", "uns", "umas", "o", "a", "os", "as", "e", "ou", "que", "eu", "tu", "ele",
  "meu", "minha", "meus", "minhas", "este", "esta", "esse", "essa", "isto", "isso",
  "ao", "aos", "pelo", "pela", "pelos", "pelas", "me", "te", "se", "nos", "vos", "lhe",
  "ser", "estar", "ter", "fazer", "dar", "ver", "ir", "vir", "poder", "querer",
]);

export function normalizePT(input = "") {
  return String(input)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[=]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stemPT(word = "") {
  let w = normalizePT(word);
  if (w.length <= 3) return w;
  w = w
    .replace(/(acoes|icoes|oes)$/, "ao")
    .replace(/(mentos|mento)$/, "ment")
    .replace(/(ando|endo|indo)$/, "")
    .replace(/(aste|este|iste|aram|eram|iram|amos|emos|imos)$/, "")
    .replace(/(ar|er|ir)$/, "")
    .replace(/s$/, "");
  return w.length >= 2 ? w : word;
}

// ── Fuzzy Matching (Levenshtein ≤ 2) para tolerância total a typos PT-PT ────
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const tmp = dp[i];
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[a.length];
}

export const TYPO_DICT = [
  "historico", "anteriores", "portfolio", "carteira", "orcamento", "orcamentos",
  "auditoria", "recorrencias", "subscricoes", "educacao", "alimentacao", "ginasio",
  "gasoleo", "transacao", "movimento", "despesa", "receita", "salario", "reforma",
  "pensao", "patrimonio", "liquidez", "rebalanceamento", "privacidade", "transferencia",
  "novembro", "outubro", "setembro", "agosto", "julho", "junho", "maio", "abril",
  "marco", "fevereiro", "janeiro", "dezembro", "poupanca", "investimento", "trabalho",
];

export function correctTyposPT(norm = "") {
  return norm.split(/\s+/).map(w => {
    if (w.length < 5 || /\d/.test(w)) return w;
    if (TYPO_DICT.includes(w)) return w;
    let best = w;
    let bestDist = 3;
    for (const target of TYPO_DICT) {
      if (Math.abs(target.length - w.length) > 2) continue;
      const d = levenshtein(w, target);
      if (d < bestDist && d <= (w.length >= 7 ? 2 : 1)) {
        bestDist = d;
        best = target;
      }
    }
    return best;
  }).join(" ");
}

export function tokenizeWords(input = "") {
  return correctTyposPT(normalizePT(input))
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 2);
}

// ── Expansão Semântica por Conceitos (Sinónimos PT-PT) ───────────────────────
export const CONCEPT_GROUPS = {
  C_DELETE: ["anul", "apag", "elimin", "remov", "cancel", "revert", "desfaz", "tira", "tirar", "estorn", "enganei"],
  C_CREATE: ["regist", "adicion", "cri", "nov", "gast", "pag", "compr", "lanc", "met", "inser", "receb", "entr", "poup", "guard", "invest"],
  C_EDIT: ["edit", "corrig", "alter", "mud", "atualiz", "troc", "modific", "ajust"],
  C_DEFINE: ["defin", "estabelec", "fix", "coloc", "poe", "por", "mete", "teto", "limit"],
  C_CLOSE: ["fech", "consolid", "preench", "import", "sincroniz", "encerr", "finaliz"],
  C_EXPLAIN: ["explic", "detalh", "funcion", "resum", "descrev", "ensin", "fases", "estrategi"],
  C_EVALUATE: ["achas", "avali", "analis", "critic", "opinia", "diagnost", "saud", "bem", "mal", "muit", "exager", "cortar", "otimiz", "melhor"],
  C_CHECK: ["consult", "verific", "confirm", "exist", "ainda", "ultim", "recent", "list", "mostr", "historico"],
  C_SIMULATE: ["simul", "projet", "calcul", "prever", "distribu", "se eu", "caso", "impact", "compensa", "vale a pena"],
  C_NAVIGATE: ["abre", "abrir", "vai para", "ir para", "leva", "muda para", "ecra", "pagina", "aba"],
  C_TRANSFER: ["transfer", "pass", "mov", "envi"],
  C_TX: ["transac", "moviment", "despes", "gast", "receit", "compr", "pagament", "custo"],
  C_BUDGET: ["orcament", "teto", "limit", "por mes", "/mes", "mensal", "por definir", "faltam"],
  C_PORTFOLIO: ["portfoli", "carteir", "ativ", "acao", "acoes", "etf", "crypt", "cripto", "btc", "eth", "sp500", "s&p", "posic"],
  C_AUDIT: ["auditori", "tracker", "fecho", "reconcili"],
  C_PLAN: ["plan", "fire", "independenci", "fases", "met", "objetiv", "alvo", "runway", "regime"],
  C_PENSION: ["pensa", "pensoes", "reform", "seguranca social", "aposent"],
  C_MORTGAGE: ["amortiz", "credit", "habitac", "emprestim", "hipotec", "casa"],
  C_TAX: ["irs", "impost", "fiscal", "mais valia", "mais-valia", "isenc", "365", "anexo", "dossier"],
  C_STRESS: ["stress", "choqu", "crash", "crise", "queda", "covid", "subprime", "winter", "bear", "bull", "cicl", "halving"],
  C_BALANCE: ["sald", "liquidez", "quanto tenho", "dinheir", "disponivel", "livre", "patrimoni", "net worth"],
  C_RECURRING: ["recorren", "subscric", "fix", "habit", "mensalidad"],
  C_ACCOUNT: ["cont", "ordem", "cartao", "banco"],
  C_GOAL: ["meta", "objetiv", "poupanc"],
  C_RULE: ["regr", "sempre que", "auto", "automatic"],
  C_SYSTEM: ["privacidad", "escond", "ocult", "tem", "clar", "escur", "pdf", "relatori", "backup", "preco", "cotac"],
};

export function buildSemanticVector(text = "") {
  const norm = normalizePT(text);
  const words = tokenizeWords(norm);
  const vec = new Map();

  const add = (key, weight) => vec.set(key, (vec.get(key) || 0) + weight);

  // 1. Palavras & Stems
  const contentWords = [];
  for (const w of words) {
    if (!STOPWORDS.has(w)) {
      contentWords.push(w);
      add(`w:${w}`, 1.2);
      add(`s:${stemPT(w)}`, 1.0);
    }
  }

  // 2. Bigramas (captura "por definir", "gastar muito", "auditoria mensal", "meu plano")
  for (let i = 0; i < words.length - 1; i++) {
    add(`b:${words[i]}_${words[i + 1]}`, 1.8);
  }

  // 3. Character 3-grams para resistência a typos (ex: "portfolo", "ginasio", "orcmento")
  for (const w of contentWords) {
    if (w.length >= 4) {
      for (let i = 0; i <= w.length - 3; i++) {
        add(`g:${w.slice(i, i + 3)}`, 0.25);
      }
    }
  }

  // 4. Conceitos Semânticos (alto peso para paráfrases PT-PT)
  for (const [concept, triggers] of Object.entries(CONCEPT_GROUPS)) {
    for (const t of triggers) {
      if (norm.includes(t)) {
        add(`c:${concept}`, 2.4);
        break;
      }
    }
  }

  return vec;
}

export function cosineSimilarity(vecA, vecB) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of vecA.entries()) {
    normA += v * v;
    const vb = vecB.get(k);
    if (vb) dot += v * vb;
  }
  for (const v of vecB.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
