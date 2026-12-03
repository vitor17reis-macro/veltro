"use client"

import { useState, useMemo, useCallback, memo } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { parseISO, startOfMonth, endOfMonth, isWithinInterval } from "date-fns"
import { TrendingDown, AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import { CategoryIcon } from "@/components/ui/category-icon"
import type { Category } from "@/lib/types"

// ── Cartão de categoria memoizado — só re-renderiza se os seus dados mudarem ──
const BudgetCard = memo(function BudgetCard({
  cat, spent, limit, localValue, isSaving, isFocused,
  onInputChange, onFocus, onBlur, onKeyDown, formatCurrency,
}: {
  cat: Category
  spent: number
  limit: number
  localValue: string
  isSaving: boolean
  isFocused: boolean
  onInputChange: (val: string) => void
  onFocus: () => void
  onBlur: () => void
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void
  formatCurrency: (v: number) => string
}) {
  const pct      = limit > 0 ? (spent / limit) * 100 : 0
  const isOver   = limit > 0 && spent > limit
  const isNear   = !isOver && limit > 0 && pct > 80

  return (
    <div className={cn(
      "rounded-2xl border transition-all duration-200",
      isOver    ? "border-red-500/30 bg-red-500/[0.025]"
      : isNear  ? "border-amber-500/25 bg-amber-500/[0.025]"
      : isFocused ? "border-primary/40 bg-primary/[0.02] shadow-sm"
      : "glass-panel hover:border-border/70 hover:shadow-sm"
    )}>
      {/* Linha principal */}
      <div className="p-4">
        <div className="flex items-center gap-4">
          {/* Ícone */}
          <div className="h-11 w-11 rounded-2xl flex items-center justify-center flex-shrink-0"
            style={{ background: cat.color + "18" }}>
            <CategoryIcon iconId={cat.icon || "tag"} className="h-5 w-5" style={{ color: cat.color }} />
          </div>

          {/* Nome + status — flex-1 com min-w-0 garante truncagem */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-sm font-bold leading-tight truncate">{cat.name}</span>
              {isOver && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-600 font-bold uppercase flex-shrink-0">
                  Acima
                </span>
              )}
              {isNear && !isOver && (
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 font-bold uppercase flex-shrink-0">
                  Próximo
                </span>
              )}
            </div>
            {/* Valores */}
            {limit > 0 ? (
              <div className="text-xs font-mono text-muted-foreground leading-snug">
                <span className={cn("font-bold", isOver ? "text-red-500" : isNear ? "text-amber-500" : "text-foreground")}>
                  {formatCurrency(spent)}
                </span>
                <span className="text-border/80 mx-1.5">/</span>
                <span>{formatCurrency(limit)}</span>
                <span className={cn("ml-2 font-black", isOver ? "text-red-500" : isNear ? "text-amber-500" : "text-muted-foreground")}>
                  {pct.toFixed(0)}%
                </span>
              </div>
            ) : spent > 0 ? (
              <div className="text-xs text-muted-foreground font-mono">{formatCurrency(spent)} gasto · sem limite</div>
            ) : (
              <div className="text-xs text-muted-foreground/60">Sem gastos este mês</div>
            )}
          </div>

          {/* Input — largura fixa, nunca comprime o nome */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium select-none">€</span>
              <input
                type="number"
                value={localValue}
                onChange={e => onInputChange(e.target.value)}
                onFocus={onFocus}
                onBlur={onBlur}
                onKeyDown={onKeyDown}
                placeholder="—"
                className={cn(
                  "w-28 pl-7 pr-3 py-2.5 text-sm rounded-xl border bg-secondary/40",
                  "focus:outline-none focus:ring-2 focus:ring-primary/25 font-mono text-right transition-all",
                  isFocused ? "border-primary/50 bg-background" : "border-border/50"
                )}
              />
            </div>
            {isSaving && (
              <div className="h-5 w-5 flex items-center justify-center flex-shrink-0">
                <div className="h-4 w-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
              </div>
            )}
          </div>
        </div>

        {/* Barra de progresso */}
        {limit > 0 && (
          <div className="mt-3.5">
            <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.min(pct, 100)}%`,
                  background: isOver
                    ? "linear-gradient(90deg, #f97316, #ef4444)"
                    : isNear
                    ? "linear-gradient(90deg, #f59e0b, #f97316)"
                    : `linear-gradient(90deg, ${cat.color}cc, ${cat.color})`,
                }}
              />
            </div>
            {isOver && (
              <div className="flex items-center gap-1 mt-1.5 text-[10px] text-red-500">
                <TrendingDown className="h-3 w-3 flex-shrink-0" />
                <span className="font-semibold">{formatCurrency(spent - limit)} acima do limite</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
})

export function BudgetManager() {
  const { categories, budgets, updateBudget, transactions } = useFinance()
  const { formatCurrency } = useCurrency()
  const { toast } = useToast()

  const [saving,      setSaving]      = useState<string | null>(null)
  const [localLimits, setLocalLimits] = useState<Record<string, string>>({})
  const [focusedId,   setFocusedId]   = useState<string | null>(null)

  // ── Mapa de gastos mensais — só recalcula quando transactions mudam ──
  const monthlySpending = useMemo(() => {
    const now   = new Date()
    const start = startOfMonth(now), end = endOfMonth(now)
    const map: Record<string, number> = {}
    transactions.forEach(t => {
      if (t.type !== "expense") return
      try {
        if (!isWithinInterval(parseISO(t.date), { start, end })) return
      } catch { return }
      map[t.category] = (map[t.category] || 0) + t.amount
    })
    return map
  }, [transactions])

  // ── Mapa de limites — só recalcula quando budgets mudam ──
  const budgetLimitMap = useMemo(() => {
    const map: Record<string, number> = {}
    budgets.forEach(b => { map[b.categoryId] = b.limit })
    return map
  }, [budgets])

  const getBudget = useCallback((catId: string) => budgetLimitMap[catId] || 0, [budgetLimitMap])

  const getLimit = useCallback((catId: string) => {
    if (localLimits[catId] !== undefined) return localLimits[catId]
    const b = getBudget(catId)
    return b > 0 ? b.toString() : ""
  }, [localLimits, getBudget])

  const handleSave = useCallback(async (catId: string) => {
    const raw = localLimits[catId]
    if (raw === undefined) return
    const val = parseFloat(raw)
    // Um limite de orçamento negativo não tem significado (percentagem de gasto ficaria negativa/inválida) — trata-se como 0 (sem limite), tal como um valor inválido.
    setSaving(catId)
    try {
      await updateBudget(catId, (isNaN(val) || val < 0) ? 0 : val)
      setLocalLimits(l => { const n = { ...l }; delete n[catId]; return n })
      toast({ title: "Orçamento guardado" })
    } finally { setSaving(null) }
  }, [localLimits, updateBudget, toast])

  // ── Categorias de despesa ordenadas — só recalcula quando necessário ──
  const expenseCategories = useMemo(
    () => categories.filter(c => c.type === "expense"),
    [categories]
  )

  const categoriesWithData = useMemo(() =>
    expenseCategories
      .map(c => ({ ...c, spent: monthlySpending[c.id] || 0, limit: getBudget(c.id) }))
      .sort((a, b) => {
        if (a.limit > 0 && b.limit > 0) return (b.spent / b.limit) - (a.spent / a.limit)
        if (a.limit > 0) return -1
        if (b.limit > 0) return 1
        return b.spent - a.spent
      }),
  [expenseCategories, monthlySpending, getBudget])

  // ── KPIs — derivados do mapa já computado ──
  const { totalBudgeted, totalSpent, overBudget, withinBudget } = useMemo(() => {
    let totalBudgeted = 0, totalSpent = 0, overBudget = 0, withinBudget = 0
    expenseCategories.forEach(c => {
      const limit = getBudget(c.id)
      const spent = monthlySpending[c.id] || 0
      totalBudgeted += limit
      totalSpent    += spent
      if (limit > 0) {
        if (spent > limit) overBudget++
        else withinBudget++
      }
    })
    return { totalBudgeted, totalSpent, overBudget, withinBudget }
  }, [expenseCategories, monthlySpending, getBudget])

  // Handlers estáveis por categoria
  const makeHandlers = useCallback((catId: string) => ({
    onInputChange: (val: string) => setLocalLimits(l => ({ ...l, [catId]: val })),
    onFocus:  () => setFocusedId(catId),
    onBlur:   () => { setFocusedId(null); handleSave(catId) },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") e.currentTarget.blur() },
  }), [handleSave])

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-bold text-base">Orçamentos Mensais</h3>
        <p className="text-xs text-muted-foreground">Define limites de gasto por categoria · guarda ao sair do campo</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: "Total Orçamentado", value: formatCurrency(totalBudgeted), color: "#6366f1" },
          { label: "Gasto Este Mês",    value: formatCurrency(totalSpent),    color: totalSpent > totalBudgeted && totalBudgeted > 0 ? "#ef4444" : "#10b981" },
          { label: "Dentro do Limite",  value: `${withinBudget} cat.`,        color: "#10b981" },
          { label: "Acima do Limite",   value: `${overBudget} cat.`,          color: overBudget > 0 ? "#ef4444" : "#10b981" },
        ].map((s, i) => (
          <div key={i} className="rounded-2xl glass-panel p-4">
            <div className="text-[10px] text-muted-foreground uppercase tracking-widest mb-1.5 leading-tight">{s.label}</div>
            <div className="text-lg font-black font-mono leading-none" style={{ color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Barra global */}
      {totalBudgeted > 0 && (
        <div className="rounded-2xl glass-panel p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-muted-foreground">Progresso Global</span>
            <span className={cn("text-xs font-black font-mono", totalSpent > totalBudgeted ? "text-red-500" : "text-emerald-500")}>
              {formatCurrency(totalSpent)} / {formatCurrency(totalBudgeted)}
            </span>
          </div>
          <div className="h-2 bg-secondary rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700" style={{
              width: `${Math.min((totalSpent / totalBudgeted) * 100, 100)}%`,
              background: totalSpent > totalBudgeted
                ? "linear-gradient(90deg,#f97316,#ef4444)"
                : totalSpent > totalBudgeted * 0.8
                ? "linear-gradient(90deg,#f59e0b,#f97316)"
                : "linear-gradient(90deg,#10b981,#059669)",
            }} />
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground mt-1.5">
            <span>{((totalSpent / totalBudgeted) * 100).toFixed(0)}% utilizado</span>
            <span>
              {totalSpent <= totalBudgeted
                ? `${formatCurrency(totalBudgeted - totalSpent)} disponível`
                : `${formatCurrency(totalSpent - totalBudgeted)} acima`}
            </span>
          </div>
        </div>
      )}

      {/* Lista */}
      <div className="space-y-2">
        {categoriesWithData.map(cat => {
          const handlers = makeHandlers(cat.id)
          return (
            <BudgetCard
              key={cat.id}
              cat={cat}
              spent={cat.spent}
              limit={cat.limit}
              localValue={getLimit(cat.id)}
              isSaving={saving === cat.id}
              isFocused={focusedId === cat.id}
              formatCurrency={formatCurrency}
              {...handlers}
            />
          )
        })}
      </div>

      {categoriesWithData.length === 0 && (
        <div className="flex flex-col items-center justify-center py-10 border-2 border-dashed border-border/30 rounded-2xl text-muted-foreground">
          <AlertTriangle className="h-8 w-8 mb-2 opacity-20" />
          <p className="text-sm">Sem categorias de despesa</p>
        </div>
      )}
    </div>
  )
}
