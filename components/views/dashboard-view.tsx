"use client"

import { useMemo, useState } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { AreaChart, Area, XAxis, YAxis, Tooltip } from "recharts"
import { SafeResponsiveContainer } from "@/components/ui/safe-chart"
import type { Period } from "@/lib/types"
import { format, parseISO, subMonths, subDays, subWeeks, subYears, startOfMonth, endOfMonth, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfYear, endOfYear, isWithinInterval } from "date-fns"
import { pt } from "date-fns/locale"
import { TrendingUp, TrendingDown, ArrowUpRight, Target, Wallet, PiggyBank, BarChart2, Plus, CreditCard, Hammer, History } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TransactionForm } from "@/features/transactions/components/transaction-form"
import { getCategoryIcon } from "@/lib/category-icons"
import { cn } from "@/lib/utils"
import { useRouter } from "next/navigation"
import { motion, type Variants } from "framer-motion"
import { ChartTooltip } from "@/components/ui/chart-tooltip"
import { filterTransactionsInRange } from "@/lib/period-filter"
import { computeBurnRates } from "@/lib/analytics"
import { computeEmergencyFund, toMonthKey } from "@/lib/amortization"
import { emergencyCoveredBalance } from "@/lib/emergency-fund"
import { getDaysInMonth } from "date-fns"

const containerAnim: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } }
}
const itemAnim: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
}

export function DashboardView() {
  const { transactions, accounts, categories, goals, budgets, getSummary, getBudgetStatus, period, setPeriod, isAmortizedMode } = useFinance()
  const { formatCurrency } = useCurrency()
  const router = useRouter()
  const summary = getSummary()
  const netWorth = accounts.reduce((s, a) => s + a.balance, 0)

  const { runwayMonths, burnAlerts } = useMemo(() => {
    const now = new Date()
    const monthlyMap = new Map<string, { income: number; expense: number; savings: number; investment: number }>()
    transactions.forEach(t => {
      try {
        const key = toMonthKey(parseISO(t.date))
        const cur = monthlyMap.get(key) || { income: 0, expense: 0, savings: 0, investment: 0 }
        if (t.type === "income") cur.income += t.amount
        else if (t.type === "expense") cur.expense += t.amount
        else if (t.type === "savings") cur.savings += t.amount
        else if (t.type === "investment") cur.investment += t.amount
        monthlyMap.set(key, cur)
      } catch {}
    })
    const { monthlyCost } = computeEmergencyFund(monthlyMap, 6, 6)
    const covered = emergencyCoveredBalance(accounts)
    const runway = monthlyCost > 0 ? covered / monthlyCost : 0

    const monthStart = startOfMonth(now)
    const monthEnd = endOfMonth(now)
    const currentDay = now.getDate()
    const burns = computeBurnRates(transactions, categories, monthStart, monthEnd, currentDay, getDaysInMonth(now))
      .filter(b => b.willExceed && (b.spent >= b.budget || (b.exceedDay !== null && b.exceedDay >= currentDay)))
      .slice(0, 2)

    return { runwayMonths: runway, burnAlerts: burns }
  }, [transactions, accounts, categories])

  const prevPeriod = useMemo(() => {
    const now = new Date()
    let start: Date, end: Date
    switch (period) {
      case "day":   start = startOfDay(subDays(now, 1));   end = endOfDay(subDays(now, 1));   break
      case "week":  start = startOfWeek(subWeeks(now, 1), { weekStartsOn: 1 }); end = endOfWeek(subWeeks(now, 1), { weekStartsOn: 1 }); break
      case "year":  start = startOfYear(subYears(now, 1)); end = endOfYear(subYears(now, 1));  break
      default:      start = startOfMonth(subMonths(now, 1)); end = endOfMonth(subMonths(now, 1))
    }
    const txs = filterTransactionsInRange(transactions, start, end, isAmortizedMode)
    return {
      income: txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
      expense: txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
    }
  }, [transactions, period, isAmortizedMode])

  const incomeDiff = prevPeriod.income > 0 ? ((summary.totalIncome - prevPeriod.income) / prevPeriod.income) * 100 : null
  const expenseDiff = prevPeriod.expense > 0 ? ((summary.totalExpense - prevPeriod.expense) / prevPeriod.expense) * 100 : null

  const chartData = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => {
      const d = subMonths(new Date(), 5 - i)
      const start = startOfMonth(d)
      const end = endOfMonth(d)
      const txs = transactions.filter(t => { try { return isWithinInterval(parseISO(t.date), { start, end }) } catch { return false } })
      return {
        month: format(d, "MMM", { locale: pt }),
        receitas: txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
        despesas: txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
      }
    })
  }, [transactions])

  const recentTxs = useMemo(() => [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 6), [transactions])
  const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || "Outros"
  const getCategoryColor = (id: string) => categories.find(c => c.id === id)?.color || "#888"
  const getCategoryIconId = (id: string) => categories.find(c => c.id === id)?.icon || "tag"

  // Gasto do MÊS CORRENTE via getBudgetStatus (fonte única) — não recalcular à mão sobre todo o histórico.
  const topBudgets = useMemo(() => budgets.filter(b => b.limit > 0).map(b => {
    const { spent } = getBudgetStatus(b.categoryId)
    const name = categories.find(c => c.id === b.categoryId)?.name || "Outros"
    return { name, spent, limit: b.limit, pct: (spent / b.limit) * 100 }
  }).sort((a, b) => b.pct - a.pct).slice(0, 3), [budgets, getBudgetStatus, categories])

  const PERIODS: { label: string; value: Period }[] = [
    { label: "Hoje", value: "day" },
    { label: "Semana", value: "week" },
    { label: "Mês", value: "month" },
    { label: "Ano", value: "year" },
  ]

  const [showTxDialog, setShowTxDialog] = useState(false)
  const [manifestTab, setManifestTab] = useState<"contas" | "metas" | "recentes">("contas")

  const MANIFEST_TABS = [
    { id: "contas" as const, label: "Contas", icon: Wallet, count: accounts.length },
    { id: "metas" as const, label: "Metas", icon: Target, count: goals.length },
    { id: "recentes" as const, label: "Recentes", icon: History, count: recentTxs.length },
  ]

  return (
    <motion.div variants={containerAnim} initial="hidden" animate="show" className="space-y-6 h-full flex flex-col">

      {/* Top bar */}
      <motion.div variants={itemAnim} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Visão Geral</h1>
          <p className="text-sm text-muted-foreground capitalize">{format(new Date(), "EEEE, d 'de' MMMM yyyy", { locale: pt })}</p>
        </div>
        <div className="flex items-center gap-2 max-w-full overflow-x-auto pb-1 sm:pb-0">
          <div className="flex items-center gap-1 bg-secondary/50 rounded-xl p-1 border border-border/20 backdrop-blur-md">
            {PERIODS.map(p => (
              <button key={p.value} onClick={() => setPeriod(p.value)}
                className={cn("px-4 py-1.5 text-xs font-bold rounded-lg transition-all duration-300",
                  period === p.value ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}>
                {p.label}
              </button>
            ))}
          </div>
          <button onClick={() => setShowTxDialog(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5"
            style={{ background: "var(--primary)", color: "var(--primary-foreground)" }}>
            <Plus className="h-4 w-4" /> Nova
          </button>
        </div>
      </motion.div>

      {/* ── Bento Grid Principal (grid-cols-12) ── */}
      <div className="grid grid-cols-12 gap-5">
        {/* Hero Card de Destaque: Património + Barra Proporcional Receita vs Despesa */}
        <motion.div
          variants={itemAnim}
          className="col-span-12 lg:col-span-5 rounded-2xl overflow-hidden relative text-white border border-white/15 shadow-xl shadow-emerald-950/20 p-6 lg:p-7 flex flex-col justify-between"
          style={{ background: "radial-gradient(120% 120% at 0% 0%, var(--primary) 0%, #0d9488 52%, #09111e 100%)" }}
        >
          <div className="absolute inset-0 opacity-[0.06] pointer-events-none" style={{backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")"}} />
          <div className="relative">
            <div className="flex items-center justify-between mb-3">
              <span className="text-white/75 text-[11px] font-semibold uppercase tracking-[0.2em] flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5" /> Património Líquido
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md tabular-nums">
                {summary.balance >= 0 ? <TrendingUp className="h-3 w-3 text-emerald-200" /> : <TrendingDown className="h-3 w-3 text-rose-200" />}
                <SensitiveValue>{summary.balance >= 0 ? "+" : ""}{formatCurrency(summary.balance)}</SensitiveValue>
              </span>
            </div>
            <div className="text-4xl lg:text-[2.75rem] font-black tracking-tight leading-none tabular-nums">
              <SensitiveValue>{formatCurrency(netWorth)}</SensitiveValue>
            </div>
            <p className="text-xs text-white/65 mt-2 font-medium">Saldo líquido do período selecionado</p>
          </div>

          {/* Barra proporcional Receita vs Despesa */}
          {(() => {
            const totalFlow = summary.totalIncome + summary.totalExpense
            const incomePct = totalFlow > 0 ? Math.round((summary.totalIncome / totalFlow) * 100) : 50
            const expensePct = 100 - incomePct
            return (
              <div className="relative mt-6 pt-5 border-t border-white/15 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-white/80">
                  <span>Fluxo de Caixa</span>
                  <span className="tabular-nums text-white/70">{incomePct}% vs {expensePct}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-black/25 overflow-hidden flex p-0.5 gap-0.5">
                  <div className="h-full rounded-full bg-emerald-300 transition-all duration-500" style={{ width: `${incomePct}%` }} />
                  <div className="h-full rounded-full bg-rose-300 transition-all duration-500" style={{ width: `${expensePct}%` }} />
                </div>
                <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                  <span className="flex items-center gap-1.5 text-emerald-200">
                    <span className="h-2 w-2 rounded-full bg-emerald-300" />
                    Receitas: <SensitiveValue>{formatCurrency(summary.totalIncome)}</SensitiveValue>
                  </span>
                  <span className="flex items-center gap-1.5 text-rose-200">
                    <span className="h-2 w-2 rounded-full bg-rose-300" />
                    Despesas: <SensitiveValue>{formatCurrency(summary.totalExpense)}</SensitiveValue>
                  </span>
                </div>
              </div>
            )
          })()}
        </motion.div>

        {/* Cards de Métricas Bento (2x2) */}
        <div className="col-span-12 lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { label: "Receitas", value: summary.totalIncome, diff: incomeDiff, good: (incomeDiff ?? 0) >= 0, icon: TrendingUp, accent: "text-emerald-500", bg: "bg-emerald-500/10" },
            { label: "Despesas", value: summary.totalExpense, diff: expenseDiff, good: (expenseDiff ?? 0) <= 0, icon: TrendingDown, accent: "text-rose-500", bg: "bg-rose-500/10" },
            { label: "Poupança", value: summary.totalSavings, diff: null, good: true, icon: PiggyBank, accent: "text-cyan-500", bg: "bg-cyan-500/10" },
            { label: "Investido", value: summary.totalInvestment, diff: null, good: true, icon: BarChart2, accent: "text-violet-500", bg: "bg-violet-500/10" },
          ].map((k, i) => (
            <motion.div
              key={i}
              variants={itemAnim}
              className="glass-panel rounded-2xl border border-border/50 p-5 flex flex-col justify-between hover:border-border transition-all shadow-xs"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center", k.bg)}>
                    <k.icon className={cn("h-4 w-4", k.accent)} />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{k.label}</span>
                </div>
                {k.diff !== null && (
                  <span className={cn(
                    "text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums",
                    k.good ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  )}>
                    {k.diff >= 0 ? "+" : ""}{k.diff.toFixed(0)}%
                  </span>
                )}
              </div>
              <div className="text-2xl lg:text-3xl font-black tracking-tight tabular-nums">
                <SensitiveValue>{formatCurrency(k.value)}</SensitiveValue>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* ── Secção de gráficos e painel lateral (grid-cols-12) ── */}
      <div className="grid grid-cols-12 gap-5 flex-1">

        <motion.div variants={itemAnim} className="col-span-12 lg:col-span-8 glass-panel rounded-2xl border border-border/50 shadow-xs p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-black text-base">Fluxo Financeiro</h3>
              <p className="text-xs text-muted-foreground font-medium">Análise dos últimos 6 meses</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-bold text-muted-foreground bg-secondary/60 px-3 py-1.5 rounded-xl border border-border/20">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{background: "var(--income)"}} />Receitas</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{background: "var(--expense)"}} />Despesas</span>
            </div>
          </div>
          <div className="flex-1 min-h-[260px]">
            <SafeResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 0, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="recGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--income)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--income)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="despGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--expense)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--expense)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={{ fontSize: 11, fontWeight: 600, fill: "currentColor" }} axisLine={false} tickLine={false} className="text-muted-foreground" dy={10} />
                <YAxis hide />
                <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />} cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1, strokeDasharray: '4 4' }} />
                <Area type="monotone" dataKey="receitas" stroke="var(--income)" strokeWidth={3} fill="url(#recGrad)" dot={{ r: 4, strokeWidth: 2, fill: "var(--card)" }} activeDot={{ r: 6, strokeWidth: 0 }} isAnimationActive={false} />
                <Area type="monotone" dataKey="despesas" stroke="var(--expense)" strokeWidth={3} fill="url(#despGrad)" dot={{ r: 4, strokeWidth: 2, fill: "var(--card)" }} activeDot={{ r: 6, strokeWidth: 0 }} isAnimationActive={false} />
              </AreaChart>
            </SafeResponsiveContainer>
          </div>
        </motion.div>

        {/* Painel lateral: orçamentos + ações, fino e denso */}
        <motion.div variants={itemAnim} className="col-span-12 lg:col-span-4 glass-panel rounded-2xl border border-border/50 shadow-xs p-6 flex flex-col gap-5 pb-20 lg:pb-6">
          <div>
            <h3 className="font-black text-xs uppercase tracking-widest text-muted-foreground mb-3">Ações Rápidas</h3>
            <div className="space-y-1.5">
              {[
                { label: "Nova Conta", icon: CreditCard, color: "var(--accent)", action: () => router.push("/contas") },
                { label: "Nova Meta", icon: Target, color: "#ffb020", action: () => router.push("/contas?tab=goals") },
              ].map((a, i) => (
                <button key={i} onClick={a.action}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-secondary/40 transition-all text-left group">
                  <div className="h-7 w-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{background: `color-mix(in srgb, ${a.color} 18%, transparent)`}}>
                    <a.icon className="h-3.5 w-3.5" style={{color: a.color}} />
                  </div>
                  <span className="text-xs font-bold">{a.label}</span>
                </button>
              ))}
            </div>
          </div>

          {topBudgets.length > 0 && (
            <div className="border-t border-border/30 pt-4">
              <h3 className="font-black text-xs uppercase tracking-widest text-muted-foreground mb-3">Top Orçamentos</h3>
              <div className="space-y-3">
                {topBudgets.map((b, i) => (
                  <div key={i}>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-bold">{b.name}</span>
                      <span className="font-black font-mono" style={{color: b.pct >= 100 ? "var(--expense)" : b.pct >= 80 ? "#ffb020" : "var(--muted-foreground)"}}>
                        {b.pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-500 ease-out" style={{
                        width: `${Math.min(b.pct, 100)}%`,
                        background: b.pct >= 100 ? "var(--expense)" : b.pct >= 80 ? "#ffb020" : "var(--primary)"
                      }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Runway & Alertas Preditivos */}
          <div className="border-t border-border/30 pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Runway de Emergência</span>
              <span className="text-xs font-black font-mono tabular-nums text-emerald-400">
                {runwayMonths > 0 ? `${runwayMonths.toFixed(1)} meses` : "—"}
              </span>
            </div>
            {burnAlerts.map((b, idx) => {
              const catName = categories.find(c => c.id === b.categoryId)?.name || "Categoria"
              const alreadyExceeded = b.spent >= b.budget
              return (
                <div key={idx} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300 tabular-nums">
                  <span className="font-semibold">{catName}</span>{" "}
                  {alreadyExceeded ? (
                    <span className="font-bold text-rose-400">orçamento ultrapassado</span>
                  ) : (
                    <>prevista esgotar no dia <span className="font-bold">{b.exceedDay}</span></>
                  )}
                </div>
              )
            })}
          </div>
        </motion.div>
      </div>

      {/* ── Manifesto: um único painel com abas, substitui 3 cards empilhados ── */}
      <motion.div variants={itemAnim} className="glass-panel rounded-2xl border border-border/40 shadow-sm overflow-hidden">
        <div className="flex items-center gap-1 p-3 border-b border-border/20">
          {MANIFEST_TABS.map(t => (
            <button key={t.id} onClick={() => setManifestTab(t.id)}
              className={cn("flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all",
                manifestTab === t.id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary/40")}>
              <t.icon className="h-3.5 w-3.5" /> {t.label}
              {t.count > 0 && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-black">{t.count}</span>}
            </button>
          ))}
          <button onClick={() => router.push(manifestTab === "recentes" ? "/historico" : "/contas")}
            className="ml-auto text-xs font-bold text-muted-foreground hover:text-foreground flex items-center gap-1 pr-2 transition-colors">
            Ver tudo <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>

        <div className="p-5">
          {manifestTab === "contas" && (
            accounts.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground font-semibold text-sm border-2 border-dashed border-border/30 rounded-2xl">
                Sem contas ainda.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {accounts.map((acc, i) => {
                  const AccIcon = acc.type === "savings" ? PiggyBank : acc.type === "investment" ? BarChart2 : CreditCard
                  return (
                    <div key={i} className="flex items-center gap-3 p-3 rounded-2xl hover:bg-secondary/30 transition-all cursor-pointer">
                      <div className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm" style={{background: (acc.color||"var(--accent)")}}>
                        <AccIcon className="h-4 w-4 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold truncate">{acc.name}</div>
                        <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                          {acc.type === "checking" ? "À Ordem" : acc.type === "savings" ? "Poupança" : acc.type === "investment" ? "Investimento" : "Numerário"}
                        </div>
                      </div>
                      <div className="text-sm font-black font-mono" style={{color: acc.balance >= 0 ? "var(--foreground)" : "var(--expense)"}}>
                        <SensitiveValue>{formatCurrency(acc.balance)}</SensitiveValue>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}

          {manifestTab === "metas" && (
            goals.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground font-semibold text-sm border-2 border-dashed border-border/30 rounded-2xl">
                Sem metas ainda.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {goals.map((goal, i) => {
                  const pct = goal.targetAmount > 0 ? Math.min((goal.currentAmount / goal.targetAmount) * 100, 100) : 0
                  return (
                    <div key={i} className="p-3.5 rounded-2xl border border-border/30 hover:bg-secondary/20 transition-all cursor-pointer">
                      <div className="flex justify-between items-center mb-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-lg flex items-center justify-center shadow-sm" style={{background: goal.color}}>
                            <Hammer className="h-3.5 w-3.5 text-white" />
                          </div>
                          <div className="font-bold text-sm leading-tight">{goal.name}</div>
                        </div>
                        <span className="text-xs font-black font-mono" style={{color: goal.color}}>{pct.toFixed(0)}%</span>
                      </div>
                      <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-700 ease-out" style={{width: `${pct}%`, background: goal.color}} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}

          {manifestTab === "recentes" && (
            recentTxs.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground font-semibold text-sm border-2 border-dashed border-border/30 rounded-2xl">
                Sem transações ainda. Que tal registar a primeira?
              </div>
            ) : (
              <div className="space-y-1">
                {recentTxs.map((tx, i) => (
                  <div key={i} className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-secondary/30 transition-all group cursor-pointer">
                    {(() => {
                      const CatIcon = getCategoryIcon(getCategoryIconId(tx.category))
                      return (
                        <div className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{background: getCategoryColor(tx.category) + "15"}}>
                          <CatIcon className="h-4 w-4" style={{color: getCategoryColor(tx.category)}} />
                        </div>
                      )
                    })()}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{tx.description}</div>
                      <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                        <span>{format(parseISO(tx.date), "d MMM", { locale: pt })}</span>
                        <span className="opacity-30">•</span>
                        <span>{getCategoryName(tx.category)}</span>
                      </div>
                    </div>
                    <div className="text-sm font-black font-mono" style={{color:
                      tx.type === "income" ? "var(--income)" :
                      tx.type === "expense" ? "var(--expense)" :
                      tx.type === "savings" ? "var(--savings)" :
                      tx.type === "transfer" ? "var(--accent)" : "var(--investment)"}}>
                      <SensitiveValue>{tx.type === "expense" ? "-" : tx.type === "transfer" ? "" : "+"}{formatCurrency(tx.amount)}</SensitiveValue>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </motion.div>

      <Dialog open={showTxDialog} onOpenChange={setShowTxDialog}>
        <DialogContent className="max-w-lg rounded-3xl border-border/50 shadow-2xl">
          <DialogHeader><DialogTitle className="font-black text-xl">Nova Transação</DialogTitle></DialogHeader>
          <TransactionForm onSuccess={() => setShowTxDialog(false)} />
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}
