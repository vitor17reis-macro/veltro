"use client"

import { useState, useMemo } from "react"
import { LineChart, Line, XAxis, CartesianGrid, Tooltip, AreaChart, Area } from "recharts"
import { SafeResponsiveContainer } from "@/components/ui/safe-chart"
import { format } from "date-fns"
import { pt } from "date-fns/locale"
import { Trophy, AlertTriangle } from "lucide-react"
import { ChartTooltip } from "@/components/ui/chart-tooltip"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { useFinance } from "@/components/providers/finance-provider"
import { filterTransactionsInRange } from "@/lib/period-filter"
import type { Category, Transaction } from "@/lib/types"

interface AnualTabProps {
  transactions: Transaction[]
  categories: Category[]
  formatCurrency: (v: number) => string
  getCategoryName: (id: string) => string
}

function computeYearData(
  transactions: Transaction[],
  year: number,
  elapsed: number,
  isAmortizedMode: boolean
) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const start = new Date(year, i, 1)
    const end = new Date(year, i + 1, 0, 23, 59, 59)
    const txs = filterTransactionsInRange(transactions, start, end, isAmortizedMode)
    return {
      month: format(start, "MMM", { locale: pt }),
      income:     txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
      expense:    txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
      savings:    txs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0),
      investment: txs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0),
    }
  })
  const totals = months.slice(0, elapsed).reduce(
    (acc, m) => ({
      income: acc.income + m.income,
      expense: acc.expense + m.expense,
      savings: acc.savings + m.savings,
      investment: acc.investment + m.investment,
    }),
    { income: 0, expense: 0, savings: 0, investment: 0 }
  )
  return { months, totals }
}

function computeCatTotals(
  transactions: Transaction[],
  year: number,
  elapsed: number,
  isAmortizedMode: boolean
) {
  const start = new Date(year, 0, 1)
  const end = new Date(year, elapsed, 0, 23, 59, 59)
  const txs = filterTransactionsInRange(transactions, start, end, isAmortizedMode).filter(
    t => t.type === "expense"
  )
  const map: Record<string, number> = {}
  txs.forEach(t => {
    map[t.category] = (map[t.category] || 0) + t.amount
  })
  return map
}

// ── Aba Anual ────────────────────────────────────────────────
function AnualTab({ transactions, categories, formatCurrency, getCategoryName }: AnualTabProps) {
  const { isAmortizedMode } = useFinance()
  // Meses decorridos no ano em curso (YTD): totais e comparações usam só Jan..mês atual nos dois anos
  const [{ currentYear, elapsed, referenceDate }] = useState(() => {
    const now = new Date()
    return { currentYear: now.getFullYear(), elapsed: now.getMonth() + 1, referenceDate: now }
  })
  const [compareYear, setCompareYear] = useState(currentYear - 1)

  const current = useMemo(
    () => computeYearData(transactions, currentYear, elapsed, isAmortizedMode),
    [transactions, currentYear, elapsed, isAmortizedMode]
  )
  const compare = useMemo(
    () => computeYearData(transactions, compareYear, elapsed, isAmortizedMode),
    [transactions, compareYear, elapsed, isAmortizedMode]
  )
  const diff = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : 0)

  const chartData = useMemo(() => current.months.map((m, i) => ({
    month: m.month,
    [`receita_${currentYear}`]:  m.income,
    [`despesa_${currentYear}`]:  m.expense,
    [`receita_${compareYear}`]:  compare.months[i].income,
    [`despesa_${compareYear}`]:  compare.months[i].expense,
  })), [current, compare, currentYear, compareYear])

  const catCurrent = useMemo(
    () => computeCatTotals(transactions, currentYear, elapsed, isAmortizedMode),
    [transactions, currentYear, elapsed, isAmortizedMode]
  )
  const catCompare = useMemo(
    () => computeCatTotals(transactions, compareYear, elapsed, isAmortizedMode),
    [transactions, compareYear, elapsed, isAmortizedMode]
  )
  const allCats = useMemo(() => Array.from(new Set([...Object.keys(catCurrent), ...Object.keys(catCompare)]))
    .map(id => ({ id, current: catCurrent[id] || 0, compare: catCompare[id] || 0, name: getCategoryName(id), color: categories.find(c => c.id === id)?.color || "#888" }))
    .filter(c => c.current > 0 || c.compare > 0)
    .sort((a, b) => b.current - a.current)
    .slice(0, 8), [catCurrent, catCompare, categories, getCategoryName])

  const hasCompareData = compare.totals.income > 0 || compare.totals.expense > 0

  const monthlyNet = useMemo(() => current.months.slice(0, elapsed).map(m => m.income - m.expense), [current, elapsed])
  const bestMonthIdx  = monthlyNet.indexOf(Math.max(...monthlyNet))
  const worstMonthIdx = monthlyNet.indexOf(Math.min(...monthlyNet))
  const hasMonthData = monthlyNet.some(v => v !== 0)

  const cumulativeSavingsData = useMemo(() => current.months.reduce<{ month: string; cumulative: number }[]>((acc, m, i) => {
    const prev = i > 0 ? acc[i - 1].cumulative : 0
    acc.push({ month: m.month, cumulative: prev + m.savings + m.investment })
    return acc
  }, []), [current])

  const statCards: { label: string; cur: number; cmp: number; color: string; invert?: boolean }[] = [
    { label: "Receita Total",  cur: current.totals.income,                                  cmp: compare.totals.income,                                  color: "#10b981" },
    { label: "Despesa Total",  cur: current.totals.expense,                                 cmp: compare.totals.expense,                                 color: "#ef4444", invert: true },
    { label: "Poupança",       cur: current.totals.savings + current.totals.investment,     cmp: compare.totals.savings + compare.totals.investment,     color: "#6366f1" },
    { label: "Saldo Líquido",  cur: current.totals.income  - current.totals.expense,        cmp: compare.totals.income  - compare.totals.expense,        color: "#f59e0b" },
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-primary/10 text-primary font-bold text-sm">{currentYear}</div>
          <span className="text-muted-foreground text-sm">vs</span>
          <select value={compareYear} onChange={e => setCompareYear(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-border/50 bg-secondary/60 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20">
            {Array.from({ length: 5 }, (_, i) => currentYear - 1 - i).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        <div className="text-xs text-muted-foreground">Jan–{format(referenceDate, "MMM", { locale: pt })} de cada ano</div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((s, i) => {
          const d = diff(s.cur, s.cmp)
          const isGood = s.invert ? d < 0 : d > 0
          return (
            <div key={i} className="rounded-2xl glass-panel p-4">
              <div className="text-[10px] text-muted-foreground uppercase tracking-widest mb-1">{s.label}</div>
              <div className="text-xl font-black font-mono" style={{ color: s.color }}>
                <SensitiveValue>{formatCurrency(s.cur)}</SensitiveValue>
              </div>
              <div className="text-xs text-muted-foreground mt-0.5 font-mono">
                <SensitiveValue>{formatCurrency(s.cmp)}</SensitiveValue> em {compareYear}
              </div>
              {s.cmp > 0 && (
                <div className={`text-xs font-bold mt-1 ${isGood ? "text-emerald-500" : "text-red-500"}`}>
                  {d > 0 ? "▲" : "▼"} {Math.abs(d).toFixed(1)}%
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="rounded-2xl glass-panel p-5">
        <div className="flex items-start justify-between flex-wrap gap-3 mb-1">
          <h3 className="font-bold text-sm">Receita vs Despesa — Mês a Mês</h3>
          {hasMonthData && (
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600">
                <Trophy className="h-3 w-3" /> Melhor: {current.months[bestMonthIdx].month}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-500/10 text-red-600">
                <AlertTriangle className="h-3 w-3" /> Pior: {current.months[worstMonthIdx].month}
              </span>
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground mb-5">{currentYear} (sólido) vs {compareYear} (tracejado)</p>
        <div className="h-64">
          <SafeResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.06}/>
              <XAxis dataKey="month" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} className="text-muted-foreground"/>
              <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />}/>
              <Line type="monotone" dataKey={`receita_${currentYear}`} name={`Receita ${currentYear}`} stroke="#10b981" strokeWidth={2.5} dot={false} isAnimationActive={false}/>
              <Line type="monotone" dataKey={`despesa_${currentYear}`} name={`Despesa ${currentYear}`} stroke="#ef4444" strokeWidth={2.5} dot={false} isAnimationActive={false}/>
              <Line type="monotone" dataKey={`receita_${compareYear}`} name={`Receita ${compareYear}`} stroke="#10b981" strokeWidth={1.5} strokeDasharray="5 3" dot={false} isAnimationActive={false}/>
              <Line type="monotone" dataKey={`despesa_${compareYear}`} name={`Despesa ${compareYear}`} stroke="#ef4444" strokeWidth={1.5} strokeDasharray="5 3" dot={false} isAnimationActive={false}/>
            </LineChart>
          </SafeResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl glass-panel p-5">
        <h3 className="font-bold text-sm mb-1">Poupança Acumulada</h3>
        <p className="text-xs text-muted-foreground mb-5">Soma de poupança + investimento ao longo de {currentYear}</p>
        <div className="h-56">
          <SafeResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
            <AreaChart data={cumulativeSavingsData}>
              <defs>
                <linearGradient id="gCumSavings" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.3}/>
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.06}/>
              <XAxis dataKey="month" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} className="text-muted-foreground"/>
              <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />}/>
              <Area type="monotone" dataKey="cumulative" name="Acumulado" stroke="#6366f1" strokeWidth={2.5} fill="url(#gCumSavings)" dot={false} isAnimationActive={false}/>
            </AreaChart>
          </SafeResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl glass-panel p-5">
        <h3 className="font-bold text-sm mb-1">Despesas por Categoria</h3>
        <p className="text-xs text-muted-foreground mb-5">{hasCompareData ? `Top 8 — ${currentYear} vs ${compareYear}` : `Top 8 — ${currentYear}`}</p>
        <div className="space-y-3">
          {(() => {
            const maxAll = Math.max(...allCats.map(c => Math.max(c.current, c.compare)), 1)
            return allCats.map((c, i) => {
            const max = maxAll
            const d = diff(c.current, c.compare)
            return (
              <div key={i}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold truncate max-w-32 flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ background: c.color }}/>
                    {c.name}
                  </span>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-black font-mono"><SensitiveValue>{formatCurrency(c.current)}</SensitiveValue></span>
                    {hasCompareData && c.compare > 0 && (
                      <span className={`font-bold ${d > 10 ? "text-red-500" : d < -10 ? "text-emerald-500" : "text-muted-foreground"}`}>
                        {d > 0 ? "▲" : "▼"} {Math.abs(d).toFixed(0)}%
                      </span>
                    )}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${(c.current/max)*100}%`, background: c.color }}/>
                  </div>
                  {hasCompareData && (
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div className="h-full rounded-full opacity-30" style={{ width: `${(c.compare/max)*100}%`, background: c.color }}/>
                    </div>
                  )}
                </div>
              </div>
            )
          })
          })()}
        </div>
        {hasCompareData && (
          <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-1.5 bg-foreground/60 rounded"/>{currentYear}</span>
            <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-1.5 bg-foreground/20 rounded"/>{compareYear}</span>
          </div>
        )}
      </div>
    </div>
  )
}

export { AnualTab }
