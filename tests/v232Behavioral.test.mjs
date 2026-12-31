import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";
import { parseBrokerStatement } from "../src/utils/brokerStatementParser.ts";
import {
  buildAnexoJCsv,
  buildMaisValiasCsv,
  mergeBrokerTransactionsIntoPositions,
} from "../src/utils/irsExportUtils.ts";
import {
  calcMaisValiasRealizadas,
  calcMaxDrawdown,
  calcVaR,
} from "../src/engine/riskAnalytics.ts";
import {
  calcBandRebalance,
  calcPortfolioReturns,
} from "../src/engine/portfolioStore.ts";
import {
  PT_PENSION_CONSTANTS,
  simularPensaoPortugal,
} from "../src/engine/pensoesPT.ts";

const require = createRequire(import.meta.url);
const { deriveKey } = require("../electron/crypto.js");
const {
  ensureKvStore,
  readKvStateFromDb,
  writeKvStateToDb,
} = require("../electron/sqlite.js");

function createCashboardDb(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 0,
      color TEXT,
      icon TEXT,
      is_primary INTEGER DEFAULT 0,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      icon TEXT,
      color TEXT,
      budget REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      date TEXT NOT NULL,
      amount REAL NOT NULL,
      type TEXT NOT NULL,
      description TEXT,
      category TEXT,
      account_id TEXT,
      to_account_id TEXT,
      is_recurring INTEGER DEFAULT 0,
      recurring_interval TEXT,
      notes TEXT,
      tags TEXT,
      is_amortized INTEGER DEFAULT 0,
      amortization_start TEXT,
      total_units INTEGER,
      unit_type TEXT,
      fitid TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      name TEXT,
      target REAL,
      current REAL,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS rules (
      id TEXT PRIMARY KEY,
      pattern TEXT,
      category_id TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT
    );
  `);
  ensureKvStore(db);
  db.close();
}

test("v2.3.2 — backups-restore-sqlite sem authPinHash e com tag GCM inválida aciona lockout após 5 tentativas", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 1800, desp: 700, portfolio_posicoes: [] },
  });
  try {
    const backupDir = path.join(h.tmpDir, "backups");
    const lockoutPath = path.join(h.tmpDir, ".veltro-lockout.json");
    fs.mkdirSync(backupDir, { recursive: true });

    // Backup .db.enc sem authPinHash/authPinSalt e com tag GCM corrompida
    const salt = crypto.randomBytes(16).toString("hex");
    const key = deriveKey("1234", salt);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encBuf = Buffer.concat([cipher.update(Buffer.from("SQLite format 3\0dummy")), cipher.final()]);
    const encPayload = {
      __encrypted: true,
      format: "sqlite-aes-256-gcm",
      salt,
      iv: iv.toString("hex"),
      authTag: Buffer.alloc(16, 0xff).toString("hex"),
      data: encBuf.toString("base64"),
    };
    const backupName = "cashboard_2026-12-30.db.enc";
    fs.writeFileSync(path.join(backupDir, backupName), JSON.stringify(encPayload), { mode: 0o600 });

    for (let i = 1; i <= 5; i++) {
      const res = await h.invokeIpc("backups-restore-sqlite", { fileName: backupName, pin: "1234" });
      assert.equal(res.ok, false, `Tentativa ${i} deve falhar fail-closed`);
      const persisted = JSON.parse(fs.readFileSync(lockoutPath, "utf8"));
      assert.equal(persisted.attempts, i);
      if (i === 5) {
        assert.ok(persisted.lockUntil > Date.now(), "5.ª tentativa deve ativar lockUntil");
      }
    }

    const sixth = await h.invokeIpc("backups-restore-sqlite", { fileName: backupName, pin: "1234" });
    assert.equal(sixth.ok, false);
    assert.equal(sixth.locked, true);
    assert.ok(sixth.retryAfterMs > 0);
  } finally {
    h.cleanup();
  }
});

test("v2.3.2 — security-enable-encryption respeita lockout e faz rollback sem deixar hybridState em erro", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2000, desp: 800, portfolio_posicoes: [] },
  });
  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const dataPath = path.join(h.tmpDir, "dados.json");
    const pin = "432199";
    assert.equal((await h.invokeIpc("security-set-pin", pin)).ok, true);

    // Simular erro na encriptação do SQLite colocando um diretório no lugar de cashboard.db
    fs.mkdirSync(dbPath, { recursive: true });
    const failRes = await h.invokeIpc("security-enable-encryption", pin);
    assert.equal(failRes.ok, false);

    // Rollback deve manter dados.json em texto simples (sem hybridState)
    const afterRollback = JSON.parse(fs.readFileSync(dataPath, "utf8"));
    assert.equal(Boolean(afterRollback.__encrypted), false);
    assert.equal(Boolean(afterRollback.encryptionEnabled), false);

    // Remover diretório simulado e validar lockout após 5 PINs errados
    fs.rmSync(dbPath, { recursive: true, force: true });
    createCashboardDb(dbPath);
    for (let i = 1; i <= 5; i++) {
      const r = await h.invokeIpc("security-enable-encryption", "000000");
      assert.equal(r.ok, false);
    }
    const duringLock = await h.invokeIpc("security-enable-encryption", pin);
    assert.equal(duringLock.ok, false);
    assert.equal(duringLock.locked, true);
  } finally {
    h.cleanup();
  }
});

test("v2.3.2 — security-disable-encryption sincroniza kv_store app_state no cashboard.db restaurado", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2500, desp: 900, portfolio_posicoes: [] },
  });
  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    createCashboardDb(dbPath);
    // Estado inicial em kv_store (sal: 1000)
    const dbInit = new DatabaseSync(dbPath);
    writeKvStateToDb(dbInit, { sal: 1000, desp: 500, portfolio_posicoes: [] }, "app_state");
    dbInit.close();

    const pin = "246810";
    assert.equal((await h.invokeIpc("security-set-pin", pin)).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", pin)).ok, true);

    // Enquanto encriptado, grava novo estado em dados.json (kv_store no .db.enc fica com sal: 1000 obsoleto)
    const current = await h.invokeIpc("load-data");
    assert.equal((await h.invokeIpc("save-data", { ...current, sal: 3333 })).ok, true);

    assert.equal((await h.invokeIpc("security-disable-encryption", pin)).ok, true);

    // Após desativar encriptação, kv_store em cashboard.db tem de refletir sal: 3333 (não o 1000 obsoleto)
    const dbAfter = new DatabaseSync(dbPath);
    const synced = readKvStateFromDb(dbAfter, "app_state");
    dbAfter.close();
    assert.equal(synced.sal, 3333);
  } finally {
    h.cleanup();
  }
});

test("v2.3.2 — cashboard-delete-tx preserva saldo em self-transfer e income com to_account_id; cashboard-delete-account falha fechado", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2000, desp: 700, portfolio_posicoes: [] },
  });
  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    createCashboardDb(dbPath);
    const db = new DatabaseSync(dbPath);
    db.exec(`
      INSERT INTO accounts (id, name, type, balance) VALUES ('acc1', 'Ordem', 'checking', 1000);
      INSERT INTO accounts (id, name, type, balance) VALUES ('acc2', 'Poupança', 'savings', 500);
    `);
    db.close();

    // Inserir e apagar self-transfer (to_account_id === account_id) deve ser inverso exato e restaurar acc1 = 1000
    const addSelf = await h.invokeIpc("cashboard-add-tx", {
      date: "2026-06-01",
      amount: 200,
      type: "transfer",
      description: "Self",
      account_id: "acc1",
      to_account_id: "acc1",
    });
    assert.equal(addSelf.ok, true);
    const rSelf = await h.invokeIpc("cashboard-delete-tx", addSelf.id);
    assert.equal(rSelf.ok, true);
    let checkDb = new DatabaseSync(dbPath);
    assert.equal(checkDb.prepare("SELECT balance FROM accounts WHERE id='acc1'").get().balance, 1000);
    checkDb.close();

    // Inserir e apagar income com to_account_id não pode tocar em acc2 (500) e restaura acc1 = 1000
    const addInc = await h.invokeIpc("cashboard-add-tx", {
      date: "2026-06-02",
      amount: 300,
      type: "income",
      description: "Salário",
      account_id: "acc1",
      to_account_id: "acc2",
    });
    assert.equal(addInc.ok, true);
    const rInc = await h.invokeIpc("cashboard-delete-tx", addInc.id);
    assert.equal(rInc.ok, true);
    checkDb = new DatabaseSync(dbPath);
    assert.equal(checkDb.prepare("SELECT balance FROM accounts WHERE id='acc1'").get().balance, 1000);
    assert.equal(checkDb.prepare("SELECT balance FROM accounts WHERE id='acc2'").get().balance, 500);
    checkDb.close();

    // Inserir nova transação em acc1 e validar bloqueio de delete-account quando contagem > 0
    checkDb = new DatabaseSync(dbPath);
    checkDb.exec(`
      INSERT INTO transactions (id, date, amount, type, description, account_id)
        VALUES ('tx_guard', '2026-06-03', 50, 'expense', 'Café', 'acc1');
    `);
    checkDb.close();
    const rBlocked = await h.invokeIpc("cashboard-delete-account", "acc1");
    assert.equal(rBlocked.ok, false);

    // Remover tabela transactions -> delete-account deve propagar erro (fail-closed) e NÃO apagar acc2
    checkDb = new DatabaseSync(dbPath);
    checkDb.exec("DROP TABLE transactions;");
    checkDb.close();
    const rFailClosed = await h.invokeIpc("cashboard-delete-account", "acc2");
    assert.equal(rFailClosed.ok, false);
    checkDb = new DatabaseSync(dbPath);
    const acc2Row = checkDb.prepare("SELECT id FROM accounts WHERE id='acc2'").get();
    checkDb.close();
    assert.equal(acc2Row?.id, "acc2");
  } finally {
    h.cleanup();
  }
});

test("v2.3.2 — brokerStatementParser: DEGIRO sem dupla contagem, Trading212 GBX÷100/FX, IBKR header dinâmico + estorno", () => {
  // 1. DEGIRO: linha de imposto sobre dividendo associa retenção sem criar 2.º dividendo com bruto = imposto
  const degiroCsv = [
    "Data;Produto;ISIN;Bolsa;Quantidade;Preço;Moeda;Total EUR;Custos de transação;Descrição",
    "15-05-2026;APPLE INC;US0378331005;NSY;0;0;EUR;100,00;0;Dividendo",
    "15-05-2026;APPLE INC;US0378331005;NSY;0;0;EUR;-15,00;0;Imposto sobre Dividendos",
  ].join("\n");
  const degRes = parseBrokerStatement(degiroCsv, { broker: "degiro" });
  assert.equal(degRes.transacoes.length, 1);
  assert.equal(degRes.transacoes[0].valorBrutoEur, 100);
  assert.equal(degRes.transacoes[0].retencaoFonteEur, 15);

  // 2. Trading 212: GBX withholding ÷ 100 e sem reutilizar rawFx quando whCur !== rawCur
  const t212Csv = [
    "Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Total (EUR),Withholding tax,Currency (Withholding tax),ID",
    "Dividend (Ordinary),2026-06-10 10:00:00,GB0002374006,DGE,Diageo,10,200,GBX,0.85,20.00,150,GBX,t212_gbx_1",
    "Dividend (Ordinary),2026-06-11 10:00:00,US5949181045,MSFT,Microsoft,5,2.00,USD,1.10,7.50,1.50,EUR,t212_fx_2",
  ].join("\n");
  const t212Res = parseBrokerStatement(t212Csv, {
    broker: "trading212",
    fxRatesToEur: { GBP: 1.2, USD: 0.9 },
  });
  assert.equal(t212Res.transacoes.length, 2);
  // 150 GBX = 1.50 GBP
  assert.equal(t212Res.transacoes[0].retencaoFonte, 1.5);
  // whCur=EUR !== rawCur=USD -> não deve dividir 1.50 por rawFx=1.10 (fica exatamente 1.50 EUR)
  assert.equal(t212Res.transacoes[1].retencaoFonteEur, 1.5);

  // 3. IBKR multi-secção: colunas reordenadas em Withholding Tax,Header e estorno positivo (+1.50)
  const ibkrCsv = [
    "Statement,Header,Field Name,Field Value",
    "Statement,Data,Title,Activity Statement",
    "Dividends,Header,Currency,Date,Description,Amount",
    "Dividends,Data,USD,2026-07-01,AAPL (US0378331005) Cash Dividend,30.00",
    "Withholding Tax,Header,Currency,Code,Date,Amount,Description",
    "Withholding Tax,Data,USD,WHT,2026-07-01,-4.50,AAPL (US0378331005) US Tax",
    "Withholding Tax,Data,USD,WHT,2026-07-01,1.50,AAPL (US0378331005) US Tax Refund",
  ].join("\n");
  const ibkrRes = parseBrokerStatement(ibkrCsv, { broker: "ibkr", fxRatesToEur: { USD: 0.9 } });
  assert.equal(ibkrRes.transacoes.length, 1);
  // -4.50 retido + 1.50 reembolsado = 3.00 líquido retido
  assert.equal(ibkrRes.transacoes[0].retencaoFonte, 3);
  assert.equal(ibkrRes.transacoes[0].retencaoFonteEur, 2.7);
});

test("v2.3.2 — irsExportUtils: recomputePositionTotals preserva ajuste e escCsv neutraliza formula injection", () => {
  const existing = [
    {
      id: "pos_aapl",
      ticker: "AAPL",
      isin: "US0378331005",
      nome: "Apple",
      categoria: "Ações",
      quantidade: 12,
      precoMedio: 100,
      transacoes: [
        { id: "t1", tipo: "compra", data: "2026-01-10", quantidade: 10, preco: 100, custos: 0 },
        { id: "t2", tipo: "ajuste", data: "2026-02-01", quantidade: 2, preco: 0, custos: 0 },
      ],
    },
  ];
  const imported = [
    {
      id: "t3",
      dedupeKey: "degiro|2026-03-01|compra|US0378331005|5.000000|120.0000",
      corretora: "degiro",
      tipo: "compra",
      data: "2026-03-01",
      ticker: "AAPL",
      isin: "US0378331005",
      nome: "Apple",
      quantidade: 5,
      preco: 120,
      comissao: 0,
      custos: 0,
      moeda: "EUR",
      valorBruto: 600,
      valorBrutoEur: 600,
      retencaoFonte: 0,
      retencaoFonteEur: 0,
      paisOrigem: "US",
      notas: "",
      nota: "",
    },
  ];
  const merged = mergeBrokerTransactionsIntoPositions(existing, imported);
  assert.equal(merged.addedCount, 1);
  // 10 (compra) + 2 (ajuste preservado) + 5 (nova compra) = 17
  assert.equal(merged.nextPositions[0].quantidade, 17);

  // Neutralização de CSV formula injection
  const csvAnexoJ = buildAnexoJCsv({
    ano: 2026,
    codigoRendimentoAT: "E11",
    totalBrutoEur: 10,
    totalRetidoEur: 1.5,
    totalLiquidoEur: 8.5,
    taxaRetencaoMediaPct: 15,
    totalPagamentos: 1,
    porPais: [
      {
        paisCodigo: "US",
        paisNome: "=CMD|'calc'!A0",
        codigoPaisAT: "840",
        codigoRendimentoAT: "E11",
        numPagamentos: 1,
        rendimentoBrutoEur: 10,
        impostoRetidoEur: 1.5,
        rendimentoLiquidoEur: 8.5,
        taxaRetencaoEfetivaPct: 15,
      },
    ],
  });
  assert.ok(csvAnexoJ.includes("'=CMD|'calc'!A0"));

  const csvMv = buildMaisValiasCsv(
    [
      {
        anexo: "G",
        ticker: "@SUM(1,2)",
        nome: "+1+1",
        dataCompra: "2026-01-01",
        dataVenda: "2026-06-01",
        diasDetencao: 151,
        quantidade: 1,
        valorRealizacao: 200,
        custoAquisicao: 100,
        comissoes: 0,
        ganho: 100,
        impostoEstimado: 28,
        regimeLabel: "-2+3",
      },
    ],
    2026,
  );
  assert.ok(csvMv.includes("'@SUM(1,2)"));
  assert.ok(csvMv.includes("'+1+1"));
  assert.ok(csvMv.includes("'-2+3"));
});

test("v2.3.2 — riskAnalytics: calcMaisValiasRealizadas ignora dividendos; calcMaxDrawdown/calcVaR não misturam twrIndex com valor", () => {
  const mv = calcMaisValiasRealizadas(
    [
      {
        nome: "Apple",
        ticker: "AAPL",
        categoria: "Acoes",
        quantidade: 10,
        precoMedio: 100,
        precoActual: 120,
        transacoes: [
          { data: "2026-01-01", tipo: "compra", quantidade: 10, preco: 100 },
          { data: "2026-03-01", tipo: "dividendo", quantidade: 10, preco: 5 },
          { data: "2026-06-01", tipo: "venda", quantidade: 5, preco: 120 },
        ],
      },
    ],
    2026,
  );
  assert.equal(mv.length, 1);
  // Custo médio deve permanecer exatamente 100 (não diluído pelo dividendo)
  assert.equal(mv[0].custoMedio, 100);
  assert.equal(mv[0].ganho, 100);

  // Série mista (alguns pontos sem twrIndex) deve cair de forma homogénea para valor (sem queda falsa de 10000 -> 105)
  const mixedHistory = [
    { data: "2026-01-01", valor: 10000 },
    { data: "2026-02-01", valor: 10200, twrIndex: 102 },
    { data: "2026-03-01", valor: 10400, twrIndex: 104 },
    { data: "2026-04-01", valor: 10300, twrIndex: 103 },
    { data: "2026-05-01", valor: 10500, twrIndex: 105 },
  ];
  const dd = calcMaxDrawdown(mixedHistory);
  assert.ok(dd !== null);
  assert.ok(Math.abs(dd.maxDD) < 2, `Esperado DD < 2%, obtido ${dd.maxDD}%`);

  const varRes = calcVaR(mixedHistory, 10500);
  assert.ok(varRes !== null);
  assert.ok(varRes.dailyVol < 5, `Esperado vol diária < 5%, obtido ${varRes.dailyVol}%`);
});

test("v2.3.2 — portfolioStore & pensoesPT: XIRR com custos/sem trocas, capCrypto normalizado e Art. 37.º DL 187/2007", () => {
  // 1. XIRR desconta comissões e ignora trocas internas
  const baseAsset = {
    id: "btc",
    nome: "Bitcoin",
    ticker: "BTC",
    classe: "Crypto",
    categoria: "Cripto",
    isin: "",
    geografia: "Global",
    setor: "Ativos Digitais",
    moeda: "EUR",
    alvoPct: null,
    tese: "",
    quantidade: 1,
    precoActual: 1200,
    transacoes: [
      { data: "2025-01-01", tipo: "compra", quantidade: 1, preco: 1000, custos: 50 },
      { data: "2025-06-01", tipo: "venda", quantidade: 1, preco: 1100, isTroca: true, nota: "Troca BTC->ETH" },
      { data: "2025-06-01", tipo: "compra", quantidade: 1, preco: 1100, nota: "Troca ETH" },
    ],
  };
  const retWithFee = calcPortfolioReturns([], 1050, 1200, [baseAsset], new Date("2026-01-01T00:00:00Z"));
  const noFeeAsset = {
    ...baseAsset,
    transacoes: [{ data: "2025-01-01", tipo: "compra", quantidade: 1, preco: 1000, custos: 0 }],
  };
  const retNoFee = calcPortfolioReturns([], 1000, 1200, [noFeeAsset], new Date("2026-01-01T00:00:00Z"));
  assert.ok(retWithFee.xirrPct !== null && retNoFee.xirrPct !== null);
  assert.ok(retWithFee.xirrPct < retNoFee.xirrPct, "Comissões devem reduzir a XIRR");
  assert.ok(retWithFee.xirrPct > 13 && retWithFee.xirrPct < 15.5);

  // 2. calcBandRebalance normaliza categoria "Cripto" para capCryptoPct
  const reb = calcBandRebalance(
    [
      { ...baseAsset, quantidade: 1, precoActual: 4000, categoria: "Cripto", classe: "Crypto" },
      {
        ...baseAsset,
        id: "vwce",
        nome: "VWCE",
        ticker: "VWCE",
        categoria: "ETF",
        classe: "ETF",
        quantidade: 60,
        precoActual: 100,
      },
    ],
    {
      alvosPorClasse: { ETF: 80, Cripto: 20 },
      bandaToleranciaPct: 5,
      capAtivoPct: 80,
      capCryptoPct: 25,
      modoRebalanceamento: "aporte",
      notas: "",
    },
    1000,
  );
  assert.ok(reb.capAlerts.some((msg) => msg.includes("Crypto") && msg.includes("25%")));

  // 3. simularPensaoPortugal: FS_2027 / IDADE_NORMAL_2028_ANOS e bonificação só após idadeNormal (Art. 37.º)
  const longCareer = simularPensaoPortugal({
    idadeAtual: 55,
    idadeInicioDescontos: 17, // 43 anos aos 60 -> idadePessoal = idadeNormal - 1 = 66
    idadeReforma: 67, // igual a idadeNormal (2028+), logo 0 meses de adiamento após idadeNormal
    salarioBrutoMensal: 2000,
  });
  assert.equal(longCareer.idadeNormal, PT_PENSION_CONSTANTS.IDADE_NORMAL_2028_ANOS);
  assert.equal(longCareer.idadePessoal, 66);
  assert.equal(longCareer.mesesAdiamento, 0);

  const deferred = simularPensaoPortugal({
    idadeAtual: 55,
    idadeInicioDescontos: 17,
    idadeReforma: 68, // 12 meses após idadeNormal (67)
    salarioBrutoMensal: 2000,
  });
  assert.equal(deferred.mesesAdiamento, 12);
});
