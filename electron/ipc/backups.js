'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const fsp = fs.promises;

const DADOS_BACKUP_RE = /^dados_(\d{4}-\d{2}-\d{2})\.json$/;
const SQLITE_BACKUP_RE = /^cashboard_(\d{4}-\d{2}-\d{2})\.db(\.enc)?$/;

function registerBackupHandlers({
  app,
  ipcMain,
  dialog,
  assertTrustedSender,
  USER_DATA_DIR,
  DATA_PATH,
  BACKUP_DIR,
  CASHBOARD_DB_PATH,
  CASHBOARD_ENC_PATH,
  ficheiroPrincipalEstaEncriptado,
  deriveKey,
  decryptJSON,
  getCachedKey,
  setCachedKey,
  getCachedSalt,
  setCachedSalt,
  closeSharedSqliteDb,
  syncEncryptedSqlite,
  getMainWindow,
  resetUnlockedSqliteState,
  fileExistsAsync,
  writeFileAtomicAsync,
  unlinkIfExistsAsync,
  hashPin,
  getPinLockoutResponse,
  registerPinFailure,
  resetPinLockout,
}) {
  ipcMain.handle('export-encrypted-backup', async (event) => {
    assertTrustedSender(event);
    try {
      try { syncEncryptedSqlite(); } catch (e) { console.warn('[Backups] Erro ao sincronizar SQLite antes de backup:', e.message); }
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
          { name: 'Todos os ficheiros', extensions: ['*'] },
        ],
      });

      if (canceled || !filePath) {
        return { ok: false, cancelled: true };
      }

      // Garante que o ficheiro mais recente em memória está sincronizado
      try { syncEncryptedSqlite(); } catch (e) { console.warn('[Backups] Erro ao sincronizar SQLite antes de exportar:', e.message); }

      await fsp.copyFile(encPath, filePath);
      return { ok: true, path: filePath };
    } catch (e) {
      console.error('Erro ao exportar backup encriptado:', e.message);
      return { ok: false, error: e.message };
    }
  });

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
        console.warn('[Backups] Erro ao ler metadados de backups:', e.message);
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
      const lockedRes = getPinLockoutResponse();
      if (lockedRes) return lockedRes;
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

module.exports = { registerBackupHandlers, DADOS_BACKUP_RE, SQLITE_BACKUP_RE };
