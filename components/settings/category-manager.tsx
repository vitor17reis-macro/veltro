"use client"

import { useState, useMemo, useCallback, memo } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { parseISO, startOfMonth, endOfMonth, isWithinInterval } from "date-fns"
import {
  Plus, Trash2, Pencil, Search, Check, Tag,
  Utensils, Car, Home, ShoppingBag, HeartPulse, GraduationCap,
  Plane, Wifi, Smartphone, Gift, Coffee, Fuel, Bus, Dumbbell,
  Music, Film, Gamepad2, Book, Briefcase, Baby, PawPrint, Scissors,
  Shirt, Plug, Wrench, Stethoscope, Pill, Banknote, Receipt, Wallet,
  Landmark, Droplet, Zap, Train, Bike, Umbrella, CreditCard, Percent,
  Building, Trees, ParkingCircle, Pizza, ShoppingCart, Tv, Globe, Star,
  TrendingUp, X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { CategoryIcon } from "@/components/ui/category-icon"
import type { Category } from "@/lib/types"

const ICONS = [
  { id: "utensils",       icon: Utensils },     { id: "car",          icon: Car },
  { id: "home",           icon: Home },         { id: "shopping-bag", icon: ShoppingBag },
  { id: "heart-pulse",    icon: HeartPulse },   { id: "graduation-cap", icon: GraduationCap },
  { id: "plane",          icon: Plane },        { id: "wifi",         icon: Wifi },
  { id: "smartphone",     icon: Smartphone },   { id: "gift",         icon: Gift },
  { id: "coffee",         icon: Coffee },       { id: "fuel",         icon: Fuel },
  { id: "bus",            icon: Bus },          { id: "dumbbell",     icon: Dumbbell },
  { id: "music",          icon: Music },        { id: "film",         icon: Film },
  { id: "gamepad",        icon: Gamepad2 },     { id: "book",         icon: Book },
  { id: "briefcase",      icon: Briefcase },    { id: "baby",         icon: Baby },
  { id: "paw",            icon: PawPrint },     { id: "scissors",     icon: Scissors },
  { id: "shirt",          icon: Shirt },        { id: "plug",         icon: Plug },
  { id: "wrench",         icon: Wrench },       { id: "stethoscope",  icon: Stethoscope },
  { id: "pill",           icon: Pill },         { id: "banknote",     icon: Banknote },
  { id: "receipt",        icon: Receipt },      { id: "wallet",       icon: Wallet },
  { id: "landmark",       icon: Landmark },     { id: "droplet",      icon: Droplet },
  { id: "zap",            icon: Zap },          { id: "train",        icon: Train },
  { id: "bike",           icon: Bike },         { id: "umbrella",     icon: Umbrella },
  { id: "credit-card",    icon: CreditCard },   { id: "percent",      icon: Percent },
  { id: "building",       icon: Building },     { id: "trees",        icon: Trees },
  { id: "parking",        icon: ParkingCircle },{ id: "pizza",        icon: Pizza },
  { id: "cart",           icon: ShoppingCart }, { id: "tv",           icon: Tv },
  { id: "globe",          icon: Globe },        { id: "star",         icon: Star },
  { id: "trending-up",    icon: TrendingUp },   { id: "tag",          icon: Tag },
]

const COLORS = [
  "#10b981","#059669","#0d9488","#0ea5e9","#3b82f6","#6366f1","#8b5cf6",
  "#a855f7","#ec4899","#ef4444","#f97316","#f59e0b","#eab308","#84cc16",
  "#64748b","#374151","#1e40af","#7c3aed","#be185d","#0f766e",
]

const EMPTY_FORM = { name: "", type: "expense" as "expense" | "income", color: COLORS[0], icon: "tag", isEssential: false }

// ── Row de categoria memoizada ────────────────────────────────
const CategoryRow = memo(function CategoryRow({
  cat, spend, totalSpend, onEdit, onDelete, formatCurrency,
}: {
  cat: Category
  spend: number
  totalSpend: number
  onEdit: () => void
  onDelete: () => void
  formatCurrency: (v: number) => string
}) {
  const pct  = totalSpend > 0 ? (spend / totalSpend) * 100 : 0
  return (
    <div className="group flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/30 transition-all border border-transparent hover:border-border/30">
      <div className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: cat.color + "18" }}>
        <CategoryIcon iconId={cat.icon || "tag"} className="h-4 w-4" style={{ color: cat.color }} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          {/* Permite quebra em 2 linhas para nomes longos */}
          <span className="text-sm font-semibold leading-snug break-words"
            style={{ wordBreak: "break-word", overflowWrap: "anywhere" }}>
            {cat.name}
          </span>
          {cat.isCustom && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold flex-shrink-0 leading-none">
              custom
            </span>
          )}
          {cat.isEssential && (
            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 font-bold flex-shrink-0 leading-none">
              essencial
            </span>
          )}
        </div>
        {spend > 0 ? (
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1 bg-secondary rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${pct}%`,
                  background: `linear-gradient(90deg, ${cat.color}99, ${cat.color})`,
                }} />
            </div>
            <span className="text-[10px] text-muted-foreground font-mono flex-shrink-0">
              {formatCurrency(spend)} · {pct.toFixed(0)}%
            </span>
          </div>
        ) : (
          <span className="text-[10px] text-muted-foreground/70">Sem gastos este mês</span>
        )}
      </div>
      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
        <button onClick={onEdit} aria-label="Editar categoria"
          className="h-7 w-7 flex items-center justify-center rounded-lg border border-border/50 text-muted-foreground hover:text-blue-500 hover:border-blue-500/30 hover:bg-blue-500/5 transition-all">
          <Pencil className="h-3 w-3" />
        </button>
        {cat.isCustom && (
          <button onClick={onDelete} aria-label="Apagar categoria"
            className="h-7 w-7 flex items-center justify-center rounded-lg border border-border/50 text-muted-foreground hover:text-red-500 hover:border-red-500/30 hover:bg-red-500/5 transition-all">
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  )
})

export function CategoryManager() {
  const { categories, addCategory, updateCategory, deleteCategory, transactions } = useFinance()
  const { formatCurrency } = useCurrency()
  const { toast } = useToast()

  const [search,     setSearch]     = useState("")
  const [filter,     setFilter]     = useState<"all" | "expense" | "income">("all")
  const [showForm,   setShowForm]   = useState(false)
  const [editingId,  setEditingId]  = useState<string | null>(null)
  const [form,       setForm]       = useState(EMPTY_FORM)
  const [loading,    setLoading]    = useState(false)
  const [deleteId,   setDeleteId]   = useState<string | null>(null)
  const [iconSearch, setIconSearch] = useState("")

  // ── Mapa de gastos do mês — um único useMemo para todas as categorias ──
  const spendMap = useMemo(() => {
    const now   = new Date()
    const start = startOfMonth(now), end = endOfMonth(now)
    const map: Record<string, number> = {}
    transactions.forEach(t => {
      if (t.type !== "expense") return
      try { if (!isWithinInterval(parseISO(t.date), { start, end })) return } catch { return }
      map[t.category] = (map[t.category] || 0) + t.amount
    })
    return map
  }, [transactions])

  const totalSpend = useMemo(
    () => Object.values(spendMap).reduce((s, v) => s + v, 0),
    [spendMap]
  )

  // Contagem total de txs por categoria (para receitas) — só recalcula com transactions
  const txCountMap = useMemo(() => {
    const map: Record<string, number> = {}
    transactions.forEach(t => { map[t.category] = (map[t.category] || 0) + 1 })
    return map
  }, [transactions])

  const filtered = useMemo(() =>
    categories.filter(c => {
      const matchSearch = c.name.toLowerCase().includes(search.toLowerCase())
      const matchFilter = filter === "all" || c.type === filter
      return matchSearch && matchFilter
    }),
  [categories, search, filter])

  const filteredIcons = useMemo(() =>
    iconSearch ? ICONS.filter(i => i.id.includes(iconSearch.toLowerCase())) : ICONS,
  [iconSearch])

  const expenseCategories = useMemo(() => filtered.filter(c => c.type === "expense"), [filtered])
  const incomeCategories  = useMemo(() => filtered.filter(c => c.type === "income"),  [filtered])

  const openEdit = useCallback((cat: Category) => {
    setForm({
      name: cat.name,
      type: cat.type === "income" ? "income" : "expense",
      color: cat.color,
      icon: cat.icon || "tag",
      isEssential: !!cat.isEssential,
    })
    setEditingId(cat.id)
    setShowForm(true)
  }, [])

  const openNew = useCallback(() => {
    setForm(EMPTY_FORM)
    setEditingId(null)
    setIconSearch("")
    setShowForm(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.name.trim()) return
    setLoading(true)
    try {
      if (editingId) {
        await updateCategory(editingId, form)
        toast({ title: "Categoria actualizada" })
      } else {
        await addCategory({ ...form, isCustom: true })
        toast({ title: "Categoria criada" })
      }
      setShowForm(false)
      setEditingId(null)
      setForm(EMPTY_FORM)
      setIconSearch("")
    } finally { setLoading(false) }
  }, [form, editingId, updateCategory, addCategory, toast])

  const handleDelete = useCallback(async (id: string) => {
    await deleteCategory(id)
    toast({ title: "Categoria eliminada" })
    setDeleteId(null)
  }, [deleteCategory, toast])

  const totalCategories  = categories.length
  const customCategories = useMemo(() => categories.filter(c => c.isCustom).length, [categories])

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-base">Categorias</h3>
          <p className="text-xs text-muted-foreground">
            {totalCategories} total · {customCategories} personalizadas
          </p>
        </div>
        <button onClick={openNew}
          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-all shadow-sm shadow-primary/20">
          <Plus className="h-4 w-4" /> Nova
        </button>
      </div>

      {/* Pesquisa + Filtro */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Pesquisar categorias..."
            className="w-full pl-9 pr-8 py-2 text-sm rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all" />
          {search && (
            <button onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex gap-1 bg-secondary/50 rounded-xl p-1 flex-shrink-0">
          {(
            [
              { id: "all",     label: "Todas" },
              { id: "expense", label: "Desp." },
              { id: "income",  label: "Rec." },
            ] as const
          ).map(f => (
            <button key={f.id} onClick={() => setFilter(f.id)}
              className={cn("px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap",
                filter === f.id ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground")}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 border-2 border-dashed border-border/30 rounded-2xl text-muted-foreground">
          <Tag className="h-8 w-8 mb-2 opacity-20" />
          <p className="text-sm">Nenhuma categoria encontrada</p>
          {search && (
            <button onClick={() => setSearch("")} className="text-xs text-primary mt-1 hover:underline">
              Limpar pesquisa
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {(filter === "all" || filter === "expense") && expenseCategories.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <div className="h-2 w-2 rounded-full bg-red-500 flex-shrink-0" />
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Despesas ({expenseCategories.length})
                </span>
              </div>
              <div className="space-y-1">
                {expenseCategories.map(cat => (
                  <CategoryRow
                    key={cat.id}
                    cat={cat}
                    spend={spendMap[cat.id] || 0}
                    totalSpend={totalSpend}
                    onEdit={() => openEdit(cat)}
                    onDelete={() => setDeleteId(cat.id)}
                    formatCurrency={formatCurrency}
                  />
                ))}
              </div>
            </div>
          )}
          {(filter === "all" || filter === "income") && incomeCategories.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <div className="h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0" />
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Receitas ({incomeCategories.length})
                </span>
              </div>
              <div className="space-y-1">
                {incomeCategories.map(cat => {
                  const txCount = txCountMap[cat.id] || 0
                  return (
                    <div key={cat.id}
                      className="group flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/30 transition-all border border-transparent hover:border-border/30">
                      <div className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: cat.color + "18" }}>
                        <CategoryIcon iconId={cat.icon || "tag"} className="h-4 w-4" style={{ color: cat.color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold leading-snug break-words"
                            style={{ wordBreak: "break-word", overflowWrap: "anywhere" }}>
                            {cat.name}
                          </span>
                          {cat.isCustom && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold flex-shrink-0">
                              custom
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          {txCount} transaç{txCount === 1 ? "ão" : "ões"} no total
                        </span>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                        <button onClick={() => openEdit(cat)} aria-label="Editar categoria"
                          className="h-7 w-7 flex items-center justify-center rounded-lg border border-border/50 text-muted-foreground hover:text-blue-500 hover:border-blue-500/30 hover:bg-blue-500/5 transition-all">
                          <Pencil className="h-3 w-3" />
                        </button>
                        {cat.isCustom && (
                          <button onClick={() => setDeleteId(cat.id)} aria-label="Apagar categoria"
                            className="h-7 w-7 flex items-center justify-center rounded-lg border border-border/50 text-muted-foreground hover:text-red-500 hover:border-red-500/30 hover:bg-red-500/5 transition-all">
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal de Formulário */}
      <Dialog open={showForm} onOpenChange={v => { if (!v) { setShowForm(false); setEditingId(null); setIconSearch("") } }}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Categoria" : "Nova Categoria"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5 pt-1">
            {/* Preview */}
            <div className="flex items-center justify-center py-3">
              <div className="relative">
                <div className="h-20 w-20 rounded-3xl flex items-center justify-center shadow-lg"
                  style={{ background: form.color + "22" }}>
                  <CategoryIcon iconId={form.icon} className="h-10 w-10" style={{ color: form.color }} />
                </div>
                <div className="absolute inset-0 rounded-3xl animate-ping opacity-20" style={{ background: form.color }} />
              </div>
            </div>
            {/* Nome */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Nome</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Nome da categoria"
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all" />
            </div>
            {/* Tipo */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Tipo</label>
              <div className="grid grid-cols-2 gap-2">
                {([{ v: "expense", l: "Despesa" }, { v: "income", l: "Receita" }] as const).map(t => (
                  <button key={t.v} type="button" onClick={() => setForm(f => ({ ...f, type: t.v }))}
                    className={cn("py-2.5 rounded-xl border text-sm font-semibold transition-all",
                      form.type === t.v ? "border-primary bg-primary/10 text-primary" : "border-border/50 text-muted-foreground hover:bg-secondary/50")}>
                    {t.l}
                  </button>
                ))}
              </div>
            </div>
            {/* Essencial (só despesas) */}
            {form.type === "expense" && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Natureza do gasto</label>
                <div className="grid grid-cols-2 gap-2">
                  {[{ v: false, l: "Discricionário" }, { v: true, l: "Essencial" }].map(o => (
                    <button key={String(o.v)} type="button" onClick={() => setForm(f => ({ ...f, isEssential: o.v }))}
                      className={cn("py-2.5 rounded-xl border text-sm font-semibold transition-all",
                        form.isEssential === o.v ? "border-amber-500 bg-amber-500/10 text-amber-600" : "border-border/50 text-muted-foreground hover:bg-secondary/50")}>
                      {o.l}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Essencial = habitação, saúde, alimentação base. Usado para calcular streaks e sustentabilidade.
                </p>
              </div>
            )}
            {/* Cor */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Cor</label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map(c => (
                  <button key={c} type="button" onClick={() => setForm(f => ({ ...f, color: c }))}
                    className={cn("relative h-8 w-8 rounded-lg transition-all hover:scale-110",
                      form.color === c ? "ring-2 ring-offset-2 ring-primary scale-110" : "")}>
                    <div className="h-full w-full rounded-lg shadow-sm" style={{ background: c }} />
                    {form.color === c && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Check className="h-3.5 w-3.5 text-white drop-shadow" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
            {/* Ícone */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Ícone</label>
              <div className="relative mb-2">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <input value={iconSearch} onChange={e => setIconSearch(e.target.value)} placeholder="Pesquisar ícone..."
                  className="w-full pl-7 pr-3 py-1.5 text-xs rounded-lg border border-border/40 bg-background focus:outline-none focus:ring-1 focus:ring-primary/20" />
                {iconSearch && (
                  <button onClick={() => setIconSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-8 gap-1.5 max-h-36 overflow-y-auto pr-1"
                style={{ scrollbarWidth: "thin", scrollbarColor: "var(--border) transparent" }}>
                {filteredIcons.map(({ id, icon: Icon }) => (
                  <button key={id} type="button" onClick={() => setForm(f => ({ ...f, icon: id }))} title={id}
                    className={cn("h-9 w-9 flex items-center justify-center rounded-lg border transition-all hover:scale-105",
                      form.icon === id ? "border-primary bg-primary/10 shadow-sm" : "border-border/30 hover:bg-secondary/50 hover:border-border/50")}>
                    <Icon className="h-4 w-4" style={{ color: form.icon === id ? form.color : undefined }} />
                  </button>
                ))}
                {filteredIcons.length === 0 && (
                  <div className="col-span-8 py-4 text-center text-xs text-muted-foreground">
                    Sem ícones para &ldquo;{iconSearch}&rdquo;
                  </div>
                )}
              </div>
            </div>
            {/* Botões */}
            <div className="flex gap-2 pt-1">
              <button onClick={() => { setShowForm(false); setIconSearch("") }}
                className="flex-1 py-2.5 rounded-xl border border-border/50 text-sm font-semibold text-muted-foreground hover:bg-secondary/50 transition-all">
                Cancelar
              </button>
              <button onClick={handleSave} disabled={loading || !form.name.trim()}
                className="flex-1 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-all disabled:opacity-40 shadow-sm shadow-primary/20">
                {loading ? "A guardar..." : editingId ? "Guardar" : "Criar"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Eliminação */}
      <Dialog open={!!deleteId} onOpenChange={v => { if (!v) setDeleteId(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Eliminar categoria?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            As transações não serão eliminadas, mas ficarão sem categoria atribuída.
          </p>
          <div className="flex gap-2 mt-2">
            <button onClick={() => setDeleteId(null)}
              className="flex-1 py-2.5 rounded-xl border border-border/50 text-sm font-semibold hover:bg-secondary/50 transition-all">
              Cancelar
            </button>
            <button onClick={() => deleteId && handleDelete(deleteId)}
              className="flex-1 py-2.5 rounded-xl bg-red-500 text-white font-semibold text-sm hover:bg-red-600 transition-all">
              Eliminar
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
