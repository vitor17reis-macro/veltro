"use client"

import { useState, useMemo } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { parseISO, startOfMonth, endOfMonth, isWithinInterval, subMonths, format, getDaysInMonth } from "date-fns"
import { pt } from "date-fns/locale"
import { FileText, Download, ChevronLeft, ChevronRight, Printer, Layers, Wallet } from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, Tooltip, Cell, PieChart, Pie } from "recharts"
import { cn } from "@/lib/utils"
import { ChartTooltip } from "@/components/ui/chart-tooltip"
import { SafeResponsiveContainer } from "@/components/ui/safe-chart"
import type { Account, Category, Transaction } from "@/lib/types"

export function ReportView() {
  const { transactions, accounts, categories, budgets } = useFinance()
  const { formatCurrency } = useCurrency()
  const [reportMonth, setReportMonth] = useState(subMonths(new Date(), 1))
  const [tab, setTab] = useState("resumo")
  const now = new Date()

  const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || "Outros"
  const getCategoryColor = (id: string) => categories.find(c => c.id === id)?.color || "#888"

  const monthLabel = format(reportMonth, "MMMM yyyy", { locale: pt })

  const monthTxs = useMemo(() => {
    const start = startOfMonth(reportMonth)
    const end = endOfMonth(reportMonth)
    return transactions.filter(t => {
      try { return isWithinInterval(parseISO(t.date), { start, end }) } catch { return false }
    })
  }, [transactions, reportMonth])

  const income = monthTxs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
  const expense = monthTxs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
  const savings = monthTxs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0)
  const investment = monthTxs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0)
  const balance = income - expense - savings - investment
  const savingsRate = income > 0 ? ((savings + investment) / income) * 100 : 0
  const netWorth = accounts.reduce((s, a) => s + a.balance, 0)

  const topCategories = useMemo(() => {
    const map: Record<string, number> = {}
    monthTxs.filter(t => t.type === "expense").forEach(t => { map[t.category] = (map[t.category] || 0) + t.amount })
    return Object.entries(map)
      .map(([id, amount]) => ({
        id,
        amount,
        name: categories.find(c => c.id === id)?.name || "Outros",
        color: categories.find(c => c.id === id)?.color || "#888",
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8)
  }, [monthTxs, categories])

  void budgets

  // Daily spending chart
  const dailyData = useMemo(() => {
    const daysInMonth = getDaysInMonth(reportMonth)
    return Array.from({length: daysInMonth}, (_, i) => {
      const day = i + 1
      const dayTxs = monthTxs.filter(t => { try { return parseISO(t.date).getDate() === day } catch { return false } })
      return { day, expense: dayTxs.filter(t => t.type === "expense").reduce((s,t) => s+t.amount, 0), income: dayTxs.filter(t => t.type === "income").reduce((s,t) => s+t.amount, 0) }
    })
  }, [monthTxs, reportMonth])

  const handleExportCSV = () => {
    const sorted = [...monthTxs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    const sep = ";"
    const lines: string[] = []
    lines.push(`Veltro - Relatório Financeiro${sep}${sep}${sep}${sep}`)
    lines.push(`Período${sep}${monthLabel.toUpperCase()}${sep}${sep}${sep}`)
    lines.push(`Gerado em${sep}${format(now,"dd/MM/yyyy HH:mm")}${sep}${sep}${sep}`)
    lines.push(`${sep}${sep}${sep}${sep}`)
    lines.push(`RESUMO${sep}${sep}${sep}${sep}`)
    lines.push(`Receitas${sep}${sep}${sep}${sep}${income.toFixed(2).replace(".",",")} €`)
    lines.push(`Despesas${sep}${sep}${sep}${sep}-${expense.toFixed(2).replace(".",",")} €`)
    lines.push(`Poupança${sep}${sep}${sep}${sep}-${savings.toFixed(2).replace(".",",")} €`)
    lines.push(`Investimentos${sep}${sep}${sep}${sep}-${investment.toFixed(2).replace(".",",")} €`)
    lines.push(`Saldo${sep}${sep}${sep}${sep}${balance >= 0 ? "" : "-"}${Math.abs(balance).toFixed(2).replace(".",",")} €`)
    lines.push(`Taxa de Poupança${sep}${sep}${sep}${sep}${savingsRate.toFixed(1)}%`)
    lines.push(`${sep}${sep}${sep}${sep}`)
    lines.push(`TOP CATEGORIAS${sep}${sep}${sep}${sep}`)
    topCategories.forEach(cat => { lines.push(`${cat.name}${sep}${sep}${sep}${expense > 0 ? ((cat.amount/expense)*100).toFixed(1) : 0}%${sep}${cat.amount.toFixed(2).replace(".",",")} €`) })
    lines.push(`${sep}${sep}${sep}${sep}`)
    lines.push(`TRANSAÇÕES${sep}${sep}${sep}${sep}`)
    lines.push(`Data${sep}Descrição${sep}Categoria${sep}Tipo${sep}Valor`)
    sorted.forEach(tx => {
      const tipo = tx.type === "income" ? "Receita" : tx.type === "expense" ? "Despesa" : tx.type === "savings" ? "Poupança" : "Investimento"
      const valor = (tx.type === "expense" || tx.type === "savings" || tx.type === "investment") ? `-${tx.amount.toFixed(2).replace(".",",")} €` : `${tx.amount.toFixed(2).replace(".",",")} €`
      lines.push(`${format(parseISO(tx.date),"dd/MM/yyyy")}${sep}"${tx.description.replace(/"/g,'""')}"${sep}${getCategoryName(tx.category)}${sep}${tipo}${sep}${valor}`)
    })
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" })
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob)
    a.download = `cashboard-${format(reportMonth,"yyyy-MM")}.csv`; a.click()
  }

  const handlePrint = async () => {
    const breakdownMap = monthTxs
      .filter(t => t.type === "expense")
      .reduce<Record<string, number>>((acc, t) => {
        acc[t.category] = (acc[t.category] || 0) + t.amount
        return acc
      }, {})
    const catBreakdown = Object.entries(breakdownMap)
      .map(([id, amount]) => ({
        name: categories.find(c => c.id === id)?.name || "Outros",
        amount,
        pct: expense > 0 ? (amount / expense) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
    const { exportReportPDF } = await import("@/lib/export-pdf")
    exportReportPDF({
      monthLabel, income, expense, savings, investment, balance, netWorth,
      transactions: monthTxs.map(t => ({
        date: t.date,
        description: t.description,
        categoryName: categories.find(c => c.id === t.category)?.name || "—",
        type: t.type,
        amount: t.amount,
      })),
      categoryBreakdown: catBreakdown,
      formatCurrency,
    })
  }

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">

      {/* Header - hidden on print */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Relatório</h2>
          <p className="text-sm text-muted-foreground">Resumo financeiro mensal exportável</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <button onClick={() => setReportMonth(m => subMonths(m, 1))} className="h-9 w-9 flex items-center justify-center rounded-xl border border-border/50 hover:bg-secondary/50 transition-all">
              <ChevronLeft className="h-4 w-4"/>
            </button>
            <span className="text-sm font-bold capitalize min-w-36 text-center px-2">{monthLabel}</span>
            <button onClick={() => setReportMonth(m => { const n = new Date(m); n.setMonth(n.getMonth()+1); return n })}
              disabled={reportMonth.getFullYear() === now.getFullYear() && reportMonth.getMonth() >= now.getMonth()}
              className="h-9 w-9 flex items-center justify-center rounded-xl border border-border/50 hover:bg-secondary/50 transition-all disabled:opacity-30">
              <ChevronRight className="h-4 w-4"/>
            </button>
          </div>
          <button onClick={handleExportCSV} className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border/50 hover:bg-secondary/50 text-sm font-medium transition-all">
            <Download className="h-4 w-4"/> CSV
          </button>
          <button onClick={handlePrint} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white hover:bg-primary/90 text-sm font-semibold transition-all shadow-lg">
            <Printer className="h-4 w-4"/> PDF
          </button>
        </div>
      </div>

      {/* ── Faixa de instrumento única: identidade do relatório + 5 métricas ── */}
      <div className="hud-corner rounded-3xl overflow-hidden relative text-white"
        style={{ background: "linear-gradient(120deg, var(--primary) 0%, #0d9488 45%, var(--accent) 140%)" }}>
        <div className="relative flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-white/15">
          <div className="p-6 lg:w-[24%] flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-2">
              <FileText className="h-4 w-4 text-white/70" />
              <div className="text-white/60 text-[9px] uppercase tracking-widest font-mono">Gerado {format(now,"d MMM",{locale:pt})}</div>
            </div>
            <h1 className="text-2xl font-black capitalize leading-none">{monthLabel}</h1>
            <div className="text-xs font-semibold text-white/60 mt-2 font-mono">
              Património: <SensitiveValue>{formatCurrency(netWorth)}</SensitiveValue>
            </div>
          </div>
          {[
            {label:"Receitas",v:income},
            {label:"Despesas",v:expense},
            {label:"Poupança",v:savings},
            {label:"Investido",v:investment},
            {label:"Saldo",v:balance},
          ].map((k,i)=>(
            <div key={i} className="flex-1 p-6 flex flex-col justify-center">
              <div className="text-white/60 text-[10px] font-bold uppercase tracking-[0.2em] mb-1 font-mono">{k.label}</div>
              <div className="text-xl font-black font-mono tracking-tight">
                <SensitiveValue>{k.v < 0 ? "-" : ""}{formatCurrency(Math.abs(k.v))}</SensitiveValue>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-secondary/50 rounded-xl p-1">
        {[
          { id: "resumo", label: "Resumo", icon: FileText },
          { id: "categorias", label: "Por Categoria", icon: Layers },
          { id: "contas", label: "Por Conta", icon: Wallet },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cn("flex-1 flex items-center justify-center gap-1.5 py-1.5 text-sm font-semibold rounded-lg transition-all",
              tab === t.id ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground")}>
            <t.icon className="h-3.5 w-3.5" />{t.label}
          </button>
        ))}
      </div>

      {tab === "resumo" && <>

      {/* Daily chart + Category pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl glass-panel p-5">
          <h3 className="font-bold text-sm mb-1">Gastos Diários</h3>
          <p className="text-xs text-muted-foreground mb-4">Distribuição ao longo do mês</p>
          <div className="h-44">
            <SafeResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData.filter(d => d.expense > 0 || d.income > 0)}>
                <XAxis dataKey="day" tick={{fontSize:9}} axisLine={false} tickLine={false} className="text-muted-foreground"/>
                <YAxis hide/>
                <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />} />
                <Bar dataKey="expense" name="Despesa" fill="#ef4444" radius={[3,3,0,0]} isAnimationActive={false}/>
                <Bar dataKey="income" name="Receita" fill="#10b981" radius={[3,3,0,0]} isAnimationActive={false}/>
              </BarChart>
            </SafeResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl glass-panel p-5">
          <h3 className="font-bold text-sm mb-1">Por Categoria</h3>
          <p className="text-xs text-muted-foreground mb-3">Distribuição das despesas</p>
          <div className="h-28 mb-3">
            <SafeResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={topCategories.slice(0,6)} dataKey="amount" cx="50%" cy="50%" outerRadius={50} innerRadius={25} paddingAngle={2} isAnimationActive={false}>
                  {topCategories.slice(0,6).map((c,i)=><Cell key={i} fill={c.color}/>)}
                </Pie>
                <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />} />
              </PieChart>
            </SafeResponsiveContainer>
          </div>
          {topCategories.slice(0,4).map((cat,i)=>(
            <div key={i} className="flex items-center gap-2 mb-1.5">
              <div className="w-2 h-2 rounded-full" style={{background:cat.color}}/>
              <span className="text-xs flex-1 truncate">{cat.name}</span>
              <span className="text-xs font-black font-mono" style={{color:cat.color}}>{expense>0?((cat.amount/expense)*100).toFixed(0):0}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Transactions table */}
      <div className="rounded-2xl glass-panel p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-sm">Todas as Transações</h3>
          <span className="text-xs text-muted-foreground">{monthTxs.length} transações</span>
        </div>
        {monthTxs.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">Sem transações neste mês</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/40">
                  {["Data","Descrição","Categoria","Tipo","Valor"].map(h=>(
                    <th key={h} className={cn("py-2.5 text-[11px] text-muted-foreground font-semibold uppercase tracking-wider",h==="Valor"?"text-right":"text-left")}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/20">
                {[...monthTxs].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).map((tx,i)=>{
                  const isExp = tx.type === "expense"
                  const color = tx.type==="income"?"#10b981":tx.type==="expense"?"#ef4444":tx.type==="savings"?"#f59e0b":"#6366f1"
                  const label = tx.type==="income"?"Receita":tx.type==="expense"?"Despesa":tx.type==="savings"?"Poupança":"Investimento"
                  return(
                    <tr key={i} className="hover:bg-secondary/20 transition-colors">
                      <td className="py-2.5 text-xs text-muted-foreground whitespace-nowrap">{format(parseISO(tx.date),"d MMM",{locale:pt})}</td>
                      <td className="py-2.5 font-medium max-w-48 truncate pr-4">{tx.description}</td>
                      <td className="py-2.5">
                        <span className="text-xs px-2 py-0.5 rounded-lg font-medium" style={{background:getCategoryColor(tx.category)+"15",color:getCategoryColor(tx.category)}}>
                          {getCategoryName(tx.category)}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <span className="text-xs font-semibold" style={{color}}>{label}</span>
                      </td>
                      <td className="py-2.5 text-right font-black font-mono whitespace-nowrap" style={{color}}>
                        <SensitiveValue>{isExp?"-":"+"}{formatCurrency(tx.amount)}</SensitiveValue>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>}

      {tab === "categorias" && (
        <CategoriaReport transactions={monthTxs} categories={categories} formatCurrency={formatCurrency} />
      )}

      {tab === "contas" && (
        <ContaReport transactions={monthTxs} accounts={accounts} formatCurrency={formatCurrency} />
      )}
    </div>
  )
}

function CategoriaReport({
  transactions,
  categories,
  formatCurrency,
}: {
  transactions: Transaction[]
  categories: Category[]
  formatCurrency: (v: number) => string
}) {
  const [tipo, setTipo] = useState<"expense" | "income">("expense")
  const filtered = transactions.filter(t => t.type === tipo)
  const total = filtered.reduce((s, t) => s + t.amount, 0)

  const map = filtered.reduce<Record<string, number>>((acc, t) => {
    acc[t.category] = (acc[t.category] || 0) + t.amount
    return acc
  }, {})
  const byCat = Object.entries(map)
    .map(([id, amount]) => ({
      id,
      amount,
      name: categories.find(c => c.id === id)?.name || "Outros",
      color: categories.find(c => c.id === id)?.color || "#94a3b8",
      pct: total > 0 ? (amount / total) * 100 : 0,
      count: filtered.filter(t => t.category === id).length,
    }))
    .sort((a, b) => b.amount - a.amount)

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {([{ v: "expense", l: "Despesas" }, { v: "income", l: "Receitas" }] as const).map(o => (
          <button key={o.v} onClick={() => setTipo(o.v)}
            className={cn("px-4 py-2 rounded-xl text-sm font-semibold border transition-all",
              tipo === o.v ? "bg-primary text-white border-primary" : "border-border/50 text-muted-foreground hover:bg-secondary/50")}>
            {o.l}
          </button>
        ))}
      </div>
      {byCat.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground text-sm">Sem dados para este mês</div>
      ) : (
        <div className="rounded-2xl glass-panel overflow-hidden">
          <div className="px-5 py-3 border-b border-border/30 grid grid-cols-12 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
            <span className="col-span-5">Categoria</span>
            <span className="col-span-3 text-right">Valor</span>
            <span className="col-span-2 text-right">%</span>
            <span className="col-span-2 text-right">Nº</span>
          </div>
          {byCat.map((c, i) => (
            <div key={i} className="px-5 py-3 border-b border-border/20 last:border-0 grid grid-cols-12 items-center hover:bg-secondary/20 transition-colors">
              <div className="col-span-5 flex items-center gap-2">
                <div className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: c.color }} />
                <span className="text-sm font-semibold truncate">{c.name}</span>
              </div>
              <span className="col-span-3 text-right text-sm font-black font-mono">
                <SensitiveValue>{formatCurrency(c.amount)}</SensitiveValue>
              </span>
              <div className="col-span-2 flex flex-col items-end gap-1">
                <span className="text-xs font-bold">{c.pct.toFixed(1)}%</span>
                <div className="w-12 h-1 bg-secondary rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${c.pct}%`, background: c.color }} />
                </div>
              </div>
              <span className="col-span-2 text-right text-xs text-muted-foreground">{c.count}×</span>
            </div>
          ))}
          <div className="px-5 py-3 bg-secondary/60 grid grid-cols-12 items-center border-t border-border/40">
            <span className="col-span-5 text-sm font-bold">Total</span>
            <span className="col-span-3 text-right text-sm font-black font-mono"><SensitiveValue>{formatCurrency(total)}</SensitiveValue></span>
            <span className="col-span-2 text-right text-xs font-bold">100%</span>
            <span className="col-span-2 text-right text-xs text-muted-foreground">{filtered.length}×</span>
          </div>
        </div>
      )}
    </div>
  )
}

function ContaReport({
  transactions,
  accounts,
  formatCurrency,
}: {
  transactions: Transaction[]
  accounts: Account[]
  formatCurrency: (v: number) => string
}) {
  const byAccount = accounts.map(acc => {
    const txs = transactions.filter(t => t.accountId === acc.id)
    const income = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
    const expense = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
    const savings = txs.filter(t => t.type === "savings").reduce((s, t) => s + t.amount, 0)
    const investment = txs.filter(t => t.type === "investment").reduce((s, t) => s + t.amount, 0)
    return { ...acc, income, expense, savings, investment, net: income - expense - savings - investment, count: txs.length }
  }).filter(a => a.count > 0).sort((a, b) => b.count - a.count)

  if (byAccount.length === 0) return (
    <div className="py-16 text-center text-muted-foreground text-sm">Sem transações este mês</div>
  )

  return (
    <div className="space-y-3">
      {byAccount.map((acc, i) => (
        <div key={i} className="rounded-2xl glass-panel p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ background: acc.color + "20" }}>
                <Wallet className="h-4 w-4" style={{ color: acc.color }} />
              </div>
              <div>
                <div className="font-bold">{acc.name}</div>
                <div className="text-xs text-muted-foreground">{acc.count} transações este mês</div>
              </div>
            </div>
            <div className={cn("text-lg font-black font-mono", acc.net >= 0 ? "text-emerald-500" : "text-red-500")}>
              <SensitiveValue>{acc.net >= 0 ? "+" : ""}{formatCurrency(acc.net)}</SensitiveValue>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-3">
            {[
              { label: "Receita", value: acc.income, color: "#10b981" },
              { label: "Despesa", value: acc.expense, color: "#ef4444" },
              { label: "Poupança", value: acc.savings, color: "#f59e0b" },
              { label: "Investimento", value: acc.investment, color: "#6366f1" },
            ].map((s, j) => (
              <div key={j} className="text-center p-2 rounded-xl bg-secondary/60">
                <div className="text-[10px] text-muted-foreground mb-0.5">{s.label}</div>
                <div className="text-sm font-black" style={{ color: s.color }}>
                  <SensitiveValue>{formatCurrency(s.value)}</SensitiveValue>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
