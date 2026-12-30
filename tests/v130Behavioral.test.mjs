import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";

import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";
import { computeAmortizationSlices } from "../lib/amortization.ts";
import { pathToFileURL } from "node:url";

const amortUrl = pathToFileURL(path.resolve("lib/amortization.ts")).href;
const helpersSrc = fs
  .readFileSync(path.resolve("src/pages/movimentos/movimentosHelpers.js"), "utf8")
  .replace(/from\s+["']\.\.\/\.\.\/\.\.\/lib\/amortization["']/, `from ${JSON.stringify(amortUrl)}`);
const { getAmortizedSliceForYm, unitsToMonths } = await import(
  `data:text/javascript;base64,${Buffer.from(helpersSrc, "utf8").toString("base64")}`
);

// 1. Registo idempotente de signal handlers (zero MaxListenersExceededWarning)
test("v1.3.0: carregar electron.js múltiplas vezes mantém listenerCount('SIGHUP') estável", () => {
  const harnesses = [];
  try {
    // Primeiro carregamento pode registar 1 listener global; os seguintes nunca podem duplicar
    harnesses.push(loadElectronHarness({ initialData: {} }));
    const afterFirst = process.listenerCount("SIGHUP");
    const afterFirstExit = process.listenerCount("exit");

    for (let i = 0; i < 4; i++) {
      harnesses.push(loadElectronHarness({ initialData: {} }));
    }

    assert.equal(process.listenerCount("SIGHUP"), afterFirst, "SIGHUP não pode acumular listeners");
    assert.equal(process.listenerCount("exit"), afterFirstExit, "exit não pode acumular listeners");
  } finally {
    for (const h of harnesses) h.cleanup();
  }
});

// 2. Exportação de backup encriptado exclusivamente em os.tmpdir() (ambiente restrito)
test("v1.3.0: export-encrypted-backup funciona em os.tmpdir() sem escrita fora da sandbox", async () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-v130-bak-"));
  const outFile = path.join(outDir, "backup.enc");
  const h = loadElectronHarness({
    initialData: { sal: 2100, desp: 800, portfolio_posicoes: [] },
    dialogSaveResult: { canceled: false, filePath: outFile },
  });
  const dbPath = path.join(h.tmpDir, "cashboard.db");

  try {
    const db = new DatabaseSync(dbPath);
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE accounts (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT, balance REAL DEFAULT 0, currency TEXT DEFAULT 'EUR');
      INSERT INTO accounts (id, user_id, name, type, balance) VALUES ('a1', 'u1', 'Ordem', 'checking', 1500.50);
    `);
    db.close();

    await h.triggerReady();
    assert.equal((await h.invokeIpc("security-set-pin", "7788")).ok, true);
    assert.equal((await h.invokeIpc("security-enable-encryption", "7788")).ok, true);

    const res = await h.invokeIpc("export-encrypted-backup");
    assert.equal(res.ok, true);
    assert.equal(res.path, outFile);
    assert.equal(fs.existsSync(outFile), true);
    const parsed = JSON.parse(fs.readFileSync(outFile, "utf8"));
    assert.equal(parsed.__encrypted, true);
    assert.equal(parsed.format, "sqlite-aes-256-gcm");
  } finally {
    try { fs.rmSync(outDir, { recursive: true, force: true }); } catch {}
    h.cleanup();
  }
});

// 3. Consistência de amortização (lib/amortization.ts ↔ Movimentos.js)
test("v1.3.0: getAmortizedSliceForYm coincide ao cêntimo com computeAmortizationSlices (12M, pro-rata meio do mês e 3M/6M/Ano)", () => {
  // 3a. 12 meses a começar no dia 1
  const txFull = {
    is_amortized: true,
    amount: 1200,
    total_units: 12,
    unit_type: "months",
    amortization_start: "2026-01-01",
    date: "2026-01-01",
  };
  const slicesFull = computeAmortizationSlices({
    startDate: "2026-01-01",
    totalAmount: 1200,
    unitType: "months",
    totalUnits: 12,
  });
  let sumFull = 0;
  for (const sl of slicesFull) {
    const movVal = getAmortizedSliceForYm(txFull, sl.monthKey);
    assert.equal(movVal, sl.amount, `Divergência em ${sl.monthKey}`);
    sumFull += movVal;
  }
  assert.ok(Math.abs(sumFull - 1200) < 1e-6, `Soma 12M esperada 1200, obtida ${sumFull}`);

  // 3b. Pro-rata a começar a meio do mês (15 de março)
  const txMid = {
    is_amortized: true,
    amount: 1200,
    total_units: 12,
    unit_type: "months",
    amortization_start: "2026-03-15",
    date: "2026-03-15",
  };
  const slicesMid = computeAmortizationSlices({
    startDate: "2026-03-15",
    totalAmount: 1200,
    unitType: "months",
    totalUnits: 12,
  });
  let sumMid = 0;
  for (const sl of slicesMid) {
    const movVal = getAmortizedSliceForYm(txMid, sl.monthKey);
    assert.equal(movVal, sl.amount, `Divergência pro-rata em ${sl.monthKey}`);
    sumMid += movVal;
  }
  assert.ok(Math.abs(sumMid - 1200) < 1e-6, `Soma pro-rata esperada 1200, obtida ${sumMid}`);

  // 3c. Períodos multi-mês (3M, 6M, Ano)
  for (const nMonths of [3, 6, 12]) {
    const yms = slicesFull.slice(0, nMonths).map((s) => s.monthKey);
    const movSum = yms.reduce((acc, ym) => acc + getAmortizedSliceForYm(txFull, ym), 0);
    const libSum = slicesFull.slice(0, nMonths).reduce((acc, s) => acc + s.amount, 0);
    assert.ok(Math.abs(movSum - libSum) < 1e-6, `Soma ${nMonths}M deve coincidir exatamente`);
  }

  // 3d. unitsToMonths mantém paridade com unitsToDurationMonths
  assert.equal(unitsToMonths(1, "years"), 12);
  assert.equal(unitsToMonths(6, "months"), 6);
});
