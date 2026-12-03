"use client"

import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from "react"
import {
  type Transaction, type Category, type TransactionType,
  type Period, type Budget, type Account, type Goal,
  type Debt, type Challenge, type AmortizationUnitType,
  type AutoRule, type FinanceContextType,
} from "@/lib/types"
import {
  startOfDay, endOfDay, startOfWeek, endOfWeek,
  startOfMonth, endOfMonth, startOfYear, endOfYear
} from "date-fns"
import { filterTransactionsInRange } from "@/lib/period-filter"

export const FinanceContext = createContext<FinanceContextType | undefined>(undefined)
const OFFLINE_USER_ID = "offline-user-local"

async function api(table: string, action: string, data: Record<string, unknown> = {}) {
  const res = await fetch("/api/data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ table, action, data }),
  })
  return res.json()
}

interface DbAccountRow {
  id: string
  name: string
  type: Account["type"]
  balance: string | number
  color: string
  icon?: string
}

interface DbCategoryRow {
  id: string
  name: string
  type: TransactionType
  color: string
  icon?: string
  budget?: number
  is_custom?: number
  is_essential?: number
}

interface DbGoalRow {
  id: string
  name: string
  target_amount: string | number
  current_amount: string | number
  deadline?: string
  color: string
  icon?: string
}

interface DbTransactionRow {
  id: string
  date: string
  description?: string
  amount: string | number
  type: TransactionType
  category: string
  account_id?: string
  goal_id?: string
  is_recurring?: number
  recurring_interval?: string
  rule_id?: string | null
  to_account_id?: string | null
  notes?: string | null
  tags?: string | null
  is_amortized?: number
  amortization_type?: "linear" | null
  total_units?: string | number | null
  unit_type?: AmortizationUnitType | null
  amortization_start?: string | null
}

interface DbDebtRow {
  id: string
  name: string
  amount: string | number
  remaining: string | number
  type: Debt["type"]
  person?: string
  due_date?: string
  interest_rate?: string | number
  notes?: string
  is_owed_to_me?: number
}

interface DbChallengeRow {
  id: string
  name: string
  description?: string
  type: Challenge["type"]
  target_value?: string | number | null
  start_date: string
  end_date: string
  is_active?: number
}

interface DbRuleRow {
  id: string
  name: string
  condition_field?: string
  condition_operator?: string
  condition_value?: string
  action_type?: string
  action_value?: string
  is_active?: number
}

interface MappedFinancePayload {
  accounts: Account[]
  categories: Category[]
  goals: Goal[]
  transactions: Transaction[]
  debts: Debt[]
  challenges: Challenge[]
  rules: AutoRule[]
}

function rowToTransaction(t: DbTransactionRow): Transaction {
  return {
    id: t.id,
    date: t.date,
    description: t.description || "",
    amount: parseFloat(String(t.amount)),
    type: t.type,
    category: t.category,
    accountId: t.account_id,
    goalId: t.goal_id,
    isRecurring: t.is_recurring === 1,
    recurringFrequency: t.recurring_interval,
    ruleId: t.rule_id || null,
    toAccountId: t.to_account_id || null,
    notes: t.notes || null,
    tags: t.tags || null,
    isAmortized: t.is_amortized === 1,
    amortizationType: t.amortization_type || undefined,
    totalUnits: t.total_units ? parseFloat(String(t.total_units)) : undefined,
    unitType: t.unit_type || undefined,
    amortizationStart: t.amortization_start || null,
  }
}

async function fetchFinancePayload(): Promise<MappedFinancePayload> {
  const res = await fetch("/api/data")
  const {
    accounts: accs = [],
    categories: cats = [],
    goals: gs = [],
    transactions: txs = [],
    debts: dbs = [],
    challenges: chs = [],
    rules: rls = [],
  } = await res.json() as {
    accounts?: DbAccountRow[]
    categories?: DbCategoryRow[]
    goals?: DbGoalRow[]
    transactions?: DbTransactionRow[]
    debts?: DbDebtRow[]
    challenges?: DbChallengeRow[]
    rules?: DbRuleRow[]
  }

  return {
    accounts: accs.map((a) => ({
      id: a.id, name: a.name, type: a.type,
      balance: parseFloat(String(a.balance)), color: a.color, icon: a.icon,
    })),
    categories: cats.map((c) => ({
      id: c.id, name: c.name, type: c.type,
      color: c.color, icon: c.icon, budget: c.budget || 0, isCustom: c.is_custom === 1,
      isEssential: c.is_essential === 1,
    })),
    goals: gs.map((g) => ({
      id: g.id, name: g.name,
      targetAmount: parseFloat(String(g.target_amount)),
      currentAmount: parseFloat(String(g.current_amount)),
      deadline: g.deadline, color: g.color, icon: g.icon,
    })),
    transactions: txs.map(rowToTransaction),
    debts: dbs.map((d) => ({
      id: d.id, name: d.name,
      amount: parseFloat(String(d.amount)),
      remaining: parseFloat(String(d.remaining)),
      type: d.type, person: d.person, dueDate: d.due_date,
      interestRate: parseFloat(String(d.interest_rate || 0)),
      notes: d.notes, isOwedToMe: d.is_owed_to_me === 1,
    })),
    challenges: chs.map((c) => ({
      id: c.id, name: c.name, description: c.description, type: c.type,
      targetValue: c.target_value ? parseFloat(String(c.target_value)) : undefined,
      startDate: c.start_date, endDate: c.end_date, isActive: c.is_active === 1,
    })),
    rules: rls.map((r) => ({
      id: r.id,
      name: r.name,
      keyword: r.condition_value || "",
      categoryId: r.action_value || "",
      condition: {
        field: r.condition_field || "description",
        operator: r.condition_operator || "contains",
        value: r.condition_value || "",
      },
      action: {
        type: r.action_type || "category",
        categoryId: r.action_value || "",
      },
      isActive: r.is_active === 1,
      executionCount: 0,
    })),
  }
}

export function FinanceProvider({
  children,
}: {
  children: ReactNode
  userId?: string
}) {
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [categories, setCategories] = useState<Category[]>([])

  const [accounts, setAccounts] = useState<Account[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [debts, setDebts] = useState<Debt[]>([])
  const [challenges, setChallenges] = useState<Challenge[]>([])
  const [period, setPeriod] = useState<Period>("month")
  const [isLoading, setIsLoading] = useState(true)
  const [rules, setRules] = useState<AutoRule[]>([])
  const [isAmortizedMode, setIsAmortizedMode] = useState(false)

  const applyPayload = useCallback((payload: MappedFinancePayload) => {
    setAccounts(payload.accounts)
    setCategories(payload.categories)
    setGoals(payload.goals)
    setTransactions(payload.transactions)
    setDebts(payload.debts)
    setChallenges(payload.challenges)
    setRules(payload.rules)
  }, [])

  const loadData = useCallback(async () => {
    try {
      const payload = await fetchFinancePayload()
      applyPayload(payload)
    } catch (e) {
      console.error("Erro ao carregar dados:", e)
    } finally {
      setIsLoading(false)
    }
  }, [applyPayload])

  useEffect(() => {
    let active = true
    fetchFinancePayload()
      .then((payload) => {
        if (active) applyPayload(payload)
      })
      .catch((e) => {
        console.error("Erro ao carregar dados:", e)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyPayload])

  // ── Motor Lógico Otimizado (Timestamps Numéricos) ────────────────
  // Orçamentos derivados diretamente das categorias (fonte única, sempre persistida)
  const budgets: Budget[] = useMemo(
    () => categories.filter(c => c.budget && c.budget > 0).map(c => ({ categoryId: c.id, limit: c.budget! })),
    [categories]
  )

  const filteredTransactions = useMemo(() => {
    const now = new Date()
    let start: Date, end: Date
    switch (period) {
      case "day":  start = startOfDay(now);  end = endOfDay(now);  break
      case "week": start = startOfWeek(now, { weekStartsOn: 1 }); end = endOfWeek(now, { weekStartsOn: 1 }); break
      case "year": start = startOfYear(now); end = endOfYear(now); break
      default:     start = startOfMonth(now); end = endOfMonth(now)
    }

    return filterTransactionsInRange(transactions, start, end, isAmortizedMode)
  }, [transactions, period, isAmortizedMode])

  // ── CRUD ─────────────────────────────────────────────────────
  const addTransaction = useCallback(async (transaction: Omit<Transaction, "id">) => {
    const { id } = await api("transactions", "insert", {
      account_id: transaction.accountId || null,
      goal_id: transaction.goalId || null,
      amount: transaction.amount,
      type: transaction.type,
      category: transaction.category,
      description: transaction.description,
      date: transaction.date,
      is_recurring: transaction.isRecurring ? 1 : 0,
      recurring_interval: transaction.recurringFrequency || null,
      notes: transaction.notes || null,
      tags: transaction.tags || null,
      to_account_id: transaction.toAccountId || null,
      is_amortized: transaction.isAmortized ? 1 : 0,
      amortization_type: transaction.amortizationType || null,
      total_units: transaction.totalUnits ?? null,
      unit_type: transaction.unitType || null,
      amortization_start: transaction.amortizationStart || null,
    })

    const newT: Transaction = { ...transaction, id }
    setTransactions(prev => [newT, ...prev])

    if (transaction.accountId) {
      const acc = accounts.find(a => a.id === transaction.accountId)
      if (acc) {
        let newBal = acc.balance
        if (transaction.type === "income") newBal += transaction.amount
        else if (["expense", "savings", "investment", "transfer"].includes(transaction.type)) newBal -= transaction.amount
        setAccounts(prev => prev.map(a => a.id === acc.id ? { ...a, balance: newBal } : a))
      }
    }
    if (transaction.toAccountId) {
      const toAcc = accounts.find(a => a.id === transaction.toAccountId)
      if (toAcc) {
        const newBal = toAcc.balance + transaction.amount
        setAccounts(prev => prev.map(a => a.id === toAcc.id ? { ...a, balance: newBal } : a))
      }
    }
  }, [accounts])

  const deleteTransaction = useCallback(async (id: string) => {
    const t = transactions.find(tx => tx.id === id)
    const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100

    await api("transactions", "delete", { id })
    setTransactions(prev => prev.filter(tx => tx.id !== id))

    if (t?.accountId) {
      setAccounts(prev => prev.map(a => {
        if (a.id !== t.accountId) return a
        let newBal = a.balance
        if (t.type === "income") newBal -= t.amount
        else if (["expense", "savings", "investment", "transfer"].includes(t.type)) newBal += t.amount
        return { ...a, balance: round2(newBal) }
      }))
    }
    if (t?.toAccountId) {
      setAccounts(prev => prev.map(a => a.id === t.toAccountId ? { ...a, balance: round2(a.balance - t.amount) } : a))
    }
  }, [transactions])

  const updateTransaction = useCallback(async (id: string, updates: Partial<Omit<Transaction, "id">>) => {
    const tx = transactions.find(t => t.id === id)
    if (!tx) return
    const updated = { ...tx, ...updates }

    const accountTouched =
      updates.amount !== undefined || updates.type !== undefined || updates.accountId !== undefined
    const toAccountTouched =
      updates.amount !== undefined || updates.type !== undefined || updates.toAccountId !== undefined

    // Reverter e reaplicar saldo na conta de origem (cobre mudança de conta, valor ou tipo)
    if (accountTouched) {
      if (tx.accountId) {
        const oldAcc = accounts.find(a => a.id === tx.accountId)
        if (oldAcc) {
          let revertedBal = oldAcc.balance
          if (tx.type === "income") revertedBal -= tx.amount
          else if (["expense", "savings", "investment", "transfer"].includes(tx.type)) revertedBal += tx.amount
          await api("accounts", "update", { id: oldAcc.id, name: oldAcc.name, type: oldAcc.type, balance: revertedBal, color: oldAcc.color, icon: oldAcc.icon })
          setAccounts(prev => prev.map(a => a.id === oldAcc.id ? { ...a, balance: revertedBal } : a))
        }
      }
      if (updated.accountId) {
        // usar saldo já revertido se for a mesma conta
        const baseAcc = accounts.find(a => a.id === updated.accountId)
        if (baseAcc) {
          const alreadyReverted = updated.accountId === tx.accountId
          let newBal = baseAcc.balance
          if (alreadyReverted) {
            if (tx.type === "income") newBal -= tx.amount
            else if (["expense", "savings", "investment", "transfer"].includes(tx.type)) newBal += tx.amount
          }
          if (updated.type === "income") newBal += updated.amount
          else if (["expense", "savings", "investment", "transfer"].includes(updated.type)) newBal -= updated.amount
          await api("accounts", "update", { id: baseAcc.id, name: baseAcc.name, type: baseAcc.type, balance: newBal, color: baseAcc.color, icon: baseAcc.icon })
          setAccounts(prev => prev.map(a => a.id === baseAcc.id ? { ...a, balance: newBal } : a))
        }
      }
    }

    // Reverter e reaplicar saldo na conta de destino (transferências)
    if (toAccountTouched) {
      if (tx.toAccountId) {
        const oldToAcc = accounts.find(a => a.id === tx.toAccountId)
        if (oldToAcc) {
          const revertedBal = oldToAcc.balance - tx.amount
          await api("accounts", "update", { id: oldToAcc.id, name: oldToAcc.name, type: oldToAcc.type, balance: revertedBal, color: oldToAcc.color, icon: oldToAcc.icon })
          setAccounts(prev => prev.map(a => a.id === oldToAcc.id ? { ...a, balance: revertedBal } : a))
        }
      }
      if (updated.toAccountId) {
        const baseToAcc = accounts.find(a => a.id === updated.toAccountId)
        if (baseToAcc) {
          const alreadyReverted = updated.toAccountId === tx.toAccountId
          const newBal = (alreadyReverted ? baseToAcc.balance - tx.amount : baseToAcc.balance) + updated.amount
          await api("accounts", "update", { id: baseToAcc.id, name: baseToAcc.name, type: baseToAcc.type, balance: newBal, color: baseToAcc.color, icon: baseToAcc.icon })
          setAccounts(prev => prev.map(a => a.id === baseToAcc.id ? { ...a, balance: newBal } : a))
        }
      }
    }

    await api("transactions", "update", {
      id,
      account_id: updated.accountId || null,
      amount: updated.amount,
      type: updated.type,
      category: updated.category,
      description: updated.description || null,
      date: updated.date,
      is_recurring: updated.isRecurring ? 1 : 0,
      recurring_interval: updated.recurringFrequency || null,
      goal_id: updated.goalId || null,
      rule_id: updated.ruleId || null,
      to_account_id: updated.toAccountId || null,
      notes: updated.notes || null,
      tags: updated.tags || null,
      is_amortized: updated.isAmortized ? 1 : 0,
      amortization_type: updated.amortizationType || null,
      total_units: updated.totalUnits ?? null,
      unit_type: updated.unitType || null,
      amortization_start: updated.amortizationStart || null,
    })

    setTransactions(prev => prev.map(t => t.id === id ? updated : t))
  }, [transactions, accounts])

  const reverseTransaction = useCallback(async (id: string) => {
    const t = transactions.find(tx => tx.id === id)
    if (!t) return
    if (t.accountId) {
      const acc = accounts.find(a => a.id === t.accountId)
      if (acc) {
        let newBal = acc.balance
        if (t.type === "income") newBal -= t.amount
        else if (["expense", "savings", "investment", "transfer"].includes(t.type)) newBal += t.amount
        await api("accounts", "update", { id: acc.id, name: acc.name, type: acc.type, balance: newBal, color: acc.color, icon: acc.icon })
        setAccounts(prev => prev.map(a => a.id === acc.id ? { ...a, balance: newBal } : a))
      }
    }
    if (t.toAccountId) {
      const toAcc = accounts.find(a => a.id === t.toAccountId)
      if (toAcc) {
        const newBal = toAcc.balance - t.amount
        await api("accounts", "update", { id: toAcc.id, name: toAcc.name, type: toAcc.type, balance: newBal, color: toAcc.color, icon: toAcc.icon })
        setAccounts(prev => prev.map(a => a.id === toAcc.id ? { ...a, balance: newBal } : a))
      }
    }
    await api("transactions", "delete", { id })
    setTransactions(prev => prev.filter(tx => tx.id !== id))
  }, [transactions, accounts])

  // Reverte várias transações de uma vez. Os ajustes de saldo são agregados por conta a partir
  // de UM snapshot de accounts/transactions, evitando o bug de closure obsoleta que ocorre ao
  // chamar reverseTransaction em loop sobre transações da mesma conta.
  const reverseTransactions = useCallback(async (ids: string[]) => {
    const idSet = new Set(ids)
    const targets = transactions.filter(tx => idSet.has(tx.id))
    if (targets.length === 0) return

    const deltas = new Map<string, number>()
    const addDelta = (accountId: string, delta: number) => {
      deltas.set(accountId, (deltas.get(accountId) ?? 0) + delta)
    }
    for (const t of targets) {
      if (t.accountId) {
        if (t.type === "income") addDelta(t.accountId, -t.amount)
        else if (["expense", "savings", "investment", "transfer"].includes(t.type)) addDelta(t.accountId, t.amount)
      }
      if (t.toAccountId) addDelta(t.toAccountId, -t.amount)
    }

    for (const [accountId, delta] of Array.from(deltas.entries())) {
      const acc = accounts.find(a => a.id === accountId)
      if (!acc) continue
      await api("accounts", "update", { id: acc.id, name: acc.name, type: acc.type, balance: acc.balance + delta, color: acc.color, icon: acc.icon })
    }
    for (const t of targets) {
      await api("transactions", "delete", { id: t.id })
    }

    setAccounts(prev => prev.map(a => deltas.has(a.id) ? { ...a, balance: a.balance + (deltas.get(a.id) as number) } : a))
    setTransactions(prev => prev.filter(tx => !idSet.has(tx.id)))
  }, [transactions, accounts])

  const addAccount = useCallback(async (account: Omit<Account, "id">) => {
    const { id } = await api("accounts", "insert", { name: account.name, type: account.type, balance: account.balance, color: account.color, icon: account.icon })
    setAccounts(prev => [...prev, { ...account, id }])
  }, [])
  const updateAccount = useCallback(async (id: string, updates: Partial<Account>) => {
    const acc = accounts.find(a => a.id === id)
    if (!acc) return
    const updated = { ...acc, ...updates }
    await api("accounts", "update", { id, name: updated.name, type: updated.type, balance: updated.balance, color: updated.color, icon: updated.icon })
    setAccounts(prev => prev.map(a => a.id === id ? updated : a))
  }, [accounts])
  const deleteAccount = useCallback(async (id: string) => {
    await api("accounts", "delete", { id })
    setAccounts(prev => prev.filter(a => a.id !== id))
  }, [])

  const addGoal = useCallback(async (goal: Omit<Goal, "id">) => {
    const { id } = await api("goals", "insert", { name: goal.name, target_amount: goal.targetAmount, current_amount: goal.currentAmount, deadline: goal.deadline || null, color: goal.color, icon: goal.icon })
    setGoals(prev => [...prev, { ...goal, id }])
  }, [])
  const updateGoal = useCallback(async (id: string, updates: Partial<Goal>) => {
    const g = goals.find(x => x.id === id)
    if (!g) return
    const updated = { ...g, ...updates }
    await api("goals", "update", { id, name: updated.name, target_amount: updated.targetAmount, current_amount: updated.currentAmount, deadline: updated.deadline || null, color: updated.color, icon: updated.icon })
    setGoals(prev => prev.map(x => x.id === id ? updated : x))
  }, [goals])
  const deleteGoal = useCallback(async (id: string) => {
    await api("goals", "delete", { id })
    setGoals(prev => prev.filter(g => g.id !== id))
  }, [])

  const addCategory = useCallback(async (category: Omit<Category, "id">) => {
    const { id } = await api("categories", "insert", { name: category.name, type: category.type, color: category.color, icon: category.icon, budget: category.budget || 0, is_custom: 1 })
    setCategories(prev => [...prev, { ...category, id, isCustom: true }])
  }, [])
  const updateCategory = useCallback(async (id: string, updates: Partial<Omit<Category, "id">>) => {
    const c = categories.find(x => x.id === id)
    if (!c) return
    const updated = { ...c, ...updates }
    await api("categories", "update", { id, name: updated.name, type: updated.type, color: updated.color, icon: updated.icon, budget: updated.budget || 0, is_essential: updated.isEssential ? 1 : 0 })
    setCategories(prev => prev.map(x => x.id === id ? updated : x))
  }, [categories])
  const deleteCategory = useCallback(async (id: string) => {
    await api("categories", "delete", { id })
    setCategories(prev => prev.filter(c => c.id !== id))
  }, [])

  const updateBudget = useCallback(async (categoryId: string, limit: number) => {
    await updateCategory(categoryId, { budget: limit })
  }, [updateCategory])

  const addDebt = useCallback(async (debt: Omit<Debt, "id">) => {
    const { id } = await api("debts", "insert", { name: debt.name, amount: debt.amount, remaining: debt.remaining || debt.amount, type: debt.type || "personal", person: debt.person || null, due_date: debt.dueDate || null, interest_rate: debt.interestRate || 0, notes: debt.notes || null, is_owed_to_me: debt.isOwedToMe ? 1 : 0 })
    setDebts(prev => [{ ...debt, id }, ...prev])
  }, [])
  const updateDebt = useCallback(async (id: string, updates: Partial<Debt>) => {
    const d = debts.find(x => x.id === id)
    if (!d) return
    const updated = { ...d, ...updates }
    await api("debts", "update", { id, name: updated.name, amount: updated.amount, remaining: updated.remaining, type: updated.type, person: updated.person || null, due_date: updated.dueDate || null, interest_rate: updated.interestRate || 0, notes: updated.notes || null, is_owed_to_me: updated.isOwedToMe ? 1 : 0 })
    setDebts(prev => prev.map(x => x.id === id ? updated : x))
  }, [debts])
  const deleteDebt = useCallback(async (id: string) => {
    await api("debts", "delete", { id })
    setDebts(prev => prev.filter(d => d.id !== id))
  }, [])

  const addChallenge = useCallback(async (challenge: Omit<Challenge, "id">) => {
    const { id } = await api("challenges", "insert", { name: challenge.name, description: challenge.description || null, type: challenge.type, target_value: challenge.targetValue || null, start_date: challenge.startDate, end_date: challenge.endDate, is_active: 1 })
    setChallenges(prev => [{ ...challenge, id, isActive: true }, ...prev])
  }, [])
  const updateChallenge = useCallback(async (id: string, updates: Partial<Challenge>) => {
    const c = challenges.find(x => x.id === id)
    if (!c) return
    const updated = { ...c, ...updates }
    await api("challenges", "update", { id, name: updated.name, description: updated.description || null, type: updated.type, target_value: updated.targetValue || null, start_date: updated.startDate, end_date: updated.endDate, is_active: updated.isActive ? 1 : 0 })
    setChallenges(prev => prev.map(x => x.id === id ? updated : x))
  }, [challenges])
  const deleteChallenge = useCallback(async (id: string) => {
    await api("challenges", "delete", { id })
    setChallenges(prev => prev.filter(c => c.id !== id))
  }, [])

  const getSummary = useCallback(() => {
    const totalIncome = filteredTransactions.filter(t => t.type === "income").reduce((a, t) => a + t.amount, 0)
    const totalExpense = filteredTransactions.filter(t => t.type === "expense").reduce((a, t) => a + t.amount, 0)
    const totalInvestment = filteredTransactions.filter(t => t.type === "investment").reduce((a, t) => a + t.amount, 0)
    const totalSavings = filteredTransactions.filter(t => t.type === "savings").reduce((a, t) => a + t.amount, 0)
    const totalNetWorth = accounts.reduce((a, acc) => a + acc.balance, 0)
    const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0
    // Saldo do mês = Receitas − Despesas apenas. Poupança e Investimento não contam
    // como "saída", porque continuam a ser património do utilizador (só reservado/alocado),
    // não dinheiro gasto — por decisão explícita do utilizador.
    return { totalIncome, totalExpense, totalInvestment, totalSavings, balance: totalIncome - totalExpense, totalNetWorth, savingsRate }
  }, [filteredTransactions, accounts])

  const getBudgetStatus = useCallback((categoryId: string) => {
    const budget = budgets.find(b => b.categoryId === categoryId)
    const now = new Date()
    const monthStart = startOfMonth(now)
    const monthEnd = endOfMonth(now)
    const spent = transactions
      .filter(t => t.category === categoryId && t.type === "expense")
      .filter(t => {
        const d = new Date(t.date)
        return d >= monthStart && d <= monthEnd
      })
      .reduce((a, t) => a + t.amount, 0)
    return { spent, limit: budget?.limit || 0, percentage: budget?.limit ? (spent / budget.limit) * 100 : 0 }
  }, [budgets, transactions])

  const addRule = useCallback((rule: Omit<AutoRule, "id" | "executionCount">) => {
    const id = crypto.randomUUID()
    const newRule = { ...rule, id, executionCount: 0 }
    setRules(prev => [...prev, newRule])
    api("rules", "insert", newRule).catch(console.error)
  }, [])
  const updateRule = useCallback((id: string, updates: Partial<AutoRule>) => {
    setRules(prev => prev.map(r => r.id === id ? { ...r, ...updates } : r))
    api("rules", "update", { id, ...updates }).catch(console.error)
  }, [])
  const deleteRule = useCallback((id: string) => {
    setRules(prev => prev.filter(r => r.id !== id))
    api("rules", "delete", { id }).catch(console.error)
  }, [])

  const contextValue = useMemo(() => ({
    transactions, filteredTransactions, categories, budgets, accounts,
    goals, debts, challenges, period, setPeriod,
    addTransaction, deleteTransaction, reverseTransaction, reverseTransactions, updateTransaction,
    updateBudget, addAccount, updateAccount, deleteAccount,
    addGoal, updateGoal, deleteGoal,
    getSummary, getBudgetStatus, isLoading,
    addCategory, deleteCategory, updateCategory,
    userId: OFFLINE_USER_ID, refreshData: loadData,
    rules, addRule, updateRule, deleteRule,
    addDebt, updateDebt, deleteDebt,
    addChallenge, updateChallenge, deleteChallenge,
    isAmortizedMode, setIsAmortizedMode,
  }), [
    transactions, filteredTransactions, categories, budgets, accounts,
    goals, debts, challenges, period, setPeriod,
    addTransaction, deleteTransaction, reverseTransaction, reverseTransactions, updateTransaction,
    updateBudget, addAccount, updateAccount, deleteAccount,
    addGoal, updateGoal, deleteGoal,
    getSummary, getBudgetStatus, isLoading,
    addCategory, deleteCategory, updateCategory,
    loadData,
    rules, addRule, updateRule, deleteRule,
    addDebt, updateDebt, deleteDebt,
    addChallenge, updateChallenge, deleteChallenge,
    isAmortizedMode, setIsAmortizedMode,
  ])

  return (
    <FinanceContext.Provider value={contextValue}>
      {children}
    </FinanceContext.Provider>
  )
}

export function useFinance() {
  const context = useContext(FinanceContext)
  if (!context) throw new Error("useFinance must be used within a FinanceProvider")
  return context
}
