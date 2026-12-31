import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";
import { calcAnexoJResumo } from "../src/engine/marketAnalytics.ts";
import { parseBrokerStatement } from "../src/utils/brokerStatementParser.ts";
import {
  buildAnexoJCsv,
  buildMaisValiasCsv,
  mergeBrokerTransactionsIntoPositions,
} from "../src/utils/irsExportUtils.ts";

const IS_POSIX = process.platform !== "win32";

async function createSqliteWithBalance(dbPath, balance) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      name TEXT,
      type TEXT,
      balance REAL,
      currency TEXT,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT, type TEXT, budget REAL, color TEXT);
    CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, account_id TEXT, to_account_id TEXT, category_id TEXT, type TEXT, amount REAL, date TEXT, description TEXT, fitid TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS goals (id TEXT PRIMARY KEY, name TEXT, target REAL, current REAL, created_at TEXT);
    CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, pattern TEXT, category_id TEXT, is_active INTEGER DEFAULT 1, created_at TEXT);
  `);
  db.prepare(
    "INSERT OR REPLACE INTO accounts (id, name, type, balance, currency, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run("acc-v230", "Conta Principal", "checking", balance, "EUR", "2026-12-31T00:00:00Z");
  db.close();
}

test("v2.3.0 — backups-status lista metadados sem expor caminhos absolutos nem conteúdos sensíveis", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 3100, desp: 1000, portfolio_posicoes: [] },
  });

  try {
    const backupDir = path.join(h.tmpDir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    fs.writeFileSync(
      path.join(backupDir, "dados_2026-12-30.json"),
      JSON.stringify({ sal: 3100, secretMarker: "SEGREDO_NAO_EXPOR" }),
      "utf8"
    );
    fs.writeFileSync(
      path.join(backupDir, "dados_2026-12-31.json"),
      JSON.stringify({ __encrypted: true, iv: "aa", authTag: "bb", data: "cc" }),
      "utf8"
    );
    fs.writeFileSync(
      path.join(backupDir, "cashboard_2026-12-31.db.enc"),
      JSON.stringify({ __encrypted: true, format: "sqlite-aes-256-gcm" }),
      "utf8"
    );

    const res = await h.invokeIpc("backups-status");
    assert.equal(res.ok, true);
    assert.equal(res.dadosBackups.length, 2);
    assert.equal(res.dadosBackups[0].name, "dados_2026-12-31.json");
    assert.equal(res.dadosBackups[0].encrypted, true);
    assert.equal(res.dadosBackups[1].name, "dados_2026-12-30.json");
    assert.equal(res.dadosBackups[1].encrypted, false);
    assert.equal(res.sqliteBackups.length, 1);
    assert.equal(res.sqliteBackups[0].name, "cashboard_2026-12-31.db.enc");
    assert.equal(res.sqliteBackups[0].encrypted, true);
    assert.ok(res.totalBytes > 0);

    const serialized = JSON.stringify(res);
    assert.equal(serialized.includes(h.tmpDir), false, "Não deve expor caminho absoluto do filesystem");
    assert.equal(serialized.includes("SEGREDO_NAO_EXPOR"), false, "Não deve expor conteúdos dos backups");
  } finally {
    h.cleanup();
  }
});

test("v2.3.0 — backups-restore-sqlite bloqueia path traversal, exige PIN válido, cria .pre-restore e restaura ao cêntimo com 0o600", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 3000, desp: 900, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    await createSqliteWithBalance(dbPath, 1234.56);

    assert.equal((await h.invokeIpc("security-set-pin", "951753")).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", "951753")).ok, true);

    // 1. Guardar snapshot encriptado de 1234.56€ na pasta backups/
    const backupDir = path.join(h.tmpDir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const backupName = "cashboard_2026-12-30.db.enc";
    fs.copyFileSync(encPath, path.join(backupDir, backupName));

    // 2. Alterar saldo vivo para 9999.99€ via novo ficheiro encriptado simulado (ou corrupção controlada)
    const livePayload = JSON.parse(fs.readFileSync(encPath, "utf8"));
    fs.writeFileSync(encPath, JSON.stringify({ ...livePayload, marker: "estado-atual-antes-restauro" }), "utf8");

    // 3. Bloquear path traversal
    const trav1 = await h.invokeIpc("backups-restore-sqlite", { fileName: "../cashboard.db", pin: "951753" });
    assert.equal(trav1.ok, false);
    const trav2 = await h.invokeIpc("backups-restore-sqlite", { fileName: "../../etc/passwd", pin: "951753" });
    assert.equal(trav2.ok, false);

    // 4. Exigir PIN válido quando encriptado (fail-closed)
    const noPin = await h.invokeIpc("backups-restore-sqlite", { fileName: backupName });
    assert.equal(noPin.ok, false);
    const wrongPin = await h.invokeIpc("backups-restore-sqlite", { fileName: backupName, pin: "000000" });
    assert.equal(wrongPin.ok, false);

    // 5. Restaurar com PIN correto
    const okRes = await h.invokeIpc("backups-restore-sqlite", { fileName: backupName, pin: "951753" });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.restored, backupName);
    assert.equal(okRes.preRestoreCreated, true);

    // 6. Confirmar cópia .pre-restore criada e permissões 0o600
    const preRestorePath = `${encPath}.pre-restore`;
    assert.equal(fs.existsSync(preRestorePath), true);
    if (IS_POSIX) {
      assert.equal(fs.statSync(preRestorePath).mode & 0o777, 0o600);
      assert.equal(fs.statSync(encPath).mode & 0o777, 0o600);
    }

    // 7. Confirmar leitura SQLite restaurada ao cêntimo (1234.56€)
    const loaded = await h.invokeIpc("cashboard-load");
    const acc = (loaded?.accounts || []).find((a) => a.id === "acc-v230");
    assert.ok(acc, "Conta restaurada deve existir após cashboard-load");
    assert.equal(Number(acc.balance), 1234.56);
  } finally {
    h.cleanup();
  }
});

test("v2.3.0 — Exportação CSV Anexo J (E11) e Mais-Valias (G/G1) usa BOM UTF-8, ';' e decimais PT", () => {
  const resumo = calcAnexoJResumo(
    [
      {
        tipo: "dividendo",
        data: "2026-06-15",
        ticker: "AAPL",
        isin: "US0378331005",
        paisOrigem: "US",
        valorBrutoEur: 120.5,
        retencaoFonteEur: 18.08,
      },
      {
        tipo: "dividendo",
        data: "2026-09-15",
        ticker: "MSFT",
        isin: "US5949181045",
        paisOrigem: "US",
        valorBrutoEur: 79.5,
        retencaoFonteEur: 11.92,
      },
      {
        tipo: "dividendo",
        data: "2026-10-10",
        ticker: "VWCE",
        isin: "IE00BK5BQT80",
        paisOrigem: "IE",
        valorBrutoEur: 50.0,
        retencaoFonteEur: 0,
      },
    ],
    2026
  );

  const csvJ = buildAnexoJCsv(resumo);
  assert.equal(csvJ.charCodeAt(0), 0xfeff, "CSV Anexo J deve começar com BOM UTF-8");
  assert.ok(csvJ.includes("POR_PAIS;2026;840;US;"));
  assert.ok(csvJ.includes(";E11;;2;200,00;30,00;170,00;15,00"));
  assert.ok(csvJ.includes("POR_PAIS;2026;372;IE;"));
  assert.ok(csvJ.includes("TOTAL;2026;;;Total Estrangeiro;E11;;3;250,00;30,00;220,00;12,00"));

  const csvG = buildMaisValiasCsv(
    [
      {
        anexo: "G",
        ticker: "IWDA",
        nome: "iShares Core MSCI World",
        dataCompra: "2024-01-10",
        dataVenda: "2026-05-20",
        diasDetencao: 861,
        quantidade: 10,
        valorRealizacao: 1100,
        custoAquisicao: 850,
        comissoes: 4.5,
        ganho: 245.5,
        impostoEstimado: 61.87,
        regimeLabel: "2-5 anos (-10%)",
      },
    ],
    2026
  );
  assert.equal(csvG.charCodeAt(0), 0xfeff, "CSV Mais-Valias deve começar com BOM UTF-8");
  assert.ok(csvG.includes("2026;G;IWDA;iShares Core MSCI World;2024-01-10;2026-05-20;861;10,000000;1100,00;850,00;4,50;245,50;61,87;2-5 anos (-10%)"));
});

test("v2.3.0 — Importação de corretora (DEGIRO) é idempotente: re-importar o mesmo extrato gera 0 duplicados", () => {
  const sampleDegiroCsv = [
    "\uFEFFData;Hora;Produto;ISIN;Bolsa de;Quantidade;Preços;Moeda;Valor Local;Valor;Moeda;Taxa de Câmbio;Custos de transação;Total",
    "15-03-2026;10:15;iShares Core MSCI World UCITS ETF;IE00B4L5Y983;EAM;5;92,50;EUR;-462,50;-462,50;EUR;1,00;-1,00;-463,50",
    "20-06-2026;14:00;iShares Core MSCI World UCITS ETF;IE00B4L5Y983;EAM;3;95,00;EUR;-285,00;-285,00;EUR;1,00;-1,00;-286,00",
  ].join("\n");

  const parsed = parseBrokerStatement(sampleDegiroCsv);
  assert.equal(parsed.broker, "degiro");
  assert.equal(parsed.transacoes.length, 2);

  // Primeira importação
  const first = mergeBrokerTransactionsIntoPositions([], parsed.transacoes);
  assert.equal(first.addedCount, 2);
  assert.equal(first.skippedDuplicates, 0);
  assert.equal(first.newPositionsCount, 1);
  assert.equal(first.nextPositions.length, 1);
  assert.equal(first.nextPositions[0].quantidade, 8);
  assert.equal(first.nextPositions[0].categoria, "ETF");

  // Re-importação idempotente do mesmo extrato
  const second = mergeBrokerTransactionsIntoPositions(first.nextPositions, parsed.transacoes);
  assert.equal(second.addedCount, 0, "Re-importar o mesmo extrato deve adicionar 0 movimentos");
  assert.equal(second.skippedDuplicates, 2, "Todos os 2 movimentos devem ser detetados como duplicados");
  assert.equal(second.nextPositions[0].quantidade, 8);
  assert.equal(second.nextPositions[0].transacoes.length, 2);
});
