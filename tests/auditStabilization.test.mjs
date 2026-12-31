import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";
import {
  buildFifoTaxLots,
  buildPortfolioSnapshots,
  calcPortfolioReturns,
  calcXirr,
  calcBandRebalance,
  normalizeAssetClass,
} from "../src/engine/portfolioStore.ts";
import {
  analyzePriceSeries,
  analyzePortfolioHealth,
  calcTaxOpportunitiesPT,
} from "../src/engine/marketAnalytics.ts";
import {
  calcPosicaoFromTransacoes,
  calcFIREMetrics,
  calcVaR,
  calcEfficientFrontier,
  runPlan,
} from "../src/engine/index.ts";
import { parseCsvStatement, dedupeTransactions } from "../src/utils/statementParser.ts";
import { getAlerta } from "../src/pages/portfolioHelpers.js";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { normalizeQuoteToEur } = require("../electron/market.js");
const { mapCategoryToTrackerBucket } = require("../electron/sqlite.js");

function createMinimalCashboardDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE accounts (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT, balance REAL DEFAULT 0, currency TEXT DEFAULT 'EUR', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE categories (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT, budget REAL DEFAULT 0, color TEXT, icon TEXT);
    CREATE TABLE goals (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, target_amount REAL, current_amount REAL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE rules (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, condition_field TEXT, condition_operator TEXT, condition_value TEXT, action_type TEXT, action_value TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE transactions (id TEXT PRIMARY KEY, user_id TEXT, account_id TEXT, amount REAL, type TEXT, category TEXT, description TEXT, date TEXT, is_recurring INTEGER DEFAULT 0, recurring_interval TEXT, to_account_id TEXT, notes TEXT, tags TEXT, is_amortized INTEGER DEFAULT 0, total_units REAL, unit_type TEXT, amortization_start TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO accounts (id, user_id, name, type, balance) VALUES ('acc-1', 'u1', 'Conta Ordem', 'checking', 1000);
    INSERT INTO categories (id, user_id, name, type, budget) VALUES ('cat-1', 'u1', 'Supermercado', 'expense', 300);
  `);
  db.close();
}

// ── GRUPO 1: Encriptação SQLite E2E (P0-01), Lockout PIN & Fail-Closed IPC (P2-02) ──
test("P0-01 & P2-02: security-enable-encryption cifra cashboard.db para .db.enc, bloqueia IPC quando trancado e fail-closed sem senderFrame", async () => {
  const h2 = loadElectronHarness({
    initialData: { sal: 1500, portfolio_posicoes: [] },
  });
  const dbPath = path.join(h2.tmpDir, "cashboard.db");
  const encPath = `${dbPath}.enc`;

  try {
    try {
      createMinimalCashboardDb(dbPath);
      await h2.triggerReady();

      // Fail-closed sem senderFrame
      const loadHandler = h2.ipcHandlers.get("load-data");
      await assert.rejects(() => loadHandler({ sender: null }), /Untrusted IPC sender frame/);

      // Define PIN e ativa encriptação
      const setRes = await h2.invokeIpc("security-set-pin", "2468");
      assert.equal(setRes.ok, true);
      const encRes = await h2.invokeIpc("security-enable-encryption", "2468");
      assert.equal(encRes.ok, true);
      assert.equal(fs.existsSync(encPath), true, "cashboard.db.enc deve ser criado");
      assert.equal(fs.existsSync(dbPath), false, "cashboard.db em texto simples deve ser removido");

      // Bloqueia sessão -> cashboard-load deve recusar leitura
      await h2.invokeIpc("security-lock");
      const lockedLoad = await h2.invokeIpc("cashboard-load");
      assert.equal(lockedLoad.locked, true);
      assert.equal(lockedLoad.accounts.length, 0);

      // PIN errado 5x ativa lockout e persiste em .veltro-lockout.json
      for (let i = 0; i < 5; i++) {
        const bad = await h2.invokeIpc("security-verify-pin", "0000");
        assert.equal(bad.ok, false);
      }
      const lockedOut = await h2.invokeIpc("security-verify-pin", "2468");
      assert.equal(lockedOut.locked, true);
      assert.equal(fs.existsSync(path.join(h2.tmpDir, ".veltro-lockout.json")), true);
    } finally {
      h2.cleanup();
    }
  } finally {}
});

// ── GRUPO 2: Fiscalidade IRS PT CIRS (P0-02, P0-03, P0-04, P1-11) ──────────
test("P0-02/03/04: FIFO com comissões Art. 51.º, Anexo G vs G1, Cat. E sem Lei 31/2024, dividendos ignorados e ring-fencing Art. 55.º", () => {
  const assets = [
    {
      id: "btc",
      nome: "Bitcoin",
      ticker: "BTC-EUR",
      categoria: "Crypto",
      classe: "Crypto",
      moeda: "EUR",
      quantidade: 0.5,
      precoMedio: 40000,
      precoActual: 60000,
      transacoes: [
        { id: "c1", tipo: "compra", quantidade: 0.5, preco: 30000, custos: 20, data: "2024-01-10" },
        { id: "c2", tipo: "compra", quantidade: 0.5, preco: 50000, custos: 30, data: "2026-06-01" },
        // Vende 0.7 -> consome 0.5 de c1 (≥365d -> Anexo G1 isento) + 0.2 de c2 (<365d -> Anexo G tributável)
        { id: "v1", tipo: "venda", quantidade: 0.7, preco: 60000, custos: 70, data: "2026-10-01" },
      ],
    },
    {
      id: "ca",
      nome: "Certificados de Aforro Série F",
      ticker: "CA-F",
      categoria: "Obrigações",
      classe: "Obrigacoes",
      moeda: "EUR",
      quantidade: 100,
      precoMedio: 10,
      precoActual: 12,
      transacoes: [
        { id: "ca1", tipo: "compra", quantidade: 100, preco: 10, data: "2018-01-01" },
      ],
    },
    {
      id: "etf",
      nome: "MSCI World",
      ticker: "IWDA.AS",
      categoria: "ETF",
      classe: "ETF",
      moeda: "EUR",
      quantidade: 10,
      precoMedio: 100,
      precoActual: 80,
      transacoes: [
        { id: "e1", tipo: "compra", quantidade: 10, preco: 100, data: "2026-03-01" },
      ],
    },
  ];

  const { openLots, realizedDisposals } = buildFifoTaxLots(assets, new Date("2026-12-20T00:00:00Z"));
  assert.equal(realizedDisposals.length, 2);
  // 1.ª parcela: lote 2024 (≥365d) -> Anexo G1, imposto 0
  assert.equal(realizedDisposals[0].anexo, "G1");
  assert.equal(realizedDisposals[0].isento365d, true);
  assert.equal(realizedDisposals[0].impostoEstimado, 0);
  // 2.ª parcela: lote 2026 (<365d) -> Anexo G, 28% com dedução proporcional de comissões (Art. 51.º)
  assert.equal(realizedDisposals[1].anexo, "G");
  assert.equal(realizedDisposals[1].isento365d, false);
  // ganho bruto = 0.2*(60000-50000) = 2000; custo acq prop = (0.2/0.5)*30 = 12; custo venda prop = (0.2/0.7)*70 = 20 -> ganho líquido = 1968
  assert.ok(Math.abs(realizedDisposals[1].ganho - 1968) < 0.05);

  // Certificados de Aforro (Cat. E): detido >8 anos mas taxa mantém-se 28% (sem desconto Lei 31/2024)
  const caLot = openLots.find(l => l.ticker === "CA-F");
  assert.equal(caLot.taxaIrsAplicavel, 0.28);

  // calcPosicaoFromTransacoes ignora dividendos
  const posWithDiv = calcPosicaoFromTransacoes([
    { tipo: "compra", quantidade: 10, preco: 100, data: "2026-01-01" },
    { tipo: "dividendo", quantidade: 1, preco: 50, data: "2026-06-01" },
  ]);
  assert.equal(posWithDiv.quantidade, 10);
  assert.equal(posWithDiv.precoMedio, 100);

  // Ring-fencing (Art. 55.º n.º 1 al. d) CIRS): perda em ETF NÃO abate ganho realizado em Crypto
  const taxOpps = calcTaxOpportunitiesPT([], new Date("2026-12-20T00:00:00Z"), {
    taxLots: openLots,
    realizedDisposals,
    anoFiscal: 2026,
  });
  const etfHarvest = taxOpps.harvesting.find(h => h.ticker === "IWDA.AS");
  assert.ok(etfHarvest);
  assert.equal(etfHarvest.poupancaIrs28, 0, "Perda de ETF não pode abater ganho Crypto (ring-fencing)");
  assert.ok(etfHarvest.poupancaReporte5Anos > 0, "Deve indicar reporte potencial a 5 anos");
  assert.ok(taxOpps.avisoEnglobamento && taxOpps.avisoEnglobamento.toLowerCase().includes("englobamento"));
});

// ── GRUPO 3: Multimoeda EUR/USD/GBP/GBp (P0-05) ────────────────────────────
test("P0-05: normalizeQuoteToEur converte USD, GBP e GBp (pence ÷ 100) para EUR corretamente", () => {
  const eur = normalizeQuoteToEur(100, "EUR", 1);
  assert.equal(eur.priceEur, 100);

  const usd = normalizeQuoteToEur(108, "USD", 1 / 1.08);
  assert.ok(Math.abs(usd.priceEur - 100) < 1e-6);
  assert.equal(usd.originalCurrency, "USD");

  // GBp (London Stock Exchange pence): 5000 pence = £50 = €59 a 1.18 EUR/GBP (rate já /100 = 0.0118)
  const gbpPence = normalizeQuoteToEur(5000, "GBp", 0.0118);
  assert.ok(Math.abs(gbpPence.priceEur - 59) < 1e-6);
  assert.equal(gbpPence.originalCurrency, "GBp");

  // Fallback GBp sem rate explícito também divide por 100
  const gbpFallback = normalizeQuoteToEur(1000, "GBp");
  assert.ok(gbpFallback.priceEur > 5 && gbpFallback.priceEur < 20);
});

// ── GRUPO 4: Parser CSV PT + Dedupe Multiset + Batch SQLite (P0-07/08/09) ──
test("P0-07/08/09: parseCsvStatement salta preâmbulo PT, dedupeTransactions preserva 2 compras legítimas no mesmo dia e cashboard-add-tx-batch é atómico", async () => {
  const csvCgd = [
    "Caixa Geral de Depósitos — Extrato de Movimentos",
    "Conta: PT50 0035 0000 0000 0000 1234 5",
    "Período: 01/12/2026 a 31/12/2026",
    "Data mov.;Data valor;Descrição;Débito;Crédito;Saldo",
    "05/12/2026;05/12/2026;Café Central;1,20;;998,80",
    "05/12/2026;05/12/2026;Café Central;1,20;;997,60",
    "10/12/2026;10/12/2026;Salário Empresa;;1.500,00;2.497,60",
  ].join("\n");

  const parsed = parseCsvStatement(csvCgd);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].description, "Café Central");
  assert.equal(parsed[0].amount, -1.2);
  assert.equal(parsed[2].amount, 1500);

  // Multiset dedupe: 2 cafés idênticos no mesmo dia passam ambos quando existing está vazio
  const d1 = dedupeTransactions(parsed, [], { accountId: "acc-1" });
  assert.equal(d1.unique.length, 3);
  assert.equal(d1.duplicates.length, 0);

  // Se 1 café já existe na acc-1, apenas 1 dos 2 cafés é marcado duplicado
  const d2 = dedupeTransactions(parsed, [
    { date: "2026-12-05", description: "Café Central", amount: -1.2, account_id: "acc-1" },
  ], { accountId: "acc-1" });
  assert.equal(d2.unique.length, 2);
  assert.equal(d2.duplicates.length, 1);

  // Se o café existente é de OUTRA conta (acc-2), não marca duplicado na acc-1
  const d3 = dedupeTransactions(parsed, [
    { date: "2026-12-05", description: "Café Central", amount: -1.2, account_id: "acc-2" },
  ], { accountId: "acc-1" });
  assert.equal(d3.unique.length, 3);

  // cashboard-add-tx-batch atómico + fitid + cashboard-save-rule update + cashboard-delete-account block
  const h2 = loadElectronHarness({ initialData: {} });
  const dbPath = path.join(h2.tmpDir, "cashboard.db");
  try {
    createMinimalCashboardDb(dbPath);
    await h2.triggerReady();
    const batchRes = await h2.invokeIpc("cashboard-add-tx-batch", [
      { type: "expense", amount: 12.5, description: "Almoço", date: "2026-12-05", account_id: "acc-1", fitid: "OFX-100" },
      { type: "income", amount: 100, description: "Reembolso", date: "2026-12-06", account_id: "acc-1", fitid: "OFX-101" },
    ]);
    assert.equal(batchRes.ok, true);
    assert.equal(batchRes.count, 2);

    const loaded = await h2.invokeIpc("cashboard-load");
    assert.equal(loaded.transactions.length, 2);
    assert.equal(loaded.accounts[0].balance, 1087.5);
    assert.ok(loaded.transactions.some(t => t.fitid === "OFX-100"));

    // P1-04: Bloquear eliminação de conta com transações
    const delAcc = await h2.invokeIpc("cashboard-delete-account", "acc-1");
    assert.equal(delAcc.ok, false);

    // P1-03: Editar regra existente sem UNIQUE constraint failed
    const r1 = await h2.invokeIpc("cashboard-save-rule", {
      id: "rule-1",
      name: "Pingo Doce",
      condition_value: "pingo",
      action_value: "cat-1",
    });
    assert.equal(r1.ok, true);
    const r2 = await h2.invokeIpc("cashboard-save-rule", {
      id: "rule-1",
      name: "Pingo Doce Atualizada",
      condition_value: "pingo doce",
      action_value: "cat-1",
    });
    assert.equal(r2.ok, true);
  } finally {
    h2.cleanup();
  }
});

// ── GRUPO 5: Relatório FIRE Metrics & Categorias PT (P1-02, P1-09) ─────────
test("P1-02 & P1-09: calcFIREMetrics usa desp_real como fallback e mapCategoryToTrackerBucket mapeia categorias PT reais", () => {
  const plan = runPlan({ sal: 2000, desp: 1000 });
  const realData = { 1: { sal_real: 2000, desp_real: 1000, fm: 500, sp: 500 } };
  const metrics = calcFIREMetrics(realData, plan, 2000, 1000);
  const taxaPct = metrics.avgSavingsRate * 100;
  assert.ok(taxaPct < 99, `Taxa de poupança não pode ser 100% quando desp_real=1000 (recebido: ${taxaPct})`);
  assert.equal(Math.round(taxaPct), 50);

  assert.equal(mapCategoryToTrackerBucket("Habitação & Contas"), "d_renda");
  assert.equal(mapCategoryToTrackerBucket("Lazer & Restaurantes"), "d_lazer");
  assert.equal(mapCategoryToTrackerBucket("Saúde & Ginásio"), "d_saude");
  assert.equal(mapCategoryToTrackerBucket("Supermercado"), "d_alimentacao");
  assert.equal(mapCategoryToTrackerBucket("Combustível"), "d_transporte");
  assert.equal(mapCategoryToTrackerBucket("Subscrições"), "d_lazer");
});

// ── GRUPO 6: Analytics Quantitativo & Caps (P1-12, P1-13, P1-14, P2-06) ────
test("P1-12/13/14 & P2-06: XIRR real, TWR sem troca, periodsPerYear semanal, VaR <= 100%, EfficientFrontier e isenção HHI de ETFs amplos", () => {
  // XIRR: -1000 em 2025-01-01 -> +1100 em 2026-01-01 (~10% anualizado)
  const r = calcXirr([
    { date: "2025-01-01", amount: -1000 },
    { date: "2026-01-01", amount: 1100 },
  ]);
  assert.ok(r != null && Math.abs(r - 0.10) < 0.005);

  // TWR ignora trocas/ajustes no flowByDate
  const snaps = buildPortfolioSnapshots(
    [{ data: "2026-01-01", valor: 1000 }, { data: "2026-02-01", valor: 1100 }],
    [{ id: "a1", ticker: "BTC-EUR", nome: "BTC", categoria: "Crypto", classe: "Crypto", moeda: "EUR", quantidade: 1, precoMedio: 1000, precoActual: 1100, transacoes: [{ tipo: "troca", quantidade: 1, preco: 1000, data: "2026-01-15" }] }]
  );
  assert.equal(snaps[1].netFlow, 0);

  // analyzePriceSeries: série semanal (delta 7d -> periodsPerYear = 52) dá vol muito menor que diária (252)
  const weeklyPts = Array.from({ length: 20 }, (_, i) => {
    const dt = new Date(Date.UTC(2026, 0, 1 + i * 7)).toISOString().slice(0, 10);
    return { date: dt, price: 100 * (1 + (i % 2 === 0 ? 0.01 : -0.005)) };
  });
  const dailyPts = Array.from({ length: 20 }, (_, i) => {
    const dt = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    return { date: dt, price: 100 * (1 + (i % 2 === 0 ? 0.01 : -0.005)) };
  });
  const wAn = analyzePriceSeries(weeklyPts);
  const dAn = analyzePriceSeries(dailyPts);
  assert.ok(wAn.volAnnualPct < dAn.volAnnualPct * 0.6);

  // VaR limitado a <= 100%
  const extremeHist = [
    { data: "2026-01-01", twrIndex: 100 },
    { data: "2026-01-02", twrIndex: 20 },
    { data: "2026-01-03", twrIndex: 150 },
    { data: "2026-01-04", twrIndex: 10 },
    { data: "2026-01-05", twrIndex: 120 },
    { data: "2026-01-06", twrIndex: 15 },
  ];
  const v = calcVaR(extremeHist, 10000);
  assert.ok(v.var30dPct <= 100);
  assert.ok(v.var30dEur <= 10000);

  // Efficient Frontier: carteira 100% ETF não atribui 15% vol a Crypto
  const ef = calcEfficientFrontier(
    [{ ticker: "VWCE.DE", categoria: "ETF", quantidade: 100, precoActual: 120 }],
    [{ data: "2026-01-01", valor: 12000 }, { data: "2026-01-02", valor: 12050 }, { data: "2026-01-03", valor: 12020 }, { data: "2026-01-04", valor: 12080 }, { data: "2026-01-05", valor: 12090 }, { data: "2026-01-06", valor: 12100 }, { data: "2026-01-07", valor: 12120 }],
    0.08
  );
  const cryptoPt = ef.points.find(p => p.label === "100% Crypto");
  assert.ok(cryptoPt.risk >= 0.5, "100% Crypto deve manter volatilidade típica de cripto (~65%) mesmo numa carteira 100% ETF");

  // analyzePortfolioHealth: 100% VWCE.DE (ETF global amplo) não sofre penalização severa single-stock
  const hVwce = analyzePortfolioHealth(
    [{ ticker: "VWCE.DE", nome: "Vanguard FTSE All-World", categoria: "ETF", current: 10000, invested: 9000, pl: 1000 }],
    { ETF: 100 }
  );
  assert.ok(hVwce.score >= 90, `100% VWCE.DE devia ter score >= 90 (recebido: ${hVwce.score})`);

  // calcBandRebalance respeita capCryptoPct
  const reb = calcBandRebalance(
    [
      { id: "1", ticker: "VWCE.DE", nome: "ETF", categoria: "ETF", classe: "ETF", moeda: "EUR", quantidade: 70, precoMedio: 100, precoActual: 100, transacoes: [] },
      { id: "2", ticker: "BTC-EUR", nome: "BTC", categoria: "Crypto", classe: "Crypto", moeda: "EUR", quantidade: 30, precoMedio: 100, precoActual: 100, transacoes: [] },
    ],
    { alvosPorClasse: { ETF: 60, Crypto: 40 }, bandaToleranciaPct: 5, capAtivoPct: 80, capCryptoPct: 25, modoRebalanceamento: "aporte" },
    1000
  );
  assert.ok(reb.capAlerts.length >= 1);
  assert.equal(reb.aportePlan.some(a => a.categoria === "Crypto"), false, "Não deve alocar novo aporte para Crypto acima de capCryptoPct");
});

// ── GRUPO 7: Limpeza P3-01 (getAlerta com cor e label) ─────────────────────
test("P3-01: getAlerta devolve cor e label definidos", () => {
  const up = getAlerta({ precoActual: 120, precoAlvoCima: 110 });
  assert.equal(up.tipo, "cima");
  assert.ok(up.cor && up.label);
  const down = getAlerta({ precoActual: 80, precoAlvoBaixo: 90 });
  assert.equal(down.tipo, "baixo");
  assert.ok(down.cor && down.label);
});
