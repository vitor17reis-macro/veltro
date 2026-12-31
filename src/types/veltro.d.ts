export interface PortfolioTransaction {
  data?: string;
  date?: string;
  tipo?: "compra" | "venda" | "buy" | "sell" | "ajuste";
  type?: "compra" | "venda" | "buy" | "sell" | "ajuste";
  quantidade?: number;
  qty?: number;
  preco?: number;
  price?: number;
}

export interface PortfolioPosition {
  ticker: string;
  nome?: string;
  categoria: "Crypto" | "ETF" | "Ações" | "Outro" | string;
  quantidade: number;
  precoMedio?: number;
  precoActual?: number;
  transacoes?: PortfolioTransaction[];
}

export interface NetWorthMonthlyPoint {
  label: string;
  ym: string;
  Ordem: number;
  FM: number;
  Carro: number;
  Casa: number;
  Tradicional: number;
  Crypto: number;
  Total: number;
}

export interface NetWorthHistoryRow {
  ym: string;
  label: string;
  ordem: number;
  fm: number;
  carro: number;
  casa: number;
  tradicional: number;
  crypto: number;
  total: number;
  updated_at?: string;
}

export interface CashboardAccount {
  id: string;
  name: string;
  type: string;
  balance: number;
}

export interface CashboardTransaction {
  id?: string;
  date: string;
  type: "income" | "expense" | "savings" | "saving" | "investment" | "transfer";
  amount: number;
  category?: string;
  category_id?: string;
  account_id?: string;
  to_account_id?: string;
  description?: string;
  notes?: string;
  tags?: string[] | string;
  fitid?: string | null;
}

export interface CashboardSummary {
  dbPath?: string;
  locked?: boolean;
  accounts: CashboardAccount[];
  categories: Array<{ id: string; name: string; monthly_budget?: number; budget?: number }>;
  goals: Array<Record<string, unknown>>;
  transactions: CashboardTransaction[];
  rules: Array<Record<string, unknown>>;
  byPlanM: Record<string, Record<string, number>>;
  byYearMonth: Record<string, Record<string, number>>;
  netWorthHistory?: NetWorthHistoryRow[];
  portfolioHistory?: Array<{ date: string; valor: number; investido: number; updated_at?: string }>;
  decisionLog?: DecisionLogEntry[];
}

export interface DecisionLogEntry {
  id: string;
  date: string;
  title: string;
  note: string;
}

export interface VeltroAppData {
  decisionLog?: DecisionLogEntry[];
  [key: string]: unknown;
}

export interface ElectronAPI {
  loadData?: () => Promise<VeltroAppData>;
  saveData?: (data: VeltroAppData) => Promise<{ ok: boolean }>;
  cashboardLoad?: () => Promise<CashboardSummary>;
  cashboardAddTx?: (tx: CashboardTransaction) => Promise<{ ok: boolean; id?: string; error?: string }>;
  cashboardAddTxBatch?: (txs: CashboardTransaction[]) => Promise<{ ok: boolean; count?: number; ids?: string[]; error?: string }>;
  cashboardUpdateTx?: (tx: CashboardTransaction) => Promise<{ ok: boolean; error?: string }>;
  cashboardDeleteTx?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  cashboardUpdateBudget?: (payload: { id?: string; categoryId?: string; budget: number } | string, budget?: number) => Promise<{ ok: boolean; error?: string }>;
  cashboardSaveAccount?: (account: Partial<CashboardAccount>) => Promise<{ ok: boolean; error?: string }>;
  cashboardDeleteAccount?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  cashboardSaveGoal?: (goal: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  cashboardDeleteGoal?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  cashboardSaveRule?: (rule: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  cashboardDeleteRule?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  cashboardSaveNetWorthSnapshot?: (row: NetWorthHistoryRow) => Promise<{ ok: boolean; error?: string }>;
  cashboardSavePortfolioHistory?: (rows: Array<{ date: string; valor: number; investido: number }>) => Promise<{ ok: boolean; count?: number; error?: string }>;
  onCashboardUpdated?: (cb: () => void) => () => void;
  fetchPrice?: (ticker: string, nome?: string) => Promise<unknown>;
  fetchPriceHistory?: (ticker: string, range?: string, nome?: string) => Promise<Array<{ date: string; close: number }> | { ok?: boolean; history?: Array<{ date: string; close: number }>; error?: string }>;
  refreshPrices?: (opts?: { force?: boolean }) => Promise<{ ok?: boolean; updated: number; total: number; durationMs?: number; failedTickers?: string[]; quotesLastUpdate?: string; locked?: boolean }>;
  getInflationData?: () => Promise<unknown>;
  securityStatus?: () => Promise<{ enabled?: boolean; locked?: boolean; canTouchID?: boolean; encryptionEnabled?: boolean; hasPin?: boolean; touchId?: boolean; encrypted?: boolean }>;
  securityLock?: () => Promise<{ ok: boolean; error?: string }>;
  backupsStatus?: () => Promise<{ ok: boolean; dadosBackups: Array<{ name: string; date: string; sizeBytes: number; encrypted: boolean }>; sqliteBackups: Array<{ name: string; date: string; sizeBytes: number; encrypted: boolean }>; totalBytes: number; error?: string }>;
  backupsRestoreSqlite?: (payload: { fileName: string; pin?: string }) => Promise<{ ok: boolean; restored?: string; encrypted?: boolean; preRestoreCreated?: boolean; error?: string }>;
  onAuthLocked?: (cb: () => void) => () => void;
  securitySetPin?: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  securityDisable?: (pin?: string) => Promise<{ ok: boolean; error?: string }>;
  securityVerifyPin?: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  securityTouchID?: (reason?: string) => Promise<{ ok: boolean; error?: string }>;
  securityEnableEncryption?: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  securityDisableEncryption?: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  exportPDF?: (options?: Record<string, unknown>) => Promise<{ ok: boolean; path?: string; error?: string }>;
  exportEncryptedBackup?: (options?: Record<string, unknown>) => Promise<{ ok: boolean; path?: string; cancelled?: boolean; error?: string }>;
  updateTray?: (payload: Record<string, unknown>) => void;
  onAppClosing?: (cb: () => void) => () => void;
  onNavigateTo?: (cb: (event: unknown, route: string) => void) => () => void;
  onDataUpdated?: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
