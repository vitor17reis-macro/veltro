import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

const IS_POSIX = process.platform !== "win32";

async function createTempSqliteFile(dbPath, payload = { sal: 2500 }) {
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
      "acc-v170",
      "Conta Ordem",
      2100.5
    );
    db.close();
    return true;
  } catch {
    fs.writeFileSync(dbPath, Buffer.from("SQLite format 3\0mock-v170"));
    return false;
  }
}

async function waitForFile(filePath, timeoutMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(filePath)) return true;
    await new Promise((r) => setTimeout(r, 15));
  }
  return fs.existsSync(filePath);
}

test("v1.7.0 (P2-01): backup SQLite assíncrono coalescido cria backup único com 0o600, integridade DatabaseSync e zero .tmp órfão", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2500, desp: 900, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const hasRealSqlite = await createTempSqliteFile(dbPath, { sal: 2500, desp: 900 });

    // Dispara chamadas concorrentes ao arranque e gravações simultâneas
    await Promise.all([
      h.triggerReady(),
      h.invokeIpc("save-data", { sal: 2550, desp: 900, portfolio_posicoes: [] }),
      h.invokeIpc("save-data", { sal: 2600, desp: 920, portfolio_posicoes: [] }),
    ]);

    const hoje = new Date().toISOString().slice(0, 10);
    const plainBackup = path.join(h.backupDir, `cashboard_${hoje}.db`);
    const created = await waitForFile(plainBackup);
    assert.equal(created, true, "Backup diário SQLite assíncrono tem de existir após chamadas concorrentes");

    // Dá margem curta para drenar qualquer tarefa coalescida em voo
    await new Promise((r) => setTimeout(r, 40));

    if (IS_POSIX) {
      assert.equal(
        fs.statSync(plainBackup).mode & 0o777,
        0o600,
        "Backup diário SQLite assíncrono tem de ter permissões 0o600"
      );
    }

    const tmpOrphans = fs.readdirSync(h.backupDir).filter((f) => f.includes(".tmp."));
    assert.deepEqual(
      tmpOrphans,
      [],
      `Não pode restar nenhum .tmp órfão após chamadas concorrentes; encontrados: ${tmpOrphans.join(", ")}`
    );

    if (hasRealSqlite) {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(plainBackup);
      const row = db.prepare("SELECT name, balance FROM accounts WHERE id = ?").get("acc-v170");
      db.close();
      assert.equal(row.name, "Conta Ordem");
      assert.equal(row.balance, 2100.5);
    }
  } finally {
    h.cleanup();
  }
});

test("v1.7.0 (P2-01): rotação 30 dias assíncrona remove cashboard_2025-01-01.db.enc e dados_2025-01-01.json antigos preservando os de hoje", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2700, desp: 950, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    await createTempSqliteFile(dbPath, { sal: 2700, desp: 950 });

    fs.mkdirSync(h.backupDir, { recursive: true });
    const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    const oldDbEnc = path.join(h.backupDir, "cashboard_2025-01-01.db.enc");
    const oldJson = path.join(h.backupDir, "dados_2025-01-01.json");
    fs.writeFileSync(oldDbEnc, JSON.stringify({ __encrypted: true }), "utf8");
    fs.writeFileSync(oldJson, JSON.stringify({ __encrypted: true }), "utf8");
    fs.utimesSync(oldDbEnc, oldDate, oldDate);
    fs.utimesSync(oldJson, oldDate, oldDate);

    await h.triggerReady();
    await h.invokeIpc("save-data", { sal: 2750, desp: 950, portfolio_posicoes: [] });

    const hoje = new Date().toISOString().slice(0, 10);
    const todayDb = path.join(h.backupDir, `cashboard_${hoje}.db`);
    const todayJson = path.join(h.backupDir, `dados_${hoje}.json`);
    assert.equal(await waitForFile(todayDb), true, "Backup SQLite do dia tem de existir");
    assert.equal(await waitForFile(todayJson), true, "Backup dados.json do dia tem de existir");

    // Espera pela conclusão da limpeza assíncrona
    const deadline = Date.now() + 1500;
    while (Date.now() < deadline && (fs.existsSync(oldDbEnc) || fs.existsSync(oldJson))) {
      await new Promise((r) => setTimeout(r, 20));
    }

    assert.equal(fs.existsSync(oldDbEnc), false, "cashboard_2025-01-01.db.enc (>30d) tem de ser removido");
    assert.equal(fs.existsSync(oldJson), false, "dados_2025-01-01.json (>30d) tem de ser removido");
    assert.equal(fs.existsSync(todayDb), true, "Backup SQLite de hoje tem de ser preservado");
    assert.equal(fs.existsSync(todayJson), true, "Backup dados.json de hoje tem de ser preservado");
  } finally {
    h.cleanup();
  }
});

test("v1.7.0 (P1-01): security-status deteta todos os 3 cenários de hybridState sem expor salt/pinHash", async () => {
  // Cenário 1: dados.json encriptado + cashboard.db sem .enc
  {
    const h = loadElectronHarness({
      initialData: {
        __encrypted: true,
        iv: "00112233445566778899aabb",
        authTag: "00112233445566778899aabbccddeeff",
        data: "e30=",
        salt: "segredo-salt-c1",
        authPinHash: "segredo-hash-c1",
        authPinSalt: "segredo-pinsalt-c1",
      },
    });
    try {
      fs.writeFileSync(path.join(h.tmpDir, "cashboard.db"), Buffer.from("SQLite format 3\0c1"));
      const st = await h.invokeIpc("security-status");
      assert.equal(st.encryptionEnabled, true);
      assert.deepEqual(st.dbStatus, { plainExists: true, encExists: false, hybridState: true });
      const raw = JSON.stringify(st);
      assert.equal(raw.includes("segredo-salt-c1"), false);
      assert.equal(raw.includes("segredo-hash-c1"), false);
      assert.equal(raw.includes("segredo-pinsalt-c1"), false);
    } finally {
      h.cleanup();
    }
  }

  // Cenário 2: dados.json plaintext + cashboard.db.enc sem .db
  {
    const h = loadElectronHarness({
      initialData: { sal: 2000, seguranca: { enabled: true, pinHash: "segredo-hash-c2", salt: "segredo-salt-c2" } },
    });
    try {
      fs.writeFileSync(path.join(h.tmpDir, "cashboard.db.enc"), JSON.stringify({ __encrypted: true }), "utf8");
      const st = await h.invokeIpc("security-status");
      assert.equal(st.encryptionEnabled, false);
      assert.deepEqual(st.dbStatus, { plainExists: false, encExists: true, hybridState: true });
      const raw = JSON.stringify(st);
      assert.equal(raw.includes("segredo-salt-c2"), false);
      assert.equal(raw.includes("segredo-hash-c2"), false);
    } finally {
      h.cleanup();
    }
  }

  // Cenário 3: coexistem cashboard.db e cashboard.db.enc
  {
    const h = loadElectronHarness({
      initialData: {
        __encrypted: true,
        iv: "00112233445566778899aabb",
        authTag: "00112233445566778899aabbccddeeff",
        data: "e30=",
        salt: "segredo-salt-c3",
        authPinHash: "segredo-hash-c3",
        authPinSalt: "segredo-pinsalt-c3",
      },
    });
    try {
      fs.writeFileSync(path.join(h.tmpDir, "cashboard.db"), Buffer.from("SQLite format 3\0c3"));
      fs.writeFileSync(path.join(h.tmpDir, "cashboard.db.enc"), JSON.stringify({ __encrypted: true }), "utf8");
      const st = await h.invokeIpc("security-status");
      assert.deepEqual(st.dbStatus, { plainExists: true, encExists: true, hybridState: true });
      const raw = JSON.stringify(st);
      assert.equal(raw.includes("segredo-salt-c3"), false);
      assert.equal(raw.includes("segredo-hash-c3"), false);
      assert.equal(raw.includes("segredo-pinsalt-c3"), false);
    } finally {
      h.cleanup();
    }
  }
});
