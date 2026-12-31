const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, systemPreferences, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');

const USER_DATA_DIR = process.env.VELTRO_USER_DATA_DIR || (app?.isPackaged ? app.getPath('userData') : __dirname);
if ((process.env.VELTRO_USER_DATA_DIR || app?.isPackaged) && !fs.existsSync(USER_DATA_DIR)) {
  fs.mkdirSync(USER_DATA_DIR, { recursive: true });
}
const DATA_PATH = path.join(USER_DATA_DIR, 'dados.json');

function writeFileAtomicSync(targetPath, content) {
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  try {
    if (Buffer.isBuffer(content)) {
      fs.writeFileSync(tmpPath, content, { mode: 0o600 });
    } else {
      fs.writeFileSync(tmpPath, content, { encoding: "utf8", mode: 0o600 });
    }
    if (process.platform !== "win32") {
      fs.chmodSync(tmpPath, 0o600);
    }
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch (cleanErr) {
      if (cleanErr?.code !== "ENOENT") {
        console.warn("[IO] Falha ao remover ficheiro temporário:", cleanErr.message);
      }
    }
    throw err;
  }
}


// ── Encriptação em repouso (#56) ────────────────────────────────────────────
// AES-256-GCM nativo do Node (sem dependências externas). A chave nunca é
// guardada em disco — é derivada do PIN via scrypt e mantida só em memória
// (cachedKey), enquanto a app estiver desbloqueada nesta sessão. Sem chave em
// memória, ficheiros encriptados não podem ser lidos nem sobrescritos —
// nunca há um fallback que apague dados encriptados por engano.
let cachedKey = null;
let cachedSalt = null; // salt usado para derivar cachedKey — tem de viajar com o ficheiro encriptado

const { deriveKey, encryptJSON, decryptJSON } = require('./electron/crypto');
const { registerMarketHandlers } = require('./electron/ipc/market');
const { registerSecurityHandlers, writeFileAtomicAsync } = require('./electron/ipc/security');
const { createCashboardModule } = require('./electron/ipc/cashboard');
const {
  writeKvStateToDb,
  migrateJsonFileToKvStore,
} = require('./electron/sqlite');

let DatabaseSync = null;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch {}

function openSqliteDb(dbFile) {
  const db = new DatabaseSync(dbFile);
  try { db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;'); } catch (e) { console.warn('[SQLite] PRAGMA WAL falhou:', e.message); }
  return db;
}

function lerDados() {
  const encriptado = ficheiroPrincipalEstaEncriptado();
  if (encriptado) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
      if (!cachedKey) return { portfolio_posicoes: [] }; // ainda bloqueado nesta sessão
      return decryptJSON(parsed, cachedKey);
    } catch { return { portfolio_posicoes: [] }; }
  }

  // Fonte única de verdade em SQLite (kv_store) quando disponível
  if (DatabaseSync) {
    const dbFile = getActiveSqlitePath();
    if (dbFile) {
      let db;
      try {
        db = openSqliteDb(dbFile);
        const mig = migrateJsonFileToKvStore(db, DATA_PATH, fs);
        if (mig.migrated) {
          db.close();
          db = null;
          syncEncryptedSqlite();
          return mig.data;
        }
        if (mig.data) return mig.data;
      } catch (e) {
        console.error('Erro ao ler kv_store SQLite:', e.message);
      } finally {
        try { db?.close(); } catch {}
      }
    }
  }

  try {
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  } catch { return { portfolio_posicoes: [] }; }
}

// ── Log de Auditoria (#57) ──────────────────────────────────────────────────
// Compara o estado anterior com o novo antes de gravar e regista, de forma
// resumida (nunca valores sensíveis como hash de PIN), o que mudou. Campos
// muito "ruidosos" (preços, cache de inflação, posição do bento grid) ficam
// de fora para o log não ficar poluído com alterações automáticas.
const AUDIT_LOG_MAX = 300;

function deepEqualShallow(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqualShallow(a[k], b[k])) return false;
  }
  return true;
}

function gerarEntradasAuditoria(anterior, novo) {
  const entradas = [];
  const agora = new Date().toISOString();

  const realAntes = anterior.realData || {};
  const realDepois = novo.realData || {};
  const nMesesAntes = Object.keys(realAntes).length;
  const nMesesDepois = Object.keys(realDepois).length;
  if (nMesesAntes !== nMesesDepois || !deepEqualShallow(realAntes, realDepois)) {
    entradas.push({ ts: agora, campo: 'Histórico Mensal', resumo: `${nMesesAntes} → ${nMesesDepois} meses registados` });
  }

  const nPosAntes = (anterior.portfolio_posicoes || []).length;
  const nPosDepois = (novo.portfolio_posicoes || []).length;
  if (nPosAntes !== nPosDepois) {
    entradas.push({ ts: agora, campo: 'Portfólio', resumo: `${nPosAntes} → ${nPosDepois} posições` });
  }

  const nRegimesAntes = (anterior.paramHistory || []).length;
  const nRegimesDepois = (novo.paramHistory || []).length;
  if (nRegimesDepois > nRegimesAntes) {
    const novoRegime = (novo.paramHistory || [])[nRegimesDepois - 1];
    entradas.push({ ts: agora, campo: 'Estratégia', resumo: `Novo regime: "${novoRegime?.label || 'sem nome'}"` });
  }

  const nEventosAntes = (anterior.eventos || []).length;
  const nEventosDepois = (novo.eventos || []).length;
  if (nEventosDepois > nEventosAntes) {
    const novoEvento = (novo.eventos || [])[nEventosDepois - 1];
    entradas.push({ ts: agora, campo: 'Eventos', resumo: `Novo evento: "${novoEvento?.texto || ''}"` });
  }

  const prefsAntes = anterior.preferencias || {};
  const prefsDepois = novo.preferencias || {};
  ['tema', 'moeda', 'formatoData', 'densidade'].forEach(campo => {
    if (prefsAntes[campo] !== undefined && prefsAntes[campo] !== prefsDepois[campo]) {
      entradas.push({ ts: agora, campo: 'Preferências', resumo: `${campo}: "${prefsAntes[campo]}" → "${prefsDepois[campo]}"` });
    }
  });

  const segAntes = !!(anterior.seguranca || {}).enabled;
  const segDepois = !!(novo.seguranca || {}).enabled;
  if (segAntes !== segDepois) {
    entradas.push({ ts: agora, campo: 'Segurança', resumo: segDepois ? 'Bloqueio com PIN ativado' : 'Bloqueio com PIN desativado' });
  }

  return entradas;
}

function ficheiroPrincipalEstaEncriptado() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    return !!parsed.__encrypted;
  } catch { return false; }
}

function guardarDados(dados) {
  const encriptado = ficheiroPrincipalEstaEncriptado();

  // ── Guarda de segurança crítica ─────────────────────────────────────────
  // Se o ficheiro está encriptado mas não há chave em memória (app ainda não
  // desbloqueada nesta sessão), RECUSA gravar — nunca sobrescreve dados
  // encriptados com algo que não conseguimos re-encriptar correctamente.
  if (encriptado && !cachedKey) {
    console.error('Gravação recusada: dados encriptados sem chave em memória.');
    return false;
  }

  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    console.error('Gravação recusada: payload inválido.');
    return false;
  }

  let anterior = null;
  try {
    anterior = lerDados();
  } catch (e) { if (e?.code !== 'ENOENT') console.warn('[Dados] Falha ao ler estado anterior:', e.message); }

  const allowEmptyPortfolio = Boolean(dados._allowEmptyPortfolio);
  if (Object.prototype.hasOwnProperty.call(dados, '_allowEmptyPortfolio')) {
    dados = { ...dados };
    delete dados._allowEmptyPortfolio;
  }

  if (!allowEmptyPortfolio && anterior && typeof anterior === 'object') {
    if ((!Array.isArray(dados.portfolio_posicoes) || dados.portfolio_posicoes.length === 0) && Array.isArray(anterior.portfolio_posicoes) && anterior.portfolio_posicoes.length > 0) {
      dados = { ...dados, portfolio_posicoes: anterior.portfolio_posicoes };
    }
    if ((!dados.realData || Object.keys(dados.realData).length === 0) && anterior.realData && Object.keys(anterior.realData).length > 0) {
      dados = { ...anterior, ...dados, realData: anterior.realData, portfolio_posicoes: dados.portfolio_posicoes || anterior.portfolio_posicoes };
    }
    if (!dados.seguranca && anterior.seguranca) {
      dados = { ...dados, seguranca: anterior.seguranca };
    }
  }

  try {
    const baseAnterior = anterior || {};
    const novasEntradas = gerarEntradasAuditoria(baseAnterior, dados);
    if (novasEntradas.length > 0) {
      const logExistente = baseAnterior.auditLog || [];
      dados.auditLog = [...logExistente, ...novasEntradas].slice(-AUDIT_LOG_MAX);
    } else if (baseAnterior.auditLog && !dados.auditLog) {
      dados.auditLog = baseAnterior.auditLog;
    }
  } catch (e) {
    console.error('Erro ao gerar log de auditoria:', e.message);
  }

  if (!encriptado && DatabaseSync) {
    const dbFile = getActiveSqlitePath();
    if (dbFile) {
      let db;
      try {
        db = openSqliteDb(dbFile);
        writeKvStateToDb(db, dados, 'app_state');
        db.close();
        db = null;
        syncEncryptedSqlite();
        fazerBackupDiario(dados, false);
        return true;
      } catch (e) {
        console.error('Erro ao gravar kv_store SQLite (fallback para dados.json):', e.message);
      } finally {
        try { db?.close(); } catch {}
      }
    }
  }

  const conteudo = encriptado
    ? JSON.stringify(encryptJSON(dados, cachedKey, cachedSalt))
    : JSON.stringify(dados, null, 2);

  writeFileAtomicSync(DATA_PATH, conteudo);
  fazerBackupDiario(dados, encriptado);
  return true;
}

// ── Backup automático diário (#38) ──────────────────────────────────────────
// A cada gravação, verifica se já existe um backup de hoje na pasta backups/;
// se não existir, cria um. Mantém só os últimos 30 dias — backups mais antigos
// são apagados automaticamente para não acumular ficheiros indefinidamente.
const BACKUP_DIR = path.join(USER_DATA_DIR, 'backups');
const BACKUP_RETENTION_DAYS = 30;

function fazerBackupDiario(dados, encriptado) {
  try {
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });

    const hoje = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const backupPath = path.join(BACKUP_DIR, `dados_${hoje}.json`);

    const shouldWrite = !fs.existsSync(backupPath) || (() => {
      if (!(encriptado && cachedKey)) return false;
      try { return !JSON.parse(fs.readFileSync(backupPath, 'utf8')).__encrypted; } catch { return true; }
    })();

    if (shouldWrite) {
      // Se os dados estão encriptados, o backup TEM de estar também —
      // caso contrário um backup em texto simples anularia a encriptação
      // do ficheiro principal (bastaria abrir o backup para ler tudo).
      const conteudo = (encriptado && cachedKey)
        ? JSON.stringify(encryptJSON(dados, cachedKey, cachedSalt))
        : JSON.stringify(dados, null, 2);
      writeFileAtomicSync(backupPath, conteudo);
    }

    void fazerBackupDiarioSqliteAsync();
    void limparBackupsAntigosAsync();
  } catch (e) {
    console.error('Erro ao criar backup diário:', e.message);
  }
}

async function fileExistsAsync(targetPath) {
  if (typeof targetPath !== 'string' || !targetPath) return false;
  try {
    await fs.promises.access(targetPath);
    return true;
  } catch (e) {
    if (e?.code !== 'ENOENT') console.warn('[IO] Erro ao verificar ficheiro:', e.message);
    return false;
  }
}

let _sqliteBackupInFlight = null;

function fazerBackupDiarioSqliteAsync() {
  if (_sqliteBackupInFlight) return _sqliteBackupInFlight;
  _sqliteBackupInFlight = (async () => {
    try {
      if (typeof isSqliteLocked === 'function' && isSqliteLocked()) return;
      await fs.promises.mkdir(BACKUP_DIR, { recursive: true });

      const hoje = new Date().toISOString().slice(0, 10);
      const encBackupPath = path.join(BACKUP_DIR, `cashboard_${hoje}.db.enc`);
      const plainBackupPath = path.join(BACKUP_DIR, `cashboard_${hoje}.db`);
      const encSourceExists = await fileExistsAsync(CASHBOARD_ENC_PATH);
      const isEncrypted = Boolean(ficheiroPrincipalEstaEncriptado() || encSourceExists);

      if (isEncrypted) {
        if (!cachedKey) return;
        // Nunca manter backup plaintext do dia quando a encriptação está ativa
        if (await fileExistsAsync(plainBackupPath)) {
          try {
            await fs.promises.unlink(plainBackupPath);
          } catch (e) {
            if (e?.code !== 'ENOENT') console.warn('[Backup] Falha ao remover backup SQLite plaintext:', e.message);
          }
        }
        if (!(await fileExistsAsync(encBackupPath))) {
          try { if (typeof syncEncryptedSqlite === 'function') syncEncryptedSqlite(); } catch (e) {
            console.warn('[Backup] Falha ao sincronizar SQLite encriptado:', e.message);
          }
          if (await fileExistsAsync(CASHBOARD_ENC_PATH)) {
            const encBuf = await fs.promises.readFile(CASHBOARD_ENC_PATH);
            await writeFileAtomicAsync(encBackupPath, encBuf);
          }
        }
      } else {
        if (!(await fileExistsAsync(plainBackupPath)) && (await fileExistsAsync(CASHBOARD_DB_PATH))) {
          if (DatabaseSync) {
            let db;
            try {
              db = openSqliteDb(CASHBOARD_DB_PATH);
              db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
            } catch (e) {
              console.warn('[Backup] wal_checkpoint antes de backup SQLite falhou:', e.message);
            } finally {
              try {
                db?.close();
              } catch (closeErr) {
                console.warn('[Backup] Falha ao fechar SQLite após checkpoint:', closeErr.message);
              }
            }
          }
          const dbBuf = await fs.promises.readFile(CASHBOARD_DB_PATH);
          await writeFileAtomicAsync(plainBackupPath, dbBuf);
        }
      }

      await limparBackupsAntigosAsync();
    } catch (e) {
      console.error('Erro ao criar backup diário SQLite:', e.message);
    } finally {
      _sqliteBackupInFlight = null;
    }
  })();
  return _sqliteBackupInFlight;
}

function fazerBackupDiarioSqlite() {
  return fazerBackupDiarioSqliteAsync();
}

async function limparBackupsAntigosAsync() {
  try {
    if (!(await fileExistsAsync(BACKUP_DIR))) return;
    const entries = await fs.promises.readdir(BACKUP_DIR);
    const ficheiros = entries.filter(f =>
      (f.startsWith('dados_') && f.endsWith('.json')) ||
      (f.startsWith('cashboard_') && (f.endsWith('.db') || f.endsWith('.db.enc')))
    );
    const limite = Date.now() - BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    for (const f of ficheiros) {
      const fPath = path.join(BACKUP_DIR, f);
      try {
        const stat = await fs.promises.stat(fPath);
        if (stat.mtimeMs < limite) {
          await fs.promises.unlink(fPath);
        }
      } catch (e) {
        if (e?.code !== 'ENOENT') console.warn('[Backup] Falha ao limpar backup antigo:', e.message);
      }
    }
  } catch (e) {
    console.error('Erro ao limpar backups antigos:', e.message);
  }
}

function limparBackupsAntigos() {
  return limparBackupsAntigosAsync();
}



let mainWindow = null;
let tray = null;

function isAllowedAppUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'file:') return true;
    if (u.protocol === 'http:' && u.hostname === 'localhost' && !u.username && !u.password) return true;
    return false;
  } catch {
    return false;
  }
}

function attachNavigationGuards(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedAppUrl(url)) event.preventDefault();
  });
  win.webContents.on('will-redirect', (event, url) => {
    if (!isAllowedAppUrl(url)) event.preventDefault();
  });
}

function assertTrustedSender(event) {
  if (!event || !event.senderFrame) {
    throw new Error('Untrusted IPC sender frame');
  }
  const url = event.senderFrame.url || '';
  if (!isAllowedAppUrl(url)) {
    throw new Error('Untrusted IPC sender frame');
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900,
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 14, y: 14 } } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  attachNavigationGuards(win);

  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    win.loadURL('http://localhost:3000');
  } else {
    win.loadFile(path.join(__dirname, 'build', 'index.html'));
  }

  mainWindow = win;
}

// ── Widget na barra de menu do macOS (#37) ──────────────────────────────────
// Mostra o património líquido atual como texto (sem ícone, só o valor —
// padrão comum em apps financeiras de menu bar). O valor é enviado pelo
// frontend via IPC (canal 'update-tray') sempre que o património muda.
// Ícone monocromático 16x16 (moeda) gerado sem dependências externas — usado
// como "template image" no macOS, que o adapta automaticamente a modo
// claro/escuro da barra de menu.
const TRAY_ICON_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAASUlEQVR4nGNgoBH4jwNTpJkoQ9AVEeLj1IxN0X8s6ojWTNAQkgIJnwHEGIJVLdUMIBbgNYCsQCTGELyacTmNpISErogm+YH6AACF1VOtv6xCswAAAABJRU5ErkJggg==';

function abrirJanelaPrincipal() {
  if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
}

function navegarPara(path, tab) {
  abrirJanelaPrincipal();
  if (mainWindow) mainWindow.webContents.send('navigate-to', { path, tab });
}

function buildTrayMenu(info) {
  const infoItems = [];
  if (info?.locked) {
    infoItems.push({ label: 'Sessão bloqueada', enabled: false });
  } else if (info?.hidden) {
    infoItems.push({ label: 'Modo privacidade ativo', enabled: false });
  } else if (info?.patrimonio != null) {
    infoItems.push({ label: `Património: ${info.patrimonio}`, enabled: false });
  } else {
    infoItems.push({ label: 'A carregar...', enabled: false });
  }
  if (!info?.locked && !info?.hidden && info?.momPct != null) {
    const seta = info.momPct >= 0 ? '▲' : '▼';
    infoItems.push({ label: `Variação mensal: ${seta} ${Math.abs(info.momPct).toFixed(1)}%`, enabled: false });
  }
  if (!info?.locked && !info?.hidden && info?.fireProgressPct != null) {
    infoItems.push({ label: `Progresso FIRE: ${info.fireProgressPct.toFixed(1)}%`, enabled: false });
  }

  return Menu.buildFromTemplate([
    ...infoItems,
    { type: 'separator' },
    { label: 'Abrir Veltro Pro', click: () => abrirJanelaPrincipal() },
    { label: 'Abrir Ledger Operacional', click: () => navegarPara('/plano', 'tracker') },
    { label: 'Atualizar Preços', click: async () => {
        try { await refreshPricesLogic(); if (mainWindow) mainWindow.webContents.send('data-updated'); }
        catch (e) { console.error('Erro ao atualizar precos a partir da tray:', e.message); }
      } },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]);
}

function createTray() {
  const icon = nativeImage.createFromDataURL(`data:image/png;base64,${TRAY_ICON_BASE64}`);
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setTitle('Veltro Pro');
  tray.setContextMenu(buildTrayMenu(null));
}

function lockSession(notifyRenderer = true) {
  try { cleanupTempSqlite(); } catch (e) { console.warn('[Lock] Falha ao limpar SQLite temporário:', e.message); }
  cachedKey = null;
  cachedSalt = null;
  if (tray) {
    try { tray.setContextMenu(buildTrayMenu({ locked: true })); } catch (e) { console.warn('[Tray] Falha ao atualizar menu em lock:', e.message); }
  }
  if (notifyRenderer && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('auth-locked');
  }
}

app.whenReady().then(() => {
  if (powerMonitor && typeof powerMonitor.on === 'function') {
    powerMonitor.on('suspend', () => lockSession(true));
    powerMonitor.on('lock-screen', () => lockSession(true));
  }
  createWindow();
  createTray();
  // Garante backup diário automático do SQLite no arranque seguro (quando desbloqueado)
  fazerBackupDiarioSqlite();
  // Actualiza a inflação em background ao arrancar — não bloqueia o arranque da UI
  getInflationDataCached().catch(e => console.error('Erro inflação no arranque:', e.message));
});

ipcMain.on('update-tray', (event, info) => {
  try { assertTrustedSender(event); } catch { return; }
  if (tray) tray.setContextMenu(buildTrayMenu(info));
});

ipcMain.handle('load-data', async (event) => { assertTrustedSender(event); return lerDados(); });

ipcMain.handle('save-data', async (event, dados) => {
  assertTrustedSender(event);
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    console.error('Gravação recusada: payload inválido.');
    return { ok: false, error: 'Payload inválido' };
  }
  const saved = guardarDados(dados);
  if (saved === false) return { ok: false, error: 'Gravação recusada (sessão bloqueada ou payload inválido)' };
  return { ok: true };
});


// ── Exportar Relatório Mensal em PDF (#36) ─────────────────────────────────
// Abre uma janela invisível a carregar a página "/relatorio" (estilizada
// especificamente para impressão), espera que renderize, e usa a API nativa
// do Electron para converter em PDF — sem dependências externas.
ipcMain.handle('export-pdf', async (event) => {
  assertTrustedSender(event);
  const isDev = process.env.NODE_ENV === 'development';
  const printWin = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  attachNavigationGuards(printWin);

  try {
    if (isDev) {
      await printWin.loadURL('http://localhost:3000/#/relatorio');
    } else {
      await printWin.loadFile(path.join(__dirname, 'build', 'index.html'), { hash: '/relatorio' });
    }

    // Dá tempo à página React para calcular e renderizar os dados antes do print
    await new Promise(resolve => setTimeout(resolve, 1200));

    const pdfBuffer = await printWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });

    const hoje = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar Relatório Mensal',
      defaultPath: path.join(app.getPath('documents'), `VeltroPro-Relatorio-${hoje}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });

    if (canceled || !filePath) {
      return { ok: false, cancelled: true };
    }

    await fs.promises.writeFile(filePath, pdfBuffer);
    return { ok: true, path: filePath };
  } catch (e) {
    console.error('Erro ao exportar PDF:', e.message);
    return { ok: false, error: e.message };
  } finally {
    printWin.destroy();
  }
});



// ── Registo dos módulos IPC (electron/ipc/) ──────────────────────────────────
const _CASHBOARD_DB_PATH = process.env.CASHBOARD_DB_PATH || path.join(os.homedir(), '.cashboard', 'cashboard.db');
const _CASHBOARD_ENC_PATH = process.env.CASHBOARD_ENC_PATH || `${_CASHBOARD_DB_PATH}.enc`;

const cashboardModule = createCashboardModule({
  cashboardDbPath: _CASHBOARD_DB_PATH,
  cashboardEncPath: _CASHBOARD_ENC_PATH,
  app,
  ipcMain,
  assertTrustedSender,
  DATA_PATH,
  ficheiroPrincipalEstaEncriptado,
  getCachedKey: () => cachedKey,
  writeFileAtomicSync,
  getMainWindow: () => mainWindow,
  lerDados,
  onSqliteBackup: fazerBackupDiarioSqlite,
});

const {
  CASHBOARD_DB_PATH,
  CASHBOARD_ENC_PATH,
  isSqliteLocked,
  getActiveSqlitePath,
  syncEncryptedSqlite,
  closeSharedSqliteDb,
  cleanupTempSqlite,
  resetUnlockedSqliteState,
} = cashboardModule;

const { getInflationDataCached, refreshPricesLogic } = registerMarketHandlers({
  ipcMain,
  assertTrustedSender,
  lerDados,
  guardarDados,
  ficheiroPrincipalEstaEncriptado,
  getCachedKey: () => cachedKey,
  getMainWindow: () => mainWindow,
  fetchFn: typeof fetch === 'function' ? fetch : undefined,
});

registerSecurityHandlers({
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
  getCachedKey: () => cachedKey,
  setCachedKey: (v) => { cachedKey = v; },
  getCachedSalt: () => cachedSalt,
  setCachedSalt: (v) => { cachedSalt = v; },
  lockSession,
  closeSharedSqliteDb,
  cleanupTempSqlite,
  syncEncryptedSqlite,
  getActiveSqlitePath,
  getMainWindow: () => mainWindow,
  DatabaseSync,
  openSqliteDb,
  resetUnlockedSqliteState,
  onPostUnlockBackup: fazerBackupDiarioSqlite,
});
