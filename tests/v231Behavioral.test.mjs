import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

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
  ).run("acc-v231", "Conta Lockout", "checking", balance, "EUR", "2026-12-31T00:00:00Z");
  db.close();
}

test("v2.3.1 — backups-restore-sqlite aplica rate-limit/lockout após 5 PINs errados e preserva cashboard.db.enc intacto", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 3000, desp: 900, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    const lockoutPath = path.join(h.tmpDir, ".veltro-lockout.json");
    await createSqliteWithBalance(dbPath, 2500.0);

    assert.equal((await h.invokeIpc("security-set-pin", "951753")).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", "951753")).ok, true);

    const backupDir = path.join(h.tmpDir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const backupName = "cashboard_2026-12-30.db.enc";
    fs.copyFileSync(encPath, path.join(backupDir, backupName));

    // Marcar o ficheiro vivo para confirmar que permanece intocado
    const livePayload = JSON.parse(fs.readFileSync(encPath, "utf8"));
    const liveBefore = JSON.stringify({ ...livePayload, marker: "estado-vivo-intacto-v231" });
    fs.writeFileSync(encPath, liveBefore, "utf8");

    // 5 tentativas com PIN errado devem incrementar .veltro-lockout.json
    for (let i = 1; i <= 5; i++) {
      const res = await h.invokeIpc("backups-restore-sqlite", {
        fileName: backupName,
        pin: "000000",
      });
      assert.equal(res.ok, false, `Tentativa ${i} com PIN errado deve falhar`);
      assert.equal(fs.existsSync(lockoutPath), true, ".veltro-lockout.json deve ser persistido");
      const state = JSON.parse(fs.readFileSync(lockoutPath, "utf8"));
      assert.equal(state.attempts, i, `attempts deve ser ${i} após tentativa ${i}`);
      if (i < 5) {
        assert.equal(state.lockUntil, 0, `lockUntil deve manter-se 0 na tentativa ${i}`);
      } else {
        assert.ok(state.lockUntil > Date.now(), "lockUntil deve ser ativado após 5 tentativas");
      }
    }

    // 6.ª tentativa durante lockout deve devolver locked: true mesmo com PIN correto
    const lockedRes = await h.invokeIpc("backups-restore-sqlite", {
      fileName: backupName,
      pin: "951753",
    });
    assert.equal(lockedRes.ok, false);
    assert.equal(lockedRes.locked, true);
    assert.ok(typeof lockedRes.retryAfterMs === "number" && lockedRes.retryAfterMs > 0);
    assert.equal(lockedRes.error, "Demasiadas tentativas. Aguarda um momento.");

    // Ficheiro vivo cashboard.db.enc não pode ter sido alterado nem criado .pre-restore
    assert.equal(fs.readFileSync(encPath, "utf8"), liveBefore);
    assert.equal(fs.existsSync(`${encPath}.pre-restore`), false);
  } finally {
    h.cleanup();
  }
});
