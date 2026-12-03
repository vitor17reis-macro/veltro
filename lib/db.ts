import Database from "better-sqlite3"
import path from "path"
import fs from "fs"
import os from "os"

const homeDir = process.env.HOME || os.homedir()
const DEFAULT_DB_PATH = path.join(homeDir, ".cashboard", "cashboard.db")

function resolveDbPath() {
  return process.env.CASHBOARD_DB_PATH || DEFAULT_DB_PATH
}

let db: Database.Database | undefined
let activeDbPath: string | undefined

export function getDb(): Database.Database {
  const dbPath = resolveDbPath()
  if (!db || activeDbPath !== dbPath) {
    if (db) {
      try { db.close() } catch {}
    }
    const dbDir = path.dirname(dbPath)
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true })
    }
    db = new Database(dbPath)
    activeDbPath = dbPath
    db.pragma("journal_mode = WAL")
    db.pragma("foreign_keys = ON")
    initializeSchema()
    migrateDb()
    try { if (fs.existsSync(dbPath)) fs.chmodSync(dbPath, 0o600) } catch {}
  }
  return db
}

function initializeSchema() {
  if (!db) return
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      balance REAL DEFAULT 0 NOT NULL,
      color TEXT,
      icon TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      color TEXT,
      icon TEXT,
      budget REAL DEFAULT 0,
      is_custom INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL,
      current_amount REAL DEFAULT 0 NOT NULL,
      deadline TEXT,
      color TEXT,
      icon TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      account_id TEXT,
      amount REAL NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      date TEXT NOT NULL,
      is_recurring INTEGER DEFAULT 0,
      recurring_interval TEXT,
      goal_id TEXT,
      rule_id TEXT,
      to_account_id TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS rules (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      condition_field TEXT NOT NULL,
      condition_operator TEXT NOT NULL,
      condition_value TEXT NOT NULL,
      action_type TEXT NOT NULL,
      action_value TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `)
}

export const OFFLINE_USER_ID = "offline-user-local"

function migrateDb() {
  if (!db) return
  // NOTA: chamada exclusivamente por getDb(), depois de `db` estar atribuído
  // e o schema inicializado. NÃO voltar a chamar getDb() aqui — criava uma
  // recursão re-entrante que só não rebenta por acidente de ordem de atribuição.

  // Colunas originais
  try { db.exec(`ALTER TABLE transactions ADD COLUMN notes TEXT`) } catch {}
  try { db.exec(`ALTER TABLE transactions ADD COLUMN tags TEXT`) } catch {}

  // ── Amortização Híbrida ──────────────────────────────────────
  // is_amortized: flag booleana (0/1)
  try { db.exec(`ALTER TABLE transactions ADD COLUMN is_amortized INTEGER DEFAULT 0`) } catch {}
  // amortization_type: "linear" (extensível)
  try { db.exec(`ALTER TABLE transactions ADD COLUMN amortization_type TEXT`) } catch {}
  // total_units: número de unidades do contrato/promoção
  try { db.exec(`ALTER TABLE transactions ADD COLUMN total_units REAL`) } catch {}
  // unit_type: "months" | "weeks" | "fortnights" | "days" | "years"
  try { db.exec(`ALTER TABLE transactions ADD COLUMN unit_type TEXT`) } catch {}
  // amortization_start: data de início do ciclo (pode diferir de `date`)
  try { db.exec(`ALTER TABLE transactions ADD COLUMN amortization_start TEXT`) } catch {}

  // Índice para consultas rápidas de transações amortizadas
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_amortized
             ON transactions(user_id, is_amortized)
             WHERE is_amortized = 1`)
  } catch {}
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_user_date
             ON transactions(user_id, date DESC)`)
  } catch {}
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_category
             ON transactions(user_id, category)`)
  } catch {}
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_account
             ON transactions(user_id, account_id)`)
  } catch {}

  // Categorias: evitar duplicados
  try {
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name_type
             ON categories(name, type)`)
  } catch {}
  try {
    db.exec(`DELETE FROM categories
             WHERE rowid NOT IN (
               SELECT MIN(rowid) FROM categories GROUP BY name, type
             )`)
  } catch {}

  // Categorização essencial vs discricionário
  try { db.exec(`ALTER TABLE categories ADD COLUMN is_essential INTEGER DEFAULT 0`) } catch {}

  // Tabela de dívidas
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS debts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      remaining REAL NOT NULL,
      type TEXT NOT NULL,
      person TEXT,
      due_date TEXT,
      interest_rate REAL DEFAULT 0,
      notes TEXT,
      is_owed_to_me INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`)
  } catch {}

  // Tabela de desafios
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      type TEXT NOT NULL,
      target_value REAL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )`)
  } catch {}
}
