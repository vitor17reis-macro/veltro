"use client"

import { useState, useMemo, Fragment } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { CategoryIcon } from "@/components/ui/category-icon"
import type { Transaction } from "@/lib/types"
import { format, parseISO, isWithinInterval, startOfDay, endOfDay } from "date-fns"
import { pt } from "date-fns/locale"
import { Search, Undo2, X, ArrowUpDown, ArrowUp, ArrowDown, Pencil, Filter, Check } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TransactionForm } from "@/features/transactions/components/transaction-form"

const TYPE_CONFIG = {
  income:     { label: "Receita",       color: "var(--income)" },
  expense:    { label: "Despesa",       color: "var(--expense)" },
  investment: { label: "Investimento",  color: "var(--investment)" },
  savings:    { label: "Poupança",      color: "var(--savings)" },
  transfer:   { label: "Transferência", color: "var(--accent)" },
}

const TYPE_FILTERS = [
  { value: "all",        label: "Todas",      color: "var(--foreground)" },
  { value: "income",     label: "Receitas",   color: "var(--income)" },
  { value: "expense",    label: "Despesas",   color: "var(--expense)" },
  { value: "investment", label: "Invest.",    color: "var(--investment)" },
  { value: "savings",    label: "Poupança",   color: "var(--savings)" },
  { value: "transfer",   label: "Transfer.",  color: "var(--accent)" },
]

type SortField = "date" | "amount" | "category" | "type"

function SortHeader({
  field,
  label,
  align = "left",
  sortBy,
  sortDir,
  onSort,
}: {
  field: SortField
  label: string
  align?: "left" | "right"
  sortBy: SortField
  sortDir: "asc" | "desc"
  onSort: (field: SortField) => void
}) {
  return (
    <button
      onClick={() => onSort(field)}
      className={cn(
        "flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors",
        align === "right" && "ml-auto"
      )}
    >
      {label}
      {sortBy === field
        ? sortDir === "desc"
          ? <ArrowDown className="h-3 w-3 text-primary" />
          : <ArrowUp className="h-3 w-3 text-primary" />
        : <ArrowUpDown className="h-3 w-3 opacity-25" />}
    </button>
  )
}

function TxRow({
  tx,
  isSelected,
  catIconId,
  catColor,
  catName,
  accountName,
  formatCurrency,
  onToggleSelect,
  onEdit,
  onReverse,
}: {
  tx: Transaction
  isSelected: boolean
  catIconId: string
  catColor: string
  catName: string
  accountName: string
  formatCurrency: (v: number) => string
  onToggleSelect: (id: string) => void
  onEdit: (tx: Transaction) => void
  onReverse: (id: string) => void
}) {
  const config = TYPE_CONFIG[tx.type as keyof typeof TYPE_CONFIG] || TYPE_CONFIG.expense
  return (
    <tr className={cn("group border-b border-border/30 last:border-0 transition-colors",
      isSelected ? "bg-primary/[0.06]" : "hover:bg-secondary/20")}>
      <td className="w-10 py-3 pl-4">
        <button onClick={() => onToggleSelect(tx.id)}
          className={cn("h-4 w-4 rounded-[5px] border flex items-center justify-center transition-all",
            isSelected ? "bg-primary border-primary" : "border-border/60 hover:border-primary/50")}>
          {isSelected && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
        </button>
      </td>
      <td className="py-3 pr-3 min-w-[220px]">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: `color-mix(in srgb, ${catColor} 15%, transparent)` }}>
            <CategoryIcon iconId={catIconId} className="h-3.5 w-3.5" style={{ color: catColor }} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold leading-tight truncate">{tx.description}</div>
            {tx.notes && <div className="text-[11px] text-muted-foreground truncate max-w-64">{tx.notes}</div>}
          </div>
        </div>
      </td>
      <td className="py-3 pr-3 whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-full"
          style={{ background: `color-mix(in srgb, ${catColor} 12%, transparent)`, color: catColor }}>
          {catName}
        </span>
      </td>
      <td className="py-3 pr-3 text-xs text-muted-foreground whitespace-nowrap font-mono tabular-nums">
        {format(parseISO(tx.date), "d MMM yyyy", { locale: pt })}
      </td>
      <td className="py-3 pr-3 text-xs text-muted-foreground whitespace-nowrap">
        {accountName}
      </td>
      <td className="py-3 pr-3">
        {tx.tags && (
          <div className="flex items-center gap-1 flex-wrap max-w-40">
            {tx.tags.split(",").filter((t: string) => t.trim()).slice(0, 3).map((tag: string, i: number) => (
              <span key={i} className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground font-medium">#{tag.trim()}</span>
            ))}
          </div>
        )}
      </td>
      <td className="py-3 pr-3 text-right whitespace-nowrap">
        <span className="text-sm font-black font-mono tabular-nums" style={{ color: config.color }}>
          <SensitiveValue>{tx.type === "expense" ? "-" : tx.type === "transfer" ? "" : "+"}{formatCurrency(tx.amount)}</SensitiveValue>
        </span>
      </td>
      <td className="py-3 pr-4">
        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity justify-end">
          <button onClick={() => onEdit(tx)}
            className="h-7 w-7 flex items-center justify-center rounded-full border border-border/50 text-muted-foreground hover:text-blue-500 hover:border-blue-500/40 hover:bg-blue-500/5 transition-all">
            <Pencil className="h-3 w-3" />
          </button>
          <button onClick={() => onReverse(tx.id)}
            className="h-7 w-7 flex items-center justify-center rounded-full border border-border/50 text-muted-foreground hover:text-red-500 hover:border-red-500/40 hover:bg-red-500/5 transition-all">
            <Undo2 className="h-3 w-3" />
          </button>
        </div>
      </td>
    </tr>
  )
}

function GroupHeaderRow({
  month,
  txs,
  formatCurrency,
}: {
  month: string
  txs: Transaction[]
  formatCurrency: (v: number) => string
}) {
  const mIncome = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
  const mExpense = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
  return (
    <tr>
      <td colSpan={8} className="pt-5 pb-1.5 px-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground capitalize">{month}</span>
          <div className="flex-1 h-px bg-border/40" />
          <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums flex-shrink-0">
            {mIncome > 0 && <span style={{ color: "var(--income)" }} className="font-bold whitespace-nowrap">+<SensitiveValue>{formatCurrency(mIncome)}</SensitiveValue></span>}
            {mExpense > 0 && <span style={{ color: "var(--expense)" }} className="font-bold whitespace-nowrap">-<SensitiveValue>{formatCurrency(mExpense)}</SensitiveValue></span>}
          </div>
        </div>
      </td>
    </tr>
  )
}

export function HistoryView() {
  const { transactions, categories, accounts, reverseTransaction, reverseTransactions } = useFinance()
  const { formatCurrency } = useCurrency()
  const { toast } = useToast()

  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [sortBy, setSortBy] = useState<SortField>("date")
  const [sortDir, setSortDir] = useState<"asc"|"desc">("desc")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [toReverse, setToReverse] = useState<string|null>(null)
  const [bulkReverse, setBulkReverse] = useState(false)
  const [toEdit, setToEdit] = useState<Transaction|null>(null)
  const [isReversing, setIsReversing] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [visibleLimit, setVisibleLimit] = useState(50)

  const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || "Outros"
  const getCategoryColor = (id: string) => categories.find(c => c.id === id)?.color || "#888"
  const getCategoryIconId = (id: string) => categories.find(c => c.id === id)?.icon || "tag"
  const getAccountName = (id?: string) => id ? (accounts.find(a => a.id === id)?.name || "Conta") : "—"

  const toggleSort = (field: typeof sortBy) => {
    if (sortBy === field) setSortDir(d => d === "asc" ? "desc" : "asc")
    else { setSortBy(field); setSortDir(field === "category" || field === "type" ? "asc" : "desc") }
  }

  const filtered = useMemo(() => {
    const resolveCategoryName = (id: string) => categories.find(c => c.id === id)?.name || "Outros"
    return transactions.filter(t => {
      const matchSearch = t.description.toLowerCase().includes(search.toLowerCase()) ||
        resolveCategoryName(t.category).toLowerCase().includes(search.toLowerCase())
      const matchType = typeFilter === "all" || t.type === typeFilter
      let matchDate = true
      if (dateFrom || dateTo) {
        try {
          const txDate = parseISO(t.date)
          if (dateFrom && dateTo) matchDate = isWithinInterval(txDate, { start: startOfDay(parseISO(dateFrom)), end: endOfDay(parseISO(dateTo)) })
          else if (dateFrom) matchDate = txDate >= startOfDay(parseISO(dateFrom))
          else if (dateTo) matchDate = txDate <= endOfDay(parseISO(dateTo))
        } catch { matchDate = true }
      }
      return matchSearch && matchType && matchDate
    }).sort((a, b) => {
      let valA: number | string, valB: number | string
      if (sortBy === "date") { valA = new Date(a.date).getTime(); valB = new Date(b.date).getTime() }
      else if (sortBy === "amount") { valA = a.amount; valB = b.amount }
      else if (sortBy === "category") { valA = resolveCategoryName(a.category).toLowerCase(); valB = resolveCategoryName(b.category).toLowerCase() }
      else { valA = a.type; valB = b.type }
      if (valA < valB) return sortDir === "asc" ? -1 : 1
      if (valA > valB) return sortDir === "asc" ? 1 : -1
      return 0
    })
  }, [transactions, search, typeFilter, sortBy, sortDir, dateFrom, dateTo, categories])

  const visibleFiltered = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit])

  const grouped = useMemo(() => {
    const g: Record<string, typeof filtered> = {}
    visibleFiltered.forEach(t => {
      const key = format(parseISO(t.date), "MMMM yyyy", { locale: pt })
      if (!g[key]) g[key] = []
      g[key].push(t)
    })
    return g
  }, [visibleFiltered])

  const typeCounts = useMemo(() => {
    const c: Record<string, number> = { all: transactions.length }
    for (const t of transactions) c[t.type] = (c[t.type] || 0) + 1
    return c
  }, [transactions])

  const stats = useMemo(() => {
    const income = filtered.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0)
    const expense = filtered.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0)
    return { income, expense, balance: income - expense, count: filtered.length }
  }, [filtered])

  const allVisibleIds = useMemo(() => filtered.map(t => t.id), [filtered])
  const allSelected = allVisibleIds.length > 0 && allVisibleIds.every(id => selected.has(id))
  const someSelected = selected.size > 0 && !allSelected

  const toggleSelectAll = () => {
    setSelected(() => {
      if (allSelected) return new Set()
      return new Set(allVisibleIds)
    })
  }

  const toggleSelectOne = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleReverse = async () => {
    if (!toReverse) return
    setIsReversing(true)
    try {
      await reverseTransaction(toReverse)
      toast({ title: "Transação revertida", description: "A transação foi removida e o saldo atualizado." })
    } catch {
      toast({ title: "Erro", description: "Não foi possível reverter.", variant: "destructive" })
    } finally {
      setIsReversing(false)
      setToReverse(null)
    }
  }

  const handleBulkReverse = async () => {
    setIsReversing(true)
    try {
      await reverseTransactions(Array.from(selected))
      toast({ title: `${selected.size} transações revertidas`, description: "Os saldos foram atualizados." })
      setSelected(new Set())
    } catch {
      toast({ title: "Erro", description: "Algumas transações não foram revertidas.", variant: "destructive" })
    } finally {
      setIsReversing(false)
      setBulkReverse(false)
    }
  }

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">

      <div>
        <h2 className="text-2xl font-black tracking-tight">Histórico</h2>
        <p className="text-sm text-muted-foreground">Todas as tuas transações registadas</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Transações", value: stats.count, isCount: true, accent: "var(--primary)" },
          { label: "Receitas", value: stats.income, accent: "var(--income)", color: "var(--income)" },
          { label: "Despesas", value: stats.expense, accent: "var(--expense)", color: "var(--expense)" },
          { label: "Saldo", value: Math.abs(stats.balance), neg: stats.balance < 0, accent: stats.balance >= 0 ? "var(--income)" : "var(--expense)", color: stats.balance >= 0 ? "var(--income)" : "var(--expense)" },
        ].map((s, i) => (
          <div key={i} className="rounded-2xl border border-border/50 bg-card/70 backdrop-blur-xl p-4 sm:p-5 transition-colors hover:border-border/80">
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1.5 w-1.5 rounded-full flex-shrink-0" style={{ background: s.accent }} />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</span>
            </div>
            <div className="text-xl sm:text-2xl font-black font-mono tabular-nums tracking-tight" style={s.color ? { color: s.color } : undefined}>
              {s.isCount ? s.value : <SensitiveValue>{s.neg ? "-" : ""}{formatCurrency(s.value as number)}</SensitiveValue>}
            </div>
          </div>
        ))}
      </div>

      {selected.size > 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/[0.06] backdrop-blur-xl px-4 py-2.5 animate-in fade-in slide-in-from-top-2 duration-200">
          <span className="text-sm font-semibold tabular-nums">{selected.size} selecionada{selected.size > 1 ? "s" : ""}</span>
          <div className="flex items-center gap-2">
            <button onClick={() => setSelected(new Set())}
              className="text-xs px-3 py-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-all">
              Limpar seleção
            </button>
            <button onClick={() => setBulkReverse(true)}
              className="text-xs px-3 py-1.5 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 font-semibold transition-all flex items-center gap-1.5">
              <Undo2 className="h-3 w-3" /> Reverter selecionadas
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border/50 bg-card/70 backdrop-blur-xl overflow-hidden shadow-sm">
        <div className="bg-card/80 backdrop-blur-xl border-b border-border/50 p-4 space-y-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Pesquisar por descrição ou categoria..."
                className="w-full pl-9 pr-8 py-2 text-sm rounded-full border border-border/50 bg-secondary/50 focus:bg-background/80 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all" />
              {search && <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" /></button>}
            </div>
            <button onClick={() => setShowFilters(f => !f)}
              className={cn("flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-semibold transition-all",
                showFilters ? "bg-primary/10 border-primary/30 text-primary" : "border-border/50 bg-secondary/40 text-muted-foreground hover:text-foreground hover:bg-secondary/70")}>
              <Filter className="h-3.5 w-3.5" /> Datas
              {(dateFrom || dateTo) && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {TYPE_FILTERS.map(f => (
              <button key={f.value} onClick={() => setTypeFilter(f.value)}
                className={cn("flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border transition-all",
                  typeFilter === f.value
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "border-border/50 bg-secondary/30 text-muted-foreground hover:text-foreground hover:bg-secondary/60")}>
                {f.value !== "all" && (
                  <span className="h-1.5 w-1.5 rounded-full flex-shrink-0"
                    style={{ background: typeFilter === f.value ? "currentColor" : f.color }} />
                )}
                {f.label}
                <span className={cn("text-[10px] font-mono tabular-nums px-1 rounded-full",
                  typeFilter === f.value ? "bg-primary-foreground/15 text-primary-foreground" : "text-muted-foreground/70")}>
                  {typeCounts[f.value] || 0}
                </span>
              </button>
            ))}
          </div>

          {showFilters && (
            <div className="flex items-center gap-3 flex-wrap pt-2.5 border-t border-border/40 animate-in fade-in slide-in-from-top-2 duration-200">
              <span className="text-xs font-medium text-muted-foreground">De</span>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                className="text-xs px-3 py-1.5 rounded-full border border-border/50 bg-secondary/50 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all" />
              <span className="text-xs font-medium text-muted-foreground">até</span>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                className="text-xs px-3 py-1.5 rounded-full border border-border/50 bg-secondary/50 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all" />
              {(dateFrom || dateTo) && (
                <button onClick={() => { setDateFrom(""); setDateTo("") }}
                  className="text-xs px-3 py-1.5 rounded-full border border-border/50 text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all flex items-center gap-1">
                  <X className="h-3 w-3" /> Limpar
                </button>
              )}
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
            <Search className="h-10 w-10 mb-3 opacity-20" />
            <p className="font-semibold">Sem transações</p>
            <p className="text-sm mt-1">Tenta ajustar os filtros</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead className="sticky top-0 z-10 bg-card/85 backdrop-blur-xl">
                <tr className="border-b border-border/50">
                  <th className="w-10 py-3 pl-4">
                    <button onClick={toggleSelectAll}
                      className={cn("h-4 w-4 rounded-[5px] border flex items-center justify-center transition-all",
                        allSelected ? "bg-primary border-primary" : someSelected ? "bg-primary/40 border-primary" : "border-border/60 hover:border-primary/50")}>
                      {allSelected && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                    </button>
                  </th>
                  <th className="text-left py-3 pr-3"><SortHeader field="type" label="Descrição" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} /></th>
                  <th className="text-left py-3 pr-3"><SortHeader field="category" label="Categoria" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} /></th>
                  <th className="text-left py-3 pr-3"><SortHeader field="date" label="Data" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} /></th>
                  <th className="text-left py-3 pr-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Conta</th>
                  <th className="text-left py-3 pr-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Tags</th>
                  <th className="text-right py-3 pr-3"><SortHeader field="amount" label="Valor" align="right" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} /></th>
                  <th className="w-20 py-3 pr-4" />
                </tr>
              </thead>
              <tbody>
                {sortBy === "date" ? (
                  Object.entries(grouped).map(([month, txs]) => (
                    <Fragment key={month}>
                      <GroupHeaderRow month={month} txs={txs} formatCurrency={formatCurrency} />
                      {txs.map((tx) => (
                        <TxRow
                          key={tx.id}
                          tx={tx}
                          isSelected={selected.has(tx.id)}
                          catIconId={getCategoryIconId(tx.category)}
                          catColor={getCategoryColor(tx.category)}
                          catName={getCategoryName(tx.category)}
                          accountName={getAccountName(tx.accountId)}
                          formatCurrency={formatCurrency}
                          onToggleSelect={toggleSelectOne}
                          onEdit={setToEdit}
                          onReverse={setToReverse}
                        />
                      ))}
                    </Fragment>
                  ))
                ) : (
                  visibleFiltered.map(tx => (
                    <TxRow
                      key={tx.id}
                      tx={tx}
                      isSelected={selected.has(tx.id)}
                      catIconId={getCategoryIconId(tx.category)}
                      catColor={getCategoryColor(tx.category)}
                      catName={getCategoryName(tx.category)}
                      accountName={getAccountName(tx.accountId)}
                      formatCurrency={formatCurrency}
                      onToggleSelect={toggleSelectOne}
                      onEdit={setToEdit}
                      onReverse={setToReverse}
                    />
                  ))
                )}
              </tbody>
            </table>
            {filtered.length > visibleLimit && (
              <div className="p-3 border-t border-border/50 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit(l => l + 50)}
                  className="h-8 px-4 rounded-lg border border-border/60 bg-secondary/40 hover:bg-secondary text-xs font-medium text-foreground transition-colors tabular-nums"
                >
                  Carregar mais ({filtered.length - visibleLimit} restantes)
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog open={!!toEdit} onOpenChange={o => !o && setToEdit(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Editar Transação</DialogTitle></DialogHeader>
          {toEdit && <TransactionForm initialData={toEdit} onSuccess={() => setToEdit(null)} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toReverse}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reverter transação?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação irá remover a transação e ajustar o saldo da conta.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setToReverse(null)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleReverse} disabled={isReversing} className="bg-red-500 hover:bg-red-600">
              {isReversing ? "A reverter..." : "Reverter"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkReverse}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reverter {selected.size} transações?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação irá remover todas as transações selecionadas e ajustar os saldos das contas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setBulkReverse(false)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkReverse} disabled={isReversing} className="bg-red-500 hover:bg-red-600">
              {isReversing ? "A reverter..." : "Reverter todas"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
