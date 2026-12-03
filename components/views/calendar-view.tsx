"use client"

import { useState, useMemo, type CSSProperties } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { getCategoryIcon } from "@/lib/category-icons"
import type { Transaction } from "@/lib/types"
import { format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isToday, isSameMonth, subMonths, addMonths, isSameDay, isWithinInterval, startOfWeek, endOfWeek } from "date-fns"
import { pt } from "date-fns/locale"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { ChevronLeft, ChevronRight, Calendar, BarChart2 } from "lucide-react"
import { cn } from "@/lib/utils"

export function CalendarView() {
  const { transactions, categories } = useFinance()
  const { formatCurrency } = useCurrency()
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [selectedDay, setSelectedDay] = useState<Date | null>(new Date())
  const [tab, setTab] = useState("calendario")

  const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || "Outros"
  const getCategoryColor = (id: string) => categories.find(c => c.id === id)?.color || "#888"
  const getCategoryIconId = (id: string) => categories.find(c => c.id === id)?.icon || "tag"

  const monthStart = startOfMonth(currentMonth)
  const monthEnd = endOfMonth(currentMonth)
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd })
  const startPadding = (getDay(monthStart) + 6) % 7

  const txByDay = useMemo(() => {
    const map: Record<string, typeof transactions> = {}
    transactions.forEach(tx => {
      const d = tx.date.split("T")[0].split(" ")[0]
      if (!map[d]) map[d] = []
      map[d].push(tx)
    })
    return map
  }, [transactions])

  const selectedTxs = useMemo(() => {
    if (!selectedDay) return []
    return transactions.filter(tx => { try { return isSameDay(parseISO(tx.date), selectedDay) } catch { return false } })
  }, [transactions, selectedDay])

  const monthStats = useMemo(() => {
    const start = startOfMonth(currentMonth)
    const end = endOfMonth(currentMonth)
    const txs = transactions.filter(tx => { try { return isWithinInterval(parseISO(tx.date), { start, end }) } catch { return false } })
    return {
      income: txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
      expense: txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
    }
  }, [transactions, currentMonth])

  // Maior gasto num único dia do mês, para escalar o tamanho dos círculos
  const maxDayExpense = useMemo(() => {
    let max = 0
    days.forEach(day => {
      const key = format(day, "yyyy-MM-dd")
      const exp = (txByDay[key] || []).filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
      if (exp > max) max = exp
    })
    return max || 1
  }, [days, txByDay])

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">
      {/* Tabs — reduzidas a 2, "Timeline" fundida no Histórico */}
      <div className="flex gap-1 bg-secondary/50 rounded-full p-1 w-fit">
        {[
          { id: "calendario", label: "Calendário", icon: Calendar },
          { id: "semanal",    label: "Semanal",    icon: BarChart2 },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cn("flex items-center justify-center gap-1.5 px-5 py-1.5 text-sm font-semibold rounded-full transition-all",
              tab === t.id ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground")}>
            <t.icon className="h-3.5 w-3.5" />{t.label}
          </button>
        ))}
      </div>

      {/* ── CALENDÁRIO ── */}
      {tab === "calendario" && (
        <div className="space-y-4">
          {/* Header + navegação */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-black tracking-tight capitalize">
                {format(currentMonth, "MMMM yyyy", { locale: pt })}
              </h2>
              <p className="text-sm text-muted-foreground">O tamanho de cada dia reflete o quanto gastaste</p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setCurrentMonth(m => subMonths(m, 1))}
                className="h-9 w-9 flex items-center justify-center rounded-full border border-border/50 hover:bg-secondary/50 transition-all">
                <ChevronLeft className="h-4 w-4"/>
              </button>
              <button onClick={() => setCurrentMonth(new Date())}
                className="px-3 h-9 text-xs font-semibold rounded-full border border-border/50 hover:bg-secondary/50 transition-all text-muted-foreground">
                Hoje
              </button>
              <button onClick={() => setCurrentMonth(m => addMonths(m, 1))}
                className="h-9 w-9 flex items-center justify-center rounded-full border border-border/50 hover:bg-secondary/50 transition-all">
                <ChevronRight className="h-4 w-4"/>
              </button>
            </div>
          </div>

          {/* ── Faixa de instrumento única com as 3 estatísticas (Bento) ── */}
          <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 overflow-hidden shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/50">
              {[
                { label: "Receitas", value: monthStats.income, color: "var(--income)" },
                { label: "Despesas", value: monthStats.expense, color: "var(--expense)" },
                { label: "Saldo", value: monthStats.income - monthStats.expense, color: monthStats.income - monthStats.expense >= 0 ? "var(--income)" : "var(--expense)" },
              ].map((s, i) => (
                <div key={i} className="p-5">
                  <div className="text-muted-foreground text-[10px] font-bold uppercase tracking-[0.2em] mb-1 font-mono">{s.label}</div>
                  <div className="text-2xl font-black font-mono tracking-tight tabular-nums" style={{ color: s.color }}>
                    <SensitiveValue>{s.value < 0 ? "-" : ""}{formatCurrency(Math.abs(s.value))}</SensitiveValue>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Calendário (círculos por intensidade) + agenda do dia, lado a lado ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Calendar: grid de círculos, não tabela de células */}
            <div className="lg:col-span-2 rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5 shadow-sm">
              <div className="grid grid-cols-7 mb-2">
                {["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(d => (
                  <div key={d} className="text-center text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-2">
                {Array.from({ length: startPadding }).map((_, i) => (
                  <div key={`pad-${i}`} />
                ))}
                {days.map(day => {
                  const key = format(day, "yyyy-MM-dd")
                  const dayTxs = txByDay[key] || []
                  const dayExpense = dayTxs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
                  const dayIncome = dayTxs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
                  const isSelected = selectedDay && isSameDay(day, selectedDay)
                  const _isToday = isToday(day)
                  const intensity = dayExpense / maxDayExpense
                  const size = dayExpense > 0 ? 28 + Math.round(intensity * 22) : 26
                  return (
                    <div key={key} className="flex items-center justify-center py-1">
                      <button onClick={() => setSelectedDay(day)}
                        className={cn("relative rounded-full flex items-center justify-center transition-all duration-300 flex-shrink-0",
                          !isSameMonth(day, currentMonth) && "opacity-25")}
                        style={{
                          width: size, height: size,
                          background: dayExpense > 0
                            ? `color-mix(in srgb, var(--expense) ${18 + intensity * 40}%, var(--secondary))`
                            : "var(--secondary)",
                          border: _isToday ? "2px solid var(--primary)" : isSelected ? "2px solid var(--accent)" : "1px solid transparent",
                          boxShadow: isSelected ? "0 0 0 4px color-mix(in srgb, var(--accent) 20%, transparent)" : "none",
                        }}>
                        <span className="text-[10px] font-bold tabular-nums" style={{ color: dayExpense > 0 && intensity > 0.5 ? "white" : "var(--foreground)" }}>
                          {format(day, "d")}
                        </span>
                        {dayIncome > 0 && (
                          <div className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2" style={{ background: "var(--income)", "--tw-ring-color": "var(--card)" } as CSSProperties} />
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Agenda do dia selecionado */}
            <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-black text-primary tabular-nums">{selectedDay ? format(selectedDay, "d") : "—"}</span>
                </div>
                <div>
                  <div className="font-bold text-sm capitalize tabular-nums">
                    {selectedDay ? format(selectedDay, "EEEE, d 'de' MMMM", { locale: pt }) : "Nenhum dia"}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">{selectedTxs.length} transações</div>
                </div>
              </div>
              {selectedTxs.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-muted-foreground">
                  <div className="text-4xl mb-2 opacity-20">📭</div>
                  <p className="text-sm">Sem transações neste dia</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedTxs.map((tx, i) => {
                    const catColor = getCategoryColor(tx.category)
                    const CatIcon = getCategoryIcon(getCategoryIconId(tx.category))
                    const isExp = tx.type === "expense"
                    return (
                      <div key={i} className="flex items-center gap-3 p-3 rounded-2xl bg-secondary/60 hover:bg-secondary/50 transition-all">
                        <div className="h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: catColor + "20" }}>
                          <CatIcon className="h-4 w-4" style={{ color: catColor }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold truncate">{tx.description}</div>
                          <div className="text-[10px] font-medium mt-0.5" style={{ color: catColor }}>{getCategoryName(tx.category)}</div>
                          {tx.notes && <div className="text-[10px] text-muted-foreground italic">📝 {tx.notes}</div>}
                        </div>
                        <div className="text-sm font-black font-mono tabular-nums flex-shrink-0" style={{ color: isExp ? "var(--expense)" : "var(--income)" }}>
                          <SensitiveValue>{isExp ? "-" : "+"}{formatCurrency(tx.amount)}</SensitiveValue>
                        </div>
                      </div>
                    )
                  })}
                  <div className="pt-2 border-t border-border/30 flex justify-between text-xs font-bold tabular-nums">
                    <span className="text-muted-foreground">{selectedTxs.length} transações</span>
                    <SensitiveValue>
                      <span style={{ color: selectedTxs.reduce((s,t) => s+(t.type==="income"?t.amount:-t.amount),0)>=0 ? "var(--income)" : "var(--expense)" }}>
                        {formatCurrency(Math.abs(selectedTxs.reduce((s,t) => s+(t.type==="income"?t.amount:-t.amount),0)))}
                      </span>
                    </SensitiveValue>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── SEMANAL ── */}
      {tab === "semanal" && (
        <SemanalTab transactions={transactions} formatCurrency={formatCurrency} />
      )}
    </div>
  )
}

interface WeekSummary {
  start: Date
  end: Date
  income: number
  expense: number
  savings: number
  net: number
  count: number
}

function SemanalTab({ transactions, formatCurrency }: { transactions: Transaction[]; formatCurrency: (v: number) => string }) {
  const now = new Date()
  const [filterMonth, setFilterMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))

  const weeks = useMemo(() => {
    const monthStart = new Date(filterMonth.getFullYear(), filterMonth.getMonth(), 1)
    const monthEnd = new Date(filterMonth.getFullYear(), filterMonth.getMonth() + 1, 0, 23, 59, 59)
    const result: WeekSummary[] = []
    let weekStart = startOfWeek(monthStart, { weekStartsOn: 1 })
    while (weekStart <= monthEnd) {
      const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 })
      const txs = transactions.filter((t) => {
        try {
          const d = parseISO(t.date)
          return d >= weekStart && d <= weekEnd
        } catch { return false }
      })
      const income = txs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0)
      const expense = txs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0)
      const savings = txs.filter((t) => t.type === "savings" || t.type === "investment").reduce((s, t) => s + t.amount, 0)
      result.push({ start: new Date(weekStart), end: new Date(weekEnd), income, expense, savings, net: income - expense, count: txs.length })
      weekStart = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000)
    }
    return result.reverse()
  }, [transactions, filterMonth])

  const maxExpense = Math.max(...weeks.map(w => w.expense), 1)
  const isCurrentMonth = filterMonth.getMonth() === now.getMonth() && filterMonth.getFullYear() === now.getFullYear()

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 px-4 py-3 shadow-sm">
        <button onClick={() => setFilterMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
          className="h-8 w-8 flex items-center justify-center rounded-full border border-border/50 hover:bg-secondary/50 transition-all">
          <ChevronLeft className="h-4 w-4"/>
        </button>
        <span className="text-sm font-bold capitalize tabular-nums">{format(filterMonth, "MMMM yyyy", { locale: pt })}</span>
        <button onClick={() => setFilterMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
          disabled={isCurrentMonth}
          className="h-8 w-8 flex items-center justify-center rounded-full border border-border/50 hover:bg-secondary/50 transition-all disabled:opacity-30">
          <ChevronRight className="h-4 w-4"/>
        </button>
      </div>

      {weeks.every(w => w.count === 0) ? (
        <div className="flex flex-col items-center justify-center py-20 border-2 border-dashed border-border/50 rounded-2xl bg-card/75 backdrop-blur-xl text-muted-foreground">
          <BarChart2 className="h-12 w-12 mb-3 opacity-20"/><p className="font-semibold">Sem transações neste mês</p>
        </div>
      ) : weeks.map((w, i) => (
        <div key={i} className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-5">
          <div className="relative h-16 w-16 flex-shrink-0 rounded-full flex items-center justify-center"
            style={{
              background: `conic-gradient(var(--expense) ${(w.expense / maxExpense) * 360}deg, var(--secondary) 0deg)`,
            }}>
            <div className="h-12 w-12 rounded-full bg-card flex items-center justify-center">
              <span className="text-[10px] font-black font-mono tabular-nums">{w.count}</span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm tabular-nums">Semana de {format(w.start, "d MMM", { locale: pt })}</div>
            <div className="text-xs text-muted-foreground mb-2 tabular-nums">{format(w.start, "d MMM", { locale: pt })} — {format(w.end, "d MMM", { locale: pt })}</div>
            <div className="flex items-center gap-4">
              {[
                { label: "Receita", value: w.income, color: "var(--income)" },
                { label: "Despesa", value: w.expense, color: "var(--expense)" },
                { label: "Poupança", value: w.savings, color: "var(--savings)" },
              ].map((s, j) => (
                <div key={j}>
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wide">{s.label}</div>
                  <div className="text-xs font-black font-mono tabular-nums" style={{ color: s.color }}><SensitiveValue>{formatCurrency(s.value)}</SensitiveValue></div>
                </div>
              ))}
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-lg font-black font-mono tabular-nums" style={{ color: w.net >= 0 ? "var(--income)" : "var(--expense)" }}>
              <SensitiveValue>{w.net >= 0 ? "+" : ""}{formatCurrency(Math.abs(w.net))}</SensitiveValue>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
