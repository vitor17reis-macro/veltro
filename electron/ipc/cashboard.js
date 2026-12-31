'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const {
  sqlStr,
  mapCategoryToTrackerBucket,
  mapInvestmentToTrackerBucket,
  computeCashboardAggregates,
  readKvStateFromDb,
  writeKvStateToDb,
  migrateJsonFileToKvStore,
} = require('../sqlite');

function createCashboardModule({
  app,
  ipcMain,
  assertTrustedSender,
  DATA_PATH,
  ficheiroPrincipalEstaEncriptado,
  getCachedKey,
  writeFileAtomicSync,
  getMainWindow,
  lerDados,
  cashboardDbPath,
  cashboardEncPath,
  onSqliteBackup,
}) {
const { execFileSync } = require('child_process');
const os = require('os');
const CASHBOARD_DB_PATH = cashboardDbPath || process.env.CASHBOARD_DB_PATH || path.join(os.homedir(), '.cashboard', 'cashboard.db');
const CASHBOARD_ENC_PATH = cashboardEncPath || (cashboardDbPath ? `${CASHBOARD_DB_PATH}.enc` : (process.env.CASHBOARD_ENC_PATH || `${CASHBOARD_DB_PATH}.enc`));
let unlockedSqliteTmpPath = null;

function isSqliteLocked() {
  return (fs.existsSync(CASHBOARD_ENC_PATH) || ficheiroPrincipalEstaEncriptado()) && !getCachedKey();
}

function getActiveSqlitePath() {
  if (isSqliteLocked()) return null;
  if (fs.existsSync(CASHBOARD_ENC_PATH)) {
    if (!getCachedKey()) return null;
    if (!unlockedSqliteTmpPath || !fs.existsSync(unlockedSqliteTmpPath)) {
      const payload = JSON.parse(fs.readFileSync(CASHBOARD_ENC_PATH, 'utf8'));
      const decipher = crypto.createDecipheriv('aes-256-gcm', getCachedKey(), Buffer.from(payload.iv, 'hex'));
      decipher.setAuthTag(Buffer.from(payload.authTag, 'hex'));
      const buf = Buffer.concat([decipher.update(Buffer.from(payload.data, 'base64')), decipher.final()]);
      const tmp = path.join(os.tmpdir(), `veltro_cashboard_${process.pid}.db`);
      fs.writeFileSync(tmp, buf, { mode: 0o600 });
      unlockedSqliteTmpPath = tmp;
    }
    return unlockedSqliteTmpPath;
  }
  return fs.existsSync(CASHBOARD_DB_PATH) ? CASHBOARD_DB_PATH : null;
}

function syncEncryptedSqlite() {
  if (!getCachedKey() || !unlockedSqliteTmpPath || !fs.existsSync(unlockedSqliteTmpPath) || !fs.existsSync(CASHBOARD_ENC_PATH)) return;
  const oldPayload = JSON.parse(fs.readFileSync(CASHBOARD_ENC_PATH, 'utf8'));
  const dbBuf = fs.readFileSync(unlockedSqliteTmpPath);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCachedKey(), iv);
  const enc = Buffer.concat([cipher.update(dbBuf), cipher.final()]);
  writeFileAtomicSync(CASHBOARD_ENC_PATH, JSON.stringify({
    __encrypted: true,
    format: 'sqlite-aes-256-gcm',
    salt: oldPayload.salt,
    iv: iv.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
    data: enc.toString('base64'),
    authPinHash: oldPayload.authPinHash || null,
    authPinSalt: oldPayload.authPinSalt || null,
  }));
}

let sharedSqliteDb = null;
let sharedSqliteDbPath = null;
const initializedPortfolioHistoryPaths = new Set();

function closeSharedSqliteDb() {
  if (sharedSqliteDb) {
    try { sharedSqliteDb.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch (e) { console.warn('[SQLite] wal_checkpoint ao fechar falhou:', e.message); }
    try { sharedSqliteDb.close(); } catch {}
    sharedSqliteDb = null;
    sharedSqliteDbPath = null;
  }
}

function cleanupTempSqlite() {
  closeSharedSqliteDb();
  initializedPortfolioHistoryPaths.clear();
  try {
    syncEncryptedSqlite();
  } catch (e) {
    console.error('Erro ao sincronizar SQLite encriptado antes de limpar ficheiro temporário:', e.message);
  } finally {
    try {
      if (unlockedSqliteTmpPath) {
        for (const suffix of ['', '-wal', '-shm']) {
          const p = `${unlockedSqliteTmpPath}${suffix}`;
          if (fs.existsSync(p)) fs.unlinkSync(p);
        }
        unlockedSqliteTmpPath = null;
      }
    } catch (e) {
      if (e?.code !== 'ENOENT') console.warn('[SQLite] Erro ao limpar temporário:', e.message);
    }
  }
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === 'EPERM';
  }
}

// Limpa ficheiros temporários órfãos de sessões anteriores (ex: crash ou kill -9) sem tocar em processos ativos
const TMP_SQLITE_PID_RE = /^veltro_cashboard_(\d+)\.db(?:-(?:wal|shm))?$/;
fs.promises.readdir(os.tmpdir())
  .then(async (entries) => {
    for (const f of entries) {
      const m = TMP_SQLITE_PID_RE.exec(f);
      if (!m) continue;
      const pid = Number(m[1]);
      if (isPidAlive(pid)) continue;
      await fs.promises.unlink(path.join(os.tmpdir(), f)).catch((e) => {
        if (e?.code !== 'ENOENT') console.warn('[SQLite] Erro ao apagar tmp órfão:', e.message);
      });
    }
  })
  .catch((e) => { if (e?.code !== 'ENOENT') console.warn('[SQLite] Erro ao listar tmpdir:', e.message); });

const REG_SYM = Symbol.for('veltro.cleanupRegistered');
const FN_SYM = Symbol.for('veltro.cleanupFn');
if (typeof process === 'object' && process) {
  process[FN_SYM] = cleanupTempSqlite;
}
const invokeLatestCleanup = () => {
  try {
    if (typeof process === 'object' && process && typeof process[FN_SYM] === 'function') {
      process[FN_SYM]();
    } else {
      cleanupTempSqlite();
    }
  } catch (e) {
    console.warn('Erro ao limpar SQLite temporário:', e.message);
  }
};
if (app && typeof app.on === 'function' && !app[REG_SYM]) {
  app[REG_SYM] = true;
  app.on('will-quit', invokeLatestCleanup);
}
if (typeof process?.on === 'function' && !process[REG_SYM]) {
  process[REG_SYM] = true;
  process.on('exit', invokeLatestCleanup);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => { invokeLatestCleanup(); process.exit(0); });
  }
}

let DatabaseSync = null;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch {}

const SQLITE_BIN = process.platform === 'win32' ? 'sqlite3.exe' : (fs.existsSync('/usr/bin/sqlite3') ? '/usr/bin/sqlite3' : 'sqlite3');

function openSqliteDb(dbFile) {
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  return db;
}

function getSharedSqliteDb(dbFile) {
  if (sharedSqliteDb && sharedSqliteDbPath === dbFile) {
    return sharedSqliteDb;
  }
  closeSharedSqliteDb();
  sharedSqliteDb = openSqliteDb(dbFile);
  sharedSqliteDbPath = dbFile;
  return sharedSqliteDb;
}

function sqliteQueryJson(sql) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) return [];
  if (DatabaseSync) {
    try {
      const db = getSharedSqliteDb(dbFile);
      const rows = db.prepare(sql).all();
      return rows.map((r) => ({ ...r }));
    } catch (e) {
      console.error('Erro sqliteQueryJson (node:sqlite):', e.message);
      closeSharedSqliteDb();
      return [];
    }
  }
  try {
    const out = execFileSync(SQLITE_BIN, ['-json', dbFile, sql], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    const trimmed = (out || '').trim();
    return trimmed ? JSON.parse(trimmed) : [];
  } catch (e) {
    console.error('Erro sqliteQueryJson:', e.message);
    return [];
  }
}

function sqliteExec(sql) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) throw new Error('Base de dados bloqueada ou inexistente');
  if (DatabaseSync) {
    try {
      const db = getSharedSqliteDb(dbFile);
      db.exec(sql);
      // Consolida o WAL no ficheiro .db antes de encriptar em AES-256-GCM
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {
      closeSharedSqliteDb();
      throw e;
    }
  } else {
    execFileSync(SQLITE_BIN, [dbFile, `PRAGMA busy_timeout=5000;\n${sql}`], { encoding: 'utf8' });
  }
  syncEncryptedSqlite();
  if (typeof onSqliteBackup === 'function') onSqliteBackup();
}

function formatSqlParam(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  return sqlStr(val);
}

function interpolateSqlParams(sql, params = []) {
  let i = 0;
  return sql.replace(/\?/g, () => {
    if (i >= params.length) throw new Error('Parâmetro SQL em falta');
    return formatSqlParam(params[i++]);
  });
}

function sqliteQueryParams(sql, params = []) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) return [];
  if (DatabaseSync) {
    try {
      const db = getSharedSqliteDb(dbFile);
      const rows = db.prepare(sql).all(...params);
      return rows.map((r) => ({ ...r }));
    } catch (e) {
      console.error('Erro sqliteQueryParams (node:sqlite):', e.message);
      closeSharedSqliteDb();
      return [];
    }
  }
  return sqliteQueryJson(interpolateSqlParams(sql, params));
}

function sqliteQueryParamsStrict(sql, params = []) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) throw new Error('Base de dados bloqueada ou inexistente');
  if (DatabaseSync) {
    try {
      const db = getSharedSqliteDb(dbFile);
      const rows = db.prepare(sql).all(...params);
      return rows.map((r) => ({ ...r }));
    } catch (e) {
      closeSharedSqliteDb();
      throw e;
    }
  }
  const out = execFileSync(SQLITE_BIN, ['-json', dbFile, interpolateSqlParams(sql, params)], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const trimmed = (out || '').trim();
  return trimmed ? JSON.parse(trimmed) : [];
}

function sqliteRunTx(statements) {
  const dbFile = getActiveSqlitePath();
  if (!dbFile) throw new Error('Base de dados bloqueada ou inexistente');
  if (DatabaseSync) {
    const db = getSharedSqliteDb(dbFile);
    db.exec('BEGIN TRANSACTION;');
    try {
      for (const stmt of statements) {
        if (stmt.params && stmt.params.length > 0) {
          db.prepare(stmt.sql).run(...stmt.params);
        } else {
          db.exec(stmt.sql);
        }
      }
      db.exec('COMMIT;');
      // Consolida o WAL no ficheiro .db antes de encriptar em AES-256-GCM
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (e) {
      try { db.exec('ROLLBACK;'); } catch (rbErr) { console.warn('[SQLite] ROLLBACK falhou:', rbErr.message); }
      closeSharedSqliteDb();
      throw e;
    }
  } else {
    const body = statements.map((s) => `${interpolateSqlParams(s.sql, s.params || [])};`).join('\n');
    execFileSync(SQLITE_BIN, [dbFile, `PRAGMA busy_timeout=5000;\nBEGIN TRANSACTION;\n${body}\nCOMMIT;`], { encoding: 'utf8' });
  }
  syncEncryptedSqlite();
  if (typeof onSqliteBackup === 'function') onSqliteBackup();
}

const CASHBOARD_DEBIT_TYPES = new Set(['expense', 'savings', 'investment', 'transfer']);

const initializedFitidPaths = new Set();

function ensurePortfolioHistoryTableOnce() {
  const dbFile = getActiveSqlitePath();
  if (!dbFile || initializedPortfolioHistoryPaths.has(dbFile)) return;
  const existing = sqliteQueryParams("SELECT name FROM sqlite_master WHERE type='table' AND name=?", ['portfolio_history']);
  if (!existing.length) {
    sqliteExec('CREATE TABLE IF NOT EXISTS portfolio_history (date TEXT PRIMARY KEY, valor REAL NOT NULL, investido REAL NOT NULL, updated_at TEXT NOT NULL);');
  }
  initializedPortfolioHistoryPaths.add(dbFile);
}

function ensureTransactionsFitidColumnOnce() {
  const dbFile = getActiveSqlitePath();
  if (!dbFile || initializedFitidPaths.has(dbFile)) return;
  try {
    const cols = sqliteQueryJson('PRAGMA table_info(transactions)');
    if (Array.isArray(cols) && cols.length > 0 && !cols.some((c) => c.name === 'fitid')) {
      sqliteExec('ALTER TABLE transactions ADD COLUMN fitid TEXT;');
    }
    initializedFitidPaths.add(dbFile);
  } catch (e) {
    console.error('Erro ao garantir coluna fitid em transactions:', e.message);
  }
}

ipcMain.handle('cashboard-load', async (event) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) {
    return {
      ok: false,
      locked: true,
      error: 'Sessão bloqueada — desbloqueia a app com o PIN primeiro',
      dbPath: CASHBOARD_DB_PATH,
      accounts: [],
      categories: [],
      goals: [],
      transactions: [],
      rules: [],
      byPlanM: {},
      byYearMonth: {},
      netWorthHistory: [],
      portfolioHistory: [],
    };
  }
  const accounts = sqliteQueryJson('SELECT * FROM accounts ORDER BY name ASC');
  const categories = sqliteQueryJson('SELECT * FROM categories ORDER BY name ASC');
  const goals = sqliteQueryJson('SELECT * FROM goals ORDER BY created_at DESC');
  ensureTransactionsFitidColumnOnce();
  const transactions = sqliteQueryJson('SELECT * FROM transactions ORDER BY date DESC, created_at DESC');
  const rules = sqliteQueryJson('SELECT * FROM rules ORDER BY created_at DESC');
  let netWorthHistory = [];
  try {
    netWorthHistory = sqliteQueryJson('SELECT * FROM net_worth_history ORDER BY ym ASC');
  } catch (e) { if (!String(e?.message || '').includes('no such table')) console.warn('[SQLite] net_worth_history:', e.message); }
  let portfolioHistory = [];
  try {
    ensurePortfolioHistoryTableOnce();
    portfolioHistory = sqliteQueryJson('SELECT * FROM portfolio_history ORDER BY date ASC');
  } catch (e) { if (!String(e?.message || '').includes('no such table')) console.warn('[SQLite] portfolio_history:', e.message); }
  let planStartYear = 2026;
  let planStartMonth = 4;
  try {
    const appData = lerDados();
    if (Number.isFinite(Number(appData?.planStartYear))) planStartYear = Number(appData.planStartYear);
    if (Number.isInteger(Number(appData?.planStartMonth)) && Number(appData.planStartMonth) >= 1 && Number(appData.planStartMonth) <= 12) {
      planStartMonth = Number(appData.planStartMonth);
    }
  } catch (e) { console.warn('[CashBoard] Erro ao ler início do plano:', e.message); }
  const { byPlanM, byYearMonth } = computeCashboardAggregates(accounts, categories, transactions, { planStartYear, planStartMonth });
  return {
    dbPath: CASHBOARD_DB_PATH,
    accounts,
    categories,
    goals,
    transactions,
    rules,
    byPlanM,
    byYearMonth,
    netWorthHistory,
    portfolioHistory,
  };
});

ipcMain.handle('cashboard-save-networth-snapshot', async (event, row) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    if (!row || !row.ym) return { ok: false, error: 'ym obrigatório' };
    const now = new Date().toISOString();
    sqliteRunTx([
      {
        sql: `CREATE TABLE IF NOT EXISTS net_worth_history (
          ym TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          ordem REAL NOT NULL,
          fm REAL NOT NULL,
          carro REAL NOT NULL,
          casa REAL NOT NULL,
          tradicional REAL NOT NULL,
          crypto REAL NOT NULL,
          total REAL NOT NULL,
          updated_at TEXT NOT NULL
        )`,
      },
      {
        sql: `INSERT OR REPLACE INTO net_worth_history (ym, label, ordem, fm, carro, casa, tradicional, crypto, total, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          String(row.ym),
          String(row.label || row.ym),
          Number(row.ordem) || 0,
          Number(row.fm) || 0,
          Number(row.carro) || 0,
          Number(row.casa) || 0,
          Number(row.tradicional) || 0,
          Number(row.crypto) || 0,
          Number(row.total) || 0,
          String(row.updated_at || now),
        ],
      },
    ]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-portfolio-history', async (event, rows) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const list = Array.isArray(rows) ? rows : (rows ? [rows] : []);
    const now = new Date().toISOString();
    const stmts = [
      {
        sql: `CREATE TABLE IF NOT EXISTS portfolio_history (
          date TEXT PRIMARY KEY,
          valor REAL NOT NULL,
          investido REAL NOT NULL,
          updated_at TEXT NOT NULL
        )`,
      },
    ];
    for (const r of list) {
      if (!r || !(r.date || r.data)) continue;
      stmts.push({
        sql: `INSERT OR REPLACE INTO portfolio_history (date, valor, investido, updated_at) VALUES (?, ?, ?, ?)`,
        params: [
          String(r.date || r.data).slice(0, 10),
          Number(r.valor ?? r.total) || 0,
          Number(r.investido ?? r.invested ?? r.custo) || 0,
          String(r.updated_at || now),
        ],
      });
    }
    sqliteRunTx(stmts);
    return { ok: true, count: list.length };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

function notifyCashboardChange() {
  const _mw = getMainWindow();
  if (_mw && !_mw.isDestroyed()) {
    _mw.webContents.send('cashboard-updated');
  }
}

function buildInsertTxStatements(tx) {
  const id = tx.id || crypto.randomUUID();
  const userId = '00000000-0000-0000-0000-000000000000';
  const amt = Math.round((Number(tx.amount) || 0) * 100) / 100;
  const type = tx.type || 'expense';
  const accId = tx.account_id || null;
  const toAccId = tx.to_account_id || null;
  const stmts = [
    {
      sql: `INSERT INTO transactions (id, user_id, account_id, amount, type, category, description, date, is_recurring, recurring_interval, to_account_id, notes, tags, is_amortized, total_units, unit_type, amortization_start, fitid)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        id,
        userId,
        accId,
        amt,
        type,
        tx.category ?? null,
        tx.description ?? null,
        tx.date ?? null,
        tx.is_recurring ? 1 : 0,
        tx.recurring_interval ?? null,
        toAccId,
        tx.notes ?? null,
        tx.tags ?? null,
        tx.is_amortized ? 1 : 0,
        tx.total_units ? Number(tx.total_units) : null,
        tx.unit_type ?? null,
        tx.amortization_start ?? null,
        tx.fitid ?? null,
      ],
    },
  ];
  if (accId && amt !== 0) {
    if (type === 'income') {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [amt, accId] });
    } else if (CASHBOARD_DEBIT_TYPES.has(type)) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [amt, accId] });
    }
  }
  if (toAccId && amt !== 0 && type !== 'income' && toAccId !== accId) {
    stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [amt, toAccId] });
  }
  return { id, stmts };
}

ipcMain.handle('cashboard-add-tx', async (event, tx) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    ensureTransactionsFitidColumnOnce();
    const { id, stmts } = buildInsertTxStatements(tx);
    sqliteRunTx(stmts);
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    console.error('Erro cashboard-add-tx:', e.message);
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-add-tx-batch', async (event, txList) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const list = Array.isArray(txList) ? txList : [];
    if (list.length === 0) return { ok: true, count: 0, ids: [] };
    ensureTransactionsFitidColumnOnce();
    const allStmts = [];
    const ids = [];
    for (const tx of list) {
      const { id, stmts } = buildInsertTxStatements(tx);
      ids.push(id);
      allStmts.push(...stmts);
    }
    // 1 única transação SQLite + 1 checkpoint WAL + 1 syncEncryptedSqlite + 1 evento IPC
    sqliteRunTx(allStmts);
    notifyCashboardChange();
    return { ok: true, count: ids.length, ids };
  } catch (e) {
    console.error('Erro cashboard-add-tx-batch:', e.message);
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-tx', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const rows = sqliteQueryParams('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!rows.length) return { ok: false, error: 'Transação não encontrada' };
    const tx = rows[0];
    const amt = Number(tx.amount) || 0;
    const stmts = [];
    if (tx.account_id && amt !== 0) {
      if (tx.type === 'income') {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [amt, tx.account_id] });
      } else if (CASHBOARD_DEBIT_TYPES.has(tx.type)) {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [amt, tx.account_id] });
      }
    }
    if (tx.to_account_id && amt !== 0 && tx.type !== 'income' && tx.to_account_id !== tx.account_id) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [amt, tx.to_account_id] });
    }
    stmts.push({ sql: 'DELETE FROM transactions WHERE id = ?', params: [id] });
    sqliteRunTx(stmts);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    console.error('Erro cashboard-delete-tx:', e.message);
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-update-budget', async (event, { id, budget }) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const b = Math.max(0, Math.round((Number(budget) || 0) * 100) / 100);
    sqliteRunTx([{ sql: 'UPDATE categories SET budget = ? WHERE id = ?', params: [b, id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-update-tx', async (event, tx) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const oldRows = sqliteQueryParams('SELECT * FROM transactions WHERE id = ?', [tx.id]);
    if (!oldRows.length) return { ok: false, error: 'Movimento não encontrado' };
    const old = oldRows[0];
    const oldAmt = Number(old.amount) || 0;
    const newAmt = Math.round((Number(tx.amount) || 0) * 100) / 100;
    const type = tx.type || old.type || 'expense';
    const accId = tx.account_id || old.account_id || null;
    const toAccId = tx.to_account_id !== undefined ? tx.to_account_id : old.to_account_id;

    const stmts = [];
    // Reverter impacto antigo
    if (old.account_id && oldAmt !== 0) {
      if (old.type === 'income') {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [oldAmt, old.account_id] });
      } else if (CASHBOARD_DEBIT_TYPES.has(old.type)) {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [oldAmt, old.account_id] });
      }
    }
    if (old.to_account_id && oldAmt !== 0 && old.type !== 'income' && old.to_account_id !== old.account_id) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [oldAmt, old.to_account_id] });
    }
    // Atualizar linha
    stmts.push({
      sql: `UPDATE transactions
            SET account_id = ?, amount = ?, type = ?, category = ?, description = ?, date = ?, is_recurring = ?, to_account_id = ?, notes = ?, tags = ?, is_amortized = ?, total_units = ?, unit_type = ?, amortization_start = ?
            WHERE id = ?`,
      params: [
        accId,
        newAmt,
        type,
        tx.category ?? null,
        tx.description ?? null,
        tx.date ?? null,
        tx.is_recurring ? 1 : 0,
        toAccId ?? null,
        tx.notes ?? null,
        tx.tags ?? null,
        tx.is_amortized ? 1 : 0,
        tx.total_units ? Number(tx.total_units) : null,
        tx.unit_type ?? null,
        tx.amortization_start ?? null,
        tx.id,
      ],
    });
    // Aplicar impacto novo
    if (accId && newAmt !== 0) {
      if (type === 'income') {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [newAmt, accId] });
      } else if (CASHBOARD_DEBIT_TYPES.has(type)) {
        stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', params: [newAmt, accId] });
      }
    }
    if (toAccId && newAmt !== 0 && type !== 'income' && toAccId !== accId) {
      stmts.push({ sql: 'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', params: [newAmt, toAccId] });
    }
    sqliteRunTx(stmts);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-account', async (event, acc) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const id = acc.id || crypto.randomUUID();
    const userId = '00000000-0000-0000-0000-000000000000';
    const bal = Math.round((Number(acc.balance) || 0) * 100) / 100;
    if (acc.id) {
      sqliteRunTx([{
        sql: 'UPDATE accounts SET name = ?, type = ?, balance = ?, color = ? WHERE id = ?',
        params: [acc.name ?? null, acc.type || 'checking', bal, acc.color || '#10b981', id],
      }]);
    } else {
      sqliteRunTx([{
        sql: 'INSERT INTO accounts (id, user_id, name, type, balance, color) VALUES (?, ?, ?, ?, ?, ?)',
        params: [id, userId, acc.name ?? null, acc.type || 'checking', bal, acc.color || '#10b981'],
      }]);
    }
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-account', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    if (!id) return { ok: false, error: 'ID inválido' };
    const linkedRows = sqliteQueryParamsStrict(
      'SELECT COUNT(*) AS cnt FROM transactions WHERE account_id = ? OR to_account_id = ?',
      [id, id]
    );
    const linked = linkedRows[0];
    if (!linked || !Number.isFinite(Number(linked.cnt))) {
      return { ok: false, error: 'Não foi possível verificar movimentos associados à conta.' };
    }
    if (Number(linked.cnt) > 0) {
      return {
        ok: false,
        error: `Não é possível apagar esta conta: existem ${linked.cnt} movimento(s) associados. Apaga ou transfere os movimentos primeiro.`,
      };
    }
    sqliteRunTx([{ sql: 'DELETE FROM accounts WHERE id = ?', params: [id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-goal', async (event, g) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const id = g.id || crypto.randomUUID();
    const userId = '00000000-0000-0000-0000-000000000000';
    const target = Math.round((Number(g.target_amount) || 0) * 100) / 100;
    const current = Math.round((Number(g.current_amount) || 0) * 100) / 100;
    if (g.id) {
      sqliteRunTx([{
        sql: 'UPDATE goals SET name = ?, target_amount = ?, current_amount = ?, deadline = ?, color = ? WHERE id = ?',
        params: [g.name ?? null, target, current, g.deadline ?? null, g.color || '#10b981', id],
      }]);
    } else {
      sqliteRunTx([{
        sql: 'INSERT INTO goals (id, user_id, name, target_amount, current_amount, deadline, color) VALUES (?, ?, ?, ?, ?, ?, ?)',
        params: [id, userId, g.name ?? null, target, current, g.deadline ?? null, g.color || '#10b981'],
      }]);
    }
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-goal', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    if (!id) return { ok: false, error: 'ID inválido' };
    sqliteRunTx([{ sql: 'DELETE FROM goals WHERE id = ?', params: [id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-save-rule', async (event, r) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    const id = r.id || crypto.randomUUID();
    const userId = '00000000-0000-0000-0000-000000000000';
    const existingRule = r.id ? sqliteQueryParams('SELECT id FROM rules WHERE id = ?', [r.id])[0] : null;
    if (existingRule) {
      sqliteRunTx([{
        sql: `UPDATE rules SET name = ?, condition_value = ?, action_value = ? WHERE id = ?`,
        params: [r.name || 'Regra', r.keyword ?? null, r.categoryId ?? null, id],
      }]);
    } else {
      sqliteRunTx([{
        sql: `INSERT INTO rules (id, user_id, name, condition_field, condition_operator, condition_value, action_type, action_value, is_active)
              VALUES (?, ?, ?, 'description', 'contains', ?, 'category', ?, 1)`,
        params: [id, userId, r.name || 'Regra', r.keyword ?? null, r.categoryId ?? null],
      }]);
    }
    notifyCashboardChange();
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('cashboard-delete-rule', async (event, id) => {
  assertTrustedSender(event);
  if (isSqliteLocked()) return { ok: false, locked: true, error: 'Sessão bloqueada — desbloqueia com o PIN primeiro' };
  try {
    sqliteRunTx([{ sql: 'DELETE FROM rules WHERE id = ?', params: [id] }]);
    notifyCashboardChange();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

  function resetUnlockedSqliteState() {
    if (unlockedSqliteTmpPath) {
      for (const suffix of ['', '-wal', '-shm']) {
        const p = `${unlockedSqliteTmpPath}${suffix}`;
        if (fs.existsSync(p)) {
          try { fs.unlinkSync(p); } catch (e) { if (e?.code !== 'ENOENT') console.warn('[SQLite] Erro ao remover tmp desbloqueado:', e.message); }
        }
      }
      unlockedSqliteTmpPath = null;
    }
    initializedPortfolioHistoryPaths.clear();
    initializedFitidPaths.clear();
  }

  return {
    CASHBOARD_DB_PATH,
    resetUnlockedSqliteState,
    CASHBOARD_ENC_PATH,
    isSqliteLocked,
    getActiveSqlitePath,
    syncEncryptedSqlite,
    closeSharedSqliteDb,
    cleanupTempSqlite,
    sqliteQueryJson,
    sqliteExec,
    sqliteQueryParams,
    sqliteRunTx,
  };
}

module.exports = { createCashboardModule };
