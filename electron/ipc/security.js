'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { writeKvStateToDb } = require('../sqlite');

const fsp = fs.promises;

async function fileExistsAsync(targetPath) {
  try {
    await fsp.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function writeFileAtomicAsync(targetPath, content) {
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  try {
    if (Buffer.isBuffer(content)) {
      await fsp.writeFile(tmpPath, content, { mode: 0o600 });
    } else {
      await fsp.writeFile(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
    }
    if (process.platform !== 'win32') {
      await fsp.chmod(tmpPath, 0o600);
    }
    await fsp.rename(tmpPath, targetPath);
  } catch (err) {
    await unlinkIfExistsAsync(tmpPath);
    throw err;
  }
}

async function unlinkIfExistsAsync(targetPath, warnLabel) {
  try {
    await fsp.unlink(targetPath);
  } catch (e) {
    if (e?.code !== 'ENOENT' && warnLabel) {
      console.warn(warnLabel, e.message);
    }
  }
}

function registerSecurityHandlers({
  app,
  ipcMain,
  dialog,
  systemPreferences,
  assertTrustedSender,
  USER_DATA_DIR,
  DATA_PATH,
  BACKUP_DIR,
  CASHBOARD_DB_PATH,
  CASHBOARD_ENC_PATH,
  ficheiroPrincipalEstaEncriptado,
  lerDados,
  guardarDados,
  writeFileAtomicSync,
  deriveKey,
  encryptJSON,
  decryptJSON,
  getCachedKey,
  setCachedKey,
  getCachedSalt,
  setCachedSalt,
  lockSession,
  closeSharedSqliteDb,
  cleanupTempSqlite,
  syncEncryptedSqlite,
  getActiveSqlitePath,
  getMainWindow,
  DatabaseSync,
  openSqliteDb,
  resetUnlockedSqliteState,
  onPostUnlockBackup,
}) {
function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

ipcMain.handle('security-status', async (event) => {
  assertTrustedSender(event);
  // Peek directo ao ficheiro, sem depender de lerDados() (que devolve vazio
  // se ainda estiver bloqueado) — senão o ecrã de bloqueio seria saltado
  // indevidamente logo a seguir a activar a encriptação.
  let enabled = false;
  let encryptionEnabled = false;
  try {
    const raw = await fsp.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed.__encrypted) {
      enabled = !!parsed.authPinHash;
      encryptionEnabled = true;
    } else {
      enabled = !!(parsed.seguranca || {}).enabled;
    }
  } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao ler estado de encriptação:', e.message); }
  if (!encryptionEnabled) {
    try {
      const dados = lerDados();
      if (dados && dados.seguranca && typeof dados.seguranca.enabled === 'boolean') {
        enabled = dados.seguranca.enabled;
      }
    } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao ler estado PIN:', e.message); }
  }
  // Nota: Touch ID via Electron só funciona fiavelmente numa app empacotada e
  // assinada digitalmente — não no processo genérico "Electron" usado em
  // desenvolvimento. Por isso, sinalizamos sempre canTouchID=false aqui e o
  // ecrã de bloqueio usa só PIN, mantendo o fluxo de trabalho rápido actual.
  const plainExists = await fileExistsAsync(CASHBOARD_DB_PATH);
  const encExists = await fileExistsAsync(CASHBOARD_ENC_PATH);
  const hybridState = Boolean(
    (encryptionEnabled && plainExists && !encExists) ||
    (!encryptionEnabled && encExists) ||
    (plainExists && encExists)
  );
  return {
    enabled,
    canTouchID: false,
    encryptionEnabled,
    dbStatus: { plainExists, encExists, hybridState },
  };
});

ipcMain.handle('security-lock', async (event) => {
  assertTrustedSender(event);
  lockSession(false);
  return { ok: true };
});

ipcMain.handle('security-set-pin', async (event, pin) => {
  assertTrustedSender(event);
  if (!pin || String(pin).length < 4) return { ok: false, error: 'PIN deve ter pelo menos 4 dígitos' };
  const jaEncriptado = ficheiroPrincipalEstaEncriptado();
  if (jaEncriptado && !getCachedKey()) {
    return { ok: false, error: 'Desbloqueia a app antes de alterar o PIN' };
  }
  const dados = lerDados();
  const salt = crypto.randomBytes(16).toString('hex');
  const pinHash = hashPin(String(pin), salt);
  dados.seguranca = { enabled: true, pinHash, salt };
  if (jaEncriptado) {
    // Mudar o PIN implica uma chave de encriptação nova — nunca reutilizar a
    // chave antiga derivada do PIN anterior. Só confirma após re-encriptação bem-sucedida.
    const prevKey = getCachedKey();
    const prevSalt = getCachedSalt();
    const novoEncKeySalt = crypto.randomBytes(16).toString('hex');
    const novaKey = deriveKey(pin, novoEncKeySalt);
    let prevEncBuf = null;
    if (await fileExistsAsync(CASHBOARD_ENC_PATH)) {
      const activeTmp = getActiveSqlitePath();
      if (!activeTmp || !(await fileExistsAsync(activeTmp))) {
        return { ok: false, error: 'Base de dados SQLite encriptada inacessível para re-encriptação' };
      }
      try {
        prevEncBuf = await fsp.readFile(CASHBOARD_ENC_PATH);
        if (DatabaseSync) {
          let db;
          try {
            db = openSqliteDb(activeTmp);
            db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
          } finally {
            try { db?.close(); } catch {}
          }
        }
        const sqlitePlainBuf = await fsp.readFile(activeTmp);
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', novaKey, iv);
        const encData = Buffer.concat([cipher.update(sqlitePlainBuf), cipher.final()]);
        const authTag = cipher.getAuthTag();
        await writeFileAtomicAsync(CASHBOARD_ENC_PATH, JSON.stringify({
          __encrypted: true,
          format: 'sqlite-aes-256-gcm',
          salt: novoEncKeySalt,
          iv: iv.toString('hex'),
          authTag: authTag.toString('hex'),
          data: encData.toString('base64'),
          authPinHash: pinHash,
          authPinSalt: salt,
        }));
      } catch (e) {
        console.error('Erro ao re-encriptar SQLite ao alterar PIN:', e.message);
        return { ok: false, error: 'Falha ao re-encriptar a base de dados SQLite; PIN não alterado' };
      }
    }
    try {
      setCachedKey(novaKey);
      setCachedSalt(novoEncKeySalt);
      const saved = guardarDados(dados);
      if (saved === false) {
        throw new Error('guardarDados devolveu false');
      }
    } catch (e) {
      setCachedKey(prevKey);
      setCachedSalt(prevSalt);
      if (prevEncBuf) {
        try {
          await writeFileAtomicAsync(CASHBOARD_ENC_PATH, prevEncBuf);
        } catch (rbErr) {
          console.error('Erro ao restaurar cashboard.db.enc após falha em security-set-pin:', rbErr.message);
        }
      }
      console.error('Erro ao gravar dados com o novo PIN:', e.message);
      return { ok: false, error: 'Falha ao gravar dados com o novo PIN' };
    }
    return { ok: true };
  }
  const savedPlain = guardarDados(dados);
  if (savedPlain === false) {
    return { ok: false, error: 'Falha ao gravar novo PIN' };
  }
  return { ok: true };
});

ipcMain.handle('security-disable', async (event) => {
  assertTrustedSender(event);
  if (ficheiroPrincipalEstaEncriptado()) {
    return { ok: false, error: 'Desativa primeiro a encriptação, depois o PIN' };
  }
  const dados = lerDados();
  dados.seguranca = { enabled: false };
  guardarDados(dados);
  return { ok: true };
});

const PIN_LOCKOUT_PATH = path.join(USER_DATA_DIR, '.veltro-lockout.json');
function loadPinLockoutState() {
  try {
    if (fs.existsSync(PIN_LOCKOUT_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PIN_LOCKOUT_PATH, 'utf8'));
      return {
        attempts: Math.max(0, Number(parsed?.attempts) || 0),
        lockUntil: Math.max(0, Number(parsed?.lockUntil) || 0),
      };
    }
  } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao ler lockout PIN:', e.message); }
  return { attempts: 0, lockUntil: 0 };
}
async function savePinLockoutState(attempts, lockUntil) {
  try {
    await writeFileAtomicAsync(PIN_LOCKOUT_PATH, JSON.stringify({ attempts, lockUntil }));
  } catch (e) { console.warn('[Security] Erro ao persistir lockout PIN:', e.message); }
}
const _initLockout = loadPinLockoutState();
let pinFailedAttempts = _initLockout.attempts;
let pinLockUntil = _initLockout.lockUntil;

function getPinLockoutResponse() {
  if (Date.now() < pinLockUntil) {
    return {
      ok: false,
      locked: true,
      retryAfterMs: pinLockUntil - Date.now(),
      error: 'Demasiadas tentativas. Aguarda um momento.',
    };
  }
  return null;
}

async function registerPinFailure() {
  pinFailedAttempts++;
  if (pinFailedAttempts >= 5) {
    pinLockUntil = Date.now() + 30000;
  }
  await savePinLockoutState(pinFailedAttempts, pinLockUntil);
}

async function resetPinLockout() {
  pinFailedAttempts = 0;
  pinLockUntil = 0;
  await savePinLockoutState(0, 0);
}

ipcMain.handle('security-enable-encryption', async (event, pin) => {
  assertTrustedSender(event);
  const lockedRes = getPinLockoutResponse();
  if (lockedRes) return lockedRes;
  if (ficheiroPrincipalEstaEncriptado()) return { ok: false, error: 'Já está encriptado' };
  const dados = lerDados();
  const seg = dados.seguranca || {};
  if (!seg.enabled || !seg.pinHash || !seg.salt) return { ok: false, error: 'Define um PIN primeiro' };
  const attempt = hashPin(String(pin || ''), seg.salt);
  let match = false;
  try { match = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(seg.pinHash, 'hex')); } catch {}
  if (!match) {
    await registerPinFailure();
    return { ok: false, error: 'PIN incorreto' };
  }
  await resetPinLockout();

  const prevKey = getCachedKey();
  const prevSalt = getCachedSalt();
  const hadDataFile = await fileExistsAsync(DATA_PATH);
  const prevDataBuf = hadDataFile ? await fsp.readFile(DATA_PATH) : null;
  const hadEncBefore = await fileExistsAsync(CASHBOARD_ENC_PATH);

  const encKeySalt = crypto.randomBytes(16).toString('hex');
  setCachedKey(deriveKey(pin, encKeySalt));
  setCachedSalt(encKeySalt);

  const payload = encryptJSON(dados, getCachedKey(), getCachedSalt());
  await writeFileAtomicAsync(DATA_PATH, JSON.stringify(payload));

  // Encriptar base de dados SQLite real (~/.cashboard/cashboard.db -> .db.enc)
  if (await fileExistsAsync(CASHBOARD_DB_PATH)) {
    try {
      closeSharedSqliteDb();
      if (DatabaseSync) {
        let db;
        try {
          db = openSqliteDb(CASHBOARD_DB_PATH);
          db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        } finally {
          try { db?.close(); } catch {}
        }
      }
      const dbBuf = await fsp.readFile(CASHBOARD_DB_PATH);
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', getCachedKey(), iv);
      const encBuf = Buffer.concat([cipher.update(dbBuf), cipher.final()]);
      await writeFileAtomicAsync(CASHBOARD_ENC_PATH, JSON.stringify({
        __encrypted: true,
        format: 'sqlite-aes-256-gcm',
        salt: getCachedSalt(),
        iv: iv.toString('hex'),
        authTag: cipher.getAuthTag().toString('hex'),
        data: encBuf.toString('base64'),
        authPinHash: seg.pinHash,
        authPinSalt: seg.salt,
      }));
      for (const suffix of ['', '-wal', '-shm']) {
        await unlinkIfExistsAsync(`${CASHBOARD_DB_PATH}${suffix}`, '[Security] Erro ao remover ficheiro SQLite:');
      }
    } catch (e) {
      console.error('Erro ao encriptar SQLite:', e.message);
      // Rollback completo para nunca deixar dados.json cifrado em hybridState
      try {
        if (prevDataBuf !== null) {
          await writeFileAtomicAsync(DATA_PATH, prevDataBuf);
        } else {
          await unlinkIfExistsAsync(DATA_PATH);
        }
        if (!hadEncBefore) {
          await unlinkIfExistsAsync(CASHBOARD_ENC_PATH);
        }
      } catch (rbErr) {
        console.error('Erro ao fazer rollback após falha ao encriptar SQLite:', rbErr.message);
      }
      setCachedKey(prevKey);
      setCachedSalt(prevSalt);
      return { ok: false, error: 'Falha ao encriptar a base de dados SQLite' };
    }
  }

  // Remover backup pré-SQLite em texto simples (dados.json.pre-sqlite.bak)
  try {
    const preSqliteBak = `${DATA_PATH}.pre-sqlite.bak`;
    await unlinkIfExistsAsync(preSqliteBak);
    const dataDir = path.dirname(DATA_PATH);
    const baseName = `${path.basename(DATA_PATH)}.pre-sqlite.bak.`;
    if (await fileExistsAsync(dataDir)) {
      const entries = await fsp.readdir(dataDir);
      for (const f of entries) {
        if (f.startsWith(baseName)) {
          await unlinkIfExistsAsync(path.join(dataDir, f), '[Security] Erro ao remover backup pré-SQLite:');
        }
      }
    }
  } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao limpar backups pré-SQLite:', e.message); }

  // Re-encriptar backups em texto simples existentes na pasta backups/
  try {
    const backupDir = BACKUP_DIR || path.join(USER_DATA_DIR, 'backups');
    if (await fileExistsAsync(backupDir)) {
      const entries = await fsp.readdir(backupDir);
      const files = entries.filter(f => f.startsWith('dados_') && f.endsWith('.json'));
      for (const f of files) {
        const bPath = path.join(backupDir, f);
        try {
          const parsedB = JSON.parse(await fsp.readFile(bPath, 'utf8'));
          if (!parsedB.__encrypted) {
            await writeFileAtomicAsync(bPath, JSON.stringify(encryptJSON(parsedB, getCachedKey(), getCachedSalt())));
          }
        } catch (e) { console.warn('[Security] Erro ao cifrar backup diário:', e.message); }
      }
      // Cifrar ou remover qualquer backup SQLite em texto simples (cashboard_*.db) em backups/
      const plainDbBackups = entries.filter(f => f.startsWith('cashboard_') && f.endsWith('.db'));
      for (const f of plainDbBackups) {
        const bPath = path.join(backupDir, f);
        const encBPath = `${bPath}.enc`;
        try {
          const rawBuf = await fsp.readFile(bPath);
          const ivB = crypto.randomBytes(12);
          const cipherB = crypto.createCipheriv('aes-256-gcm', getCachedKey(), ivB);
          const encB = Buffer.concat([cipherB.update(rawBuf), cipherB.final()]);
          await writeFileAtomicAsync(encBPath, JSON.stringify({
            __encrypted: true,
            format: 'sqlite-aes-256-gcm',
            salt: getCachedSalt(),
            iv: ivB.toString('hex'),
            authTag: cipherB.getAuthTag().toString('hex'),
            data: encB.toString('base64'),
            authPinHash: seg.pinHash,
            authPinSalt: seg.salt,
          }));
        } catch (e) {
          console.warn('[Security] Erro ao cifrar backup SQLite diário:', e.message);
        } finally {
          await unlinkIfExistsAsync(bPath, '[Security] Erro ao remover backup SQLite plaintext:');
        }
      }
    }
  } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao listar backups:', e.message); }

  if (typeof onPostUnlockBackup === 'function') {
    try { await onPostUnlockBackup(); } catch (e) { console.warn('[Security] Erro no backup SQLite pós-encriptação:', e.message); }
  }

  return { ok: true };
});

ipcMain.handle('security-reconcile-encryption', async (event, pin) => {
  assertTrustedSender(event);
  if (Date.now() < pinLockUntil) {
    return {
      ok: false,
      locked: true,
      retryAfterMs: pinLockUntil - Date.now(),
      error: 'Demasiadas tentativas. Aguarda um momento.',
    };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(await fsp.readFile(DATA_PATH, 'utf8'));
  } catch (e) {
    if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao ler dados.json na reconciliação:', e.message);
  }
  const encryptionEnabled = Boolean(parsed && parsed.__encrypted && parsed.salt && parsed.authPinHash && parsed.authPinSalt);
  const plainExists = await fileExistsAsync(CASHBOARD_DB_PATH);
  const encExists = await fileExistsAsync(CASHBOARD_ENC_PATH);

  if (!(encryptionEnabled && plainExists && !encExists)) {
    return {
      ok: false,
      error: 'A reconciliação direta só se aplica quando dados.json está encriptado e cashboard.db ainda está em texto simples.',
    };
  }

  const attempt = hashPin(String(pin || ''), parsed.authPinSalt);
  let match = false;
  try {
    match = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(parsed.authPinHash, 'hex'));
  } catch (e) {
    console.warn('[Security] Erro ao comparar hash de PIN na reconciliação:', e.message);
    match = false;
  }

  if (!match) {
    pinFailedAttempts++;
    if (pinFailedAttempts >= 5) {
      pinLockUntil = Date.now() + 30000;
    }
    await savePinLockoutState(pinFailedAttempts, pinLockUntil);
    return { ok: false, error: 'PIN incorreto' };
  }

  const key = deriveKey(pin, parsed.salt);
  try {
    decryptJSON(parsed, key);
  } catch (e) {
    console.warn('[Security] Validação de decifragem de dados.json falhou na reconciliação:', e.message);
    return { ok: false, error: 'Não foi possível validar a chave de encriptação de dados.json.' };
  }

  pinFailedAttempts = 0;
  pinLockUntil = 0;
  await savePinLockoutState(0, 0);

  try {
    closeSharedSqliteDb();
    if (DatabaseSync) {
      let db;
      try {
        db = openSqliteDb(CASHBOARD_DB_PATH);
        db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } finally {
        try {
          db?.close();
        } catch (e) {
          console.warn('[Security] Erro ao fechar SQLite após checkpoint na reconciliação:', e.message);
        }
      }
    }
    const dbBuf = await fsp.readFile(CASHBOARD_DB_PATH);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encBuf = Buffer.concat([cipher.update(dbBuf), cipher.final()]);
    await writeFileAtomicAsync(CASHBOARD_ENC_PATH, JSON.stringify({
      __encrypted: true,
      format: 'sqlite-aes-256-gcm',
      salt: parsed.salt,
      iv: iv.toString('hex'),
      authTag: cipher.getAuthTag().toString('hex'),
      data: encBuf.toString('base64'),
      authPinHash: parsed.authPinHash,
      authPinSalt: parsed.authPinSalt,
    }));
    for (const suffix of ['', '-wal', '-shm']) {
      await unlinkIfExistsAsync(`${CASHBOARD_DB_PATH}${suffix}`, '[Security] Erro ao remover ficheiro SQLite reconciliado:');
    }
    if (typeof resetUnlockedSqliteState === 'function') {
      resetUnlockedSqliteState();
    }
    setCachedKey(key);
    setCachedSalt(parsed.salt);
  } catch (e) {
    console.error('Erro ao reconciliar SQLite encriptado:', e.message);
    return { ok: false, error: 'Falha ao cifrar a base de dados SQLite' };
  }

  // Cifrar/remover qualquer backup SQLite plaintext (cashboard_*.db) em backups/
  try {
    const backupDir = BACKUP_DIR || path.join(USER_DATA_DIR, 'backups');
    if (await fileExistsAsync(backupDir)) {
      const entries = await fsp.readdir(backupDir);
      const plainDbBackups = entries.filter(f => f.startsWith('cashboard_') && f.endsWith('.db'));
      for (const f of plainDbBackups) {
        const bPath = path.join(backupDir, f);
        const encBPath = `${bPath}.enc`;
        try {
          const rawBuf = await fsp.readFile(bPath);
          const ivB = crypto.randomBytes(12);
          const cipherB = crypto.createCipheriv('aes-256-gcm', key, ivB);
          const encB = Buffer.concat([cipherB.update(rawBuf), cipherB.final()]);
          await writeFileAtomicAsync(encBPath, JSON.stringify({
            __encrypted: true,
            format: 'sqlite-aes-256-gcm',
            salt: parsed.salt,
            iv: ivB.toString('hex'),
            authTag: cipherB.getAuthTag().toString('hex'),
            data: encB.toString('base64'),
            authPinHash: parsed.authPinHash,
            authPinSalt: parsed.authPinSalt,
          }));
        } catch (e) {
          console.warn('[Security] Erro ao cifrar backup SQLite diário na reconciliação:', e.message);
        } finally {
          await unlinkIfExistsAsync(bPath, '[Security] Erro ao remover backup SQLite plaintext na reconciliação:');
        }
      }
    }
  } catch (e) {
    if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao limpar backups SQLite na reconciliação:', e.message);
  }

  if (typeof onPostUnlockBackup === 'function') {
    try {
      await onPostUnlockBackup();
    } catch (e) {
      console.warn('[Security] Erro no backup SQLite pós-reconciliação:', e.message);
    }
  }

  return {
    ok: true,
    dbStatus: { plainExists: false, encExists: true, hybridState: false },
  };
});

ipcMain.handle('security-disable-encryption', async (event, pin) => {
  assertTrustedSender(event);
  const lockedRes = getPinLockoutResponse();
  if (lockedRes) return lockedRes;
  if (!ficheiroPrincipalEstaEncriptado()) return { ok: false, error: 'Não está encriptado' };
  if (!getCachedKey()) return { ok: false, error: 'Desbloqueia a app antes' };

  let parsed;
  try { parsed = JSON.parse(await fsp.readFile(DATA_PATH, 'utf8')); } catch { return { ok: false, error: 'Erro ao ler ficheiro' }; }
  const attempt = hashPin(String(pin || ''), parsed.authPinSalt);
  let match = false;
  try { match = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(parsed.authPinHash, 'hex')); } catch {}
  if (!match) {
    await registerPinFailure();
    return { ok: false, error: 'PIN incorreto' };
  }
  await resetPinLockout();

  const dados = decryptJSON(parsed, getCachedKey());

  // Restaurar SQLite decifrado de forma atómica antes de remover CASHBOARD_ENC_PATH
  if (await fileExistsAsync(CASHBOARD_ENC_PATH)) {
    try {
      closeSharedSqliteDb();
      syncEncryptedSqlite();
      const encPayload = JSON.parse(await fsp.readFile(CASHBOARD_ENC_PATH, 'utf8'));
      const decipher = crypto.createDecipheriv('aes-256-gcm', getCachedKey(), Buffer.from(encPayload.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(encPayload.authTag, 'hex'));
      const plainBuf = Buffer.concat([decipher.update(Buffer.from(encPayload.data, 'base64')), decipher.final()]);
      const dbDir = path.dirname(CASHBOARD_DB_PATH);
      await fsp.mkdir(dbDir, { recursive: true });
      await writeFileAtomicAsync(CASHBOARD_DB_PATH, plainBuf);
      await unlinkIfExistsAsync(CASHBOARD_ENC_PATH);
      resetUnlockedSqliteState();
    } catch (e) {
      console.error('Erro ao decifrar SQLite ao desativar encriptação:', e.message);
      return { ok: false, error: 'Falha ao restaurar a base de dados SQLite' };
    }
  }

  await writeFileAtomicAsync(DATA_PATH, JSON.stringify(dados, null, 2));
  // Sincronizar kv_store (app_state) no cashboard.db restaurado para lerDados() não ler estado obsoleto
  if (DatabaseSync && (await fileExistsAsync(CASHBOARD_DB_PATH))) {
    let db;
    try {
      db = openSqliteDb(CASHBOARD_DB_PATH);
      writeKvStateToDb(db, dados, 'app_state');
    } catch (e) {
      console.warn('[Security] Aviso ao sincronizar kv_store após desativar encriptação:', e.message);
    } finally {
      try { db?.close(); } catch {}
    }
  }
  setCachedKey(null);
  setCachedSalt(null);
  return { ok: true };
});

ipcMain.handle('security-verify-pin', async (event, pin) => {
  assertTrustedSender(event);
  if (Date.now() < pinLockUntil) {
    return { ok: false, locked: true, retryAfterMs: pinLockUntil - Date.now() };
  }

  let pinHash, pinSalt, encriptado = false, encKeySalt = null;
  try {
    const raw = await fsp.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed.__encrypted) {
      encriptado = true;
      pinHash = parsed.authPinHash;
      pinSalt = parsed.authPinSalt;
      encKeySalt = parsed.salt;
    } else {
      const seg = parsed.seguranca || {};
      pinHash = seg.pinHash;
      pinSalt = seg.salt;
    }
  } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao ler metadados PIN encriptado:', e.message); }
  if (!encriptado) {
    try {
      const dados = lerDados();
      const seg = dados?.seguranca || {};
      if (seg.pinHash && seg.salt) {
        pinHash = seg.pinHash;
        pinSalt = seg.salt;
      }
    } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Security] Erro ao ler seguranca:', e.message); }
  }

  if (!pinHash || !pinSalt) return { ok: false };
  const attempt = hashPin(String(pin || ''), pinSalt);
  let ok = false;
  try {
    ok = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(pinHash, 'hex'));
  } catch {
    ok = false;
  }

  if (!ok) {
    pinFailedAttempts++;
    if (pinFailedAttempts >= 5) {
      pinLockUntil = Date.now() + 30000;
    }
    await savePinLockoutState(pinFailedAttempts, pinLockUntil);
    return { ok: false };
  }

  pinFailedAttempts = 0;
  pinLockUntil = 0;
  await savePinLockoutState(0, 0);
  if (encriptado && encKeySalt) {
    setCachedKey(deriveKey(pin, encKeySalt));
    setCachedSalt(encKeySalt);
  }
  if (typeof onPostUnlockBackup === 'function') {
    try { await onPostUnlockBackup(); } catch (e) { console.warn('[Security] Erro no backup SQLite pós-unlock:', e.message); }
  }

  return { ok };
});

ipcMain.handle('security-touch-id', async (event, reason) => {
  assertTrustedSender(event);
  try {
    await systemPreferences.promptTouchID(reason || 'Desbloquear o Veltro Pro');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('export-encrypted-backup', async (event) => {
  assertTrustedSender(event);
  try {
    try { syncEncryptedSqlite(); } catch (e) { console.warn('[Security] Erro ao sincronizar SQLite antes de backup:', e.message); }
    const encPath = CASHBOARD_ENC_PATH;
    if (!(await fileExistsAsync(encPath))) {
      return { ok: false, error: 'Base de dados encriptada não encontrada' };
    }
    const hoje = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(getMainWindow(), {
      title: 'Exportar Cópia de Segurança Encriptada',
      defaultPath: path.join(app.getPath('documents'), `VeltroPro-Backup-Encriptado-${hoje}.enc`),
      filters: [
        { name: 'Cópia Encriptada Veltro', extensions: ['enc'] },
        { name: 'Todos os ficheiros', extensions: ['*'] }
      ],
    });

    if (canceled || !filePath) {
      return { ok: false, cancelled: true };
    }

    // Garante que o ficheiro mais recente em memória está sincronizado
    try { syncEncryptedSqlite(); } catch (e) { console.warn('[Security] Erro ao sincronizar SQLite antes de exportar:', e.message); }

    await fsp.copyFile(encPath, filePath);
    return { ok: true, path: filePath };
  } catch (e) {
    console.error('Erro ao exportar backup encriptado:', e.message);
    return { ok: false, error: e.message };
  }
});

const DADOS_BACKUP_RE = /^dados_(\d{4}-\d{2}-\d{2})\.json$/;
const SQLITE_BACKUP_RE = /^cashboard_(\d{4}-\d{2}-\d{2})\.db(\.enc)?$/;

ipcMain.handle('backups-status', async (event) => {
  assertTrustedSender(event);
  const backupDir = BACKUP_DIR || path.join(USER_DATA_DIR, 'backups');
  const dadosBackups = [];
  const sqliteBackups = [];
  let totalBytes = 0;

  try {
    if (await fileExistsAsync(backupDir)) {
      const entries = await fsp.readdir(backupDir);
      for (const name of entries) {
        const dMatch = DADOS_BACKUP_RE.exec(name);
        const sMatch = SQLITE_BACKUP_RE.exec(name);
        if (!dMatch && !sMatch) continue;
        const fullPath = path.join(backupDir, name);
        let st;
        try {
          st = await fsp.stat(fullPath);
          if (!st.isFile()) continue;
        } catch {
          continue;
        }
        totalBytes += st.size;
        if (dMatch) {
          let encrypted = false;
          try {
            const raw = await fsp.readFile(fullPath, 'utf8');
            const parsed = JSON.parse(raw);
            encrypted = Boolean(parsed && parsed.__encrypted === true);
          } catch {
            encrypted = false;
          }
          dadosBackups.push({ name, date: dMatch[1], sizeBytes: st.size, encrypted });
        } else if (sMatch) {
          sqliteBackups.push({ name, date: sMatch[1], sizeBytes: st.size, encrypted: Boolean(sMatch[2]) });
        }
      }
    }
  } catch (e) {
    if (e?.code !== 'ENOENT') {
      console.warn('[Security] Erro ao ler metadados de backups:', e.message);
      return { ok: false, error: 'Não foi possível ler os metadados de backups', dadosBackups: [], sqliteBackups: [], totalBytes: 0 };
    }
  }

  dadosBackups.sort((a, b) => b.date.localeCompare(a.date) || b.name.localeCompare(a.name));
  sqliteBackups.sort((a, b) => b.date.localeCompare(a.date) || b.name.localeCompare(a.name));
  return { ok: true, dadosBackups, sqliteBackups, totalBytes };
});

ipcMain.handle('backups-restore-sqlite', async (event, payload) => {
  assertTrustedSender(event);
  const fileName = typeof payload === 'string' ? payload : String(payload?.fileName || '');
  const pin = typeof payload === 'object' && payload ? payload.pin : undefined;

  if (!SQLITE_BACKUP_RE.test(fileName) || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    return { ok: false, error: 'Nome de ficheiro de backup inválido' };
  }

  const backupDir = path.resolve(BACKUP_DIR || path.join(USER_DATA_DIR, 'backups'));
  const backupPath = path.resolve(backupDir, fileName);
  if (path.dirname(backupPath) !== backupDir) {
    return { ok: false, error: 'Caminho de backup inválido' };
  }
  if (!(await fileExistsAsync(backupPath))) {
    return { ok: false, error: 'Ficheiro de backup não encontrado' };
  }

  const isEncryptedBackup = fileName.endsWith('.enc');
  const appEncrypted = ficheiroPrincipalEstaEncriptado();

  if (isEncryptedBackup) {
    if (Date.now() < pinLockUntil) {
      return {
        ok: false,
        locked: true,
        retryAfterMs: pinLockUntil - Date.now(),
        error: 'Demasiadas tentativas. Aguarda um momento.',
      };
    }
    if (!pin || String(pin).length < 4) {
      return { ok: false, error: 'PIN obrigatório para restaurar backup encriptado' };
    }
    let encPayload;
    try {
      encPayload = JSON.parse(await fsp.readFile(backupPath, 'utf8'));
    } catch {
      return { ok: false, error: 'Ficheiro de backup encriptado inválido ou corrompido' };
    }
    if (!encPayload?.__encrypted || !encPayload.salt || !encPayload.iv || !encPayload.authTag || !encPayload.data) {
      return { ok: false, error: 'Formato de backup encriptado inválido' };
    }

    // Validar PIN (fail-closed real: exige authPinHash + authPinSalt do backup ou de dados.json)
    let mainParsed = null;
    try {
      mainParsed = JSON.parse(await fsp.readFile(DATA_PATH, 'utf8'));
    } catch {}
    let expectedHash = encPayload.authPinHash;
    let expectedSalt = encPayload.authPinSalt;
    if (!expectedHash || !expectedSalt) {
      expectedHash = mainParsed?.authPinHash;
      expectedSalt = mainParsed?.authPinSalt;
    }
    if (!expectedHash || !expectedSalt) {
      await registerPinFailure();
      return { ok: false, error: 'Metadados de autenticação do PIN ausentes no backup encriptado' };
    }
    const attempt = hashPin(String(pin), expectedSalt);
    let match = false;
    try {
      match = crypto.timingSafeEqual(Buffer.from(attempt, 'hex'), Buffer.from(expectedHash, 'hex'));
    } catch {
      match = false;
    }
    if (!match) {
      await registerPinFailure();
      return { ok: false, error: 'PIN incorreto' };
    }

    // Validar integridade AES-256-GCM antes de tocar no ficheiro vivo
    const key = deriveKey(String(pin), encPayload.salt);
    let plainCheckBuf;
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(encPayload.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(encPayload.authTag, 'hex'));
      plainCheckBuf = Buffer.concat([decipher.update(Buffer.from(encPayload.data, 'base64')), decipher.final()]);
    } catch {
      await registerPinFailure();
      return { ok: false, error: 'Falha na validação criptográfica do backup (PIN incorreto ou ficheiro adulterado)' };
    }
    if (!plainCheckBuf || plainCheckBuf.length < 16 || plainCheckBuf.subarray(0, 16).toString('utf8') !== 'SQLite format 3\0') {
      return { ok: false, error: 'Conteúdo decifrado não é uma base de dados SQLite válida' };
    }

    // Garantir compatibilidade de chave/salt com dados.json encriptado (nunca substituir cachedKey/cachedSalt por chave incompatível)
    let targetKey = key;
    let targetSalt = encPayload.salt;
    let mustReencrypt = false;
    let targetAuthPinHash = encPayload.authPinHash || expectedHash;
    let targetAuthPinSalt = encPayload.authPinSalt || expectedSalt;

    if (appEncrypted) {
      const sessionKey = getCachedKey();
      const sessionSalt = getCachedSalt();
      if (sessionKey && sessionSalt) {
        targetKey = sessionKey;
        targetSalt = sessionSalt;
        targetAuthPinHash = mainParsed?.authPinHash || expectedHash;
        targetAuthPinSalt = mainParsed?.authPinSalt || expectedSalt;
        if (encPayload.salt !== sessionSalt || !key.equals(sessionKey)) {
          mustReencrypt = true;
        }
      } else if (mainParsed?.salt) {
        const mainKey = deriveKey(String(pin), mainParsed.salt);
        try {
          decryptJSON(mainParsed, mainKey);
        } catch {
          return {
            ok: false,
            error: 'A chave do backup não é compatível com dados.json encriptado; desbloqueia a app com o PIN atual antes de restaurar.',
          };
        }
        targetKey = mainKey;
        targetSalt = mainParsed.salt;
        targetAuthPinHash = mainParsed.authPinHash || expectedHash;
        targetAuthPinSalt = mainParsed.authPinSalt || expectedSalt;
        if (encPayload.salt !== mainParsed.salt || !key.equals(mainKey)) {
          mustReencrypt = true;
        }
      } else {
        return {
          ok: false,
          error: 'Não foi possível verificar a chave ativa de dados.json encriptado.',
        };
      }
    }

    await resetPinLockout();

    closeSharedSqliteDb();
    let preRestoreCreated = false;
    if (await fileExistsAsync(CASHBOARD_ENC_PATH)) {
      const currentBuf = await fsp.readFile(CASHBOARD_ENC_PATH);
      await writeFileAtomicAsync(`${CASHBOARD_ENC_PATH}.pre-restore`, currentBuf);
      preRestoreCreated = true;
    } else if (await fileExistsAsync(CASHBOARD_DB_PATH)) {
      const currentBuf = await fsp.readFile(CASHBOARD_DB_PATH);
      await writeFileAtomicAsync(`${CASHBOARD_DB_PATH}.pre-restore`, currentBuf);
      preRestoreCreated = true;
    }

    await fsp.mkdir(path.dirname(CASHBOARD_ENC_PATH), { recursive: true });
    if (mustReencrypt) {
      const newIv = crypto.randomBytes(12);
      const reCipher = crypto.createCipheriv('aes-256-gcm', targetKey, newIv);
      const reEncBuf = Buffer.concat([reCipher.update(plainCheckBuf), reCipher.final()]);
      await writeFileAtomicAsync(CASHBOARD_ENC_PATH, JSON.stringify({
        __encrypted: true,
        format: 'sqlite-aes-256-gcm',
        salt: targetSalt,
        iv: newIv.toString('hex'),
        authTag: reCipher.getAuthTag().toString('hex'),
        data: reEncBuf.toString('base64'),
        authPinHash: targetAuthPinHash,
        authPinSalt: targetAuthPinSalt,
      }));
    } else {
      const rawEncBuf = await fsp.readFile(backupPath);
      await writeFileAtomicAsync(CASHBOARD_ENC_PATH, rawEncBuf);
    }
    for (const suffix of ['', '-wal', '-shm']) {
      await unlinkIfExistsAsync(`${CASHBOARD_DB_PATH}${suffix}`);
    }
    if (typeof resetUnlockedSqliteState === 'function') resetUnlockedSqliteState();
    setCachedKey(targetKey);
    setCachedSalt(targetSalt);
    return { ok: true, restored: fileName, encrypted: true, preRestoreCreated, reencrypted: mustReencrypt };
  }

  // Backup em texto simples (.db)
  if (appEncrypted) {
    return { ok: false, error: 'Não é permitido restaurar um backup em texto simples com a encriptação ativa' };
  }

  const backupBuf = await fsp.readFile(backupPath);
  if (!backupBuf || backupBuf.length < 16 || backupBuf.subarray(0, 16).toString('utf8') !== 'SQLite format 3\0') {
    return { ok: false, error: 'Ficheiro de backup não é uma base de dados SQLite válida' };
  }

  closeSharedSqliteDb();
  let preRestoreCreated = false;
  if (await fileExistsAsync(CASHBOARD_DB_PATH)) {
    const currentBuf = await fsp.readFile(CASHBOARD_DB_PATH);
    await writeFileAtomicAsync(`${CASHBOARD_DB_PATH}.pre-restore`, currentBuf);
    preRestoreCreated = true;
  }

  await fsp.mkdir(path.dirname(CASHBOARD_DB_PATH), { recursive: true });
  await writeFileAtomicAsync(CASHBOARD_DB_PATH, backupBuf);
  for (const suffix of ['-wal', '-shm']) {
    await unlinkIfExistsAsync(`${CASHBOARD_DB_PATH}${suffix}`);
  }
  if (typeof resetUnlockedSqliteState === 'function') resetUnlockedSqliteState();
  return { ok: true, restored: fileName, encrypted: false, preRestoreCreated };
});

}

module.exports = { registerSecurityHandlers, writeFileAtomicAsync };
