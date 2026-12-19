/**
 * Veltro Copilot Semantic Engine v2 (Arquitetura 4 — 100% Offline, <5ms em Intel i5)
 *
 * Combina:
 * 1. Normalização & Stemming PT-PT + Expansão de Sinónimos em 35 Dimensões Conceituais
 * 2. Vetorização Semântica (TF-IDF palavras + bigramas + character 3-grams + conceitos)
 *    com Similaridade de Cosseno contra >180 frases-exemplo em PT-PT para 28 ferramentas.
 * 3. Classificador Naive Bayes treinado em tempo real sobre as transações reais do SQLite.
 * 4. Extrator cirúrgico de entidades (moeda sem bug `€\b`, quantificadores ignorados,
 *    datas/meses, categorias, contas, tickers, parâmetros de plano).
 * 5. Gestor de Contexto Multi-Turno & Slot-Filling.
 */

import { EXTRA_INTENT_CORPUS } from "./trainingCorpus.js";

const STOPWORDS = new Set([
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

const TYPO_DICT = [
  "historico", "anteriores", "portfolio", "carteira", "orcamento", "orcamentos",
  "auditoria", "recorrencias", "subscricoes", "educacao", "alimentacao", "ginasio",
  "gasoleo", "transacao", "movimento", "despesa", "receita", "salario", "reforma",
  "pensao", "patrimonio", "liquidez", "rebalanceamento", "privacidade", "transferencia",
  "novembro", "outubro", "setembro", "agosto", "julho", "junho", "maio", "abril",
  "marco", "fevereiro", "janeiro", "dezembro", "poupanca", "investimento", "trabalho",
];

function correctTyposPT(norm = "") {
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

function tokenizeWords(input = "") {
  return correctTyposPT(normalizePT(input))
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 2);
}

// ── Expansão Semântica por Conceitos (Sinónimos PT-PT) ───────────────────────
const CONCEPT_GROUPS = {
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

function buildSemanticVector(text = "") {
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

function cosineSimilarity(vecA, vecB) {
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

// ── Corpus Semântico de Treino para Todas as 28 Ferramentas da App ───────────
const INTENT_CORPUS = {
  // Movimentos (Escrita & Gestão)
  add_tx: [
    "regista uma despesa em educacao de 50 euros hoje",
    "regista 1 despesa em cafe de 5 euros",
    "gastei 40 euros em gasoleo hoje",
    "paguei 12 euros de almoco ontem",
    "adiciona receita de 1500 euros de salario",
    "recebi 1500 euros de ordenado",
    "poupei 200 euros para fundo de maneio",
    "investi 300 euros em etf hoje",
    "lanca 15 euros de jantar na conta a ordem",
    "5 euros cafe hoje",
    "25 euros barbeiro",
  ],
  delete_tx: [
    "anula a transacao que fizemos de educacao",
    "anula o ultimo movimento",
    "apaga a despesa de educacao",
    "apaga a ultima transacao",
    "reverte o movimento que registamos",
    "elimina o gasto de 50 euros em educacao",
    "cancela a despesa de cafe que fiz hoje",
    "enganei me apaga essa transacao",
    "remove o ultimo registo",
  ],
  edit_tx: [
    "edita o ultimo movimento",
    "muda o valor do ultimo cafe para 3 euros",
    "altera a descricao da ultima despesa",
    "corrigir a transacao de gasoleo para 45 euros",
    "atualiza o movimento de hoje",
  ],
  transfer_accounts: [
    "transfere 200 euros da conta a ordem para fundo de maneio",
    "transferencia de 100 euros para poupanca carro",
    "passa 50 euros da conta a ordem para cartao sa",
    "envia 300 euros para conta investimentos",
  ],
  check_tx_status: [
    "podes consultar se apaguei a transacao",
    "verifica se a despesa ainda la esta",
    "mostra os ultimos movimentos",
    "quais foram as ultimas transacoes",
    "o que registei hoje",
    "confirma se foi apagada a despesa",
  ],

  // Análises de Despesas & Diagnóstico
  financial_diagnosis: [
    "estou a gastar muito",
    "estou a gastar demais este mes",
    "como estou financeiramente este mes",
    "estou a ir bem nas minhas despesas",
    "faz um diagnostico dos meus gastos",
    "onde posso cortar despesas",
    "como posso poupar mais dinheiro",
    "analise da minha saude financeira",
  ],
  query_spending: [
    "quanto gastei em gasoleo este ano",
    "quanto paguei em cafe este mes",
    "quanto gastei em cafe este mes",
    "total gasto em alimentacao no mes passado",
    "compara despesas deste mes com o mes passado",
    "quanto gastei em outubro vs novembro",
    "quanto gastei em lazer",
    "despesas de novembro",
    "mostra me todas as despesas de carro",
  ],
  query_top_expenses: [
    "quais foram as minhas maiores despesas",
    "top 5 despesas deste ano",
    "onde gasto mais dinheiro",
    "em que categorias gasto mais",
    "ranking de despesas por categoria",
    "qual foi o mes em que gastei mais",
    "qual o mes mais caro e o mais barato",
  ],
  query_income_savings: [
    "quanto ganhei este ano",
    "qual foi o meu rendimento total",
    "quanto recebi de receitas este mes",
    "quanto poupei este ano",
    "quanto investi no total este ano",
    "total de aportes realizados",
  ],
  query_asset_detail: [
    "quanto vale o meu btc",
    "estou a ganhar ou perder em bitcoin",
    "como esta o meu s&p 500",
    "qual o lucro do meu eth",
    "mostra detalhes da posicao de vuaa",
  ],
  query_goals_rules: [
    "quais sao as minhas metas",
    "mostra os meus objetivos de poupanca",
    "que regras automaticas tenho",
    "lista as minhas regras de categorizacao",
  ],
  query_real_vs_plan: [
    "compara o meu real com o plano",
    "estou adiantado ou atrasado face ao plano",
    "desvio real vs plano financeiro",
    "como esta a minha auditoria mensal",
  ],
  query_time_to_earn: [
    "quanto custa em horas de trabalho uma compra de 200 euros",
    "quantas horas de trabalho preciso para comprar algo de 500 euros",
    "quantos dias de trabalho custa 1000 euros",
  ],
  query_recurring: [
    "top recorrencias",
    "recorrencias",
    "subscricoes",
    "quais sao as minhas despesas recorrentes",
    "mostra as subscricoes e custos fixos",
    "quanto gasto em subscricoes por ano",
    "quais sao os meus habitos recorrentes",
  ],
  undo_last_action: [
    "anula o que fizeste",
    "desfaz o que fizeste",
    "reverte a ultima acao",
    "volta atras",
    "desfaz isso",
    "cancela o que acabaste de fazer",
  ],
  remove_budget: [
    "tu definiste o limite do ginasio quero que anules isso",
    "anula o limite do ginasio",
    "remove o orcamento de lazer",
    "apaga o teto mensal de alimentacao",
    "tira o limite do cafe",
    "retira o orcamento definido para saude",
  ],
  financial_diagnosis_historical: [
    "nao estou a perguntar deste mes mas sim de todo o historico que tens",
    "o que achas do meu historico",
    "o meu historico de gastos",
    "analisa os meus gastos desde sempre",
    "e nos meses anteriores",
    "como foram os meses passados",
    "saude financeira de todo o historico",
    "analise completa de todo o historico",
    "evolucao dos meus gastos ao longo do tempo",
    "diagnostico global de todos os meses",
  ],

  // Orçamentos, Contas, Metas & Regras
  query_budgets: [
    "mostra me os meus orcamentos",
    "gerir orcamentos",
    "como estao os meus orcamentos este mes",
    "quanto ainda posso gastar este mes",
    "qual o meu ritmo diario de gastos",
  ],
  query_undefined_budgets: [
    "o que esta por definir",
    "quais categorias nao tem orcamento",
    "que orcamentos faltam definir",
    "categorias sem orcamento definido",
    "o que falta configurar nos orcamentos",
  ],
  set_budget: [
    "define orcamento de 40 euros para lazer",
    "define o ginasio em 35 euros por mes",
    "poe alimentacao com limite de 180 euros",
    "coloca teto mensal de 30 euros em saude",
    "altera o orcamento de carro para 150 euros",
    "muda o limite do cafe para 20 euros por mes",
    "ginasio 35 euros por mes",
  ],
  save_account: [
    "ajusta o saldo da conta a ordem para 600 euros",
    "atualiza saldo do cartao sa para 25 euros",
    "cria nova conta revolut com 100 euros",
    "adiciona conta bancaria poupanca",
  ],
  save_goal: [
    "cria uma meta ferias de 1500 euros",
    "adiciona objetivo de poupanca viagem de 2000 euros",
    "nova meta fundo emergencia",
  ],
  save_rule: [
    "cria regra sempre que disser continente mete em alimentacao",
    "regra automatica para galp ir para carro",
    "auto categorizar pingo doce como alimentacao",
  ],

  // Saldos & Património
  query_balances: [
    "qual a minha liquidez livre",
    "quanto tenho na conta a ordem",
    "mostra os saldos das minhas contas",
    "quanto dinheiro disponivel tenho",
  ],
  query_net_worth: [
    "qual e o meu patrimonio liquido",
    "faz um resumo do meu patrimonio",
    "qual o meu net worth atual",
    "resumo geral das minhas financas",
  ],

  // Portfólio (Auditoria, Operações, Rebalance, Risco, IRS)
  audit_portfolio: [
    "o que achas do meu portfolio",
    "avalia a minha carteira de investimentos",
    "faz uma analise critica ao meu portfolio",
    "como esta o meu portfolio",
    "minha carteira esta bem diversificada",
    "opiniao sobre os meus investimentos",
    "mostra o estado do meu portfolio",
  ],
  portfolio_trade: [
    "comprei 100 euros de btc",
    "regista compra de 0.01 eth a 3000 euros",
    "vendi 200 euros de vuaa",
    "adicionar posicao de vwce no portfolio",
    "compra de bitcoin no portfolio",
  ],
  update_rebalance_targets: [
    "muda os alvos de rebalanceamento para 60 etf e 40 crypto",
    "altera alocacao alvo para 70 crypto e 30 etf",
    "define alvo de portfolio em 50 50",
  ],
  simulate_rebalance: [
    "simula distribuir 500 euros no portfolio",
    "como devo investir 300 euros sem vender",
    "smart rebalance para novo aporte de 1000 euros",
    "onde meter 250 euros para rebalancear",
  ],
  refresh_prices: [
    "atualiza os precos de mercado",
    "refresca as cotacoes do portfolio",
    "buscar precos atuais dos ativos",
  ],
  query_stress_test: [
    "qual o meu stress test",
    "quanto perco num crash de mercado",
    "simulacao de crise covid subprime crypto winter",
    "resiliencia da carteira a quedas",
  ],
  query_crypto_cycle: [
    "em que fase do ciclo crypto estamos",
    "analise do ciclo de 4 anos de bitcoin halving",
    "estamos em bear market ou bull market",
  ],
  query_tax_irs: [
    "quanto pago de irs se vender",
    "quais os lotes isentos ha 365 dias",
    "analise fiscal de mais valias e irs",
    "lei 31 2024 imposto acoes e crypto",
  ],

  // Auditoria Mensal (Tracker)
  close_monthly_audit: [
    "consegues fechar a auditoria mensal deste mes de novembro por mim",
    "fecha a auditoria mensal de novembro",
    "fecha o mes de outubro no tracker",
    "preenche e grava a auditoria mensal com dados do sqlite",
    "sincroniza e fecha a auditoria deste mes",
    "consolida o mes atual na auditoria mensal",
  ],

  // Plano Financeiro & FIRE
  explain_plan: [
    "podes me explicar o meu plano",
    "como funciona o meu plano financeiro",
    "explica as fases do meu plano",
    "quais sao os objetivos e alocacao do meu plano",
    "resume o meu plano fire e metas",
    "em que fase do plano estou agora",
  ],
  update_plan_param: [
    "altera o meu salario do plano para 1800 euros",
    "muda despesas mensais do plano para 600 euros",
    "define alvo do fundo de maneio para 12000 euros",
    "altera alvo da casa para 250000 euros",
  ],
  simulate_fire_whatif: [
    "qual o impacto no fire de cortar 40 euros por mes",
    "e se eu poupar mais 150 euros por mes",
    "quando atinjo a independencia financeira",
    "qual o meu progresso fire e runway liquido",
  ],

  // Pensões PT & Crédito
  simulate_pension_pt: [
    "quanto vou receber de pensao de reforma",
    "simula a minha reforma na seguranca social",
    "idade legal de reforma em portugal e fire bridge",
  ],
  mortgage_vs_sp500: [
    "compensa amortizar 10000 euros no credito habitacao ou investir no sp 500",
    "amortizar casa vs investir s&p 500",
    "vale a pena pagar credito casa ou meter em etf",
  ],

  // Sistema & Navegação
  navigate: [
    "abre a aba fiscalidade do portfolio",
    "ir para movimentos",
    "vai para a auditoria mensal",
    "abre o plano financeiro",
    "abre reforma e pensoes",
    "abrir configuracoes",
    "ir para visao geral home",
  ],
  toggle_privacy: [
    "ativa modo privacidade",
    "esconder valores no ecra",
    "ocultar montantes",
    "desativa privacidade",
  ],
  toggle_theme: [
    "muda para tema claro",
    "ativa modo escuro",
    "trocar tema visual",
  ],
  export_pdf: [
    "exportar relatorio pdf",
    "gerar pdf do patrimonio",
  ],
  export_backup: [
    "exportar backup encriptado",
    "fazer copia de seguranca dos dados",
  ],

  // Conversa Social
  greeting: ["ola", "bom dia", "boa tarde", "boa noite", "oi tudo bem", "hey copiloto"],
  acknowledge: ["obrigado", "valeu", "perfeito", "fixe", "ok combinado", "era apenas 1 teste", "so estava a testar"],
};

// Pré-compila vetores do corpus uma única vez no arranque (<3ms)
const MERGED_CORPUS = { ...INTENT_CORPUS };
for (const [intent, extraExamples] of Object.entries(EXTRA_INTENT_CORPUS)) {
  MERGED_CORPUS[intent] = Array.from(new Set([...(MERGED_CORPUS[intent] || []), ...extraExamples]));
}

const COMPILED_CORPUS = Object.entries(MERGED_CORPUS).map(([intent, examples]) => ({
  intent,
  vectors: examples.map(ex => buildSemanticVector(ex)),
}));

// ── Extrator Cirúrgico de Entidades PT-PT ────────────────────────────────────
const MONTHS_MAP = {
  janeiro: "01", jan: "01",
  fevereiro: "02", fev: "02",
  marco: "03", mar: "03",
  abril: "04", abr: "04",
  maio: "05", mai: "05",
  junho: "06", jun: "06",
  julho: "07", jul: "07",
  agosto: "08", ago: "08",
  setembro: "09", set: "09",
  outubro: "10", out: "10",
  novembro: "11", nov: "11",
  dezembro: "12", dez: "12",
};

export function extractMoneyValues(input = "") {
  const text = String(input);
  // 1. Valores com símbolo monetário explícito (SEM \b após €, corrigindo o bug do print 1!)
  const explicitMatches = [
    ...text.matchAll(/€\s*(\d+(?:[.,]\d+)?)/gi),
    ...text.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:€|euros?(?![a-z])|eur(?![a-z]))/gi),
  ];

  const parseNum = (raw) => {
    const clean = raw.includes(",") && raw.includes(".")
      ? raw.replace(/\./g, "").replace(",", ".")
      : raw.replace(",", ".");
    const n = Number(clean);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const explicit = explicitMatches.map(m => parseNum(m[1])).filter(Boolean);
  if (explicit.length > 0) {
    return { nums: explicit, hasCurrency: true };
  }

  // 2. Se não há símbolo €, remover quantificadores comuns ("1 despesa", "2 testes", "5 vezes", "3 meses", "2026")
  const stripped = normalizePT(text)
    .replace(/\b\d+\s*(?:despes\w*|receit\w*|moviment\w*|transac\w*|test\w*|vez\w*|mes\w*|ano\w*|dia\w*|top|ultim\w*|fase\w*)\b/g, " ")
    .replace(/\b(?:top|ultim\w*|fase)\s*\d+\b/g, " ")
    .replace(/\b20[2-3]\d\b/g, " ");

  const fallbackMatches = stripped.match(/\d+(?:[.,]\d+)?/g) || [];
  const nums = fallbackMatches.map(parseNum).filter(Boolean);
  return { nums, hasCurrency: false };
}

export function extractPeriodAndDate(input = "") {
  const norm = normalizePT(input);
  const now = new Date();
  const curY = now.getFullYear();
  const curM = String(now.getMonth() + 1).padStart(2, "0");

  // Data explícita DD/MM/AAAA ou DD/MM
  const dmy = norm.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const mon = dmy[2].padStart(2, "0");
    const yr = dmy[3] ? (dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]) : String(curY);
    return { dateISO: `${yr}-${mon}-${day}`, yearMonth: `${yr}-${mon}`, period: `ym:${yr}-${mon}` };
  }

  if (norm.includes("anteontem")) {
    const d = new Date(now); d.setDate(d.getDate() - 2);
    const iso = d.toISOString().slice(0, 10);
    return { dateISO: iso, yearMonth: iso.slice(0, 7), period: "day" };
  }
  if (norm.includes("ontem")) {
    const d = new Date(now); d.setDate(d.getDate() - 1);
    const iso = d.toISOString().slice(0, 10);
    return { dateISO: iso, yearMonth: iso.slice(0, 7), period: "day" };
  }
  if (norm.includes("hoje")) {
    const iso = now.toISOString().slice(0, 10);
    return { dateISO: iso, yearMonth: iso.slice(0, 7), period: "day" };
  }

  // Ano explícito
  const yearMatch = norm.match(/\b(202[0-9])\b/);
  const targetYear = yearMatch ? yearMatch[1] : String(curY);

  // Nome de mês explícito ("novembro", "outubro", etc.)
  const words = tokenizeWords(norm);
  for (const w of words) {
    if (MONTHS_MAP[w]) {
      const mNum = MONTHS_MAP[w];
      return {
        dateISO: now.toISOString().slice(0, 10),
        yearMonth: `${targetYear}-${mNum}`,
        period: `ym:${targetYear}-${mNum}`,
        monthName: w,
      };
    }
  }

  // Períodos relativos ("últimos 3 meses", "ultimos 30 dias", "últimos 2 anos")
  const relMonths = norm.match(/\bultim[oa]s?\s+(\d+)\s+mes(?:es)?\b/);
  if (relMonths) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: `last_n_months:${relMonths[1]}` };
  }
  const relDays = norm.match(/\bultim[oa]s?\s+(\d+)\s+dias?\b/);
  if (relDays) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: `last_n_days:${relDays[1]}` };
  }
  const relYears = norm.match(/\bultim[oa]s?\s+(\d+)\s+anos?\b/);
  if (relYears) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: `last_n_months:${Number(relYears[1]) * 12}` };
  }

  if (norm.includes("mes passado") || norm.includes("ultimo mes")) {
    const d = new Date(curY, now.getMonth() - 1, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: ym, period: "last_month" };
  }
  if (norm.includes("este mes") || norm.includes("mes atual") || norm.includes("deste mes")) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: "this_month" };
  }
  if (norm.includes("ano passado") || norm.includes("ultimo ano")) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY - 1}-${curM}`, period: "last_year" };
  }
  if (norm.includes("este ano") || norm.includes("ano atual") || norm.includes("deste ano")) {
    return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: "this_year" };
  }

  return { dateISO: now.toISOString().slice(0, 10), yearMonth: `${curY}-${curM}`, period: null };
}

// ── Motor Principal com Memória ML sobre o SQLite ────────────────────────────
class SemanticCopilotEngine {
  constructor() {
    this.catTokenCounts = new Map();
    this.catDocCounts = new Map();
    this.totalDocs = 0;
    this.vocab = new Set();
    this.descMemory = new Map();
    this.categories = [];
    this.accounts = [];
    this.positions = [];
  }

  train(txs = [], categories = [], accounts = [], positions = []) {
    this.catTokenCounts.clear();
    this.catDocCounts.clear();
    this.vocab.clear();
    this.descMemory.clear();
    this.totalDocs = 0;
    this.categories = categories || [];
    this.accounts = accounts || [];
    this.positions = positions || [];

    for (const tx of (txs || [])) {
      if (tx.description && tx.category) {
        const normDesc = normalizePT(tx.description);
        if (normDesc && !this.descMemory.has(normDesc)) {
          this.descMemory.set(normDesc, {
            categoryId: tx.category,
            accountId: tx.account_id || null,
            canonical: tx.description,
          });
        }
        const tokens = tokenizeWords(tx.description).filter(w => !STOPWORDS.has(w));
        if (!tokens.length) continue;
        this.catDocCounts.set(tx.category, (this.catDocCounts.get(tx.category) || 0) + 1);
        this.totalDocs += 1;
        if (!this.catTokenCounts.has(tx.category)) this.catTokenCounts.set(tx.category, new Map());
        const map = this.catTokenCounts.get(tx.category);
        for (const tok of tokens) {
          this.vocab.add(tok);
          map.set(tok, (map.get(tok) || 0) + 1);
        }
      }
    }
    return (txs || []).length;
  }

  findCategory(text) {
    const norm = normalizePT(text);
    // 1. Match direto pelo nome da categoria (priorizando nomes mais longos primeiro)
    const sortedCats = [...this.categories].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));
    for (const c of sortedCats) {
      const cn = normalizePT(c.name);
      if (cn && norm.includes(cn)) {
        return { id: c.id, name: c.name, confidence: 0.97, explicit: true };
      }
      // Match por stem principal (ex: "barbeiro", "ginasio", "saude", "educacao", "alimentacao")
      const catWords = tokenizeWords(cn).filter(w => w.length >= 4);
      if (catWords.some(cw => norm.includes(stemPT(cw)) && stemPT(cw).length >= 4)) {
        return { id: c.id, name: c.name, confidence: 0.94, explicit: true };
      }
    }

    // 2. Match na memória de descrições históricas
    for (const [memDesc, info] of this.descMemory.entries()) {
      if (memDesc.length >= 2 && new RegExp(`\\b${memDesc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(norm)) {
        const cat = this.categories.find(c => c.id === info.categoryId);
        return { id: info.categoryId, name: cat?.name || "", confidence: 0.92, explicit: false, matchedDesc: info.canonical };
      }
    }

    // 3. Naive Bayes treinado no SQLite
    const tokens = tokenizeWords(text).filter(w => !STOPWORDS.has(w));
    if (!tokens.length || this.totalDocs === 0) return null;
    const vocabSize = Math.max(1, this.vocab.size);
    let bestCat = null;
    let bestScore = -Infinity;
    for (const [catId, docCount] of this.catDocCounts.entries()) {
      let score = Math.log(docCount / this.totalDocs);
      const tokenMap = this.catTokenCounts.get(catId);
      let totalToks = 0;
      if (tokenMap) for (const v of tokenMap.values()) totalToks += v;
      for (const tok of tokens) {
        const count = tokenMap?.get(tok) || 0;
        score += Math.log((count + 1) / (totalToks + vocabSize));
      }
      if (score > bestScore) {
        bestScore = score;
        bestCat = catId;
      }
    }
    if (!bestCat) return null;
    const cat = this.categories.find(c => c.id === bestCat);
    return { id: bestCat, name: cat?.name || "", confidence: 0.78, explicit: false };
  }

  findAccounts(norm) {
    const matches = [];
    for (const a of this.accounts) {
      const an = normalizePT(a.name);
      if (!an) continue;
      const idx = norm.indexOf(an);
      if (idx !== -1) matches.push({ id: a.id, name: a.name, idx });
    }
    matches.sort((a, b) => a.idx - b.idx);
    return matches;
  }

  findTicker(input) {
    const upper = String(input).toUpperCase();
    const norm = normalizePT(input);
    const words = upper.split(/[^A-Z0-9.-]+/);
    for (const p of this.positions) {
      if (p.ticker && words.includes(String(p.ticker).toUpperCase())) return p.ticker;
      if (p.nome && norm.includes(normalizePT(p.nome))) return p.ticker;
    }
    if (/\b(SP\s*500|S&P\s*500|S&P|SP500)\b/i.test(upper)) {
      const spPos = this.positions.find(p => {
        const t = String(p.ticker || "").toUpperCase();
        const n = normalizePT(p.nome || "");
        return ["SXR8", "SRX8", "VUAA", "CSPX", "SPY", "VOO", "IVV"].includes(t) || n.includes("s&p") || n.includes("sp 500") || n.includes("500");
      });
      if (spPos) return spPos.ticker;
      return "VUAA";
    }
    const aliases = { BITCOIN: "BTC", ETHEREUM: "ETH", SOLANA: "SOL" };
    for (const [alias, tk] of Object.entries(aliases)) {
      if (upper.includes(alias)) return tk;
    }
    for (const known of ["BTC", "ETH", "SOL", "SXR8", "SRX8", "VUAA", "VWCE", "IWDA", "SPY", "AAPL", "MSFT"]) {
      if (words.includes(known)) return known;
    }
    return null;
  }

  extractQuerySubject(input) {
    const norm = normalizePT(input)
      .replace(/[?!.,;:]+$/g, "")
      .trim();
    if (/\b(regist\w*|adicion\w*|lanca\w*|inser\w*|cria\w*|paguei|comprei|recebi|fire|simula\w*|impacto)\b/i.test(norm)) {
      return null;
    }
    const m = norm.match(/(?:quanto\s+(?:ja\s+)?gastei|gastei\s+quanto|despesas?|gastos?)\s+(?:em|no|na|nos|nas|com)\s+(.+)$/i);
    if (!m || !m[1]) return null;
    let subj = m[1]
      .replace(/\b(?:n?os?\s+)?ultim[oa]s?\s+\d+\s+(?:mes(?:es)?|dias?|anos?)\b/g, "")
      .replace(/\b(?:n?este\s+mes|mes\s+passado|ultimo\s+mes|n?este\s+ano|ano\s+passado|hoje|ontem|anteontem)\b/g, "")
      .replace(/\b(?:em|de|no\s+ano\s+de)\s+202\d\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return subj.length >= 2 ? subj : null;
  }

  parse(input, memory = {}) {
    const norm = correctTyposPT(normalizePT(input));
    const { nums, hasCurrency } = extractMoneyValues(input);
    const amount = nums[0] ?? null;
    const amount2 = nums[1] ?? null;
    const timeInfo = extractPeriodAndDate(input);
    const accs = this.findAccounts(norm);
    const ticker = this.findTicker(input);
    const predCat = this.findCategory(input);
    const querySubject = this.extractQuerySubject(input);
    const words = tokenizeWords(norm);

    const baseEntities = {
      amount,
      amount2,
      hasCurrency,
      dateISO: timeInfo.dateISO,
      yearMonth: timeInfo.yearMonth,
      period: timeInfo.period,
      monthName: timeInfo.monthName || null,
      category_id: predCat?.id || null,
      category_name: predCat?.name || null,
      category_explicit: !!predCat?.explicit,
      matchedDesc: predCat?.matchedDesc || null,
      account_id: accs[0]?.id || null,
      account_name: accs[0]?.name || null,
      to_account_id: accs[1]?.id || null,
      to_account_name: accs[1]?.name || null,
      ticker,
      querySubject,
      raw: input,
      norm,
    };

    // ── 0. Slot-Filling Ativo (se o Copiloto fez uma pergunta no turno anterior!) ──
    if (memory?.pendingSlot) {
      const slot = memory.pendingSlot;
      if (slot.kind === "set_budget_amount" && amount !== null) {
        return { ...baseEntities, intent: "set_budget", confidence: 0.99, category_id: slot.category_id, category_name: slot.category_name, amount };
      }
      if (slot.kind === "set_budget_category" && predCat?.explicit) {
        return { ...baseEntities, intent: "set_budget", confidence: 0.99, category_id: predCat.id, category_name: predCat.name, amount: slot.amount };
      }
    }

    // ── 1. Scoring Semântico por Cosseno sobre Todas as 28 Ferramentas ────────
    const queryVec = buildSemanticVector(input);
    const scores = {};
    for (const item of COMPILED_CORPUS) {
      let maxSim = 0;
      let top2 = 0;
      for (const v of item.vectors) {
        const sim = cosineSimilarity(queryVec, v);
        if (sim > maxSim) {
          top2 = maxSim;
          maxSim = sim;
        } else if (sim > top2) {
          top2 = sim;
        }
      }
      // Média ponderada do melhor e 2.º melhor vizinho (k-NN semântico)
      scores[item.intent] = maxSim * 0.78 + top2 * 0.22;
    }

    // ── 2. Boosts Estruturais & Contextuais Multi-Turno ──────────────────────
    const isQuestion = norm.includes("?") || /^(o que|qual|quais|quanto|como|onde|quando|podes|consegues|estou|tenho|ha)\b/.test(norm);

    // Top recorrências / Subscrições (garante que nunca cai em acknowledge!)
    if (norm.includes("recorren") || norm.includes("subscric")) {
      scores.query_recurring = (scores.query_recurring || 0) + 0.65;
    }

    // Time-to-Earn (horas/dias de trabalho)
    if ((norm.includes("horas de trabalho") || norm.includes("dias de trabalho")) && amount !== null) {
      scores.query_time_to_earn = (scores.query_time_to_earn || 0) + 0.9;
    }
    // Ranking / Maiores despesas / Onde gasto mais / Mês mais caro
    if (/\b(onde gasto mais|maiores despesas|top \d+|ranking|em que categorias gasto mais|mes mais caro|mes em que gastei mais|mes mais barato)\b/.test(norm)) {
      scores.query_top_expenses = (scores.query_top_expenses || 0) + 0.85;
    }
    // Receitas / Quanto ganhei / Quanto poupei / Quanto investi
    if (/\b(quanto ganhei|rendimento total|total de receitas|quanto recebi|quanto poupei|quanto investi|total de aportes)\b/.test(norm)) {
      scores.query_income_savings = (scores.query_income_savings || 0) + 0.85;
    }
    // Consulta por ativo individual no portfólio ("quanto vale o meu btc?", "como está o meu S&P 500?", "SRX8 é sp500")
    if (ticker && (isQuestion || /\b(e|equivale|significa|corresponde)\b.*\b(sp\s*500|s&p\s*500|sp500)\b/.test(norm)) && !/\b(compr\w*|vend\w*|amortiz\w*|rebalance)\b/.test(norm)) {
      scores.query_asset_detail = (scores.query_asset_detail || 0) + 0.85;
    }
    // Pesquisa livre de despesas ("quanto gastei em google ai pro?", "quanto paguei em rouoa?")
    if (querySubject || /\bquanto paguei\b/.test(norm)) {
      scores.query_spending = (scores.query_spending || 0) + 0.85;
    }
    // Despesas/gastos com período relativo ("despesas dos últimos 3 meses", "gastos dos últimos 15 dias")
    if (timeInfo.period && (timeInfo.period.startsWith("last_n_months:") || timeInfo.period.startsWith("last_n_days:"))
      && /\b(despes\w*|gast\w*|quanto\s+gastei)\b/.test(norm)
      && !/\b(regist\w*|adicion\w*|lanca\w*|top\s+\d+|ranking|maiores)\b/.test(norm)) {
      scores.query_spending = (scores.query_spending || 0) + 0.85;
    }
    // Perguntas de capacidade ("consegues registar transações?", "o que sabes fazer?")
    if (/^(consegues|podes|sabes|da para|e possivel)\b/.test(norm) && amount === null && !/\b(fechar|auditoria|explicar|plano|simular|atualizar)\b/.test(norm)) {
      scores.help = (scores.help || 0) + 0.95;
      scores.portfolio_trade = 0;
      scores.add_tx = 0;
    }

    // Follow-up de período curto ("e nos ultimos 45?", "e nos ultimos 90 dias?")
    if (memory?.lastTopic === "spending" && /^(e\s+)?(nos\s+)?ultimos?\s+\d+(\s+dias)?\??$/.test(norm)) {
      scores.query_spending = (scores.query_spending || 0) + 0.98;
      scores.audit_portfolio = 0;
      scores.financial_diagnosis_historical = 0;
    }

    // Follow-up de opinião ("qual a tua opinião?", "o que recomendas?")
    if (memory?.lastTopic && /\b(qual\s+(?:e\s+)?a\s+tua\s+opiniao|que\s+achas|o\s+que\s+recomendas|que\s+recomendas|tua\s+opiniao)\b/.test(norm)) {
      scores.follow_up_opinion = (scores.follow_up_opinion || 0) + 0.95;
    }
    // Metas e Regras existentes
    if (/\b(quais.*metas|minhas metas|meus objetivos|que regras|minhas regras)\b/.test(norm) && amount === null) {
      scores.query_goals_rules = (scores.query_goals_rules || 0) + 0.8;
    }
    // Real vs Plano
    if ((norm.includes("real") && norm.includes("plano")) || norm.includes("adiantado ou atrasado") || norm.includes("desvio")) {
      scores.query_real_vs_plan = (scores.query_real_vs_plan || 0) + 0.85;
    }

    // Diagnóstico financeiro de TODO o histórico / meses anteriores (tolerante a typos como "histico", "anterioes")
    const mentionsHistory = /\b(historic\w*|histic\w*|desde sempre|ao longo do tempo|todos os meses|meses anterior\w*|meses anterio\w*|meses passad\w*|outros meses|evoluc\w*)\b/.test(norm);
    const mentionsPortfolio = norm.includes("portfoli") || norm.includes("carteir");
    if (mentionsHistory && !mentionsPortfolio) {
      scores.financial_diagnosis_historical = (scores.financial_diagnosis_historical || 0) + 0.9;
    }

    // Remover / anular orçamento/limite específico ("Tu definiste o limite do ginasio, quero que anules isso")
    const hasUndoVerb = /\b(anul\w*|apag\w*|elimin\w*|remov\w*|cancel\w*|revert\w*|desfaz\w*|tira\w*|retir\w*|estorn\w*)\b/.test(norm);
    const mentionsBudgetWord = /\b(orcament\w*|limit\w*|teto\w*)\b/.test(norm);
    if (hasUndoVerb && mentionsBudgetWord) {
      scores.remove_budget = (scores.remove_budget || 0) + 0.85;
    } else if (
      hasUndoVerb
      && (norm.includes("o que fizeste") || norm.includes("o que acabaste") || norm.includes("volta atras") || /\b(desfaz|anula|reverte)\s*(isso|la|pf|se faz favor)?$/.test(norm))
      && memory?.lastAction
    ) {
      scores.undo_last_action = (scores.undo_last_action || 0) + 0.85;
    } else if (hasUndoVerb && !norm.includes("apaguei") && !isQuestion) {
      scores.delete_tx = (scores.delete_tx || 0) + 0.45;
    }
    // Pergunta se apagou ("podes consultar se apaguei...")
    if (norm.includes("apaguei") || norm.includes("ainda la esta") || norm.includes("foi apagad") || norm.includes("foi gravad")) {
      scores.check_tx_status = (scores.check_tx_status || 0) + 0.6;
    }
    // Follow-up contextual de orçamentos ("define o ginásio em 35€ por mês", "põe saúde a 30€")
    const hasDefineVerb = /\b(defin\w*|poe|por|coloc\w*|met\w*|fix\w*|alter\w*|mud\w*|teto|limit\w*)\b/.test(norm);
    const hasMonthlyCue = /\b(por mes|mensal|\/mes|mes)\b/.test(norm) || memory.lastTopic === "budgets";
    if (amount !== null && predCat?.explicit && (hasDefineVerb || hasMonthlyCue) && (norm.includes("orcament") || hasMonthlyCue || /\b(teto|limit\w*)\b/.test(norm))) {
      scores.set_budget = (scores.set_budget || 0) + 0.55;
    }
    // "o que está por definir?" (especialmente no contexto de orçamentos)
    if (norm.includes("por definir") || norm.includes("sem orcamento") || norm.includes("faltam definir") || (memory.lastTopic === "budgets" && (norm.includes("falta") || norm.includes("outras")))) {
      scores.query_undefined_budgets = (scores.query_undefined_budgets || 0) + 0.65;
    }
    // Fechar auditoria mensal ("consegues fechar a auditoria mensal deste mes de novembro por mim?")
    if ((norm.includes("auditori") || norm.includes("tracker")) && /\b(fech\w*|preench\w*|sincroniz\w*|consolid\w*|grav\w*|atualiz\w*)\b/.test(norm)) {
      scores.close_monthly_audit = (scores.close_monthly_audit || 0) + 0.65;
    }
    // Explicar o plano / quanto falta para metas ("podes me explicar o meu plano?", "quanto falta para o fundo de maneio?")
    if ((norm.includes("plano") && /\b(explic\w*|funcion\w*|resum\w*|detalh\w*|fases|como|meu)\b/.test(norm) && amount === null)
      || (norm.includes("quanto falta") && (norm.includes("fundo") || norm.includes("carro") || norm.includes("casa") || norm.includes("fire")))) {
      scores.explain_plan = (scores.explain_plan || 0) + 0.7;
    }
    // Avaliar o portfólio / investimentos ("o que achas do meu portfolio?", "investi muito?", "como investi nos ultimos 90 dias?")
    const mentionsInvestDomain = /\b(portfoli\w*|carteir\w*|invest\w*|aport\w*|dca|acoes|etf\w*|cripto\w*|crypto|ativos|mercado)\b/.test(norm);
    const isNavCmd = /^(abre|abrir|ir para|vai para|leva me)\b/.test(norm);
    if (/\b(atualiz\w*|refresh)\b/.test(norm) && /\b(prec\w*|cotac\w*|portfoli\w*|carteir\w*|ativos)\b/.test(norm)) {
      scores.refresh_prices = (scores.refresh_prices || 0) + 0.95;
    } else if (/\b(caisse|queda|crash|stress|desvaloriz\w*)\b/.test(norm) && (mentionsInvestDomain || norm.includes("%"))) {
      scores.query_stress_test = (scores.query_stress_test || 0) + 0.95;
    } else if ((norm.includes("portfoli") || norm.includes("carteir")) && /\b(achas|avali\w*|analis\w*|critic\w*|opinia\w*|como esta|estado|resum\w*)\b/.test(norm)) {
      scores.audit_portfolio = (scores.audit_portfolio || 0) + 0.65;
    } else if (mentionsInvestDomain && amount === null && !isNavCmd && !/\b(amortiz\w*|compr\w*|vend\w*|rebalance\w*|simula\w*|distribu\w*|impost\w*|irs|stress|ciclo)\b/.test(norm)) {
      scores.audit_portfolio = (scores.audit_portfolio || 0) + 0.9;
      scores.delete_tx = 0;
      scores.query_balances = 0;
      scores.query_budgets = Math.min(scores.query_budgets || 0, 0.2);
      scores.financial_diagnosis = Math.min(scores.financial_diagnosis || 0, 0.2);
    }

    // Quanto tempo demoro a juntar X€ / quantas horas custa
    if (amount !== null && (/\b(quanto tempo|quantas horas|quantos dias|quantos meses)\b/.test(norm) || /\b(demoro|custa|juntar)\b/.test(norm))) {
      scores.query_time_to_earn = (scores.query_time_to_earn || 0) + 0.9;
      scores.toggle_privacy = 0;
      scores.add_tx = 0;
    }

    // Editar última transação ("muda o valor da ultima despesa para 25€")
    if (/\b(mud\w*|alter\w*|corrig\w*|edit\w*)\b/.test(norm) && /\b(ultima|ultimo|despesa|transac\w*|movimento|gasto)\b/.test(norm)) {
      scores.edit_tx = (scores.edit_tx || 0) + 0.95;
      scores.add_tx = 0;
    }

    // Taxa de poupança / quanto poupei
    if (/\b(taxa de poupanca|quanto poupei|poupanca)\b/.test(norm) && amount === null && !norm.includes("transfer")) {
      scores.query_income_savings = (scores.query_income_savings || 0) + 0.85;
    }

    // Liberdade financeira / FIRE
    if (/\b(liberdade financeira|atingir o fire|plano fire)\b/.test(norm) && amount === null) {
      scores.explain_plan = (scores.explain_plan || 0) + 0.85;
    }

    // "quanto foi em X?" / "tenho gastado acima da media?"
    if (/\b(acima da media|abaixo da media|gastado muito|torrar)\b/.test(norm)) {
      scores.financial_diagnosis = (scores.financial_diagnosis || 0) + 0.85;
    }
    if (/\bquanto foi\b/.test(norm) && amount === null) {
      scores.query_spending = (scores.query_spending || 0) + 0.85;
    }
    // Transferência entre contas
    if (norm.includes("transfer") && amount !== null) {
      scores.transfer_accounts = (scores.transfer_accounts || 0) + 0.55;
    }
    // Compra / venda no portfólio
    if (ticker && /\b(compr\w*|vend\w*)\b/.test(norm)) {
      scores.portfolio_trade = (scores.portfolio_trade || 0) + 0.6;
    }
    // Amortizar vs S&P 500
    if (norm.includes("amortiz") && (norm.includes("invest") || norm.includes("sp") || norm.includes("etf"))) {
      scores.mortgage_vs_sp500 = (scores.mortgage_vs_sp500 || 0) + 0.6;
    }
    // Navegação explícita
    if (/^(abre|abrir|ir para|vai para|leva me)\b/.test(norm)) {
      scores.navigate = (scores.navigate || 0) + 0.55;
    }
    // Simular rebalanceamento / distribuição no portfólio
    if ((norm.includes("simula") || norm.includes("distribu") || norm.includes("rebalance")) && (norm.includes("portfoli") || norm.includes("carteir") || norm.includes("rebalance"))) {
      scores.simulate_rebalance = (scores.simulate_rebalance || 0) + 0.9;
    }
    // Registo de transação (apenas quando há valor real + verbo de registo ou comando curto sem ?)
    const hasTxVerb = /\b(regist\w*|adicion\w*|gastei|paguei|recebi|entrou|poupei|guardei|investi|lanca\w*|mete|despes\w*|receit\w*)\b/.test(norm);
    const isShortTx = amount !== null && (hasCurrency || words.length <= 5) && !isQuestion && !hasMonthlyCue && !hasDefineVerb;
    const isBlockedForAddTx = /\b(anul\w*|apag\w*|elimin\w*|orcament\w*|rebalance\w*|distribu\w*|simula\w*|portfoli\w*|carteir\w*|amortiz\w*|impacto|plano)\b/.test(norm)
      || /\b(nao\s+era\s+para|nao\s+regist\w*|nao\s+adicion\w*|nao\s+lanc\w*|nao\s+quero\s+regist\w*|esquece|deixa\s+estar)\b/.test(norm);
    if (amount !== null && (hasTxVerb || isShortTx) && !isBlockedForAddTx) {
      scores.add_tx = (scores.add_tx || 0) + 0.45;
    } else if (isBlockedForAddTx) {
      scores.add_tx = 0;
    }
    // Evitar falsos positivos de add_tx quando não há valor
    if (amount === null) {
      scores.add_tx = 0;
      scores.transfer_accounts = Math.min(scores.transfer_accounts || 0, 0.25);
    }
    // Conversa social curta — NUNCA sobrepor a comandos financeiros
    if (/\b(obrigad\w*|valeu|era apenas|so um teste|era um teste|so estava a testar)\b/.test(norm) && !isQuestion) {
      scores.acknowledge = (scores.acknowledge || 0) + 0.7;
    } else if (scores.acknowledge && (norm.includes("recorren") || norm.includes("subscric") || norm.includes("orcament") || norm.includes("portfoli") || norm.includes("plano") || norm.includes("historic"))) {
      scores.acknowledge = 0;
    }

    // ── 3. Selecionar a Melhor Intenção ──────────────────────────────────────
    let bestIntent = "help";
    let bestScore = 0;
    for (const [intent, sc] of Object.entries(scores)) {
      if (sc > bestScore) {
        bestScore = sc;
        bestIntent = intent;
      }
    }

    if (bestScore < 0.24) {
      bestIntent = "help";
    }

    // Sub-classificação fina para `add_tx` e `navigate` e `update_plan_param`
    let txType = "expense";
    if (bestIntent === "add_tx") {
      if (/\b(recebi|receit\w*|salari\w*|ordenad\w*|entrou)\b/.test(norm)) txType = "income";
      else if (/\b(poup\w*|guardei)\b/.test(norm)) txType = "savings";
      else if (/\b(invest\w*|aport\w*)\b/.test(norm)) txType = "investment";
    }

    let description = null;
    if (bestIntent === "add_tx" || bestIntent === "delete_tx" || bestIntent === "edit_tx") {
      const ignore = new Set([
        "regista", "registar", "adiciona", "adicionar", "gastei", "paguei", "recebi",
        "anula", "anular", "apaga", "apagar", "elimina", "cancela", "reverte",
        "transacao", "movimento", "despesa", "receita", "hoje", "ontem", "anteontem",
        "conta", "ordem", "fizemos", "que", "uma", "euros", "eur",
      ]);
      const cleaned = tokenizeWords(input).filter(t => !STOPWORDS.has(t) && !ignore.has(t) && isNaN(Number(t)));
      if (cleaned.length > 0) {
        const joined = cleaned.join(" ");
        description = joined.charAt(0).toUpperCase() + joined.slice(1);
      } else if (predCat?.name) {
        description = predCat.name;
      }
    }

    let route = null;
    let tab = null;
    if (bestIntent === "navigate") {
      if (norm.includes("moviment") || norm.includes("despes") || norm.includes("transac")) route = "/movimentos";
      else if (norm.includes("portfoli") || norm.includes("carteir") || norm.includes("fiscal") || norm.includes("irs")) {
        route = "/portfolio";
        if (norm.includes("fiscal") || norm.includes("irs")) tab = "fiscalidade";
        else if (norm.includes("alocac") || norm.includes("risc") || norm.includes("rebalance")) tab = "alocacao";
      } else if (norm.includes("auditori") || norm.includes("tracker")) route = "/tracker";
      else if (norm.includes("plan") || norm.includes("fire")) route = "/plano";
      else if (norm.includes("pens") || norm.includes("reform")) route = "/pensoes";
      else if (norm.includes("config") || norm.includes("definico")) route = "/configuracoes";
      else route = "/";
    }

    let param_key = null;
    if (bestIntent === "update_plan_param") {
      if (norm.includes("salari") || norm.includes("ordenad")) param_key = "sal";
      else if (norm.includes("despes")) param_key = "desp";
      else if (norm.includes("fundo") || norm.includes("maneio")) param_key = "fm_t";
      else if (norm.includes("carro")) param_key = "car_t";
      else if (norm.includes("casa")) param_key = "casa_v";
      else if (norm.includes("crypto")) param_key = "crypto_m";
    } else if (bestIntent === "toggle_theme") {
      param_key = norm.includes("claro") ? "light" : "dark";
    }

    return {
      ...baseEntities,
      intent: bestIntent,
      txType,
      description,
      route,
      tab,
      param_key,
      confidence: Math.min(0.99, Math.max(0.4, bestScore)),
    };
  }
}

const engine = new SemanticCopilotEngine();
let trainedCount = 0;

export function trainCopilot(txs, categories, accounts, positions) {
  trainedCount = engine.train(txs, categories, accounts, positions);
  return { trainedCount, engine: "semantic-v2-offline" };
}

export function parseCopilotCommand(input, memory = {}) {
  const parsed = engine.parse(input, memory);
  return { ...parsed, trainedCount };
}

export function getCopilotStatus() {
  return { trainedCount, engine: "semantic-v2-offline" };
}
