import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";
import { parseBrokerStatement } from "../src/utils/brokerStatementParser.ts";
import { calcAnexoJResumo } from "../src/engine/marketAnalytics.ts";
import { calcHomogeneousMoMPct } from "../src/utils/trackerSync.ts";

const require = createRequire(import.meta.url);
const { deriveKey } = require("../electron/crypto.js");

function createSampleSqliteDb(dbPath, balance = 1234.56) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 0
    );
    DELETE FROM accounts;
    INSERT INTO accounts (id, name, type, balance) VALUES ('acc_main', 'Conta Ordem', 'checking', ${Number(balance)});
  `);
  db.close();
}

function buildEncryptedSqliteBackup(sqliteBuf, pin, saltHex, authPinHash, authPinSalt) {
  const key = deriveKey(pin, saltHex);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(sqliteBuf), cipher.final()]);
  return JSON.stringify({
    __encrypted: true,
    format: "sqlite-aes-256-gcm",
    salt: saltHex,
    iv: iv.toString("hex"),
    authTag: cipher.getAuthTag().toString("hex"),
    data: enc.toString("base64"),
    authPinHash,
    authPinSalt,
  });
}

test("v2.3.3 — backups.js: backups-status devolve metadados sem paths absolutos e backups-restore-sqlite partilha lockout, cria .pre-restore 0o600 e re-cifra com chave da sessão", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2200, desp: 900, portfolio_posicoes: [] },
  });
  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = path.join(h.tmpDir, "cashboard.db.enc");
    const backupDir = path.join(h.tmpDir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });

    // 1. Ativar PIN e encriptação (estado vivo com saldo 500)
    createSampleSqliteDb(dbPath, 500);
    const pin = "739182";
    assert.equal((await h.invokeIpc("security-set-pin", pin)).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", pin)).ok, true);

    // 2. Criar backup .db.enc com salt diferente do da sessão atual (simulando rotação anterior) e saldo 2500
    const mainRaw = JSON.parse(fs.readFileSync(path.join(h.tmpDir, "dados.json"), "utf8"));
    const oldDbPath = path.join(h.tmpDir, "old_snapshot.db");
    createSampleSqliteDb(oldDbPath, 2500);
    const oldSqliteBuf = fs.readFileSync(oldDbPath);
    fs.unlinkSync(oldDbPath);

    const diffSalt = crypto.randomBytes(16).toString("hex");
    const backupFileName = "cashboard_2026-05-10.db.enc";
    fs.writeFileSync(
      path.join(backupDir, backupFileName),
      buildEncryptedSqliteBackup(oldSqliteBuf, pin, diffSalt, mainRaw.authPinHash, mainRaw.authPinSalt),
      { mode: 0o600 },
    );
    fs.writeFileSync(
      path.join(backupDir, "dados_2026-05-10.json"),
      JSON.stringify({ __encrypted: true, data: "dummy" }),
      { mode: 0o600 },
    );

    // 3. backups-status devolve metadados limpos sem expor caminhos absolutos
    const status = await h.invokeIpc("backups-status");
    assert.equal(status.ok, true);
    assert.ok(status.sqliteBackups.some((b) => b.name === backupFileName && b.encrypted === true));
    assert.ok(status.dadosBackups.some((b) => b.name === "dados_2026-05-10.json" && b.encrypted === true));
    assert.ok(status.totalBytes > 0);
    assert.equal(JSON.stringify(status).includes(h.tmpDir), false);

    // 4. Lockout partilhado entre backups.js e security.js (3 falhas em backups-restore-sqlite + 2 em security-verify-pin = lockout)
    for (let i = 0; i < 3; i++) {
      const bad = await h.invokeIpc("backups-restore-sqlite", { fileName: backupFileName, pin: "000000" });
      assert.equal(bad.ok, false);
    }
    for (let i = 0; i < 2; i++) {
      const bad2 = await h.invokeIpc("security-verify-pin", "000000");
      assert.equal(bad2.ok, false);
    }
    const lockedRestore = await h.invokeIpc("backups-restore-sqlite", { fileName: backupFileName, pin });
    assert.equal(lockedRestore.ok, false);
    assert.equal(lockedRestore.locked, true);

    // Limpar lockout expirando ficheiro para testar o restauro bem-sucedido + re-cifragem + 0o600
    const h2 = loadElectronHarness({
      initialData: { sal: 2200, desp: 900, portfolio_posicoes: [] },
    });
    try {
      const dbPath2 = path.join(h2.tmpDir, "cashboard.db");
      const encPath2 = path.join(h2.tmpDir, "cashboard.db.enc");
      const backupDir2 = path.join(h2.tmpDir, "backups");
      fs.mkdirSync(backupDir2, { recursive: true });
      createSampleSqliteDb(dbPath2, 500);
      assert.equal((await h2.invokeIpc("security-set-pin", pin)).ok, true);
      assert.equal((await h2.invokeIpc("security-enable-encryption", pin)).ok, true);

      const main2 = JSON.parse(fs.readFileSync(path.join(h2.tmpDir, "dados.json"), "utf8"));
      const diffSalt2 = crypto.randomBytes(16).toString("hex");
      fs.writeFileSync(
        path.join(backupDir2, backupFileName),
        buildEncryptedSqliteBackup(oldSqliteBuf, pin, diffSalt2, main2.authPinHash, main2.authPinSalt),
        { mode: 0o600 },
      );

      const restored = await h2.invokeIpc("backups-restore-sqlite", { fileName: backupFileName, pin });
      assert.equal(restored.ok, true);
      assert.equal(restored.preRestoreCreated, true);
      assert.equal(restored.reencrypted, true);

      // .pre-restore existe com permissões 0o600 em POSIX
      const prePath = `${encPath2}.pre-restore`;
      assert.equal(fs.existsSync(prePath), true);
      if (process.platform !== "win32") {
        assert.equal(fs.statSync(prePath).mode & 0o777, 0o600);
        assert.equal(fs.statSync(encPath2).mode & 0o777, 0o600);
      }

      // cashboard.db.enc restaurado usa o mesmo salt ativo de dados.json
      const restoredEnc = JSON.parse(fs.readFileSync(encPath2, "utf8"));
      assert.equal(restoredEnc.salt, main2.salt);

      // dados.json continua legível com a mesma chave de sessão
      const loaded = await h2.invokeIpc("load-data");
      assert.equal(loaded.sal, 2200);
    } finally {
      h2.cleanup();
    }
  } finally {
    h.cleanup();
  }
});

test("v2.3.3 — parseDegiro: associa imposto de dividendo em D+1 (janela ±3 dias) sem duplicar pagamento e isola fora de janela", () => {
  const csv = [
    "Data,Hora,Produto,ISIN,Descrição,FX,Montante,Moeda,Total EUR",
    "15-05-2026,09:00,APPLE INC,US0378331005,Dividendo,1,100.00,EUR,100.00",
    "16-05-2026,09:00,APPLE INC,US0378331005,Imposto sobre dividendos,1,-15.00,EUR,-15.00",
    "25-05-2026,09:00,MICROSOFT CORP,US5949181045,Imposto sobre dividendos,1,-5.00,EUR,-5.00",
  ].join("\n");

  const parsed = parseBrokerStatement(csv, { broker: "degiro" });
  const aaplDivs = parsed.transacoes.filter((t) => t.isin === "US0378331005");
  assert.equal(aaplDivs.length, 1);
  assert.equal(aaplDivs[0].tipo, "dividendo");
  assert.equal(aaplDivs[0].valorBrutoEur, 100);
  assert.equal(aaplDivs[0].retencaoFonteEur, 15);

  // Linha órfã fora da janela ±3 dias fica isolada com valorBrutoEur = 0 e retencaoFonteEur = 5
  const msftOrphan = parsed.transacoes.filter((t) => t.isin === "US5949181045");
  assert.equal(msftOrphan.length, 1);
  assert.equal(msftOrphan[0].valorBrutoEur, 0);
  assert.equal(msftOrphan[0].retencaoFonteEur, 5);
});

test("v2.3.3 — calcAnexoJResumo: soma retidoCents de retenção órfã (bruto 0) sem inflacionar numPagamentos/totalPagamentos", () => {
  const resumo = calcAnexoJResumo(
    [
      {
        tipo: "dividendo",
        data: "2026-05-15",
        ticker: "AAPL",
        isin: "US0378331005",
        paisOrigem: "US",
        valorBrutoEur: 100,
        retencaoFonteEur: 15,
      },
      {
        tipo: "dividendo",
        data: "2026-05-25",
        ticker: "AAPL",
        isin: "US0378331005",
        paisOrigem: "US",
        valorBrutoEur: 0,
        retencaoFonteEur: 5,
      },
    ],
    2026,
  );

  assert.equal(resumo.totalBrutoEur, 100);
  assert.equal(resumo.totalRetidoEur, 20);
  assert.equal(resumo.totalPagamentos, 1);
  assert.equal(resumo.porTicker.length, 1);
  assert.equal(resumo.porTicker[0].numPagamentos, 1);
});

test("v2.3.3 — calcHomogeneousMoMPct: compara apenas metas homogéneas (fm+sp+car+cas+crypto) sem saltos falsos por liquidez/ativos extra", () => {
  const prev = { fm: 400, sp: 300, car: 100, cas: 100, crypto: 100, livre: 2000 };
  const curr = { fm: 440, sp: 330, car: 110, cas: 110, crypto: 110, livre: 15000 };

  // Base homogénea: 1000 -> 1100 (+10.0%), ignorando salto de 'livre' (2000 -> 15000)
  const mom = calcHomogeneousMoMPct(curr, prev);
  assert.ok(mom !== null);
  assert.ok(Math.abs(mom - 10) < 1e-9);

  // Sem mês anterior ou base anterior <= 0 devolve null
  assert.equal(calcHomogeneousMoMPct(curr, null), null);
  assert.equal(calcHomogeneousMoMPct(curr, { fm: 0, sp: 0, car: 0, cas: 0, crypto: 0 }), null);
});
