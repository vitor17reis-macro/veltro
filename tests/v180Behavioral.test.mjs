import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

const IS_POSIX = process.platform !== "win32";

async function createTempSqliteFile(dbPath) {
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
    db.prepare(
      "INSERT OR REPLACE INTO accounts (id, name, type, balance, currency, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("acc-v180", "Conta Ordem v180", "checking", 3250.75, "EUR", "2026-12-30T00:00:00Z");
    db.close();
    return true;
  } catch {
    fs.writeFileSync(dbPath, Buffer.from("SQLite format 3\0mock-v180-reconcile"));
    return false;
  }
}

test("v1.8.0 (P3-01): security-reconcile-encryption cifra cashboard.db em 1 passo com 0o600, limpa plaintext e permite cashboard-load", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2800, desp: 950, portfolio_posicoes: [] },
  });

  try {
    // 1. Ativar PIN e encriptação com apenas dados.json presente
    const pinRes = await h.invokeIpc("security-set-pin", "842910");
    assert.equal(pinRes.ok, true);
    const encRes = await h.invokeIpc("security-enable-encryption", "842910");
    assert.equal(encRes.ok, true);

    // 2. Criar cashboard.db em texto simples (simula estado híbrido encryptionEnabled && plainExists && !encExists)
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    const hasRealSqlite = await createTempSqliteFile(dbPath);
    fs.writeFileSync(`${dbPath}-wal`, Buffer.from("wal-marker"));
    fs.writeFileSync(`${dbPath}-shm`, Buffer.from("shm-marker"));

    const beforeStatus = await h.invokeIpc("security-status");
    assert.equal(beforeStatus.encryptionEnabled, true);
    assert.deepEqual(beforeStatus.dbStatus, {
      plainExists: true,
      encExists: false,
      hybridState: true,
    });

    // 3. Reconciliar diretamente com o PIN atual
    const recRes = await h.invokeIpc("security-reconcile-encryption", "842910");
    assert.equal(recRes.ok, true, `Reconciliação deveria ter sucesso: ${recRes.error || ""}`);
    assert.deepEqual(recRes.dbStatus, {
      plainExists: false,
      encExists: true,
      hybridState: false,
    });
    const recJson = JSON.stringify(recRes);
    assert.equal(recJson.includes("salt"), false, "Resposta não pode expor salt");
    assert.equal(recJson.includes("authPinHash"), false, "Resposta não pode expor authPinHash");

    // 4. Validar ficheiros e permissões 0o600
    assert.equal(fs.existsSync(encPath), true, "cashboard.db.enc tem de existir");
    assert.equal(fs.existsSync(dbPath), false, "cashboard.db plaintext tem de ser removido");
    assert.equal(fs.existsSync(`${dbPath}-wal`), false, "cashboard.db-wal tem de ser removido");
    assert.equal(fs.existsSync(`${dbPath}-shm`), false, "cashboard.db-shm tem de ser removido");
    if (IS_POSIX) {
      assert.equal(
        fs.statSync(encPath).mode & 0o777,
        0o600,
        "cashboard.db.enc reconciliado tem de ter permissões 0o600"
      );
    }

    // 5. Validar security-status pós-reconciliação e integridade de dados.json
    const afterStatus = await h.invokeIpc("security-status");
    assert.equal(afterStatus.encryptionEnabled, true);
    assert.deepEqual(afterStatus.dbStatus, {
      plainExists: false,
      encExists: true,
      hybridState: false,
    });
    const rawDados = JSON.parse(fs.readFileSync(h.dataPath, "utf8"));
    assert.equal(rawDados.__encrypted, true, "dados.json tem de permanecer encriptado");
    const loadedDados = await h.invokeIpc("load-data");
    assert.equal(loadedDados.sal, 2800, "dados.json tem de continuar legível após reconciliação");

    // 6. Validar leitura real de cashboard-load desbloqueado (quando node:sqlite está disponível)
    if (hasRealSqlite) {
      const cb = await h.invokeIpc("cashboard-load");
      assert.notEqual(cb.locked, true, "cashboard-load não pode estar bloqueado após reconciliação");
      assert.equal(Array.isArray(cb.accounts), true);
      const acc = cb.accounts.find((a) => a.id === "acc-v180");
      assert.ok(acc, "Conta real tem de ser lida de cashboard.db.enc");
      assert.equal(acc.name, "Conta Ordem v180");
      assert.equal(acc.balance, 3250.75);
    }
  } finally {
    h.cleanup();
  }
});

test("v1.8.0 (P3-01): security-reconcile-encryption falha de forma fail-closed com PIN errado e incrementa lockout", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2800, desp: 950, portfolio_posicoes: [] },
  });

  try {
    await h.invokeIpc("security-set-pin", "842910");
    await h.invokeIpc("security-enable-encryption", "842910");

    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    await createTempSqliteFile(dbPath);
    const originalBytes = fs.readFileSync(dbPath);

    const recRes = await h.invokeIpc("security-reconcile-encryption", "000000");
    assert.equal(recRes.ok, false, "PIN errado tem de ser recusado");
    assert.ok(recRes.error, "Erro descritivo tem de ser devolvido");

    assert.equal(fs.existsSync(dbPath), true, "cashboard.db tem de permanecer intacto");
    assert.deepEqual(fs.readFileSync(dbPath), originalBytes, "Conteúdo de cashboard.db não pode ser alterado");
    assert.equal(fs.existsSync(encPath), false, "cashboard.db.enc não pode ser criado com PIN errado");

    const status = await h.invokeIpc("security-status");
    assert.equal(status.dbStatus.hybridState, true, "hybridState tem de manter-se true");

    const lockoutPath = path.join(path.dirname(h.dataPath), ".veltro-lockout.json");
    assert.equal(fs.existsSync(lockoutPath), true, ".veltro-lockout.json tem de ser persistido");
    const lockout = JSON.parse(fs.readFileSync(lockoutPath, "utf8"));
    assert.ok(lockout.attempts >= 1, "Contador de tentativas falhadas tem de ser incrementado");
  } finally {
    h.cleanup();
  }
});

test("v1.8.0 (P3-01): security-reconcile-encryption recusa cenário não elegível sem modificar ficheiros", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2800, desp: 950, portfolio_posicoes: [] },
  });

  try {
    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    await createTempSqliteFile(dbPath);
    const originalDados = fs.readFileSync(h.dataPath, "utf8");
    const originalDb = fs.readFileSync(dbPath);

    const recRes = await h.invokeIpc("security-reconcile-encryption", "842910");
    assert.equal(recRes.ok, false, "Cenário plaintext sem hybridState tem de ser recusado");
    assert.ok(recRes.error, "Erro descritivo tem de ser devolvido");

    assert.equal(fs.readFileSync(h.dataPath, "utf8"), originalDados, "dados.json não pode ser alterado");
    assert.deepEqual(fs.readFileSync(dbPath), originalDb, "cashboard.db não pode ser alterado");
    assert.equal(fs.existsSync(encPath), false, "cashboard.db.enc não pode ser criado");
  } finally {
    h.cleanup();
  }
});
