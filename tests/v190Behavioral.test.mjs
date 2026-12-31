import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

const IS_POSIX = process.platform !== "win32";

async function waitForFile(filePath, timeoutMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(filePath)) return true;
    await new Promise((r) => setTimeout(r, 15));
  }
  return fs.existsSync(filePath);
}

async function seedRichSqliteDb(dbPath) {
  try {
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
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT,
        type TEXT,
        budget REAL,
        color TEXT
      );
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        account_id TEXT,
        to_account_id TEXT,
        category_id TEXT,
        type TEXT,
        amount REAL,
        date TEXT,
        description TEXT,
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
    const insAcc = db.prepare(
      "INSERT OR REPLACE INTO accounts (id, name, type, balance, currency, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    insAcc.run("acc-dr-1", "Conta Ordem DR", "checking", 4123.45, "EUR", "2026-12-01T00:00:00Z");
    insAcc.run("acc-dr-2", "Poupança DR", "savings", 9876.55, "EUR", "2026-12-01T00:00:00Z");

    const insTx = db.prepare(
      "INSERT OR REPLACE INTO transactions (id, account_id, to_account_id, category_id, type, amount, date, description, fitid, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    insTx.run("tx-dr-1", "acc-dr-1", null, "cat-sal", "income", 2450.80, "2026-12-25", "Salário Dezembro", "FIT-DR-1", "2026-12-25T10:00:00Z");
    insTx.run("tx-dr-2", "acc-dr-1", null, "cat-alim", "expense", 137.25, "2026-12-28", "Supermercado Continente", "FIT-DR-2", "2026-12-28T18:30:00Z");

    db.close();
    return true;
  } catch {
    fs.writeFileSync(dbPath, Buffer.from("SQLite format 3\0mock-v190-disaster-recovery"));
    return false;
  }
}

test("v1.9.0 (DR): roundtrip completo de backup diário .db.enc -> perda do ficheiro vivo -> restauro -> integridade SQLite ao cêntimo", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2450.80, desp: 850, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    const hasRealSqlite = await seedRichSqliteDb(dbPath);

    // 1. Ativar PIN e encriptação (gera cashboard.db.enc + backups/cashboard_YYYY-MM-DD.db.enc)
    const pinRes = await h.invokeIpc("security-set-pin", "951753");
    assert.equal(pinRes.ok, true);
    const encRes = await h.invokeIpc("security-enable-encryption", "951753");
    assert.equal(encRes.ok, true);

    const hoje = new Date().toISOString().slice(0, 10);
    const dailyBackupEnc = path.join(h.backupDir, `cashboard_${hoje}.db.enc`);
    assert.equal(await waitForFile(dailyBackupEnc), true, "Backup diário encriptado tem de existir");
    if (IS_POSIX) {
      assert.equal(fs.statSync(dailyBackupEnc).mode & 0o777, 0o600, "Backup diário .db.enc tem de ter modo 0o600");
    }

    // 2. Bloquear sessão e simular perda total do ficheiro vivo cashboard.db.enc
    await h.invokeIpc("security-lock");
    fs.unlinkSync(encPath);
    assert.equal(fs.existsSync(encPath), false, "Pré-condição: ficheiro vivo cashboard.db.enc removido");

    // 3. Restaurar a partir do backup diário encriptado
    fs.copyFileSync(dailyBackupEnc, encPath);
    if (IS_POSIX) fs.chmodSync(encPath, 0o600);

    // 4. Desbloquear com o PIN correto
    const unlockRes = await h.invokeIpc("security-verify-pin", "951753");
    assert.equal(unlockRes.ok, true, "Desbloqueio pós-restauro tem de ter sucesso");

    const status = await h.invokeIpc("security-status");
    assert.equal(status.encryptionEnabled, true);
    assert.deepEqual(status.dbStatus, {
      plainExists: false,
      encExists: true,
      hybridState: false,
    });

    // 5. Validar integridade dos dados SQLite ao cêntimo via cashboard-load
    if (hasRealSqlite) {
      const cb = await h.invokeIpc("cashboard-load");
      assert.notEqual(cb.locked, true, "cashboard-load tem de ler o SQLite restaurado");
      assert.equal(cb.accounts.length, 2);
      const a1 = cb.accounts.find((a) => a.id === "acc-dr-1");
      const a2 = cb.accounts.find((a) => a.id === "acc-dr-2");
      assert.equal(a1.balance, 4123.45);
      assert.equal(a2.balance, 9876.55);

      assert.equal(cb.transactions.length, 2);
      const t1 = cb.transactions.find((t) => t.id === "tx-dr-1");
      const t2 = cb.transactions.find((t) => t.id === "tx-dr-2");
      assert.equal(t1.amount, 2450.80);
      assert.equal(t1.description, "Salário Dezembro");
      assert.equal(t2.amount, 137.25);
      assert.equal(t2.description, "Supermercado Continente");
    } else {
      // Fallback sem node:sqlite (Node 18): valida que o envelope restaurado é AES-256-GCM íntegro
      const restored = JSON.parse(fs.readFileSync(encPath, "utf8"));
      assert.equal(restored.__encrypted, true);
      assert.equal(restored.format, "sqlite-aes-256-gcm");
      assert.ok(restored.iv && restored.authTag && restored.data);
    }
  } finally {
    h.cleanup();
  }
});

test("v1.9.0 (DR): backup .db.enc adulterado (1 byte em authTag) falha decifragem GCM de forma fail-closed", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2450.80, desp: 850, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    await seedRichSqliteDb(dbPath);

    await h.invokeIpc("security-set-pin", "951753");
    await h.invokeIpc("security-enable-encryption", "951753");

    const hoje = new Date().toISOString().slice(0, 10);
    const dailyBackupEnc = path.join(h.backupDir, `cashboard_${hoje}.db.enc`);
    assert.equal(await waitForFile(dailyBackupEnc), true);

    await h.invokeIpc("security-lock");

    // Adultera 1 byte no authTag do backup antes de restaurar
    const tampered = JSON.parse(fs.readFileSync(dailyBackupEnc, "utf8"));
    const firstHex = tampered.authTag.slice(0, 2);
    const flippedHex = ((parseInt(firstHex, 16) ^ 0xff) & 0xff).toString(16).padStart(2, "0");
    tampered.authTag = flippedHex + tampered.authTag.slice(2);
    fs.writeFileSync(encPath, JSON.stringify(tampered), "utf8");

    const unlockRes = await h.invokeIpc("security-verify-pin", "951753");
    assert.equal(unlockRes.ok, true);

    // Tentar ler cashboard-load sobre o ficheiro adulterado tem de falhar de forma fail-closed
    let threw = false;
    let res = null;
    try {
      res = await h.invokeIpc("cashboard-load");
    } catch (e) {
      threw = true;
      assert.match(String(e?.message || ""), /unable to authenticate|unsupported state|auth/i);
    }

    if (!threw) {
      // Se o handler capturou o erro internamente, não pode devolver contas nem gravar cashboard.db plaintext
      assert.equal(Array.isArray(res?.accounts) ? res.accounts.length : 0, 0, "Backup adulterado nunca pode devolver dados");
    }
    assert.equal(fs.existsSync(dbPath), false, "Backup adulterado nunca pode materializar cashboard.db em texto simples");
  } finally {
    h.cleanup();
  }
});
