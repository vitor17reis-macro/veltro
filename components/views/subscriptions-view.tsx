"use client"

import { useMemo, useState } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { CategoryIcon } from "@/components/ui/category-icon"
import type { Transaction } from "@/lib/types"
import { parseISO, format, subMonths, startOfMonth, endOfMonth, isWithinInterval, differenceInDays } from "date-fns"
import { pt } from "date-fns/locale"
import { CalendarClock, TrendingUp, TrendingDown, AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"


export function SubscriptionsView() {
  const { transactions, categories } = useFinance()
  const { formatCurrency } = useCurrency()
  const [filter, setFilter] = useState<"all"|"active"|"irregular">("all")

  const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || "Outros"
  const getCategoryColor = (id: string) => categories.find(c => c.id === id)?.color || "#888"
  const getCategoryIconId = (id: string) => categories.find(c => c.id === id)?.icon || "tag"

  const recurring = useMemo(() => {
    const now = new Date()
    const map: Record<string, Transaction[]> = {}
    transactions.filter(t => t.type === "expense").forEach(t => {
      const key = `${t.description.toLowerCase().trim()}|${t.category}`
      if (!map[key]) map[key] = []
      map[key].push(t)
    })

    return Object.entries(map)
      .filter(([, txs]) => txs.length >= 2)
      .map(([key, txs]) => {
        const sorted = [...txs].sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime())
        const amounts = sorted.map(t => t.amount)
        const avgAmount = amounts.reduce((s, v) => s + v, 0) / amounts.length
        const minAmount = Math.min(...amounts)
        const maxAmount = Math.max(...amounts)
        const isStable = (maxAmount - minAmount) / avgAmount < 0.1
        const lastTx = sorted[sorted.length - 1]
        const firstTx = sorted[0]
        const gaps = sorted.slice(1).map((t, i) => differenceInDays(parseISO(t.date), parseISO(sorted[i].date)))
        const avgGap = gaps.length > 0 ? gaps.reduce((s, v) => s + v, 0) / gaps.length : 30
        const isMonthly = avgGap >= 25 && avgGap <= 35
        const isWeekly = avgGap >= 5 && avgGap <= 9
        const freq = isWeekly ? "Semanal" : isMonthly ? "Mensal" : avgGap < 25 ? `~${Math.round(avgGap)}d` : "Irregular"
        const monthlyEst = isWeekly ? avgAmount * 4.3 : isMonthly ? avgAmount : (avgAmount * 30) / Math.max(avgGap, 1)
        const annualEst = monthlyEst * 12
        const daysSinceLast = differenceInDays(now, parseISO(lastTx.date))
        const isActive = daysSinceLast <= Math.max(avgGap * 1.5, 45)
        const trend = amounts.length >= 3 ? ((amounts[amounts.length-1] - amounts[0]) / amounts[0]) * 100 : 0
        const history = Array.from({length: 6}, (_, i) => {
          const d = subMonths(now, 5 - i)
          const s = startOfMonth(d), e = endOfMonth(d)
          const monthTxs = sorted.filter(t => { try { return isWithinInterval(parseISO(t.date), { start: s, end: e }) } catch { return false } })
          return { month: format(d, "MMM", { locale: pt }), amount: monthTxs.reduce((sum, t) => sum + t.amount, 0) }
        })
        const [, catId] = key.split("|")
        return { key, desc: lastTx.description, catId, avgAmount, minAmount, maxAmount, isStable, freq, monthlyEst, annualEst, daysSinceLast, isActive, trend, txCount: sorted.length, lastDate: lastTx.date, firstDate: firstTx.date, history, avgGap: Math.round(avgGap) }
      })
      .sort((a, b) => b.monthlyEst - a.monthlyEst)
  }, [transactions])

  const filtered = useMemo(() => {
    if (filter === "active") return recurring.filter(r => r.isActive)
    if (filter === "irregular") return recurring.filter(r => !r.isStable)
    return recurring
  }, [recurring, filter])

  const activeRecurring = recurring.filter(r => r.isActive)
  const totalMonthly = activeRecurring.reduce((s, r) => s + r.monthlyEst, 0)
  const totalAnnual = activeRecurring.reduce((s, r) => s + r.annualEst, 0)
  const stableCount = activeRecurring.filter(r => r.isStable).length
  const irregularCount = activeRecurring.filter(r => !r.isStable).length

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Recorrentes</h2>
          <p className="text-sm text-muted-foreground">Despesas automáticas detetadas nos teus dados</p>
        </div>
        <div className="flex items-center gap-1 bg-card/75 backdrop-blur-xl border border-border/50 rounded-xl p-1 self-start sm:self-auto">
          {(["all", "active", "irregular"] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={cn("px-3 py-1.5 text-xs font-semibold rounded-lg transition-all",
                filter === f ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground")}>
              {f === "all" ? "Todas" : f === "active" ? "Ativas" : "Irregulares"}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Bento KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {label:"Custo Mensal Est.",value:totalMonthly,color:"text-red-500",large:true},
          {label:"Custo Anual Est.",value:totalAnnual,color:"text-amber-500",large:true},
          {label:"Subscrições Estáveis",value:stableCount,color:"text-emerald-500",isCount:true},
          {label:"Irregulares",value:irregularCount,color:"text-indigo-500",isCount:true},
        ].map((s,i)=>(
          <div key={i} className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5">
            <div className="text-muted-foreground text-[11px] font-medium uppercase tracking-wider mb-1.5">{s.label}</div>
            <div className={cn("font-black tabular-nums tracking-tight", s.large ? "text-2xl sm:text-3xl" : "text-2xl", s.color)}>
              {s.isCount ? s.value : <SensitiveValue>{formatCurrency(s.value as number)}</SensitiveValue>}
            </div>
          </div>
        ))}
      </div>

      {/* Recurring cards */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 border border-dashed border-border/50 bg-card/75 backdrop-blur-xl rounded-2xl text-muted-foreground">
          <CalendarClock className="h-12 w-12 mb-3 opacity-20"/>
          <p className="font-semibold">Sem despesas recorrentes detetadas</p>
          <p className="text-sm mt-1">As despesas que se repetem aparecerão aqui automaticamente</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((r, i) => {
            const catColor = getCategoryColor(r.catId)
            return (
              <div key={i} className={cn("rounded-2xl border border-border/50 bg-card/75 backdrop-blur-xl p-5 hover:border-border/80 hover:shadow-md transition-all", !r.isActive && "opacity-60")}>
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{background: catColor+"20"}}>
                      <CategoryIcon iconId={getCategoryIconId(r.catId)} className="h-5 w-5" style={{color: catColor}}/>
                    </div>
                    <div>
                      <div className="font-bold text-sm capitalize">{r.desc}</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md font-medium" style={{background: catColor+"15", color: catColor}}>{getCategoryName(r.catId)}</span>
                        <span className={cn("text-[10px] px-1.5 py-0.5 rounded-md font-bold", r.isActive ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-secondary text-muted-foreground")}>
                          {r.isActive ? "Ativa" : "Inativa"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-black tabular-nums text-red-500"><SensitiveValue>{formatCurrency(r.avgAmount)}</SensitiveValue></div>
                    <div className="text-[10px] text-muted-foreground tabular-nums">{r.freq}</div>
                  </div>
                </div>

                {/* Mini sparkline leve (CSS bars) */}
                <div className="h-12 mb-3 flex items-end gap-1 pt-2">
                  {(() => {
                    const maxVal = Math.max(...r.history.map((h) => h.amount), 1)
                    return r.history.map((h, idx) => {
                      const pct = Math.max(12, Math.round((h.amount / maxVal) * 100))
                      return (
                        <div key={idx} className="flex-1 flex flex-col items-center gap-1 h-full justify-end" title={`${h.month}: ${formatCurrency(h.amount)}`}>
                          <div
                            className="w-full rounded-t-sm transition-all"
                            style={{ height: `${pct}%`, backgroundColor: catColor, opacity: 0.75 }}
                          />
                        </div>
                      )
                    })
                  })()}
                </div>

                {/* Stats row */}
                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-border/50">
                  <div className="text-center">
                    <div className="text-[10px] text-muted-foreground mb-0.5">Mensal Est.</div>
                    <div className="text-xs font-black tabular-nums text-red-500"><SensitiveValue>{formatCurrency(r.monthlyEst)}</SensitiveValue></div>
                  </div>
                  <div className="text-center">
                    <div className="text-[10px] text-muted-foreground mb-0.5">Ocorrências</div>
                    <div className="text-xs font-black tabular-nums">{r.txCount}×</div>
                  </div>
                  <div className="text-center">
                    <div className="text-[10px] text-muted-foreground mb-0.5">Tendência</div>
                    <div className={cn("text-xs font-black tabular-nums flex items-center justify-center gap-0.5", r.trend > 5 ? "text-red-500" : r.trend < -5 ? "text-emerald-500" : "text-muted-foreground")}>
                      {r.trend > 5 ? <TrendingUp className="h-3 w-3"/> : r.trend < -5 ? <TrendingDown className="h-3 w-3"/> : null}
                      {r.trend > 0 ? "+" : ""}{r.trend.toFixed(0)}%
                    </div>
                  </div>
                </div>

                {!r.isStable && (
                  <div className="flex items-center gap-2 mt-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <AlertCircle className="h-3.5 w-3.5 text-amber-500 flex-shrink-0"/>
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">
                      Valor irregular — varia entre <SensitiveValue>{formatCurrency(r.minAmount)}</SensitiveValue> e <SensitiveValue>{formatCurrency(r.maxAmount)}</SensitiveValue>
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
