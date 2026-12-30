import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

const require = createRequire(import.meta.url);
const { writeFileAtomicAsync } = require("../electron/ipc/security.js");

const IS_POSIX = process.platform !== "win32";

test("v1.5.0 (P2-01): writeFileAtomicAsync aplica modo 0o600 (POSIX) em texto UTF-8 e Buffer", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-v150-mode-"));
  try {
    const textFile = path.join(tmpDir, "segredo.json");
    const binFile = path.join(tmpDir, "segredo.bin");

    await writeFileAtomicAsync(textFile, JSON.stringify({ ok: true }));
    await writeFileAtomicAsync(binFile, Buffer.from([0x56, 0x45, 0x4c, 0x54, 0x52, 0x4f]));

    assert.equal(JSON.parse(fs.readFileSync(textFile, "utf8")).ok, true);
    assert.deepEqual(fs.readFileSync(binFile), Buffer.from([0x56, 0x45, 0x4c, 0x54, 0x52, 0x4f]));

    if (IS_POSIX) {
      assert.equal(
        fs.statSync(textFile).mode & 0o777,
        0o600,
        "Ficheiro texto gravado por writeFileAtomicAsync tem de ter modo 0o600"
      );
      assert.equal(
        fs.statSync(binFile).mode & 0o777,
        0o600,
        "Ficheiro Buffer gravado por writeFileAtomicAsync tem de ter modo 0o600"
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.5.0 (P2-01): writeFileAtomicAsync limpa tmpPath quando rename falha (zero .tmp órfão)", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-v150-clean-"));
  try {
    // Diretório existente como alvo força EISDIR/EPERM no fsp.rename(tmpPath, targetDir)
    const targetDir = path.join(tmpDir, "alvo-diretorio");
    fs.mkdirSync(targetDir);

    await assert.rejects(
      () => writeFileAtomicAsync(targetDir, "dados-sensiveis"),
      (err) => Boolean(err && err.code)
    );

    const remaining = fs.readdirSync(tmpDir).filter((f) => f.includes(".tmp."));
    assert.deepEqual(
      remaining,
      [],
      `Não pode restar nenhum ficheiro .tmp órfão após falha no rename; encontrados: ${remaining.join(", ")}`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.5.0 (P2-01): security-enable-encryption e security-disable-encryption preservam permissões 0o600 em todos os ficheiros sensíveis", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2600, desp: 950, portfolio_posicoes: [] },
  });

  try {
    await h.triggerReady();

    const dbPath = path.join(h.tmpDir, "cashboard.db");
    const encPath = `${dbPath}.enc`;
    const lockoutPath = path.join(h.tmpDir, ".veltro-lockout.json");
    const backupDir = path.join(h.tmpDir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const dailyBak = path.join(backupDir, "dados_2026-12-30.json");
    fs.writeFileSync(dailyBak, JSON.stringify({ sal: 2600, segredo: "plaintext" }), "utf8");

    // Cria base SQLite válida em Node 22+ (ou ficheiro binário sintético em runtimes sem node:sqlite)
    let createdRealSqlite = false;
    try {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(dbPath);
      db.exec("CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY, value TEXT);");
      db.prepare("INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)").run(
        "app_state",
        JSON.stringify({ sal: 2600 })
      );
      db.close();
      createdRealSqlite = true;
    } catch {
      fs.writeFileSync(dbPath, Buffer.from("SQLite format 3\0mock-v150"));
    }

    assert.equal((await h.invokeIpc("security-set-pin", "5678")).ok, true);
    // Gera .veltro-lockout.json via tentativa de verificação de PIN
    assert.equal((await h.invokeIpc("security-verify-pin", "0000")).ok, false);
    assert.equal((await h.invokeIpc("security-verify-pin", "5678")).ok, true);

    assert.equal((await h.invokeIpc("security-enable-encryption", "5678")).ok, true);

    assert.equal(fs.existsSync(encPath), true, "cashboard.db.enc tem de existir após enable-encryption");
    assert.equal(fs.existsSync(h.dataPath), true, "dados.json tem de existir após enable-encryption");
    assert.equal(fs.existsSync(lockoutPath), true, ".veltro-lockout.json tem de existir após verify-pin");
    assert.equal(fs.existsSync(dailyBak), true, "backups/dados_*.json tem de existir após enable-encryption");

    if (IS_POSIX) {
      for (const [label, filePath] of [
        ["cashboard.db.enc", encPath],
        ["dados.json (encriptado)", h.dataPath],
        [".veltro-lockout.json", lockoutPath],
        ["backups/dados_2026-12-30.json", dailyBak],
      ]) {
        assert.equal(
          fs.statSync(filePath).mode & 0o777,
          0o600,
          `${label} tem de ter permissões 0o600`
        );
      }
    }

    // Desativar encriptação deve restaurar dados.json e cashboard.db também com 0o600
    assert.equal((await h.invokeIpc("security-disable-encryption", "5678")).ok, true);
    assert.equal(fs.existsSync(dbPath), true, "cashboard.db tem de ser restaurado após disable-encryption");
    assert.equal(fs.existsSync(encPath), false, "cashboard.db.enc tem de ser removido após disable-encryption");

    if (IS_POSIX) {
      assert.equal(
        fs.statSync(h.dataPath).mode & 0o777,
        0o600,
        "dados.json (restaurado) tem de ter permissões 0o600"
      );
      assert.equal(
        fs.statSync(dbPath).mode & 0o777,
        0o600,
        "cashboard.db (restaurado) tem de ter permissões 0o600"
      );
    }

    // Em Node 22 com SQLite real, valida que o conteúdo restaurado é legível
    if (createdRealSqlite) {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT value FROM kv_store WHERE key = ?").get("app_state");
      db.close();
      assert.equal(JSON.parse(row.value).sal, 2600);
    }
  } finally {
    h.cleanup();
  }
});
