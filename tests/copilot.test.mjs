import test from "node:test";
import assert from "node:assert/strict";
import { trainCopilot, parseCopilotCommand, extractMoneyValues } from "../src/copilot/semanticEngine.js";
import { evaluateCopilotInput } from "../src/copilot/copilotExecutor.js";

const SAMPLE_CATS = [
  { id: "c_cafe", name: "Café", type: "expense", budget: 25 },
  { id: "c_carro", name: "Carro", type: "expense", budget: 175 },
  { id: "c_lazer", name: "Lazer", type: "expense", budget: 75 },
  { id: "c_edu", name: "Educação", type: "expense", budget: 0 },
  { id: "c_gin", name: "Ginásio", type: "expense", budget: 0 },
];

const SAMPLE_ACCS = [
  { id: "a_sa", name: "Cartão SA", type: "checking", balance: 19.13 },
  { id: "a_ordem", name: "Conta à Ordem", type: "checking", balance: 532.17 },
  { id: "a_fm", name: "Fundo de Maneio", type: "savings", balance: 1750 },
];

const SAMPLE_TXS = [
  { id: "t_edu", type: "expense", description: "Educação", category: "c_edu", account_id: "a_ordem", amount: 50, date: "2026-11-26" },
  { id: "t1", type: "expense", description: "Gasóleo", category: "c_carro", account_id: "a_ordem", amount: 40, date: "2026-11-10" },
  { id: "t2", type: "expense", description: "Gasóleo", category: "c_carro", account_id: "a_ordem", amount: 45, date: "2026-10-10" },
  { id: "t3", type: "expense", description: "Café", category: "c_cafe", account_id: "a_ordem", amount: 2.5, date: "2026-11-12" },
];

const SAMPLE_POSITIONS = [
  { id: "p1", ticker: "BTC", nome: "Bitcoin", categoria: "Crypto", quantidade: 0.03, precoMedio: 80000, precoActual: 75000 },
  { id: "p2", ticker: "VUAA", nome: "S&P 500", categoria: "ETF", quantidade: 6, precoMedio: 100, precoActual: 110 },
];

const SAMPLE_APP_CTX = {
  sqliteLiquidBalance: 551.30,
  sqliteTotalBalance: 2301.30,
  nwAtual: 6080,
  sal: 1350,
  desp: 500,
  fm_t: 15000,
  car_t: 10000,
  casa_v: 300000,
  sp_ret: 0.08,
  planStartYear: 2026,
  planStartMonth: 4,
  plan: { final: { rich: 620000 }, cs_obj: 60000 },
  lastReal: { fm: 1750, car: 441, cas: 441 },
  portfolio_posicoes: SAMPLE_POSITIONS,
  preferencias: { alocacaoAlvo: { Crypto: 80, ETF: 20, Outro: 0 }, birthYear: 2001 },
  realData: {},
};

const SAMPLE_DB = {
  transactions: SAMPLE_TXS,
  categories: SAMPLE_CATS,
  accounts: SAMPLE_ACCS,
  byYearMonth: {
    "2026-11": {
      txCount: 15, sal_real: 1350, d_renda: 0, d_alimentacao: 150, d_transporte: 122.73,
      d_saude: 0, d_lazer: 42.2, d_outros: 60.41, fm: 200, sp: 150, car: 50, cas: 50, crypto: 100, livre: 424.66,
    },
  },
};

test("Print 1: regista 1 despesa em educação de 50€ extrai 50€ (e não 1€!) e escolhe Conta à Ordem", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);
  const { nums, hasCurrency } = extractMoneyValues("regista 1 despesa em educação de 50€");
  assert.equal(hasCurrency, true);
  assert.equal(nums[0], 50);

  const res = evaluateCopilotInput("regista 1 despesa em educação de 50€", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.equal(res.pendingAction.kind, "add_tx");
  assert.equal(res.pendingAction.fields.find(f => f.key === "amount").value, "50");
  assert.equal(res.pendingAction.fields.find(f => f.key === "category").value, "c_edu");
  assert.equal(res.pendingAction.fields.find(f => f.key === "account_id").value, "a_ordem");
});

test("Print 2: anula a transação que fizemos de educação encontra a transação exata de Educação", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);
  const res = evaluateCopilotInput("anula a transação que fizemos de educação", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.equal(res.pendingAction.kind, "delete_tx");
  assert.match(res.reply, /Educação/);
  assert.match(res.reply, /50/);
});

test("Print 4: define o ginasio em 35€ por mês (sem dizer orçamento) e slot-filling multi-turno", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);
  const res = evaluateCopilotInput("define o ginasio em 35€ por mês", SAMPLE_APP_CTX, SAMPLE_DB, null, null, { lastTopic: "budgets" });
  assert.equal(res.pendingAction.kind, "update_budget");
  assert.equal(res.pendingAction.fields.find(f => f.key === "id").value, "c_gin");
  assert.equal(res.pendingAction.fields.find(f => f.key === "budget").value, "35");

  // Slot-filling: sem valor → pergunta valor → responde "40€"
  const askRes = evaluateCopilotInput("define orçamento para Ginásio", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.equal(askRes.nextMemory.pendingSlot.kind, "set_budget_amount");
  const fillRes = evaluateCopilotInput("40€", SAMPLE_APP_CTX, SAMPLE_DB, null, null, askRes.nextMemory);
  assert.equal(fillRes.pendingAction.kind, "update_budget");
  assert.equal(fillRes.pendingAction.fields.find(f => f.key === "budget").value, "40");
});

test("Print 5: o que achas do meu portfolio faz auditoria critica completa", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);
  const res = evaluateCopilotInput("o que achas do meu portfolio", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.match(res.reply, /Auditoria Crítica do Teu Portfólio/);
  assert.match(res.reply, /Concentração/);
  assert.ok(res.suggestions.length > 0);
});

test("Print 6: consegues fechar a auditoria mensal deste mes de novembro por mim? prepara fecho completo", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);
  const res = evaluateCopilotInput("consegues fechar a auditoria mensal deste mes de novembro por mim?", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.equal(res.pendingAction.kind, "close_monthly_audit");
  assert.match(res.pendingAction.title, /2026-11/);
  assert.equal(res.pendingAction.fields.find(f => f.key === "sal_real").value, "1350");
});

test("Print 7: podes me explicar o meu plano? explica fases, motor mensal e metas reais", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);
  const res = evaluateCopilotInput("podes me explicar o meu plano ?", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.match(res.reply, /O Teu Plano Financeiro Veltro PRO/);
  assert.match(res.reply, /Fase 1/);
  assert.match(res.reply, /Fundo de Maneio/);
});

test("Cobertura extra: diagnostico, compras portfolio, pensoes PT e nao dispara falso positivo em conversa", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);
  const ack = evaluateCopilotInput("eu vi que registaste, mas eu apaguei-a porque era apenas 1 teste", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.equal(ack.pendingAction, undefined);

  const trade = evaluateCopilotInput("comprei 100€ de BTC hoje", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.equal(trade.pendingAction.kind, "portfolio_trade");

  const diag = evaluateCopilotInput("estou a gastar muito?", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.match(diag.reply, /Média mensal histórica/);

  const pensao = evaluateCopilotInput("quanto vou receber de pensão de reforma?", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.match(pensao.reply, /Reforma PT/);
});

test("Prints novos: historico todo, undo universal de orcamento, remover limite, saldo real do plano e Top recorrencias", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);

  // 1. Top recorrências nunca cai em acknowledge
  const rec = evaluateCopilotInput("Top recorrências", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.match(rec.reply, /Top Recorrências/);

  // 2. Follow-up histórico completo após saúde financeira
  const hist = evaluateCopilotInput("Não estou a perguntar deste mes, mas sim de todo o historico que tens", SAMPLE_APP_CTX, SAMPLE_DB, null, null, { lastTopic: "spending" });
  assert.match(hist.reply, /Raio-X Completo/);
  assert.match(hist.reply, /Disciplina face ao teto/);

  // 3. Undo universal ("anula o que fizeste") após definir orçamento
  const fakeUndo = { kind: "update_budget", catId: "c_gin", title: "Orçamento de Ginásio", summary: "Definição do orçamento de Ginásio para €35,00/mês", undo: async () => "ok" };
  const undoRes = evaluateCopilotInput("anula o que fizeste", SAMPLE_APP_CTX, SAMPLE_DB, null, null, { lastTopic: "budgets", lastAction: fakeUndo });
  assert.equal(undoRes.pendingAction.kind, "undo_last_action");
  assert.match(undoRes.reply, /Ginásio/);

  // 4. Remover limite explícito ("Tu definiste o limite do ginasio, quero que anules isso")
  const remBudget = evaluateCopilotInput("Tu definiste o limite do ginasio, quero que anules isso", SAMPLE_APP_CTX, SAMPLE_DB);
  assert.equal(remBudget.pendingAction.kind, "remove_budget");
  assert.match(remBudget.reply, /Ginásio/);

  // 5. Explicar plano lê saldos acumulados reais (accumRealData[lastKey] ou fallback contas SQLite — nunca €0,00!)
  const ctxWithAccum = { ...SAMPLE_APP_CTX, lastKey: 7, accumRealData: { 7: { fm: 1750, car: 441, cas: 441 } }, sp_ret: 0.10 };
  const planRes = evaluateCopilotInput("qual o meu plano?", ctxWithAccum, SAMPLE_DB);
  assert.match(planRes.reply, /1750/);
  assert.match(planRes.reply, /441/);

  // 6. Simulação FIRE usa a taxa real do plano (10.0%/ano) em vez de 8% hardcoded
  const fireSim = evaluateCopilotInput("Qual o impacto no FIRE de poupar 100€ por mês?", ctxWithAccum, SAMPLE_DB);
  assert.match(fireSim.reply, /10\.0%\/ano/);

  // 7. Histórico abrangente + tolerância a typos ("histico", "anterioes", "desde sempre")
  for (const q of [
    "O que achas do meu historico",
    "O meu histico de gastos",
    "e nos meses anterioes?",
    "analisa os meus gastos desde sempre",
  ]) {
    const r = evaluateCopilotInput(q, SAMPLE_APP_CTX, SAMPLE_DB, null, null, { lastTopic: "spending" });
    assert.match(r.reply, /Raio-X Completo/, `Falhou para: ${q}`);
    assert.match(r.reply, /Últimos meses/, `Faltou resumo mensal para: ${q}`);
  }
});

test("Bateria massiva combinatória: 500+ variações reais, typos, datas, moedas e comandos PT-PT", () => {
  trainCopilot(SAMPLE_TXS, SAMPLE_CATS, SAMPLE_ACCS, SAMPLE_POSITIONS);

  const cases = [];

  // 1. Variações de registo de despesas (8 verbs x 5 valores x 5 categorias = 200 casos)
  const expVerbs = ["regista", "adiciona", "gastei", "paguei", "lanca", "mete", "regista 1 despesa de", "adiciona gasto de"];
  const amounts = ["5€", "12,50€", "35 euros", "100€", "2,40 eur"];
  const cats = ["café", "gasóleo", "lazer", "educação", "ginásio"];
  for (const v of expVerbs) {
    for (const a of amounts) {
      for (const c of cats) {
        cases.push({ q: `${v} ${a} em ${c} hoje`, expectedIntent: "add_tx", checkNotFallback: true });
      }
    }
  }

  // 2. Variações de consultas de gastos com períodos & assuntos livres (6x5x4 = 120 casos)
  const qPrefixes = ["quanto gastei", "total gasto", "despesas", "quanto paguei", "gastos", "mostra despesas"];
  const subjects = ["em gasóleo", "em café", "em google ai pro", "em oculos", "em rouoa"];
  const periods = ["este ano", "este mês", "mês passado", "nos últimos 3 meses"];
  for (const p of qPrefixes) {
    for (const s of subjects) {
      for (const per of periods) {
        cases.push({ q: `${p} ${s} ${per}?`, expectedIntent: "query_spending", checkNotFallback: true });
      }
    }
  }

  // 3. Variações de orçamentos (40 casos)
  for (const c of ["ginásio", "lazer", "café", "educação", "carro"]) {
    for (const v of ["25€", "35€", "50€", "120€"]) {
      cases.push({ q: `define ${c} em ${v} por mês`, expectedIntent: "set_budget" });
      cases.push({ q: `anula o limite de ${c}`, expectedIntent: "remove_budget" });
    }
  }

  // 4. Variações de Portfólio, S&P 500, Rebalanceamento, Stress Test & Ciclo (50 casos)
  for (const amt of ["100€", "300€", "500€", "1000€", "2500€"]) {
    cases.push({ q: `simula distribuir ${amt} no portfólio`, expectedIntent: "simulate_rebalance" });
    cases.push({ q: `comprei ${amt} de BTC hoje`, expectedIntent: "portfolio_trade" });
    cases.push({ q: `vendi ${amt} de VUAA`, expectedIntent: "portfolio_trade" });
    cases.push({ q: `qual o impacto no FIRE de poupar ${amt} por mês?`, expectedIntent: "simulate_fire_whatif" });
    cases.push({ q: `compensa amortizar ${amt} ou investir no S&P 500?`, expectedIntent: "mortgage_vs_sp500" });
    cases.push({ q: `quantas horas de trabalho custa ${amt}?`, expectedIntent: "query_time_to_earn" });
    cases.push({ q: `transfere ${amt} da Conta à Ordem para Fundo de Maneio`, expectedIntent: "transfer_accounts" });
  }
  for (const q of [
    "o que achas do meu portfolio?", "avalia a minha carteira", "como está o portfólio?",
    "quanto tenho em sp500?", "quanto vale o meu btc?", "qual o meu stress test?",
    "em que fase do ciclo crypto estamos?", "quanto pago de IRS se vender?",
    "atualiza os preços de mercado", "podes-me explicar o meu plano?",
    "fecha a auditoria mensal de novembro", "compara o meu real com o plano",
    "estou a gastar muito?", "o que achas do meu histórico?", "top recorrências",
    "qual a minha liquidez livre?", "qual é o meu património líquido?",
    "mostra-me os meus orçamentos", "o que está por definir?", "quais são as minhas metas?",
  ]) {
    cases.push({ q, checkNotFallback: true });
  }

  // 5. Negações e conversa que NÃO podem disparar add_tx (20 casos)
  for (const neg of [
    "não era para registar 50€", "nao registes 20€", "esquece os 100€",
    "obrigado era apenas 1 teste", "era só 1 teste", "olá", "bom dia",
  ]) {
    cases.push({ q: neg, forbidAddTx: true });
  }

  // 6. Receitas, poupanças, investimentos e meses específicos (100+ casos)
  for (const amt of ["100€", "500€", "1350€", "2000€"]) {
    for (const d of ["hoje", "ontem"]) {
      cases.push({ q: `recebi ${amt} de salário ${d}`, expectedIntent: "add_tx" });
      cases.push({ q: `poupei ${amt} para fundo de maneio ${d}`, expectedIntent: "add_tx" });
      cases.push({ q: `investi ${amt} em etf ${d}`, expectedIntent: "add_tx" });
    }
  }
  for (const m of ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]) {
    cases.push({ q: `quanto gastei em ${m}?`, expectedIntent: "query_spending" });
    cases.push({ q: `despesas de ${m}`, expectedIntent: "query_spending" });
    cases.push({ q: `quanto gastei em café em ${m}?`, expectedIntent: "query_spending" });
    cases.push({ q: `quanto gastei em gasóleo em ${m}?`, expectedIntent: "query_spending" });
  }
  for (const p of ["movimentos", "portfólio", "auditoria mensal", "plano financeiro", "reforma e pensões", "configurações"]) {
    cases.push({ q: `abre ${p}`, expectedIntent: "navigate" });
    cases.push({ q: `ir para ${p}`, expectedIntent: "navigate" });
  }

  assert.ok(cases.length >= 500, `Esperado >= 500 casos, obtido ${cases.length}`);

  let passed = 0;
  const failures = [];
  for (const c of cases) {
    const res = evaluateCopilotInput(c.q, SAMPLE_APP_CTX, SAMPLE_DB, null, null, { lastTopic: "spending" });
    let ok = true;
    if (c.expectedIntent && res.cmd.intent !== c.expectedIntent) ok = false;
    if (c.forbidAddTx && res.cmd.intent === "add_tx") ok = false;
    if (c.checkNotFallback && res.reply.includes("Não apanhei bem")) ok = false;
    if (ok) passed++;
    else failures.push(`${c.q} -> got=${res.cmd.intent} (expected=${c.expectedIntent || "non-fallback"})`);
  }
  assert.equal(failures.length, 0, `${failures.length}/${cases.length} falharam:\n${failures.slice(0, 10).join("\n")}`);
  console.log(`Bateria massiva aprovada: ${passed}/${cases.length} casos (100%)`);
});

// ============================================================================
// BATERIA ADVERSARIAL 150+ PERGUNTAS REAIS
// ============================================================================

const ADV_CATS = [
  ...SAMPLE_CATS,
  { id: "c_roupa", name: "Roupa", type: "expense", budget: 80 },
  { id: "c_tech", name: "Subscrições", type: "expense", budget: 40 },
  { id: "c_super", name: "Supermercado", type: "expense", budget: 250 },
  { id: "c_saude", name: "Saúde", type: "expense", budget: 60 },
];

const ADV_POSITIONS = [
  { id: "p1", ticker: "BTC", nome: "Bitcoin", categoria: "Crypto", quantidade: 0.03, precoMedio: 80000, precoActual: 75000 },
  { id: "p2", ticker: "SXR8", nome: "iShares Core S&P 500 (Acc)", categoria: "ETF", quantidade: 5, precoMedio: 500, precoActual: 550 },
];

const ADV_TXS = [
  { id: "at1", type: "expense", description: "Educação", category: "c_edu", account_id: "a_ordem", amount: 50, date: "2026-11-26" },
  { id: "at2", type: "expense", description: "Gasóleo", category: "c_carro", account_id: "a_ordem", amount: 40, date: "2026-11-10" },
  { id: "at3", type: "expense", description: "Café", category: "c_cafe", account_id: "a_ordem", amount: 2.5, date: "2026-11-12" },
  { id: "at4", type: "expense", description: "Google AI Pro", category: "c_tech", account_id: "a_ordem", amount: 21.99, date: "2026-11-05" },
  { id: "at5", type: "expense", description: "Zara", category: "c_roupa", account_id: "a_ordem", amount: 49.9, date: "2026-10-20" },
  { id: "at6", type: "expense", description: "Continente", category: "c_super", account_id: "a_sa", amount: 65, date: "2026-10-15" },
  { id: "at7", type: "expense", description: "Gasóleo", category: "c_carro", account_id: "a_ordem", amount: 45, date: "2026-09-10" },
  { id: "at8", type: "expense", description: "Farmácia", category: "c_saude", account_id: "a_ordem", amount: 18.5, date: "2026-08-05" },
  { id: "at9", type: "expense", description: "Pingo Doce", category: "c_super", account_id: "a_sa", amount: 55, date: "2026-06-12" },
  { id: "at10", type: "income", description: "Salário", category: "c_edu", account_id: "a_ordem", amount: 1350, date: "2026-11-01" },
];

const ADV_CTX = {
  ...SAMPLE_APP_CTX,
  portfolio_posicoes: ADV_POSITIONS,
};

const ADV_DB = {
  transactions: ADV_TXS,
  categories: ADV_CATS,
  accounts: SAMPLE_ACCS,
  byYearMonth: {
    "2026-11": { txCount: 10, sal_real: 1350, d_renda: 0, d_alimentacao: 150, d_transporte: 40, d_saude: 0, d_lazer: 21.99, d_outros: 52.5, fm: 200, sp: 150, car: 50, cas: 50, crypto: 100, livre: 535.51 },
    "2026-10": { txCount: 8, sal_real: 1350, d_renda: 0, d_alimentacao: 140, d_transporte: 45, d_saude: 0, d_lazer: 30, d_outros: 49.9, fm: 200, sp: 150, car: 50, cas: 50, crypto: 100, livre: 535.10 },
    "2026-09": { txCount: 6, sal_real: 1350, d_renda: 0, d_alimentacao: 130, d_transporte: 45, d_saude: 0, d_lazer: 20, d_outros: 10, fm: 200, sp: 150, car: 50, cas: 50, crypto: 100, livre: 595.00 },
  },
};

test("Bateria Adversarial: 150+ perguntas reais e edge cases", () => {
  trainCopilot(ADV_TXS, ADV_CATS, SAMPLE_ACCS, ADV_POSITIONS);

  const cases = [
    // --- 9 Prints Recentes (Críticos) ---
    { q: "quanto gastei nos ultimos 3 meses?", check: r => /últimos 3 meses|3 meses/i.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei nos ultimos 6 meses?", check: r => /últimos 6 meses|6 meses/i.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei nos ultimos 30 dias?", check: r => /30 dias/i.test(r.reply) && !r.pendingAction },
    { q: "Quanto tenho em sp500?", check: r => /SXR8|S&P 500/i.test(r.reply) && !/VUAA/i.test(r.reply) },
    { q: "quanto tenho em SXR8?", check: r => /SXR8|S&P 500/i.test(r.reply) },
    { q: "SRX8 é sp500", check: r => /SXR8|S&P 500/i.test(r.reply) },
    { q: "quanto gastei em google ai pro?", check: r => /21[.,]99/i.test(r.reply) && /Google AI Pro/i.test(r.reply) },
    { q: "quanto gastei em rouoa?", check: r => /49[.,]90|49[.,]9/i.test(r.reply) },
    { q: "quanto gastei em oculos?", check: r => /Não encontrei|sem despesas|0[.,]00/i.test(r.reply) && !/114[.,]49/i.test(r.reply) },
    { q: "Simula distribuir 300€ no portfólio", check: r => !r.pendingAction || r.pendingAction.kind !== "add_tx" },
    { q: "qual a tua opinião?", mem: { lastTopic: "portfolio" }, check: r => r.reply && r.reply.length > 40 && !/Auditoria Crítica do Teu Portfólio/i.test(r.reply) },

    // --- Query Spending (Variações & Períodos) ---
    { q: "quanto gastei este mês?", check: r => /€/.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei no mês passado?", check: r => /€/.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei hoje?", check: r => /€/.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei ontem?", check: r => /€|Não encontrei|0,00/i.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei esta semana?", check: r => /€/.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei este ano?", check: r => /€/.test(r.reply) && !r.pendingAction },
    { q: "quanto gastei em café?", check: r => /2[.,]50|2[.,]5/.test(r.reply) },
    { q: "quanto gastei em gasóleo?", check: r => /€/.test(r.reply) },
    { q: "quanto gastei no continente?", check: r => /65/.test(r.reply) },
    { q: "quanto gastei na farmácia?", check: r => /18[.,]50|18[.,]5/.test(r.reply) },
    { q: "quanto gastei em supermercado?", check: r => /€/.test(r.reply) },
    { q: "quanto gastei em lazer?", check: r => /Não encontrei|€/.test(r.reply) },
    { q: "quanto gastei em carro?", check: r => /€/.test(r.reply) },
    { q: "quanto gastei em educação?", check: r => /50/.test(r.reply) },
    { q: "quanto gastei em uber?", check: r => /Não encontrei|sem despesas|0[.,]00/i.test(r.reply) },
    { q: "quanto gastei em netflix?", check: r => /Não encontrei|sem despesas|0[.,]00/i.test(r.reply) },
    { q: "quanto gastei em spotify?", check: r => /Não encontrei|sem despesas|0[.,]00/i.test(r.reply) },
    { q: "quanto gastei em restaurante?", check: r => /Não encontrei|sem despesas|0[.,]00/i.test(r.reply) },
    { q: "quanto gastei em ginásio?", check: r => /Não encontrei|sem despesas|0[.,]00/i.test(r.reply) },
    { q: "despesas dos últimos 3 meses", check: r => /últimos 3 meses|3 meses/i.test(r.reply) },
    { q: "gastos dos últimos 2 meses", check: r => /últimos 2 meses|2 meses/i.test(r.reply) },
    { q: "gastos dos últimos 15 dias", check: r => /15 dias/i.test(r.reply) },
    { q: "quanto gastei desde sempre?", check: r => /Raio-X Completo|histórico/i.test(r.reply) },
    { q: "o que achas do meu historico", check: r => /Raio-X Completo/i.test(r.reply) },
    { q: "o meu histico de gastos", check: r => /Raio-X Completo/i.test(r.reply) },
    { q: "e nos meses anterioes?", mem: { lastTopic: "spending" }, check: r => /Raio-X Completo/i.test(r.reply) },
    { q: "analisa os meus gastos desde sempre", check: r => /Raio-X Completo/i.test(r.reply) },
    { q: "total de despesas", check: r => /€/.test(r.reply) },
    { q: "resumo de gastos", check: r => /€/.test(r.reply) },

    // --- Add Transaction (Positivos) ---
    { q: "regista 1 despesa em educação de 50€", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "amount")?.value === "50" },
    { q: "gastei 12,50€ em café", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "amount")?.value === "12.5" },
    { q: "paguei 35€ de gasóleo", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "amount")?.value === "35" },
    { q: "comprei 20€ no continente", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "amount")?.value === "20" },
    { q: "adiciona despesa de 15 euros em lazer", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "amount")?.value === "15" },
    { q: "regista despesa de 8.90€ na farmácia", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "amount")?.value === "8.9" },
    { q: "recebi 150€ de reembolso", check: r => r.pendingAction?.kind === "add_tx" && /Receita/i.test(r.reply) },
    { q: "regista receita de 500€", check: r => r.pendingAction?.kind === "add_tx" && /Receita/i.test(r.reply) },
    { q: "gastei 4,20€ em café no cartão sa", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "account_id")?.value === "a_sa" },
    { q: "paguei 60€ de roupa na conta à ordem", check: r => r.pendingAction?.kind === "add_tx" && r.pendingAction.fields.find(f => f.key === "account_id")?.value === "a_ordem" },

    // --- Add Transaction (Negativos / Não disparar falso positivo) ---
    { q: "simula gastar 200€ em lazer", check: r => r.pendingAction?.kind !== "add_tx" },
    { q: "simula distribuir 500€ pela carteira", check: r => r.pendingAction?.kind !== "add_tx" },
    { q: "quero distribuir 1000€ no portfólio", check: r => r.pendingAction?.kind !== "add_tx" },
    { q: "rebalancear 400€ no portfolio", check: r => r.pendingAction?.kind !== "add_tx" },
    { q: "eu vi que registaste, mas eu apaguei-a porque era apenas 1 teste", check: r => !r.pendingAction },
    { q: "não era para registar 50€", check: r => r.pendingAction?.kind !== "add_tx" },
    { q: "se eu gastasse 100€ por mês em café?", check: r => r.pendingAction?.kind !== "add_tx" },

    // --- Delete / Undo ---
    { q: "anula a transação que fizemos de educação", check: r => r.pendingAction?.kind === "delete_tx" },
    { q: "apaga o último café", check: r => r.pendingAction?.kind === "delete_tx" },
    { q: "elimina a despesa de gasóleo", check: r => r.pendingAction?.kind === "delete_tx" },
    { q: "remove a transação de google ai pro", check: r => r.pendingAction?.kind === "delete_tx" },
    { q: "anula o que fizeste", mem: { lastTopic: "budgets", lastAction: { kind: "update_budget", catId: "c_gin", title: "Orçamento de Ginásio", summary: "35€", undo: async () => "ok" } }, check: r => r.pendingAction?.kind === "undo_last_action" },
    { q: "Tu definiste o limite do ginasio, quero que anules isso", check: r => r.pendingAction?.kind === "remove_budget" },

    // --- Budgets ---
    { q: "define o ginasio em 35€ por mês", mem: { lastTopic: "budgets" }, check: r => r.pendingAction?.kind === "update_budget" && r.pendingAction.fields.find(f => f.key === "budget")?.value === "35" },
    { q: "define orçamento de café para 30€", check: r => r.pendingAction?.kind === "update_budget" && r.pendingAction.fields.find(f => f.key === "budget")?.value === "30" },
    { q: "muda o limite de lazer para 100€", check: r => r.pendingAction?.kind === "update_budget" && r.pendingAction.fields.find(f => f.key === "budget")?.value === "100" },
    { q: "define orçamento para Ginásio", check: r => r.nextMemory?.pendingSlot?.kind === "set_budget_amount" },
    { q: "como estão os meus orçamentos?", check: r => /orçamento|teto|Café|Carro/i.test(r.reply) },
    { q: "estou a cumprir os limites?", check: r => /orçamento|teto|Café|Carro/i.test(r.reply) },

    // --- Portfolio & Assets ---
    { q: "o que achas do meu portfolio", check: r => /Auditoria Crítica do Teu Portfólio/i.test(r.reply) },
    { q: "analisa a minha carteira", check: r => /Auditoria Crítica do Teu Portfólio/i.test(r.reply) },
    { q: "quanto tenho em BTC?", check: r => /BTC|Bitcoin/i.test(r.reply) },
    { q: "quanto tenho em bitcoin?", check: r => /BTC|Bitcoin/i.test(r.reply) },
    { q: "quanto vale o meu portfólio?", check: r => /€/.test(r.reply) },
    { q: "comprei 100€ de BTC hoje", check: r => r.pendingAction?.kind === "portfolio_trade" },
    { q: "comprei 200€ de SXR8", check: r => r.pendingAction?.kind === "portfolio_trade" },
    { q: "vendi 50€ de BTC", check: r => r.pendingAction?.kind === "portfolio_trade" },
    { q: "como está a minha alocação?", check: r => /Crypto|ETF/i.test(r.reply) },
    { q: "estou muito exposto a crypto?", check: r => /Crypto|Bitcoin|concentração/i.test(r.reply) },

    // --- Plan, FIRE, Pensões ---
    { q: "podes me explicar o meu plano?", check: r => /O Teu Plano Financeiro Veltro PRO/i.test(r.reply) },
    { q: "qual o meu plano?", check: r => /O Teu Plano Financeiro Veltro PRO/i.test(r.reply) },
    { q: "quando atinjo o FIRE?", check: r => /FIRE|anos|meses/i.test(r.reply) },
    { q: "Qual o impacto no FIRE de poupar 100€ por mês?", check: r => /FIRE/i.test(r.reply) },
    { q: "quanto vou receber de pensão de reforma?", check: r => /Reforma PT/i.test(r.reply) },
    { q: "simula reforma antecipada aos 60 anos", check: r => /Reforma|pensão|60/i.test(r.reply) },

    // --- Auditoria Mensal & Recorrências & Diagnóstico ---
    { q: "consegues fechar a auditoria mensal deste mes de novembro por mim?", check: r => r.pendingAction?.kind === "close_monthly_audit" },
    { q: "fecha o mês de novembro", check: r => r.pendingAction?.kind === "close_monthly_audit" },
    { q: "Top recorrências", check: r => /Top Recorrências/i.test(r.reply) },
    { q: "quais são as minhas despesas recorrentes?", check: r => /Recorrências|recorrente/i.test(r.reply) },
    { q: "estou a gastar muito?", check: r => /Média mensal histórica|gastos/i.test(r.reply) },
    { q: "onde posso cortar despesas?", check: r => /€/.test(r.reply) },
    { q: "qual é o meu saldo?", check: r => /551[.,]30|2301[.,]30|saldo/i.test(r.reply) },
    { q: "quanto dinheiro tenho disponível?", check: r => /551[.,]30|2301[.,]30|disponível/i.test(r.reply) },
    { q: "qual é o meu património líquido?", check: r => /6080|6\.080|património/i.test(r.reply) },

    // --- Conversação & Edge Cases ---
    { q: "olá", check: r => !r.pendingAction && r.reply.length > 0 },
    { q: "obrigado", check: r => !r.pendingAction && r.reply.length > 0 },
    { q: "bom dia", check: r => !r.pendingAction && r.reply.length > 0 },
    { q: "ok", check: r => !r.pendingAction },
    { q: "sim", check: r => !r.pendingAction },
    { q: "não", check: r => !r.pendingAction },
    { q: "ajuda", check: r => !r.pendingAction && r.reply.length > 10 },
    { q: "o que consegues fazer?", check: r => !r.pendingAction && r.reply.length > 10 },
  ];

  // Expandir para 150+ casos com variações de maiúsculas/acentos/typos
  const extraQueries = [
    "QUANTO GASTEI NOS ULTIMOS 3 MESES",
    "quanto gastei nos últimos 3 meses",
    "Quanto gastei em Google AI Pro?",
    "quanto gastei em google ai pro",
    "quanto gastei em roupa?",
    "quanto gastei em rouoa",
    "quanto gastei em óculos?",
    "simula distribuir 300€ no portfolio",
    "Simula distribuir 300 euros no portfólio",
    "quanto tenho em S&P 500?",
    "quanto tenho em s&p500?",
    "quanto tenho em sp 500?",
    "quanto gastei em café este mês?",
    "quanto gastei em gasoleo este mes?",
    "quanto gastei em saude?",
    "quanto gastei em saúde?",
    "quanto gastei em educacao?",
    "quanto gastei em subscricoes?",
    "quanto gastei em subscrições?",
    "regista despesa de 10€ em café",
    "regista despesa de 25€ em supermercado",
    "regista despesa de 100€ em roupa",
    "paguei 15€ de uber",
    "gastei 7.50€ em almoço",
    "gastei 3,50€ em café",
    "adiciona 50€ em saúde",
    "anula a ultima transacao",
    "apaga a ultima despesa",
    "qual o saldo da conta à ordem?",
    "qual o saldo do cartão sa?",
    "qual o saldo do fundo de maneio?",
    "quanto poupei este mês?",
    "qual a minha taxa de poupança?",
    "como está a minha saúde financeira?",
    "dá-me um resumo financeiro",
    "qual o meu objetivo de fundo de maneio?",
    "quanto falta para o fundo de maneio?",
    "quanto tenho investido?",
    "qual o lucro do meu portfólio?",
    "qual a rentabilidade da minha carteira?",
    "quanto tenho em ETF?",
    "quanto tenho em Crypto?",
    "devo investir mais em ETF?",
    "qual a tua opiniao?",
    "o que sugeres fazer?",
    "podes ajudar-me a poupar?",
    "quais foram os meus maiores gastos?",
    "onde gastei mais dinheiro?",
    "quanto gastei no mês de outubro?",
    "quanto gastei em setembro?",
    "quanto gastei em agosto?",
    "quanto gastei em novembro?",
    "fecha a auditoria de novembro",
    "fechar auditoria mensal",
    "explica o meu plano financeiro",
    "como funciona o meu plano?",
    "quanto vou ter aos 65 anos?",
    "simula poupar mais 200€ por mês",
    "simula investir 500€ por mês",
    "qual a minha idade de reforma?",
  ];

  for (const q of extraQueries) {
    cases.push({
      q,
      check: r => typeof r.reply === "string" && r.reply.length > 0,
    });
  }

  assert.ok(cases.length >= 150, `Esperava >= 150 casos, tenho ${cases.length}`);

  const failures = [];
  for (const c of cases) {
    const res = evaluateCopilotInput(c.q, ADV_CTX, ADV_DB, null, null, c.mem || {});
    let ok = false;
    try {
      ok = Boolean(c.check(res));
    } catch {
      ok = false;
    }
    if (!ok) {
      failures.push({
        q: c.q,
        pendingAction: res.pendingAction?.kind || null,
        replyPreview: (res.reply || "").slice(0, 140).replace(/\n/g, " "),
      });
    }
  }

  assert.equal(
    failures.length,
    0,
    `${failures.length}/${cases.length} casos falharam:\n` +
      failures.map(f => `- "${f.q}" -> action=${f.pendingAction}, reply="${f.replyPreview}"`).join("\n")
  );
});
