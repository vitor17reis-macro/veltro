"use client"

import type React from "react"
import { useState, useMemo } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { getCurrencySymbol } from "@/lib/currency"
import type { TransactionType, AmortizationUnitType } from "@/lib/types"
import { unitsToDurationMonths, futureValue } from "@/lib/amortization"
import {
  Loader2, StickyNote, Tag, ChevronDown, ChevronUp,
  Layers, TrendingUp,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { format, addMonths } from "date-fns"
import { pt } from "date-fns/locale"

interface TransactionFormProps {
  onSuccess?: () => void
  initialData?: {
    id: string
    type: string
    amount: number
    description: string
    date: string
    category: string
    accountId?: string
    isRecurring?: boolean
    notes?: string | null
    tags?: string | null
    isAmortized?: boolean
    amortizationType?: string
    totalUnits?: number
    unitType?: AmortizationUnitType
    amortizationStart?: string | null
  }
}

const QUICK_AMOUNTS = [5, 10, 20, 50, 100, 200, 500]

const TYPE_STYLES: Record<string, string> = {
  expense:    "bg-red-500/10 text-red-600 border-red-500/30 data-[active=true]:ring-2 data-[active=true]:ring-red-500/40",
  income:     "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 data-[active=true]:ring-2 data-[active=true]:ring-emerald-500/40",
  savings:    "bg-amber-500/10 text-amber-600 border-amber-500/30 data-[active=true]:ring-2 data-[active=true]:ring-amber-500/40",
  investment: "bg-blue-500/10 text-blue-600 border-blue-500/30 data-[active=true]:ring-2 data-[active=true]:ring-blue-500/40",
}

const UNIT_OPTIONS: { value: AmortizationUnitType; label: string }[] = [
  { value: "months",     label: "Meses" },
  { value: "years",      label: "Anos" },
  { value: "weeks",      label: "Semanas" },
  { value: "fortnights", label: "Quinzenas" },
  { value: "days",       label: "Dias" },
]

const INPUT_CLS = "w-full px-3 py-2.5 text-sm rounded-xl border border-border/50 bg-background appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
const LABEL_CLS = "text-xs font-bold text-muted-foreground uppercase tracking-wider"

export function TransactionForm({ onSuccess, initialData }: TransactionFormProps) {
  const { addTransaction, updateTransaction, categories, accounts } = useFinance()
  const { currency, formatCurrency } = useCurrency()
  const isEditing = !!initialData

  // ── Core fields ──────────────────────────────────────────────
  const [type, setType] = useState<TransactionType>((initialData?.type as TransactionType) || "expense")
  const [amount, setAmount] = useState(initialData?.amount?.toString() || "")
  const [description, setDescription] = useState(initialData?.description?.split(" | ")[0] || "")
  const [date, setDate] = useState(
    initialData?.date ? initialData.date.split("T")[0] : new Date().toISOString().split("T")[0]
  )
  const [category, setCategory] = useState(initialData?.category || "")
  const [accountId, setAccountId] = useState(initialData?.accountId || "")
  const [toAccountId, setToAccountId] = useState("")
  const [isRecurring, setIsRecurring] = useState(initialData?.isRecurring || false)
  const [notes, setNotes] = useState(initialData?.notes || "")
  const [tags, setTags] = useState(initialData?.tags || "")
  const [error, setError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showExtras, setShowExtras] = useState(!!(initialData?.notes || initialData?.tags))

  // ── Amortização ──────────────────────────────────────────────
  const [isAmortized, setIsAmortized] = useState(initialData?.isAmortized || false)
  const [totalUnits, setTotalUnits] = useState(initialData?.totalUnits?.toString() || "12")
  const [unitType, setUnitType] = useState<AmortizationUnitType>(initialData?.unitType || "months")
  const [amortizationStart, setAmortizationStart] = useState(
    initialData?.amortizationStart
      ? initialData.amortizationStart.split("T")[0]
      : (initialData?.date ? initialData.date.split("T")[0] : new Date().toISOString().split("T")[0])
  )

  const availableCategories = categories.filter(c => c.type === type)
  const currencySymbol = getCurrencySymbol(currency)

  // ── Amortização preview ───────────────────────────────────────
  const amortizationPreview = useMemo(() => {
    const amt = parseFloat(amount)
    const units = parseFloat(totalUnits)
    if (!isAmortized || isNaN(amt) || isNaN(units) || units <= 0) return null
    const durationMonths = unitsToDurationMonths(units, unitType)
    const monthlyAmount = amt / durationMonths
    const endDate = addMonths(new Date(amortizationStart || date), durationMonths)
    return {
      durationMonths: parseFloat(durationMonths.toFixed(1)),
      monthlyAmount: parseFloat(monthlyAmount.toFixed(2)),
      endDate,
    }
  }, [isAmortized, amount, totalUnits, unitType, amortizationStart, date])

  // ── Custo de oportunidade (só despesas > 50€) ─────────────────
  const opportunityCost = useMemo(() => {
    const amt = parseFloat(amount)
    if (type !== "expense" || isNaN(amt) || amt < 50) return null
    return {
      y10: futureValue(amt, 0.07, 10),
      y20: futureValue(amt, 0.07, 20),
      y30: futureValue(amt, 0.07, 30),
    }
  }, [amount, type])

  // ── Auto-classify ─────────────────────────────────────────────
  const autoClassify = (desc: string) => {
    if (!desc || desc.length < 3 || category) return
    const d = desc.toLowerCase()
    const rules: { keywords: string[]; category: string }[] = [
      { keywords: ["supermercado","continente","pingo doce","lidl","aldi","minipreço","mercado","jumbo","intermarché"], category: "food" },
      { keywords: ["mcdonald","burger","kfc","pizza","jantar","almoço","café","restaurante","snack","sushi","takeaway"], category: "food" },
      { keywords: ["uber","bolt","táxi","comboio","metro","autocarro","gasoleo","gasolina","estacionamento","portagem","bp","galp"], category: "transport" },
      { keywords: ["renda","condomínio","água","luz","eletricidade","gás","internet","nos","meo","vodafone"], category: "housing" },
      { keywords: ["netflix","spotify","amazon","disney","hbo","apple","google","youtube","prime"], category: "subscriptions" },
      { keywords: ["farmácia","médico","consulta","hospital","clinica","dentista"], category: "health" },
      { keywords: ["ginásio","gym","fitness","sport","futebol","piscina","academia","seguro"], category: "health" },
      { keywords: ["zara","h&m","primark","worten","fnac","ikea","decathlon"], category: "shopping" },
      { keywords: ["cinema","teatro","concerto","festival","bilhete","museu","lazer"], category: "leisure" },
      { keywords: ["escola","universidade","curso","livro","propina","formação"], category: "education" },
      { keywords: ["salário","vencimento","ordenado","subsídio"], category: "salary" },
      { keywords: ["freelance","projeto","cliente","fatura","honorários"], category: "freelance" },
    ]
    for (const rule of rules) {
      if (rule.keywords.some(kw => d.includes(kw))) {
        const cat = availableCategories.find(c => c.id === rule.category)
        if (cat) { setCategory(cat.id); break }
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) { setError("Por favor insira um valor válido (maior que zero)."); return }
    if (!description.trim()) { setError("Por favor insira uma descrição."); return }
    if (!category) { setError("Por favor selecione uma categoria."); return }
    if (!accountId) { setError("Por favor selecione uma conta."); return }
    if (isAmortized && (!totalUnits || parseFloat(totalUnits) <= 0)) { setError("Insira a duração da amortização."); return }
    setIsSubmitting(true)
    try {
      const txData = {
        amount: parseFloat(amount),
        description: description.trim(),
        date: new Date(date).toISOString(),
        type, category, accountId, isRecurring,
          toAccountId: (type === 'savings' || type === 'investment') ? (toAccountId || undefined) : undefined,
        notes: notes.trim() || null,
        tags: tags.trim() || null,
        isAmortized,
        amortizationType: isAmortized ? "linear" as const : undefined,
        totalUnits: isAmortized ? parseFloat(totalUnits) : undefined,
        unitType: isAmortized ? unitType : undefined,
        amortizationStart: isAmortized ? new Date(amortizationStart || date).toISOString() : null,
      }
      if (isEditing && initialData) {
        await updateTransaction(initialData.id, txData)
      } else {
        await addTransaction(txData)
      }
      if (onSuccess) onSuccess()
    } catch {
      setError("Erro ao guardar transação.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col" style={{ maxHeight: "80vh" }}>

      {/* ── Área com scroll ── */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-4 py-1"
        style={{ scrollbarWidth: "thin", scrollbarColor: "var(--border) transparent" }}>

        {error && (
          <div className="text-red-500 text-sm bg-red-50 dark:bg-red-950/30 p-3 rounded-xl border border-red-200 dark:border-red-800">
            {error}
          </div>
        )}

        {/* Type selector */}
        <div className="grid grid-cols-4 gap-1.5">
          {(["expense", "income", "savings", "investment"] as TransactionType[]).map(t => (
            <button key={t} type="button" data-active={type === t}
              onClick={() => { setType(t); setCategory("") }}
              className={cn("py-2 px-1 rounded-xl border text-xs font-bold transition-all", TYPE_STYLES[t])}>
              {t === "expense" ? "Despesa" : t === "income" ? "Receita" : t === "savings" ? "Poupança" : "Investimento"}
            </button>
          ))}
        </div>

        {/* Amount */}
        <div className="space-y-2">
          <label className={LABEL_CLS}>Valor</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-sm">{currencySymbol}</span>
            <input type="number" step="0.01" placeholder="0.00" value={amount}
              onChange={e => setAmount(e.target.value)} required disabled={isSubmitting}
              className="w-full pl-8 pr-4 py-3 text-2xl font-black rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-mono" />
          </div>
          <div className="flex gap-1 flex-wrap">
            {QUICK_AMOUNTS.map(q => (
              <button key={q} type="button" onClick={() => setAmount(String(q))}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-secondary hover:bg-secondary/80 text-muted-foreground transition-colors font-mono">
                {q}€
              </button>
            ))}
          </div>
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <label className={LABEL_CLS}>Descrição</label>
          <input placeholder="ex: Seguro Automóvel Fidelidade" value={description}
            onChange={e => { setDescription(e.target.value); autoClassify(e.target.value) }}
            required disabled={isSubmitting} className={INPUT_CLS} />
        </div>

        {/* Category + Date */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className={LABEL_CLS}>Categoria</label>
            <select value={category} onChange={e => setCategory(e.target.value)}
              disabled={isSubmitting} className={INPUT_CLS}>
              <option value="">Selecionar...</option>
              {availableCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className={LABEL_CLS}>Data</label>
            <input type="date" value={date}
              onChange={e => { setDate(e.target.value); if (!initialData?.amortizationStart) setAmortizationStart(e.target.value) }}
              required disabled={isSubmitting} className={INPUT_CLS} />
          </div>
        </div>

        {/* Account */}
        <div className="space-y-1.5">
          <label className={LABEL_CLS}>Conta {(type === "savings" || type === "investment") ? "de Origem" : ""}</label>
          <select value={accountId} onChange={e => setAccountId(e.target.value)}
            disabled={isSubmitting} className={INPUT_CLS}>
            <option value="">Selecionar conta...</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>

        {/* Conta de Destino (poupança/investimento) */}
        {(type === "savings" || type === "investment") && (
          <div className="space-y-1.5">
            <label className={LABEL_CLS}>Conta de Destino <span className="text-muted-foreground normal-case font-normal">(opcional)</span></label>
            <select value={toAccountId} onChange={e => setToAccountId(e.target.value)}
              disabled={isSubmitting} className={INPUT_CLS}>
              <option value="">Nenhuma (só registar)</option>
              {accounts.filter(a => a.id !== accountId).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        )}

        {/* ── Painel de Amortização ── */}
        <div className={cn(
          "rounded-xl border transition-all",
          isAmortized ? "border-violet-500/30 bg-violet-500/5" : "border-border/40 bg-secondary/60"
        )}>
          <button type="button" onClick={() => setIsAmortized(s => !s)}
            className="flex items-center justify-between w-full px-4 py-3">
            <div className="flex items-center gap-2">
              <Layers className={cn("h-3.5 w-3.5", isAmortized ? "text-violet-500" : "text-muted-foreground")} />
              <span className={cn("text-xs font-bold", isAmortized ? "text-violet-600" : "text-muted-foreground")}>
                Distribuição no Tempo
              </span>
              {isAmortized && amortizationPreview && (
                <span className="text-[10px] bg-violet-500/20 text-violet-600 px-1.5 py-0.5 rounded-full font-mono font-bold">
                  ≈ {formatCurrency(amortizationPreview.monthlyAmount)}/mês
                </span>
              )}
            </div>
            <div className={cn("relative w-9 h-5 rounded-full transition-colors flex-shrink-0",
              isAmortized ? "bg-violet-500" : "bg-secondary border border-border/40")}>
              <div className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
                isAmortized ? "left-4" : "left-0.5")} />
            </div>
          </button>

          {isAmortized && (
            <div className="px-4 pb-4 space-y-3 border-t border-violet-500/15 pt-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Unidade</label>
                  <select value={unitType} onChange={e => setUnitType(e.target.value as AmortizationUnitType)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-violet-500/20">
                    {UNIT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    Nº de {UNIT_OPTIONS.find(o => o.value === unitType)?.label}
                  </label>
                  <input type="number" step="0.5" min="0.5" placeholder="12" value={totalUnits}
                    onChange={e => setTotalUnits(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-violet-500/20 font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Início do Ciclo</label>
                <input type="date" value={amortizationStart} onChange={e => setAmortizationStart(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
              </div>

              {amortizationPreview && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[
                    { label: "Duração", value: `${amortizationPreview.durationMonths}m` },
                    { label: "Por mês", value: formatCurrency(amortizationPreview.monthlyAmount) },
                    { label: "Termina", value: format(amortizationPreview.endDate, "MMM yy", { locale: pt }) },
                  ].map((item, i) => (
                    <div key={i} className="rounded-lg bg-violet-500/10 px-2 py-1.5 text-center">
                      <div className="text-[9px] text-violet-500/70 uppercase tracking-wider mb-0.5">{item.label}</div>
                      <div className="text-xs font-black text-violet-700 font-mono">{item.value}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Extras toggle */}
        <button type="button" onClick={() => setShowExtras(s => !s)}
          className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full py-1">
          {showExtras ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {showExtras ? "Ocultar extras" : "Notas, etiquetas e recorrência"}
        </button>

        {showExtras && (
          <div className="space-y-3 p-4 rounded-xl border border-border/40 bg-secondary/60">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <StickyNote className="h-3 w-3" /> Nota
              </label>
              <textarea value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Adiciona uma nota..." rows={2}
                className="w-full px-3 py-2 text-sm rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all resize-none" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Tag className="h-3 w-3" /> Etiquetas
              </label>
              <input value={tags} onChange={e => setTags(e.target.value)}
                placeholder="trabalho, urgente, casa..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all" />
              <p className="text-[10px] text-muted-foreground">Separa com vírgulas</p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button type="button" onClick={() => setIsRecurring(r => !r)}
                className={cn("relative w-10 h-5 rounded-full transition-colors flex-shrink-0",
                  isRecurring ? "bg-primary" : "bg-secondary")}>
                <div className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
                  isRecurring ? "left-5" : "left-0.5")} />
              </button>
              <span className="text-xs font-medium">Transação Recorrente (Mensal)</span>
            </div>
          </div>
        )}

        {/* ── Custo de Oportunidade — compacto, no fundo ── */}
        {opportunityCost && (
          <div className="rounded-xl border border-border/30 bg-secondary/60 p-3">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="h-3 w-3 text-muted-foreground" />
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                Se investires a 7%/ano
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "10 anos", value: opportunityCost.y10 },
                { label: "20 anos", value: opportunityCost.y20 },
                { label: "30 anos", value: opportunityCost.y30 },
              ].map((item, i) => (
                <div key={i} className="text-center">
                  <div className="text-[9px] text-muted-foreground">{item.label}</div>
                  <div className="text-xs font-black font-mono text-foreground">{formatCurrency(item.value)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Botão fixo no fundo (fora do scroll) ── */}
      <div className="pt-3 border-t border-border/20 mt-2">
        <button type="submit"
          disabled={isSubmitting || !accounts.length || !availableCategories.length}
          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-all disabled:opacity-40 shadow-lg shadow-emerald-500/20">
          {isSubmitting ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> A guardar...
            </span>
          ) : isEditing ? "Guardar Alterações" : "Adicionar Transação"}
        </button>
      </div>
    </form>
  )
}
