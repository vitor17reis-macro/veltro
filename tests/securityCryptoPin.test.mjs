import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadElectronHarness } from "./helpers/loadElectronMock.mjs";

const SENSITIVE_SEED = {
  realData: { "2026-04": { sal: 4250, desp: 980 } },
  portfolio_posicoes: [{ ticker: "VWCE.DE", quantidade: 100, precoActual: 125 }],
  inflationData: { fetchedAt: new Date().toISOString(), byYear: { "2025": 0.023 } },
};

test("dado_pin_curto_ou_vazio_quando_define_pin_entao_rejeita_sem_alterar_dados", async () => {
  const harness = loadElectronHarness({ initialData: SENSITIVE_SEED });
  try {
    for (const invalid of ["", "1", "123", null, undefined]) {
      const res = await harness.invokeIpc("security-set-pin", invalid);
      assert.equal(res.ok, false);
    }
    const raw = JSON.parse(fs.readFileSync(harness.dataPath, "utf8"));
    assert.equal(raw.seguranca, undefined);
  } finally {
    harness.cleanup();
  }
});

test("dado_pin_valido_quando_define_pin_entao_guarda_hash_scrypt_e_salt_sem_texto_simples", async () => {
  const harness = loadElectronHarness({ initialData: SENSITIVE_SEED });
  try {
    const res = await harness.invokeIpc("security-set-pin", "4829");
    assert.deepEqual(res, { ok: true });

    const rawText = fs.readFileSync(harness.dataPath, "utf8");
    assert.equal(rawText.includes("4829"), false, "PIN nunca pode ser gravado em texto simples");

    const raw = JSON.parse(rawText);
    assert.equal(raw.seguranca.enabled, true);
    assert.match(raw.seguranca.pinHash, /^[0-9a-f]{128}$/);
    assert.match(raw.seguranca.salt, /^[0-9a-f]{32}$/);

    const status = await harness.invokeIpc("security-status");
    assert.deepEqual(status, { enabled: true, canTouchID: false, encryptionEnabled: false, dbStatus: { plainExists: false, encExists: false, hybridState: false } });

    assert.deepEqual(await harness.invokeIpc("security-verify-pin", "0000"), { ok: false });
    assert.deepEqual(await harness.invokeIpc("security-verify-pin", "4829"), { ok: true });
  } finally {
    harness.cleanup();
  }
});

test("dado_app_sem_pin_ou_pin_errado_quando_ativa_encriptacao_entao_recusa_e_mantem_texto_simples", async () => {
  const harness = loadElectronHarness({ initialData: SENSITIVE_SEED });
  try {
    const noPin = await harness.invokeIpc("security-enable-encryption", "4829");
    assert.equal(noPin.ok, false);

    await harness.invokeIpc("security-set-pin", "4829");
    const wrongPin = await harness.invokeIpc("security-enable-encryption", "9999");
    assert.equal(wrongPin.ok, false);

    const raw = JSON.parse(fs.readFileSync(harness.dataPath, "utf8"));
    assert.equal(raw.__encrypted, undefined);
  } finally {
    harness.cleanup();
  }
});

test("dado_pin_correto_quando_ativa_encriptacao_entao_dados_json_fica_cifrado_em_aes_256_gcm", async () => {
  const harness = loadElectronHarness({ initialData: SENSITIVE_SEED });
  try {
    await harness.invokeIpc("security-set-pin", "4829");
    const res = await harness.invokeIpc("security-enable-encryption", "4829");
    assert.deepEqual(res, { ok: true });

    const rawText = fs.readFileSync(harness.dataPath, "utf8");
    assert.equal(rawText.includes("VWCE.DE"), false);
    assert.equal(rawText.includes("4250"), false);
    assert.equal(rawText.includes("4829"), false);

    const payload = JSON.parse(rawText);
    assert.equal(payload.__encrypted, true);
    assert.match(payload.iv, /^[0-9a-f]{24}$/); // 12 bytes GCM IV
    assert.match(payload.authTag, /^[0-9a-f]{32}$/); // 16 bytes GCM tag
    assert.match(payload.salt, /^[0-9a-f]{32}$/);
    assert.equal(typeof payload.data, "string");
    assert.ok(Buffer.from(payload.data, "base64").length > 0);
    assert.match(payload.authPinHash, /^[0-9a-f]{128}$/);
    assert.match(payload.authPinSalt, /^[0-9a-f]{32}$/);

    const status = await harness.invokeIpc("security-status");
    assert.deepEqual(status, { enabled: true, canTouchID: false, encryptionEnabled: true, dbStatus: { plainExists: false, encExists: false, hybridState: false } });
  } finally {
    harness.cleanup();
  }
});

test("dado_ficheiro_encriptado_e_sessao_bloqueada_quando_tenta_ler_gravar_ou_desativar_entao_protege_dados", async () => {
  const writer = loadElectronHarness({ initialData: SENSITIVE_SEED });
  let encryptedRaw;
  try {
    await writer.invokeIpc("security-set-pin", "4829");
    await writer.invokeIpc("security-enable-encryption", "4829");
    encryptedRaw = fs.readFileSync(writer.dataPath, "utf8");
  } finally {
    writer.cleanup();
  }

  // Nova sessao (cachedKey === null) a ler o ficheiro ja encriptado
  const locked = loadElectronHarness({ initialData: encryptedRaw });
  try {
    const status = await locked.invokeIpc("security-status");
    assert.deepEqual(status, { enabled: true, canTouchID: false, encryptionEnabled: true, dbStatus: { plainExists: false, encExists: false, hybridState: false } });

    // Enquanto bloqueado, load-data devolve fallback vazio sem vazar dados
    const loadedLocked = await locked.invokeIpc("load-data");
    assert.deepEqual(loadedLocked, { portfolio_posicoes: [] });

    // Guarda critica: save-data nao pode sobrescrever ficheiro encriptado sem chave
    await locked.invokeIpc("save-data", { portfolio_posicoes: [{ ticker: "POISON" }] });
    assert.equal(fs.readFileSync(locked.dataPath, "utf8"), encryptedRaw);

    // refresh-prices tambem recusa enquanto bloqueado
    const refreshRes = await locked.invokeIpc("refresh-prices");
    assert.deepEqual(refreshRes, { ok: false, updated: 0, total: 0, locked: true });
    assert.equal(fs.readFileSync(locked.dataPath, "utf8"), encryptedRaw);

    // Operacoes administrativas sensiveis bloqueadas antes de desbloquear
    assert.equal((await locked.invokeIpc("security-disable")).ok, false);
    assert.equal((await locked.invokeIpc("security-set-pin", "1111")).ok, false);
    assert.equal((await locked.invokeIpc("security-disable-encryption", "4829")).ok, false);

    // PIN errado mantem bloqueado
    assert.deepEqual(await locked.invokeIpc("security-verify-pin", "0000"), { ok: false });
    assert.deepEqual(await locked.invokeIpc("load-data"), { portfolio_posicoes: [] });

    // PIN correto deriva a chave e desbloqueia a leitura
    assert.deepEqual(await locked.invokeIpc("security-verify-pin", "4829"), { ok: true });
    const unlockedData = await locked.invokeIpc("load-data");
    assert.equal(unlockedData.portfolio_posicoes[0].ticker, "VWCE.DE");
    assert.equal(unlockedData.realData["2026-04"].sal, 4250);
  } finally {
    locked.cleanup();
  }
});

test("dado_ficheiro_encriptado_adulterado_quando_desbloqueia_e_le_entao_gcm_falha_decifragem", async () => {
  const writer = loadElectronHarness({ initialData: SENSITIVE_SEED });
  let tamperedRaw;
  try {
    await writer.invokeIpc("security-set-pin", "4829");
    await writer.invokeIpc("security-enable-encryption", "4829");
    const payload = JSON.parse(fs.readFileSync(writer.dataPath, "utf8"));
    // Adultera o primeiro byte do authTag mantendo hex valido
    const firstByte = payload.authTag.slice(0, 2) === "ff" ? "00" : "ff";
    payload.authTag = firstByte + payload.authTag.slice(2);
    tamperedRaw = JSON.stringify(payload);
  } finally {
    writer.cleanup();
  }

  const harness = loadElectronHarness({ initialData: tamperedRaw });
  try {
    const verify = await harness.invokeIpc("security-verify-pin", "4829");
    assert.deepEqual(verify, { ok: true });
    const loaded = await harness.invokeIpc("load-data");
    assert.deepEqual(loaded, { portfolio_posicoes: [] });
  } finally {
    harness.cleanup();
  }
});

test("dado_dados_encriptados_e_desbloqueados_quando_grava_entao_backup_diario_tambem_fica_encriptado", async () => {
  const writer = loadElectronHarness({ initialData: SENSITIVE_SEED });
  let encryptedRaw;
  try {
    await writer.invokeIpc("security-set-pin", "4829");
    await writer.invokeIpc("security-enable-encryption", "4829");
    encryptedRaw = fs.readFileSync(writer.dataPath, "utf8");
  } finally {
    writer.cleanup();
  }

  const harness = loadElectronHarness({ initialData: encryptedRaw });
  try {
    assert.deepEqual(await harness.invokeIpc("security-verify-pin", "4829"), { ok: true });

    const updated = { ...SENSITIVE_SEED, seguranca: { enabled: true }, notaSecreta: "SEGREDO_BACKUP" };
    await harness.invokeIpc("save-data", updated);

    const hoje = new Date().toISOString().slice(0, 10);
    const backupFile = path.join(harness.backupDir, `dados_${hoje}.json`);
    assert.equal(fs.existsSync(backupFile), true);

    const backupRaw = fs.readFileSync(backupFile, "utf8");
    assert.equal(backupRaw.includes("SEGREDO_BACKUP"), false, "Backup diario nao pode ficar em texto simples");
    assert.equal(backupRaw.includes("VWCE.DE"), false);

    const parsedBackup = JSON.parse(backupRaw);
    assert.equal(parsedBackup.__encrypted, true);
    assert.match(parsedBackup.iv, /^[0-9a-f]{24}$/);
    assert.match(parsedBackup.authTag, /^[0-9a-f]{32}$/);
  } finally {
    harness.cleanup();
  }
});

test("dado_dados_encriptados_quando_altera_pin_entao_roda_chave_e_re_encripta", async () => {
  const harness = loadElectronHarness({ initialData: SENSITIVE_SEED });
  let reencryptedRaw;
  let oldSalt;
  try {
    await harness.invokeIpc("security-set-pin", "4829");
    await harness.invokeIpc("security-enable-encryption", "4829");
    oldSalt = JSON.parse(fs.readFileSync(harness.dataPath, "utf8")).salt;

    const rotRes = await harness.invokeIpc("security-set-pin", "7391");
    assert.deepEqual(rotRes, { ok: true });
    reencryptedRaw = fs.readFileSync(harness.dataPath, "utf8");
    const newPayload = JSON.parse(reencryptedRaw);
    assert.notEqual(newPayload.salt, oldSalt, "Salt da chave de encriptacao deve rodar ao alterar PIN");
  } finally {
    harness.cleanup();
  }

  const fresh = loadElectronHarness({ initialData: reencryptedRaw });
  try {
    assert.deepEqual(await fresh.invokeIpc("security-verify-pin", "4829"), { ok: false });
    assert.deepEqual(await fresh.invokeIpc("security-verify-pin", "7391"), { ok: true });
    const loaded = await fresh.invokeIpc("load-data");
    assert.equal(loaded.portfolio_posicoes[0].ticker, "VWCE.DE");
  } finally {
    fresh.cleanup();
  }
});

test("dado_dados_encriptados_quando_desativa_encriptacao_entao_restaura_json_simples_apenas_com_pin_correto", async () => {
  const harness = loadElectronHarness({ initialData: SENSITIVE_SEED });
  try {
    await harness.invokeIpc("security-set-pin", "4829");
    await harness.invokeIpc("security-enable-encryption", "4829");

    const wrong = await harness.invokeIpc("security-disable-encryption", "0000");
    assert.equal(wrong.ok, false);
    assert.equal(JSON.parse(fs.readFileSync(harness.dataPath, "utf8")).__encrypted, true);

    const ok = await harness.invokeIpc("security-disable-encryption", "4829");
    assert.deepEqual(ok, { ok: true });

    const plain = JSON.parse(fs.readFileSync(harness.dataPath, "utf8"));
    assert.equal(plain.__encrypted, undefined);
    assert.equal(plain.portfolio_posicoes[0].ticker, "VWCE.DE");

    const disablePin = await harness.invokeIpc("security-disable");
    assert.deepEqual(disablePin, { ok: true });
  } finally {
    harness.cleanup();
  }
});

test("dado_dados_com_portfolio_e_realData_quando_grava_payload_parcial_entao_preserva_registos", async () => {
  const harness = loadElectronHarness({
    initialData: {
      sal: 1250,
      realData: { 1: { sal_real: 1250 } },
      portfolio_posicoes: [{ ticker: "BTC-EUR", quantidade: 0.01 }],
    },
  });
  try {
    await harness.invokeIpc("save-data", { inflationData: { pt: 2.1 } });
    const loaded = await harness.invokeIpc("load-data");
    assert.equal(loaded.portfolio_posicoes.length, 1);
    assert.equal(loaded.portfolio_posicoes[0].ticker, "BTC-EUR");
    assert.equal(loaded.realData["1"].sal_real, 1250);
    assert.equal(loaded.inflationData.pt, 2.1);
  } finally {
    harness.cleanup();
  }
});
