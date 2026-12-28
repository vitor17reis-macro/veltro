function sqlStr(val) {
  if (val === null || val === undefined || val === '') return 'NULL';
  return "'" + String(val).replace(/'/g, "''") + "'";
}

function mapCategoryToTrackerBucket(catName = '') {
  const n = String(catName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!n) return 'd_outros';
  if (/habitac|renda|aluguer|hipotec|condomini|contas|agua|eletric|\bluz\b|\bgas\b|internet|telecom|energia/.test(n)) return 'd_renda';
  if (/alimentac|supermercad|mercearia|comida|refeic|padaria|talho|continente|pingo doce|lidl|mercadona|aldi|auchan/.test(n)) return 'd_alimentacao';
  if (/transport|carro|combustiv|gasolin|gasoleo|portag|estacion|oficina|mecan|passe|metro|uber|bolt|veicul/.test(n)) return 'd_transporte';
  if (/saude|segur|ginasio|farmaci|medic|dentist|clinic|hospital|bem.?estar|fitness/.test(n)) return 'd_saude';
  if (/lazer|restaur|cafe|\bbar\b|cinema|viage|ferias|entreten|subscric|streaming|netflix|spotify|jogos|hobby|cultura|desporto/.test(n)) return 'd_lazer';
  return 'd_outros';
}

function mapInvestmentToTrackerBucket(catName = '', accName = '', toAccName = '') {
  const combined = `${catName} ${accName} ${toAccName}`.toLowerCase();
  if (/cripto|crypto|\bbtc\b|\beth\b/.test(combined)) return 'crypto';
  if (/carro|ve[ií]culo|\bauto\b/.test(combined)) return 'car';
  if (/\bcasa\b|im[oó]vel|imobili/.test(combined)) return 'cas';
  if (/maneio|emerg[eê]ncia|reserva|poupan[cç]a/.test(combined) && !/carro|\bcasa\b/.test(combined)) return 'fm';
  return 'sp';
}

function computeCashboardAggregates(accounts = [], categories = [], transactions = [], options = {}) {
  const planStartYear = Number(options.planStartYear) || 2026;
  const rawStartM = Number(options.planStartMonth);
  const planStartMonth = Number.isInteger(rawStartM) && rawStartM >= 1 && rawStartM <= 12 ? rawStartM : 4;
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeTransactions = Array.isArray(transactions) ? transactions : [];

  const catMap = new Map(safeCategories.map((c) => [c.id, c]));
  const accMap = new Map(safeAccounts.map((a) => [a.id, a]));
  const byPlanM = {};
  const byYearMonth = {};
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

  for (const tx of safeTransactions) {
    const match = /^(\d{4})-(\d{1,2})/.exec(String(tx.date || ''));
    if (!match) continue;
    const yr = Number(match[1]);
    const mo = Number(match[2]);
    if (!yr || mo < 1 || mo > 12) continue;
    const ym = `${yr}-${String(mo).padStart(2, '0')}`;

    const planM = (yr - planStartYear) * 12 + (mo - planStartMonth) + 1;
    const catObj = catMap.get(tx.category);
    const catName = catObj ? catObj.name : (tx.category || '');
    const accName = accMap.get(tx.account_id)?.name || '';
    const toAccName = accMap.get(tx.to_account_id)?.name || '';
    const amt = Number(tx.amount) || 0;

    const ensureBucket = (obj, key) => {
      if (!obj[key]) {
        obj[key] = {
          sal_real: 0,
          d_renda: 0,
          d_alimentacao: 0,
          d_transporte: 0,
          d_saude: 0,
          d_lazer: 0,
          d_outros: 0,
          desp_real: 0,
          fm: 0,
          sp: 0,
          car: 0,
          cas: 0,
          crypto: 0,
          livre: 0,
          txCount: 0,
        };
      }
      return obj[key];
    };

    const targets = [ensureBucket(byYearMonth, ym)];
    if (planM >= 1 && planM <= 1200) targets.push(ensureBucket(byPlanM, planM));

    for (const b of targets) {
      if (tx.type !== 'transfer') b.txCount += 1;
      if (tx.type === 'income') {
        b.sal_real = r2(b.sal_real + amt);
      } else if (tx.type === 'expense') {
        const dk = mapCategoryToTrackerBucket(catName);
        b[dk] = r2(b[dk] + amt);
        b.desp_real = r2(b.desp_real + amt);
      } else if (tx.type === 'savings' || tx.type === 'investment') {
        const ik = mapInvestmentToTrackerBucket(catName, accName, toAccName);
        b[ik] = r2(b[ik] + amt);
      }
    }
  }

  for (const obj of [byPlanM, byYearMonth]) {
    for (const k of Object.keys(obj)) {
      const b = obj[k];
      const inv = b.fm + b.sp + b.car + b.cas + b.crypto;
      b.livre = r2(b.sal_real - b.desp_real - inv);
    }
  }

  return { byPlanM, byYearMonth };
}

const KV_STORE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS kv_store (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`;

const kvStoreInitialized = new WeakSet();

function ensureKvStore(db) {
  if (!db || kvStoreInitialized.has(db)) return;
  db.exec(KV_STORE_SCHEMA);
  kvStoreInitialized.add(db);
}

function readKvStateFromDb(db, key = 'app_state') {
  ensureKvStore(db);
  const row = db.prepare('SELECT value_json FROM kv_store WHERE key = ?').get(key);
  if (!row || !row.value_json) return null;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return null;
  }
}

function writeKvStateToDb(db, data, key = 'app_state') {
  ensureKvStore(db);
  const now = new Date().toISOString();
  db.prepare(
    'INSERT OR REPLACE INTO kv_store (key, value_json, updated_at) VALUES (?, ?, ?)'
  ).run(key, JSON.stringify(data), now);
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
}

function migrateJsonFileToKvStore(db, jsonPath, fsModule = require('fs')) {
  ensureKvStore(db);
  const existing = readKvStateFromDb(db, 'app_state');
  if (existing) {
    return { migrated: false, data: existing };
  }
  if (!jsonPath || !fsModule.existsSync(jsonPath)) {
    return { migrated: false, data: null };
  }
  let parsed;
  try {
    const raw = fsModule.readFileSync(jsonPath, 'utf8');
    parsed = JSON.parse(raw);
  } catch (e) {
    console.error('Erro ao ler/interpretar JSON na migração para SQLite:', e.message);
    return { migrated: false, error: e.message, data: null };
  }
  if (parsed && parsed.__encrypted) {
    return { migrated: false, encrypted: true, data: null };
  }
  writeKvStateToDb(db, parsed, 'app_state');
  const backupPath = `${jsonPath}.pre-sqlite.bak`;
  try {
    if (!fsModule.existsSync(backupPath)) {
      fsModule.renameSync(jsonPath, backupPath);
    } else {
      fsModule.copyFileSync(jsonPath, `${backupPath}.${Date.now()}`);
      fsModule.unlinkSync(jsonPath);
    }
  } catch (e) {
    console.error('Aviso ao criar backup pré-SQLite:', e.message);
  }
  return { migrated: true, data: parsed, backupPath };
}

module.exports = {
  sqlStr,
  mapCategoryToTrackerBucket,
  mapInvestmentToTrackerBucket,
  computeCashboardAggregates,
  KV_STORE_SCHEMA,
  ensureKvStore,
  readKvStateFromDb,
  writeKvStateToDb,
  migrateJsonFileToKvStore,
};
