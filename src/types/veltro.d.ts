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
}

export interface CashboardSummary {
  dbPath?: string;
  accounts: CashboardAccount[];
  categories: Array<{ id: string; name: string; monthly_budget?: number }>;
  goals: Array<Record<string, unknown>>;
  transactions: CashboardTransaction[];
  rules: Array<Record<string, unknown>>;
  byPlanM: Record<string, Record<string, number>>;
  byYearMonth: Record<string, Record<string, number>>;
  netWorthHistory?: NetWorthHistoryRow[];
}

export interface ElectronAPI {
  loadData?: () => Promise<Record<string, unknown>>;
  saveData?: (data: Record<string, unknown>) => Promise<{ ok: boolean }>;
  cashboardLoad?: () => Promise<CashboardSummary>;
  cashboardSaveNetWorthSnapshot?: (row: NetWorthHistoryRow) => Promise<{ ok: boolean; error?: string }>;
  onCashboardUpdated?: (cb: () => void) => () => void;
  fetchPriceHistory?: (ticker: string, range?: string) => Promise<Array<{ date: string; close: number }>>;
  getInflationData?: () => Promise<unknown>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
