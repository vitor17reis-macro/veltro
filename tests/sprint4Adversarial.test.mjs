import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";
import * as engine from "../src/engine/index.ts";
import { parseCsvStatement } from "../src/utils/statementParser.js";

const require = createRequire(import.meta.url);
const { normalizeQuoteToEur } = require("../electron/market.js");

function seedFullCashboardDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE kv_store (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE accounts (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT, balance REAL DEFAULT 0, currency TEXT DEFAULT 'EUR', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE categories (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT, budget REAL DEFAULT 0, color TEXT, icon TEXT);
    CREATE TABLE goals (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, target_amount REAL, current_amount REAL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE rules (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, condition_field TEXT, condition_operator TEXT, condition_value TEXT, action_type TEXT, action_value TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE transactions (id TEXT PRIMARY KEY, user_id TEXT, account_id TEXT, amount REAL, type TEXT, category TEXT, description TEXT, date TEXT, is_recurring INTEGER DEFAULT 0, recurring_interval TEXT, to_account_id TEXT, notes TEXT, tags TEXT, is_amortized INTEGER DEFAULT 0, total_units REAL, unit_type TEXT, amortization_start TEXT, fitid TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO kv_store (key, value) VALUES ('app_state', '{"sal":1850,"desp":720}');
    INSERT INTO accounts (id, user_id, name, type, balance) VALUES ('acc-main', 'u1', 'Conta Ordem', 'checking', 2345.67);
    INSERT INTO accounts (id, user_id, name, type, balance) VALUES ('acc-empty', 'u1', 'Conta Vazia', 'savings', 0);
    INSERT INTO categories (id, user_id, name, type, budget) VALUES ('cat-food', 'u1', 'Supermercado', 'expense', 350.00);
    INSERT INTO transactions (id, user_id, account_id, amount, type, category, description, date) VALUES ('tx-1', 'u1', 'acc-main', 45.67, 'expense', 'Supermercado', 'Pingo Doce', '2026-12-10');
    INSERT INTO rules (id, user_id, name, condition_field, condition_operator, condition_value, action_type, action_value, is_active, created_at) VALUES ('rule-1', 'u1', 'Regra Pingo', 'description', 'contains', 'pingo', 'set_category', 'Supermercado', 1, '2026-01-15T10:00:00.000Z');
  `);
  db.close();
}

// 1. Roundtrip completo de encriptação SQLite
test("Sprint 4: roundtrip completo SQLite (enable -> cleanup WAL/SHM/BAK -> locked -> unlock -> backup -> disable)", async () => {
  const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-s4-bak-"));
  const backupOut = path.join(backupDir, "backup.enc");
  const h = loadElectronHarness({
    initialData: { sal: 1850, desp: 720, portfolio_posicoes: [] },
    dialogSaveResult: { canceled: false, filePath: backupOut },
  });
  const dbPath = path.join(h.tmpDir, "cashboard.db");
  const encPath = `${dbPath}.enc`;
  const preBakPath = path.join(h.tmpDir, "dados.json.pre-sqlite.bak");

  try {
    seedFullCashboardDb(dbPath);
    fs.writeFileSync(preBakPath, JSON.stringify({ legacy: true }), "utf8");
    await h.triggerReady();

    assert.equal((await h.invokeIpc("security-set-pin", "4321")).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", "4321")).ok, true);

    assert.equal(fs.existsSync(encPath), true, ".db.enc deve existir");
    assert.equal(fs.existsSync(dbPath), false, ".db em texto simples deve ser removido");
    assert.equal(fs.existsSync(`${dbPath}-wal`), false, "-wal deve ser removido");
    assert.equal(fs.existsSync(`${dbPath}-shm`), false, "-shm deve ser removido");
    assert.equal(fs.existsSync(preBakPath), false, ".pre-sqlite.bak deve ser removido");

    // Bloqueia e verifica recusa
    await h.invokeIpc("security-lock");
    const lockedRes = await h.invokeIpc("cashboard-load");
    assert.equal(lockedRes.locked, true);
    assert.equal(lockedRes.accounts.length, 0);

    // Desbloqueia com PIN e valida integridade ao cêntimo
    const unlockRes = await h.invokeIpc("security-verify-pin", "4321");
    assert.equal(unlockRes.ok, true);
    const loaded = await h.invokeIpc("cashboard-load");
    assert.equal(loaded.locked, undefined);
    const mainAcc = loaded.accounts.find((a) => a.id === "acc-main");
    assert.ok(mainAcc && Math.abs(mainAcc.balance - 2345.67) < 1e-9);
    const tx1 = loaded.transactions.find((t) => t.id === "tx-1");
    assert.ok(tx1 && Math.abs(tx1.amount - 45.67) < 1e-9);

    // Exporta backup encriptado
    const bakRes = await h.invokeIpc("export-encrypted-backup");
    assert.equal(bakRes.ok, true);
    assert.equal(fs.existsSync(backupOut), true);

    // Desativa encriptação e valida restauração ao cêntimo
    const disRes = await h.invokeIpc("security-disable-encryption", "4321");
    assert.equal(disRes.ok, true);
    assert.equal(fs.existsSync(dbPath), true, "cashboard.db deve ser restaurado");
    assert.equal(fs.existsSync(encPath), false, ".db.enc deve ser removido");

    const restoredDb = new DatabaseSync(dbPath);
    const row = restoredDb.prepare("SELECT balance FROM accounts WHERE id = 'acc-main'").get();
    assert.ok(row && Math.abs(row.balance - 2345.67) < 1e-9);
    restoredDb.close();
  } finally {
    try { fs.rmSync(backupDir, { recursive: true, force: true }); } catch {}
    h.cleanup();
  }
});

// 2. Fixtures reais de CSV bancários PT (5 bancos)
test("Sprint 4: parseCsvStatement suporta 5 bancos PT (CGD, Millennium BCP, ActivoBank, BPI, Santander) incl. Windows-1252", () => {
  const fixtures = {
    CGD: [
      "Caixa Geral de Depósitos",
      "Consulta de Movimentos",
      "Conta: PT50 0035 0000 0000 0000 0001 1",
      "De: 01/12/2026  Até: 31/12/2026",
      "Data mov.;Data valor;Descrição;Débito;Crédito;Saldo",
      "02/12/2026;02/12/2026;Continente Modelo;62,45;;1.200,00",
      "15/12/2026;15/12/2026;Transferência Salário;;1.850,00;3.050,00",
    ].join("\n"),
    Millennium: [
      "Millennium BCP — Extrato",
      "Titular: Teste",
      "IBAN: PT50 0033 0000 0000 0000 0002 2",
      "Moeda: EUR",
      "Data Lançamento;Data Valor;Descrição;Montante;Tipo",
      "03/12/2026;03/12/2026;COMPRA ELEC 1234 EDP;-58,90;DÉBITO",
      "20/12/2026;20/12/2026;CREDITO REEMBOLSO;120,00;CRÉDITO",
    ].join("\n"),
    ActivoBank: [
      "ActivoBank",
      "Extrato de Conta à Ordem",
      "Cliente: 000000",
      "Período: Dezembro 2026",
      "Data Movimento;Data Valor;Descritivo;Valor;Saldo",
      "04/12/2026;04/12/2026;Pingo Doce Telheiras;-34,12;965,88",
      "22/12/2026;22/12/2026;Juros Depósito;12,34;978,22",
    ].join("\n"),
    BPI: [
      "Banco BPI",
      "Movimentos de Conta",
      "Conta Nº 000123456",
      "Data da Exportação: 30/12/2026",
      "Data;Data Valor;Descrição do Movimento;Valor em EUR",
      "05/12/2026;05/12/2026;Farmácia Avenida;-18,50",
      "23/12/2026;23/12/2026;Vencimento Dezembro;1.900,00",
    ].join("\n"),
    Santander: [
      "Banco Santander Totta",
      "Histórico de Movimentos",
      "Conta Ordem: PT50 0018 0000 0000 0000 0005 5",
      "Intervalo: 01/12/2026 a 31/12/2026",
      "Data Operação;Data Valor;Descrição;Débito;Crédito",
      "06/12/2026;06/12/2026;Galp Energia;45,00;",
      "24/12/2026;24/12/2026;Abono;;250,00",
    ].join("\n"),
  };

  for (const [bank, csv] of Object.entries(fixtures)) {
    const parsed = parseCsvStatement(csv);
    assert.equal(parsed.length, 2, `${bank}: esperados 2 movimentos`);
    assert.ok(parsed[0].amount < 0, `${bank}: primeiro movimento deve ser débito negativo`);
    assert.ok(parsed[1].amount > 0, `${bank}: segundo movimento deve ser crédito positivo`);
    assert.ok(parsed[0].description.length > 0, `${bank}: descrição não pode estar vazia`);
  }

  // Teste explícito de descodificação Windows-1252 (ex.: 'Café' = 0xE9, 'Crédito' = 0xE9)
  const latin1Bytes = Buffer.from(
    "Data Movimento;Data Valor;Descritivo;Valor\n07/12/2026;07/12/2026;Caf\xe9 Central;-2,40\n",
    "latin1"
  );
  const decoded = new TextDecoder("windows-1252").decode(latin1Bytes);
  const parsedWin1252 = parseCsvStatement(decoded);
  assert.equal(parsedWin1252.length, 1);
  assert.equal(parsedWin1252[0].description, "Café Central");
  assert.equal(parsedWin1252[0].amount, -2.4);
});

// 3. Multimoeda ponta a ponta (MSFT USD, IWDA.AS EUR, VUAA.L GBp, BTC-USD)
test("Sprint 4: normalização multimoeda MSFT (USD), IWDA.AS (EUR), VUAA.L (GBp ÷ 100) e BTC-USD", () => {
  const eur = normalizeQuoteToEur(105.5, "EUR", 1);
  assert.equal(eur.priceEur, 105.5);
  assert.equal(eur.originalCurrency, "EUR");

  const msft = normalizeQuoteToEur(420.0, "USD", 1 / 1.05);
  assert.ok(Math.abs(msft.priceEur - 400.0) < 1e-6);
  assert.equal(msft.originalCurrency, "USD");

  // VUAA.L em GBp (pence): 8500 GBp = £85.00 ≈ €100.30 a 1.18 EUR/GBP (rate 0.0118)
  const vuaa = normalizeQuoteToEur(8500, "GBp", 0.0118);
  assert.ok(Math.abs(vuaa.priceEur - 100.3) < 1e-6);
  assert.equal(vuaa.originalCurrency, "GBp");

  const btcUsd = normalizeQuoteToEur(95000, "USD", 1 / 1.05);
  assert.ok(btcUsd.priceEur > 80000 && btcUsd.priceEur < 95000);
});

// 4. Edição de regra existente + bloqueio de delete-account com transações
test("Sprint 4: cashboard-save-rule preserva created_at/is_active e delete-account bloqueia conta com transações", async () => {
  const h = loadElectronHarness({ initialData: {} });
  const dbPath = path.join(h.tmpDir, "cashboard.db");
  try {
    seedFullCashboardDb(dbPath);
    await h.triggerReady();

    // Editar regra existente com id
    const saveRes = await h.invokeIpc("cashboard-save-rule", {
      id: "rule-1",
      name: "Regra Pingo Editada",
      keyword: "pingo doce",
      categoryId: "cat-food",
    });
    assert.equal(saveRes.ok, true);

    const db = new DatabaseSync(dbPath);
    const rule = db.prepare("SELECT name, is_active, created_at FROM rules WHERE id = 'rule-1'").get();
    db.close();
    assert.equal(rule.name, "Regra Pingo Editada");
    assert.equal(rule.is_active, 1);
    assert.equal(rule.created_at, "2026-01-15T10:00:00.000Z");

    // Conta com transações -> bloqueada
    const delBusy = await h.invokeIpc("cashboard-delete-account", "acc-main");
    assert.equal(delBusy.ok, false);

    // Conta vazia -> apagada
    const delEmpty = await h.invokeIpc("cashboard-delete-account", "acc-empty");
    assert.equal(delEmpty.ok, true);
  } finally {
    h.cleanup();
  }
});

// 5. Contrato do barrel file src/engine/index.js pós-desmonolitização
test("Sprint 4: barrel src/engine/index.js exporta toda a API pública e remove calcImpactoFiscal legado", () => {
  const expectedExports = [
    "setCurrencySymbol", "ff", "ff2", "fmt", "setDateFormatPref", "fData", "pp", "ppI", "f3", "MO",
    "setPlanStartPref", "mLabel", "setBirthDatePref", "idadeNoMes",
    "runPlan", "runPlanWithRegimes", "runScenarios", "calcFIREDistribution", "calcInflationAdjusted",
    "calcRetirementComparison", "calcSequenceRisk",
    "calcScore", "calcFIREMetrics", "calcFIREVelocity", "calcCrossover", "calcResilience",
    "calcDespesasFIRECost", "calcSavingsEfficiency", "calcDespesasAnalysis", "calcMonteCarloFIRE",
    "calcCoastFire", "calcRecuperarAtraso", "calcFatorAporteParaProbabilidade", "calcMonteCarloSensibilidade",
    "calcLifestyleCreep", "calcCategoryHeatmap", "calcFIRESensitivity", "calcFMProjectedRunway",
    "calcTargetProjection", "calcPlanAccuracy", "calcCashflowVolatility", "getAlerts",
    "calcShadowPortfolio", "calcMaxDrawdown", "calcVaR", "calcRecoveryTime", "calcCorrelationMatrix",
    "calcFIREContribution", "calcCoreVsSatellite", "calcPosicaoFromTransacoes", "calcMaisValiasRealizadas",
    "calcRebalanceamento", "calcBreakevenTimeline", "calcPLDistribution", "calcEfficientFrontier",
    "simularPensaoPortugal", "PT_PENSION_CONSTANTS",
  ];
  for (const name of expectedExports) {
    assert.ok(name in engine, `Export em falta no barrel src/engine/index.js: ${name}`);
  }
  assert.equal("calcImpactoFiscal" in engine, false, "calcImpactoFiscal legado deve ter sido removido");
});
