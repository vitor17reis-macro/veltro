import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

const require = createRequire(import.meta.url);
const { createCashboardModule } = require("../electron/ipc/cashboard.js");

const IS_POSIX = process.platform !== "win32";

async function waitForFile(filePath, timeoutMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(filePath)) return true;
    await new Promise((r) => setTimeout(r, 15));
  }
  return fs.existsSync(filePath);
}

async function createTempSqliteFile(dbPath, payload = { sal: 2400 }) {
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY, value TEXT);");
    db.exec("CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT, balance REAL);");
    db.prepare("INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)").run(
      "app_state",
      JSON.stringify(payload)
    );
    db.prepare("INSERT OR REPLACE INTO accounts (id, name, balance) VALUES (?, ?, ?)").run(
      "acc-1",
      "Conta Ordem",
      1500.25
    );
    db.close();
    return true;
  } catch {
    fs.writeFileSync(dbPath, Buffer.from("SQLite format 3\0mock-v160"));
    return false;
  }
}

test("v1.6.0 (P1-01): backup diário automático do SQLite em modo plaintext cria backups/cashboard_YYYY-MM-DD.db com 0o600 e integridade legível", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2400, desp: 900, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const hasRealSqlite = await createTempSqliteFile(dbPath, { sal: 2400, desp: 900 });

    // Arranque seguro aciona fazerBackupDiarioSqlite()
    await h.triggerReady();

    const hoje = new Date().toISOString().slice(0, 10);
    const plainBackup = path.join(h.backupDir, `cashboard_${hoje}.db`);

    assert.equal(await waitForFile(plainBackup), true, "Backup diário SQLite plaintext tem de existir após arranque");
    if (IS_POSIX) {
      assert.equal(
        fs.statSync(plainBackup).mode & 0o777,
        0o600,
        "Backup diário SQLite plaintext tem de ter permissões 0o600"
      );
    }

    if (hasRealSqlite) {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(plainBackup);
      const row = db.prepare("SELECT name, balance FROM accounts WHERE id = ?").get("acc-1");
      db.close();
      assert.equal(row.name, "Conta Ordem");
      assert.equal(row.balance, 1500.25);
    }
  } finally {
    h.cleanup();
  }
});

test("v1.6.0 (P1-01): modo encriptado cria backup .db.enc com 0o600, elimina .db plaintext de backups/ e aplica rotação 30 dias", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2800, desp: 1000, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    await createTempSqliteFile(dbPath, { sal: 2800, desp: 1000 });
    await h.triggerReady();

    const hoje = new Date().toISOString().slice(0, 10);
    const plainTodayBak = path.join(h.backupDir, `cashboard_${hoje}.db`);
    assert.equal(await waitForFile(plainTodayBak), true, "Pré-condição: backup plaintext criado antes da encriptação");

    // Cria backups antigos (> 30 dias) para validar rotação automática
    const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const oldDbEnc = path.join(h.backupDir, "cashboard_2025-01-01.db.enc");
    const oldJson = path.join(h.backupDir, "dados_2025-01-01.json");
    fs.writeFileSync(oldDbEnc, JSON.stringify({ __encrypted: true }), "utf8");
    fs.writeFileSync(oldJson, JSON.stringify({ __encrypted: true }), "utf8");
    fs.utimesSync(oldDbEnc, oldDate, oldDate);
    fs.utimesSync(oldJson, oldDate, oldDate);

    // Ativa PIN e encriptação
    assert.equal((await h.invokeIpc("security-set-pin", "4321")).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", "4321")).ok, true);

    const encTodayBak = path.join(h.backupDir, `cashboard_${hoje}.db.enc`);
    assert.equal(fs.existsSync(encTodayBak), true, "Backup diário SQLite encriptado (.db.enc) tem de existir");

    const parsedBak = JSON.parse(fs.readFileSync(encTodayBak, "utf8"));
    assert.equal(parsedBak.__encrypted, true, "Backup SQLite encriptado tem de ter __encrypted: true");
    assert.equal(parsedBak.format, "sqlite-aes-256-gcm");

    if (IS_POSIX) {
      assert.equal(
        fs.statSync(encTodayBak).mode & 0o777,
        0o600,
        "Backup diário SQLite encriptado tem de ter permissões 0o600"
      );
    }

    const remainingPlainDbs = fs.readdirSync(h.backupDir).filter((f) => f.startsWith("cashboard_") && f.endsWith(".db"));
    assert.deepEqual(
      remainingPlainDbs,
      [],
      `Não pode restar nenhum cashboard_*.db em texto simples em backups/; encontrados: ${remainingPlainDbs.join(", ")}`
    );

    assert.equal(fs.existsSync(oldDbEnc), false, "Backup SQLite com >30 dias tem de ser removido pela rotação");
    assert.equal(fs.existsSync(oldJson), false, "Backup dados.json com >30 dias tem de ser removido pela rotação");
  } finally {
    h.cleanup();
  }
});

test("v1.6.0 (P1-02): security-status deteta hybridState (dados.json encriptado + cashboard.db sem .enc) sem expor salt/pinHash", async () => {
  const h = loadElectronHarness({
    initialData: {
      __encrypted: true,
      iv: "00112233445566778899aabb",
      authTag: "00112233445566778899aabbccddeeff",
      data: "e30=",
      salt: "segredo-salt-nao-expor",
      authPinHash: "segredo-hash-nao-expor",
      authPinSalt: "segredo-pinsalt-nao-expor",
    },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    fs.writeFileSync(dbPath, Buffer.from("SQLite format 3\0hybrid-test"));

    const status = await h.invokeIpc("security-status");
    assert.equal(status.encryptionEnabled, true);
    assert.deepEqual(status.dbStatus, {
      plainExists: true,
      encExists: false,
      hybridState: true,
    });

    const serialized = JSON.stringify(status);
    assert.equal(serialized.includes("segredo-salt"), false, "security-status nunca pode expor salt");
    assert.equal(serialized.includes("segredo-hash"), false, "security-status nunca pode expor authPinHash");
    assert.equal(serialized.includes("segredo-pinsalt"), false, "security-status nunca pode expor authPinSalt");
  } finally {
    h.cleanup();
  }
});

test("v1.6.0 (P1-01): createCashboardModule deriva CASHBOARD_ENC_PATH de cashboardDbPath em os.tmpdir() ignorando CASHBOARD_ENC_PATH externo", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-v160-encpath-"));
  const prevEnvEnc = process.env.CASHBOARD_ENC_PATH;

  try {
    process.env.CASHBOARD_ENC_PATH = "/caminho/externo/nao-usar/cashboard.db.enc";
    const tmpDb = path.join(tmpDir, "cashboard.db");

    const mod = createCashboardModule({
      app: { on: () => {} },
      ipcMain: { handle: () => {} },
      assertTrustedSender: () => {},
      DATA_PATH: path.join(tmpDir, "dados.json"),
      ficheiroPrincipalEstaEncriptado: () => false,
      getCachedKey: () => null,
      writeFileAtomicSync: () => {},
      getMainWindow: () => null,
      lerDados: () => ({}),
      cashboardDbPath: tmpDb,
    });

    assert.equal(mod.CASHBOARD_DB_PATH, tmpDb);
    assert.equal(mod.CASHBOARD_ENC_PATH, `${tmpDb}.enc`);
    assert.equal(mod.CASHBOARD_ENC_PATH.startsWith(tmpDir), true);
  } finally {
    if (prevEnvEnc === undefined) {
      delete process.env.CASHBOARD_ENC_PATH;
    } else {
      process.env.CASHBOARD_ENC_PATH = prevEnvEnc;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
