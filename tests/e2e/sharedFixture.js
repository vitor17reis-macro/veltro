const path = require("path");
const fs = require("fs");
const os = require("os");

/**
 * Base de dados fictícia única e partilhada por todos os testes E2E.
 * Nunca toca nos dados reais do utilizador (~/.cashboard ou ~/Library/Application Support/veltro-pro).
 */
function createMockDados(overrides = {}) {
  const base = {
    preferencias: {
      onboardingConcluido: true,
      nomeUtilizador: "Ana Fictícia",
      birthYear: 1995,
      birthMonth: 6,
      fonte: "fintech",
    },
    sal: 1500,
    grow: 0.02,
    desp: 600,
    sp_pct: 0.10,
    sp_ret: 0.07,
    numFases: 4,
    usarAno2026: false,
    planStartYear: 2026,
    planStartMonth: 4,
    fm_t: 9000,
    fm_f1: 0.40,
    fm_f2: 0.25,
    fm_f2_thresh: 0.50,
    car_t: 10000,
    car_f1: 0.05,
    car_f2: 0.10,
    ca_f3: 0.30,
    casa_v: 200000,
    casa_obj_pct: 0.10,
    casa_f1: 0.05,
    casa_f2: 0.10,
    cs_f3: 0.10,
    cs_f4: 0.40,
    fire_desp: 1500,
    fire_desp2: 1200,
    completedGoals: {},
    realData: {
      1: { sal_real: 1253.61, desp_real: 520, sp: 130, fm: 250, car: 63, cas: 63, livre: 227.61 },
      2: { sal_real: 1363.61, desp_real: 540, sp: 130, fm: 250, car: 63, cas: 63, livre: 317.61 },
      3: { sal_real: 1253.61, desp_real: 510, sp: 0,   fm: 250, car: 63, cas: 63, livre: 367.61 },
      4: { sal_real: 1253.61, desp_real: 530, sp: 0,   fm: 250, car: 63, cas: 63, livre: 347.61 },
      5: { sal_real: 1442.01, desp_real: 550, sp: 0,   fm: 250, car: 63, cas: 63, livre: 516.01 },
      6: { sal_real: 1350.61, desp_real: 560, sp: 390, fm: 250, car: 63, cas: 63, livre: 24.61 },
      7: { sal_real: 1260.95, desp_real: 525, sp: 0,   fm: 250, car: 63, cas: 63, livre: 359.95 },
      8: { sal_real: 555.03,  desp_real: 420, sp: 0,   fm: 250, car: 63, cas: 63, livre: -240.97 },
      9: { sal_real: 587.13,  desp_real: 450, sp: 0,   fm: 250, car: 63, cas: 63, livre: -238.87 },
    },
    portfolio_posicoes: [
      {
        id: "etf-1",
        ticker: "VUAA.DE",
        nome: "Vanguard S&P 500",
        categoria: "ETF",
        quantidade: 5,
        precoMedio: 100,
        precoActual: 112,
      },
    ],
  };

  return {
    ...base,
    ...overrides,
    preferencias: { ...base.preferencias, ...(overrides.preferencias || {}) },
    realData: overrides.realData ?? base.realData,
    completedGoals: overrides.completedGoals ?? base.completedGoals,
    portfolio_posicoes: overrides.portfolio_posicoes ?? base.portfolio_posicoes,
  };
}

function seedMockSqlite(dbPath) {
  let DatabaseSync;
  try {
    ({ DatabaseSync } = require("node:sqlite"));
  } catch {
    return;
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      type TEXT DEFAULT 'checking',
      balance REAL DEFAULT 0,
      color TEXT DEFAULT '#10b981'
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      type TEXT DEFAULT 'expense',
      color TEXT DEFAULT '#64748b',
      icon TEXT DEFAULT 'tag',
      budget REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      account_id TEXT,
      to_account_id TEXT,
      category_id TEXT,
      category TEXT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      description TEXT,
      notes TEXT,
      tags TEXT,
      date TEXT NOT NULL,
      is_amortized INTEGER DEFAULT 0,
      total_units REAL,
      unit_type TEXT,
      amortization_start TEXT,
      is_recurring INTEGER DEFAULT 0,
      recurring_interval TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL,
      current_amount REAL DEFAULT 0,
      deadline TEXT,
      color TEXT DEFAULT '#34d399',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      category_id TEXT,
      month TEXT,
      amount REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rules (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT,
      condition_field TEXT DEFAULT 'description',
      condition_operator TEXT DEFAULT 'contains',
      condition_value TEXT,
      action_type TEXT DEFAULT 'category',
      action_value TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const userId = "00000000-0000-0000-0000-000000000000";
  const insAcc = db.prepare("INSERT OR IGNORE INTO accounts (id, user_id, name, type, balance, color) VALUES (?, ?, ?, ?, ?, ?)");
  insAcc.run("acc-ordem", userId, "Conta à Ordem", "checking", 1500, "#22d3ee");
  insAcc.run("acc-fm",    userId, "Fundo de Maneio", "savings", 2250, "#a78bfa");
  insAcc.run("acc-car",   userId, "Poupança Carro", "savings", 567, "#fb923c");
  insAcc.run("acc-cas",   userId, "Poupança Casa", "savings", 567, "#facc15");
  const insCat = db.prepare("INSERT OR IGNORE INTO categories (id, user_id, name, type, color, icon) VALUES (?, ?, ?, ?, ?, ?)");
  insCat.run("cat-sal",   userId, "Salário", "income", "#10b981", "briefcase");
  insCat.run("cat-alim",  userId, "Alimentação", "expense", "#f59e0b", "utensils");
  insCat.run("cat-inv",   userId, "Investimentos", "investment", "#22d3ee", "trending-up");
  db.close();
}

function createIsolatedEnv(prefix = "veltro-e2e-", overrides = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const userDataDir = path.join(tmpDir, "userData");
  fs.mkdirSync(userDataDir, { recursive: true });
  const cashboardDir = path.join(tmpDir, ".cashboard");
  fs.mkdirSync(cashboardDir, { recursive: true });
  const cashboardDbPath = path.join(cashboardDir, "cashboard.db");
  seedMockSqlite(cashboardDbPath);
  const mockDados = createMockDados(overrides);
  fs.writeFileSync(path.join(userDataDir, "dados.json"), JSON.stringify(mockDados, null, 2));
  return {
    tmpDir,
    userDataDir,
    cashboardDbPath,
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOME: tmpDir,
      VELTRO_USER_DATA_DIR: userDataDir,
      CASHBOARD_DB_PATH: cashboardDbPath,
      CASHBOARD_ENC_PATH: `${cashboardDbPath}.enc`,
    },
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

const MONTHS_SHORT_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

async function selectVeltroMonth(win, ym, ariaLabel = "Mês de conclusão antecipada") {
  const [targetYear, targetMonth] = ym.split("-").map(Number);
  await win.getByRole("button", { name: ariaLabel }).click();
  const dialog = win.getByRole("dialog", { name: "Escolher mês e ano" });
  await dialog.waitFor({ state: "visible", timeout: 5000 });
  for (let i = 0; i < 30; i++) {
    const curYear = Number((await dialog.locator("span.v-num").innerText()).trim());
    if (curYear === targetYear) break;
    const navLabel = curYear < targetYear ? "Ano seguinte" : "Ano anterior";
    await dialog.getByRole("button", { name: navLabel }).click();
  }
  await dialog.getByRole("button", { name: MONTHS_SHORT_PT[targetMonth - 1], exact: true }).click();
}

module.exports = { createMockDados, createIsolatedEnv, selectVeltroMonth };
