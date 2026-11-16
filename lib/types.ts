export type TransactionType = "income" | "expense" | "investment" | "savings" | "transfer"

export type AmortizationUnitType = "months" | "weeks" | "fortnights" | "days" | "years"

export interface Transaction {
  id: string
  date: string
  description: string
  amount: number
  type: TransactionType
  category: string
  accountId?: string
  goalId?: string
  isRecurring?: boolean
  recurringFrequency?: string
  ruleId?: string | null
  toAccountId?: string | null
  notes?: string | null
  tags?: string | null
  // ── Amortização Híbrida ──────────────────────────────────────
  /** Se true, esta transação é distribuída virtualmente no tempo */
  isAmortized?: boolean
  /** "linear" (único suportado agora; extensível) */
  amortizationType?: "linear"
  /** Número de unidades do contrato/promoção (ex: 19 quinzenas) */
  totalUnits?: number
  /** Tipo de unidade (meses, semanas, quinzenas, dias, anos) */
  unitType?: AmortizationUnitType
  /**
   * Data de início do ciclo de amortização.
   * Pode diferir de `date` (ex: paguei hoje mas a cobertura começa noutro dia).
   */
  amortizationStart?: string | null
}

export interface Account {
  id: string
  name: string
  type: "checking" | "savings" | "investment" | "cash"
  balance: number
  color: string
  icon?: string
}

export interface Goal {
  id: string
  name: string
  targetAmount: number
  currentAmount: number
  deadline?: string
  color: string
  icon?: string
}

export interface Debt {
  id: string
  name: string
  amount: number
  remaining: number
  type: "personal" | "bank" | "credit_card" | "mortgage" | "car"
  person?: string
  dueDate?: string
  interestRate: number
  notes?: string
  isOwedToMe: boolean
}

export interface Challenge {
  id: string
  name: string
  description?: string
  type: "no_spend" | "save_amount" | "reduce_category" | "custom"
  targetValue?: number
  startDate: string
  endDate: string
  isActive: boolean
}

export interface Category {
  id: string
  name: string
  type: TransactionType
  color: string
  icon?: string
  budget?: number
  isCustom?: boolean
  /** true = despesa essencial (habitação, saúde...); false/undefined = discricionário */
  isEssential?: boolean
}

export type Period = "day" | "week" | "month" | "year"

export interface Budget {
  categoryId: string
  limit: number
}

export interface AutoRule {
  id: string
  name: string
  keyword?: string
  categoryId?: string
  condition?: { field: string; operator: string; value: string | number | boolean }
  action?: { type: string; categoryId?: string; accountId?: string }
  isActive: boolean
  executionCount: number
}

export interface FinanceContextType {
  transactions: Transaction[]
  filteredTransactions: Transaction[]
  categories: Category[]
  budgets: Budget[]
  accounts: Account[]
  goals: Goal[]
  debts: Debt[]
  challenges: Challenge[]
  period: Period
  setPeriod: (period: Period) => void
  addTransaction: (transaction: Omit<Transaction, "id">) => Promise<void>
  deleteTransaction: (id: string) => Promise<void>
  updateTransaction: (id: string, updates: Partial<Omit<Transaction, "id">>) => Promise<void>
  reverseTransaction: (id: string) => Promise<void>
  reverseTransactions: (ids: string[]) => Promise<void>
  updateBudget: (categoryId: string, limit: number) => void
  addAccount: (account: Omit<Account, "id">) => Promise<void>
  updateAccount: (id: string, updates: Partial<Account>) => Promise<void>
  deleteAccount: (id: string) => Promise<void>
  addGoal: (goal: Omit<Goal, "id">) => Promise<void>
  updateGoal: (id: string, updates: Partial<Goal>) => Promise<void>
  deleteGoal: (id: string) => Promise<void>
  addDebt: (debt: Omit<Debt, "id">) => Promise<void>
  updateDebt: (id: string, updates: Partial<Debt>) => Promise<void>
  deleteDebt: (id: string) => Promise<void>
  addChallenge: (challenge: Omit<Challenge, "id">) => Promise<void>
  updateChallenge: (id: string, updates: Partial<Challenge>) => Promise<void>
  deleteChallenge: (id: string) => Promise<void>
  getSummary: () => {
    totalIncome: number
    totalExpense: number
    totalInvestment: number
    totalSavings: number
    balance: number
    totalNetWorth: number
    savingsRate: number
  }
  getBudgetStatus: (categoryId: string) => { spent: number; limit: number; percentage: number }
  isLoading: boolean
  addCategory: (category: Omit<Category, "id">) => Promise<void>
  updateCategory: (id: string, updates: Partial<Omit<Category, "id">>) => Promise<void>
  deleteCategory: (id: string) => Promise<void>
  userId: string
  refreshData: () => Promise<void>
  rules: AutoRule[]
  addRule: (rule: Omit<AutoRule, "id" | "executionCount">) => void
  updateRule: (id: string, updates: Partial<AutoRule>) => void
  deleteRule: (id: string) => void
  // ── Amortização ──────────────────────────────────────────────
  /** Toggle global: modo amortizado activo */
  isAmortizedMode: boolean
  setIsAmortizedMode: (v: boolean) => void
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "salary", name: "Salário", type: "income", color: "#10B981", icon: "banknote" },
  { id: "freelance", name: "Freelance", type: "income", color: "#059669", icon: "laptop" },
  { id: "passive", name: "Rendimentos Passivos", type: "income", color: "#047857", icon: "trending-up" },
  { id: "bonus", name: "Bónus", type: "income", color: "#34D399", icon: "gift" },
  { id: "other-income", name: "Outros Rendimentos", type: "income", color: "#6EE7B7", icon: "plus-circle" },
  { id: "housing", name: "Habitação", type: "expense", color: "#EF4444", icon: "home", isEssential: true },
  { id: "food", name: "Alimentação", type: "expense", color: "#F97316", icon: "utensils", isEssential: true },
  { id: "transport", name: "Transportes", type: "expense", color: "#F59E0B", icon: "car", isEssential: true },
  { id: "health", name: "Saúde", type: "expense", color: "#EC4899", icon: "heart", isEssential: true },
  { id: "leisure", name: "Lazer", type: "expense", color: "#8B5CF6", icon: "gamepad", isEssential: false },
  { id: "education", name: "Educação", type: "expense", color: "#3B82F6", icon: "book", isEssential: false },
  { id: "shopping", name: "Compras", type: "expense", color: "#06B6D4", icon: "shopping-bag", isEssential: false },
  { id: "subscriptions", name: "Subscrições", type: "expense", color: "#6366F1", icon: "credit-card", isEssential: false },
  { id: "utilities", name: "Utilidades", type: "expense", color: "#84CC16", icon: "zap", isEssential: true },
  { id: "other-expense", name: "Outros", type: "expense", color: "#94A3B8", icon: "tag", isEssential: false },
]
