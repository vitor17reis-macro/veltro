import Database from 'better-sqlite3';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const DB_PATH = join(homedir(), '.cashboard', 'cashboard.db');
const DATA_PATH = join(homedir(), 'cashboard-data-backup');
const OFFLINE_USER_ID = 'offline-user-local';

console.log(`📂 A ler dados de: ${DATA_PATH}`);
console.log(`💾 Base de dados: ${DB_PATH}\n`);

const db = new Database(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT,
    balance REAL DEFAULT 0, color TEXT, icon TEXT, created_at TEXT
  );
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY, user_id TEXT, name TEXT, type TEXT,
    color TEXT, icon TEXT, budget REAL DEFAULT 0, is_custom INTEGER DEFAULT 0, created_at TEXT
  );
  CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY, user_id TEXT, name TEXT,
    target_amount REAL, current_amount REAL DEFAULT 0,
    deadline TEXT, color TEXT, icon TEXT, created_at TEXT
  );
  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY, user_id TEXT, account_id TEXT,
    amount REAL, type TEXT, category TEXT, description TEXT,
    date TEXT, is_recurring INTEGER DEFAULT 0, recurring_interval TEXT,
    goal_id TEXT, rule_id TEXT, to_account_id TEXT, created_at TEXT
  );
`);

function parseCSV(filePath) {
  if (!existsSync(filePath)) { console.log(`⚠️  Não encontrado: ${filePath}`); return []; }
  const lines = readFileSync(filePath, 'utf8').trim().split('\n');
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
  return lines.slice(1).map(line => {
    const values = []; let cur = ''; let inQ = false;
    for (const ch of line) {
      if (ch === '"') inQ = !inQ;
      else if (ch === ',' && !inQ) { values.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    values.push(cur.trim());
    const obj = {};
    headers.forEach((h, i) => obj[h] = (values[i] || '').replace(/^"|"$/g, ''));
    return obj;
  });
}

const accounts = parseCSV(join(DATA_PATH, 'accounts.csv'));
if (accounts.length) {
  const ins = db.prepare(`INSERT OR REPLACE INTO accounts VALUES (?,?,?,?,?,?,?,?)`);
  db.transaction(items => items.forEach(r =>
    ins.run(r.id, OFFLINE_USER_ID, r.name, r.type, parseFloat(r.balance)||0, r.color||null, r.icon||null, r.created_at)
  ))(accounts);
  console.log(`✅ Contas: ${accounts.length}`);
}

const categories = parseCSV(join(DATA_PATH, 'categories.csv'));
if (categories.length) {
  const ins = db.prepare(`INSERT OR REPLACE INTO categories VALUES (?,?,?,?,?,?,?,?,?)`);
  db.transaction(items => items.forEach(r =>
    ins.run(r.id, OFFLINE_USER_ID, r.name, r.type, r.color||null, r.icon||null, parseFloat(r.budget)||0, r.is_custom==='true'?1:0, r.created_at)
  ))(categories);
  console.log(`✅ Categorias: ${categories.length}`);
}

const goals = parseCSV(join(DATA_PATH, 'goals.csv'));
if (goals.length) {
  const ins = db.prepare(`INSERT OR REPLACE INTO goals VALUES (?,?,?,?,?,?,?,?,?)`);
  db.transaction(items => items.forEach(r =>
    ins.run(r.id, OFFLINE_USER_ID, r.name, parseFloat(r.target_amount)||0, parseFloat(r.current_amount)||0, r.deadline||null, r.color||null, r.icon||null, r.created_at)
  ))(goals);
  console.log(`✅ Objetivos: ${goals.length}`);
}

const transactions = parseCSV(join(DATA_PATH, 'transactions.csv'));
if (transactions.length) {
  const ins = db.prepare(`INSERT OR REPLACE INTO transactions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  db.transaction(items => items.forEach(r =>
    ins.run(r.id, OFFLINE_USER_ID, r.account_id||null, parseFloat(r.amount)||0, r.type, r.category, r.description||null, r.date, r.is_recurring==='true'?1:0, r.recurring_interval||null, r.goal_id||null, r.rule_id||null, r.to_account_id||null, r.created_at)
  ))(transactions);
  console.log(`✅ Transações: ${transactions.length}`);
}

console.log('\n🎉 Importação concluída!');
db.close();
