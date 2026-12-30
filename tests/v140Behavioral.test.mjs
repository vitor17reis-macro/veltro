import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

const require = createRequire(import.meta.url);
const { createCashboardModule } = require("../electron/ipc/cashboard.js");

test("v1.4.0 (P3-01): app.on('will-quit') é idempotente ao registar createCashboardModule várias vezes na mesma instância app", () => {
  const listeners = new Map();
  const fakeApp = {
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
    },
  };
  const fakeIpc = { handle() {} };
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-v140-willquit-"));

  try {
    const baseDeps = {
      app: fakeApp,
      ipcMain: fakeIpc,
      assertTrustedSender: () => {},
      CASHBOARD_DB_PATH: path.join(tmpDir, "cashboard.db"),
      CASHBOARD_ENC_PATH: path.join(tmpDir, "cashboard.db.enc"),
      ficheiroPrincipalEstaEncriptado: () => false,
      getCachedKey: () => null,
      writeFileAtomicSync: () => {},
    };

    const sBefore = process.listenerCount("SIGHUP");
    for (let i = 0; i < 4; i++) {
      createCashboardModule(baseDeps);
    }

    const willQuitList = listeners.get("will-quit") || [];
    assert.equal(willQuitList.length, 1, `Esperava exatamente 1 listener will-quit no mesmo app, obteve ${willQuitList.length}`);
    assert.ok(process.listenerCount("SIGHUP") <= Math.max(1, sBefore), "SIGHUP não pode acumular listeners");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.4.0 (P2-03 + fix BACKUP_DIR): security-enable-encryption cifra backups diários pré-existentes em backups/ via fs.promises", async () => {
  const h = loadElectronHarness({
    initialData: { sal: 2400, desp: 900, portfolio_posicoes: [] },
  });

  try {
    await h.triggerReady();
    // Cria um backup diário em texto simples antes de ativar a encriptação
    const backupDir = path.join(h.tmpDir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const dailyBak = path.join(backupDir, "dados_2026-12-30.json");
    fs.writeFileSync(dailyBak, JSON.stringify({ sal: 2400, segredo: "texto-simples" }), "utf8");

    assert.equal((await h.invokeIpc("security-set-pin", "4321")).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", "4321")).ok, true);

    const parsedBak = JSON.parse(fs.readFileSync(dailyBak, "utf8"));
    assert.equal(parsedBak.__encrypted, true, "Backup diário em backups/ tem de ficar cifrado");
    assert.equal(parsedBak.segredo, undefined, "Texto simples não pode permanecer no backup diário");
  } finally {
    h.cleanup();
  }
});
