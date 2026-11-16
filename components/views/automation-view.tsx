"use client"

import { useState, useMemo } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { Zap, Plus, Trash2, Play, CheckCircle2, AlertCircle, ArrowRight, Brain, Edit2, Sparkles, RefreshCw, X, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { ToastAction } from "@/components/ui/toast"
import { usePendingDelete } from "@/hooks/use-pending-delete"
import type { AutoRule } from "@/lib/types"

type EditableRule = AutoRule & { minAmount?: string; maxAmount?: string; type?: string }
interface RuleSuggestion { desc: string; total: number; topCat?: string; consistency: number }

const RULE_TEMPLATES = [
  { name: "Supermercado", keyword: "pingo doce", category: "food", icon: "🛒" },
  { name: "Combustível", keyword: "galp", category: "transport", icon: "⛽" },
  { name: "Ginásio", keyword: "ginásio", category: "health", icon: "💪" },
  { name: "Netflix", keyword: "netflix", category: "subscriptions", icon: "📺" },
  { name: "Restaurante", keyword: "jantar", category: "food", icon: "🍽️" },
  { name: "Farmácia", keyword: "farmácia", category: "health", icon: "💊" },
  { name: "Gasoleo / Gasolina", keyword: "gasoleo", category: "transport", icon: "🚗" },
  { name: "Spotify", keyword: "spotify", category: "subscriptions", icon: "🎵" },
]

export function AutomationView() {
  const { rules, addRule, updateRule, deleteRule, categories, transactions, updateTransaction } = useFinance()
  const { formatCurrency } = useCurrency()
  const { toast } = useToast()

  const [showForm, setShowForm] = useState(false)
  const [editingRule, setEditingRule] = useState<EditableRule | null>(null)
  const [form, setForm] = useState({ name: "", keyword: "", categoryId: "", minAmount: "", maxAmount: "", type: "expense" })
  const [executing, setExecuting] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [runningAll, setRunningAll] = useState(false)
  const [helperTab, setHelperTab] = useState<"sugestoes" | "templates">("sugestoes")
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [approvalRule, setApprovalRule] = useState<EditableRule | null>(null)
  const { scheduleDelete: scheduleRuleDelete, undoDelete: undoRuleDelete, isPending: isRulePending } = usePendingDelete()

  const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || "Outros"
  const getCategoryColor = (id: string) => categories.find(c => c.id === id)?.color || "#888"

  const getMatches = (keyword: string, categoryId?: string) => {
    if (!keyword) return []
    return transactions.filter(t => {
      const descMatch = t.description?.toLowerCase().includes(keyword.toLowerCase())
      if (!descMatch) return false
      if (categoryId) return t.category !== categoryId
      return true
    })
  }

  const suggestions = useMemo(() => {
    const descCount: Record<string, { total: number; cats: Record<string, number> }> = {}
    transactions.forEach(t => {
      if (!t.description) return
      const key = t.description.toLowerCase().trim()
      if (!descCount[key]) descCount[key] = { total: 0, cats: {} }
      descCount[key].total++
      descCount[key].cats[t.category] = (descCount[key].cats[t.category] || 0) + 1
    })
    return Object.entries(descCount)
      .filter((entry) => entry[1].total >= 2)
      .map(([desc, v]) => {
        const topCat = Object.entries(v.cats).sort((a, b) => b[1] - a[1])[0]
        const consistency = topCat ? topCat[1] / v.total : 0
        return { desc, total: v.total, topCat: topCat?.[0], consistency }
      })
      .filter(s => s.consistency >= 0.6 && !rules.some((r) => Boolean(r.keyword) && s.desc.includes(r.keyword!.toLowerCase())) && !dismissed.has(s.desc))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
  }, [transactions, rules, dismissed])

  const openEdit = (rule: EditableRule) => {
    setForm({ name: rule.name, keyword: rule.keyword || "", categoryId: rule.categoryId || "", minAmount: rule.minAmount || "", maxAmount: rule.maxAmount || "", type: rule.type || "expense" })
    setEditingRule(rule)
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!form.name || !form.keyword || !form.categoryId) return
    setLoading(true)
    try {
      const ruleData = { name: form.name, keyword: form.keyword, categoryId: form.categoryId, type: form.type, isActive: true, executionCount: 0 }
      if (editingRule) updateRule(editingRule.id, ruleData)
      else addRule(ruleData)
      setShowForm(false); setEditingRule(null)
      setForm({ name: "", keyword: "", categoryId: "", minAmount: "", maxAmount: "", type: "expense" })
      toast({ title: editingRule ? "Regra atualizada" : "Regra criada" })
    } finally { setLoading(false) }
  }

  const confirmExecuteRule = async () => {
    if (!approvalRule) return
    setExecuting(approvalRule.id)
    try {
      const matches = getMatches(approvalRule.keyword || "", approvalRule.categoryId)
      let count = 0
      for (const tx of matches) {
        await updateTransaction(tx.id, { category: approvalRule.categoryId })
        count++
      }
      updateRule(approvalRule.id, { executionCount: (approvalRule.executionCount || 0) + count })
      toast({ title: `Regra executada`, description: `${count} transação${count !== 1 ? "ões" : ""} categorizad${count !== 1 ? "as" : "a"}.` })
    } catch {
      toast({ title: "Erro ao executar", variant: "destructive" })
    } finally {
      setExecuting(null)
      setApprovalRule(null)
    }
  }

  const runAllRules = async () => {
    setRunningAll(true)
    let total = 0
    try {
      for (const rule of rules) {
        const matches = getMatches(rule.keyword || "", rule.categoryId)
        for (const tx of matches) {
          if (rule.categoryId) {
            await updateTransaction(tx.id, { category: rule.categoryId })
            total++
          }
        }
      }
      toast({ title: `Todas as regras executadas`, description: `${total} transação${total !== 1 ? "ões" : ""} atualizad${total !== 1 ? "as" : "a"}.` })
    } finally { setRunningAll(false) }
  }

  const addFromSuggestion = (s: RuleSuggestion) => {
    setForm({ name: s.desc.charAt(0).toUpperCase() + s.desc.slice(1), keyword: s.desc, categoryId: s.topCat || "", minAmount: "", maxAmount: "", type: "expense" })
    setEditingRule(null)
    setShowForm(true)
  }

  const dismissSuggestion = (desc: string) => {
    setDismissed(prev => new Set(prev).add(desc))
  }

  const addFromTemplate = (t: typeof RULE_TEMPLATES[0]) => {
    const cat = categories.find(c => c.id === t.category || c.name.toLowerCase().includes(t.category) || t.category.includes(c.name.toLowerCase()))
    setForm({ name: t.name, keyword: t.keyword, categoryId: cat?.id || "", minAmount: "", maxAmount: "", type: "expense" })
    setEditingRule(null)
    setShowForm(true)
  }

  const expenseCategories = categories.filter(c => c.type === "expense")
  const totalPending = rules.reduce((s: number, r) => s + getMatches(r.keyword || "", r.categoryId).length, 0)
  const approvalMatches = approvalRule ? getMatches(approvalRule.keyword || "", approvalRule.categoryId) : []

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Automações</h2>
          <p className="text-sm text-muted-foreground">Regras para categorizar transações automaticamente</p>
        </div>
        <div className="flex gap-2">
          {rules.length > 0 && totalPending > 0 && (
            <button onClick={runAllRules} disabled={runningAll}
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border/50 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all">
              <RefreshCw className={cn("h-4 w-4", runningAll && "animate-spin")} />
              {runningAll ? "A executar..." : `Executar todas (${totalPending})`}
            </button>
          )}
          <button onClick={() => { setEditingRule(null); setForm({ name: "", keyword: "", categoryId: "", minAmount: "", maxAmount: "", type: "expense" }); setShowForm(true) }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-all shadow-lg">
            <Plus className="h-4 w-4" /> Nova Regra
          </button>
        </div>
      </div>

      {rules.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: "Regras Ativas", value: rules.length },
            { label: "Por Categorizar", value: totalPending },
            { label: "Total Executadas", value: rules.reduce((s: number, r) => s + (r.executionCount || 0), 0) },
          ].map((s, i) => (
            <div key={i} className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5 shadow-sm">
              <div className="text-muted-foreground text-[10px] font-bold uppercase tracking-[0.2em] mb-1 font-mono">{s.label}</div>
              <div className="text-2xl font-black font-mono tracking-tight tabular-nums">{s.value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm overflow-hidden">
        <div className="flex items-center gap-1 p-3 border-b border-border/50">
          <button onClick={() => setHelperTab("sugestoes")}
            className={cn("flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all",
              helperTab === "sugestoes" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary/40")}>
            <Sparkles className="h-3.5 w-3.5" /> Sugestões
            {suggestions.length > 0 && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-black tabular-nums">{suggestions.length}</span>}
          </button>
          <button onClick={() => setHelperTab("templates")}
            className={cn("flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all",
              helperTab === "templates" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary/40")}>
            <Brain className="h-3.5 w-3.5" /> Templates
          </button>
        </div>

        <div className="p-5">
          {helperTab === "sugestoes" && (
            suggestions.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">Sem sugestões por agora — usa a app mais um pouco para gerarmos ideias.</div>
            ) : (
              <div className="space-y-3">
                {suggestions.map((s, i) => {
                  const cat = categories.find(c => c.id === s.topCat)
                  const pct = Math.round(s.consistency * 100)
                  const bars = pct >= 90 ? 3 : pct >= 75 ? 2 : 1
                  const confLabel = pct >= 90 ? "Alta confiança" : pct >= 75 ? "Confiança média" : "Confiança baixa"
                  return (
                    <div key={i} className="rounded-2xl border border-border/50 bg-card/75 backdrop-blur-xl p-4">
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="min-w-0">
                          <div className="text-sm font-bold leading-snug">
                            Criar regra para <span className="font-mono text-primary">&ldquo;{s.desc}&rdquo;</span>?
                          </div>
                          <div className="text-xs text-muted-foreground mt-1 tabular-nums">
                            {s.total} ocorrências, {pct}% categorizadas como{" "}
                            <span className="font-semibold" style={{ color: cat?.color || "inherit" }}>{cat?.name || "?"}</span>
                          </div>
                        </div>
                        <button onClick={() => dismissSuggestion(s.desc)}
                          className="h-6 w-6 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary flex-shrink-0 transition-all">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3].map(n => (
                              <span key={n} className={cn("h-3 w-1 rounded-full", n <= bars ? "bg-primary" : "bg-border")} />
                            ))}
                          </div>
                          <span className="text-[11px] text-muted-foreground font-medium">{confLabel}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => dismissSuggestion(s.desc)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-muted-foreground hover:bg-secondary transition-all">
                            Ignorar
                          </button>
                          <button onClick={() => addFromSuggestion(s)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white hover:bg-primary/90 text-xs font-semibold transition-all">
                            <Plus className="h-3 w-3" /> Criar regra
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}

          {helperTab === "templates" && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {RULE_TEMPLATES.map((t, i) => {
                const exists = rules.some((r) => r.keyword?.toLowerCase() === t.keyword.toLowerCase())
                return (
                  <button key={i} onClick={() => !exists && addFromTemplate(t)} disabled={exists}
                    className={cn("flex items-center gap-2 p-3 rounded-xl border text-left transition-all",
                      exists ? "border-emerald-500/30 bg-emerald-500/5 opacity-60 cursor-default" : "border-border/50 hover:border-primary/50 hover:bg-primary/5")}>
                    <span className="text-lg">{t.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{t.name}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{categories.find(c => c.id === t.category || c.name.toLowerCase().includes(t.category))?.name || t.category}</div>
                    </div>
                    {exists && <CheckCircle2 className="h-3 w-3 text-emerald-500 flex-shrink-0 ml-auto" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {(!rules || rules.length === 0) ? (
        <div className="flex flex-col items-center justify-center py-16 border border-dashed border-border/50 bg-card/75 backdrop-blur-xl rounded-2xl text-muted-foreground">
          <Zap className="h-12 w-12 mb-3 opacity-20" />
          <p className="font-semibold">Sem regras criadas</p>
          <p className="text-sm mt-1 mb-4">Usa os templates acima ou cria uma regra personalizada</p>
        </div>
      ) : (
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider tabular-nums">Regras Ativas ({rules.length})</h3>
          {rules.filter(rule => !isRulePending(rule.id)).map((rule, i) => {
            const catColor = getCategoryColor(rule.categoryId || "")
            const pending = getMatches(rule.keyword || "", rule.categoryId).length
            const applied = getMatches(rule.keyword || "").filter(t => t.category === rule.categoryId).length
            return (
              <div key={i} className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-4 hover:shadow-md hover:border-border/80 transition-all group">
                <div className="flex items-center gap-3">
                  <div className={cn("h-2 w-2 rounded-full flex-shrink-0",
                    pending > 0 ? "bg-amber-500 animate-pulse" : "bg-emerald-500")} />
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="px-2.5 py-1 rounded-lg bg-secondary text-xs font-mono font-semibold truncate max-w-36">
                      &ldquo;{rule.keyword}&rdquo;
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: catColor }} />
                      <span className="text-sm font-bold truncate">{getCategoryName(rule.categoryId || "")}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {pending > 0 && (
                      <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-600 text-[10px] font-bold tabular-nums">
                        <AlertCircle className="h-3 w-3" />{pending} pendentes
                      </div>
                    )}
                    {applied > 0 && (
                      <div className="flex items-center gap-1 text-emerald-600 text-[10px] tabular-nums">
                        <CheckCircle2 className="h-3 w-3" />{applied}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => openEdit(rule)}
                      className="h-7 w-7 flex items-center justify-center rounded-lg border border-border/50 text-muted-foreground hover:text-blue-500 hover:border-blue-500/40 hover:bg-blue-500/5 transition-all">
                      <Edit2 className="h-3 w-3" />
                    </button>
                    <button onClick={() => pending > 0 && setApprovalRule(rule)} disabled={pending === 0}
                      className={cn("flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all",
                        pending > 0 ? "bg-primary/10 text-primary hover:bg-primary/20" : "bg-secondary text-muted-foreground cursor-default")}>
                      <Play className="h-3 w-3" />
                      Executar
                    </button>
                    <button onClick={() => {
                      scheduleRuleDelete(rule.id, () => { deleteRule(rule.id) })
                      toast({
                        title: "Regra apagada",
                        action: <ToastAction altText="Desfazer" onClick={() => undoRuleDelete(rule.id)}>Desfazer</ToastAction>,
                      })
                    }}
                      className="h-7 w-7 flex items-center justify-center rounded-lg border border-border/50 text-muted-foreground hover:text-red-500 hover:border-red-500/40 hover:bg-red-500/5 transition-all">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                {rule.name && <div className="text-xs text-muted-foreground mt-1.5 pl-4">{rule.name}</div>}
              </div>
            )
          })}
        </div>
      )}

      {/* ── Approval Card: confirma antes de aplicar a regra ── */}
      <Dialog open={!!approvalRule} onOpenChange={v => !v && !executing && setApprovalRule(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Confirmar execução da regra
            </DialogTitle>
          </DialogHeader>
          {approvalRule && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Vou recategorizar <span className="font-bold text-foreground">{approvalMatches.length}</span> transação{approvalMatches.length !== 1 ? "ões" : ""} para{" "}
                <span className="font-bold" style={{ color: getCategoryColor(approvalRule.categoryId || "") }}>{getCategoryName(approvalRule.categoryId || "")}</span>.
              </p>
              <div className="max-h-64 overflow-y-auto rounded-xl border border-border/40 divide-y divide-border/30">
                {approvalMatches.map(tx => (
                  <div key={tx.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="truncate">{tx.description}</span>
                    <span className="font-mono text-xs text-muted-foreground flex-shrink-0 ml-2">
                      <SensitiveValue>{formatCurrency(tx.amount)}</SensitiveValue>
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setApprovalRule(null)} disabled={!!executing}
                  className="flex-1 py-2.5 rounded-xl border border-border/50 text-sm font-semibold text-muted-foreground hover:bg-secondary/50 transition-all">
                  Cancelar
                </button>
                <button onClick={confirmExecuteRule} disabled={!!executing}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-all disabled:opacity-40 flex items-center justify-center gap-2">
                  {executing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {executing ? "A aplicar..." : "Confirmar e aplicar"}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showForm} onOpenChange={v => { if(!v) { setShowForm(false); setEditingRule(null) } }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editingRule ? "Editar Regra" : "Nova Regra"}</DialogTitle></DialogHeader>
          <div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Nome</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="ex: Pingo Doce → Alimentação"
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-border/50 bg-background appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Palavra-chave na Descrição</label>
                <input value={form.keyword} onChange={e => setForm(f => ({ ...f, keyword: e.target.value }))} placeholder="ex: pingo doce"
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-border/50 bg-background appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20 font-mono" />
                {form.keyword && (
                  <div className="mt-1.5 text-xs">
                    <span className={cn("font-semibold", getMatches(form.keyword).length > 0 ? "text-amber-600" : "text-muted-foreground")}>
                      {getMatches(form.keyword).length} transações correspondem
                    </span>
                    {form.categoryId && getMatches(form.keyword, form.categoryId).length > 0 && (
                      <span className="text-muted-foreground ml-1">
                        ({getMatches(form.keyword, form.categoryId).length} serão atualizadas)
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Categoria de Destino</label>
                <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
                  {expenseCategories.map(cat => (
                    <button key={cat.id} onClick={() => setForm(f => ({ ...f, categoryId: cat.id }))}
                      className={cn("flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-all",
                        form.categoryId === cat.id ? "border-primary bg-primary/10" : "border-border/50 hover:bg-secondary/50")}>
                      <div className="h-2 w-2 rounded-full flex-shrink-0" style={{ background: cat.color }} />
                      <span className="text-xs font-medium truncate">{cat.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setShowForm(false)}
                  className="flex-1 py-2.5 rounded-xl border border-border/50 text-sm font-semibold text-muted-foreground hover:bg-secondary/50 transition-all">
                  Cancelar
                </button>
                <button onClick={handleSave} disabled={loading || !form.name || !form.keyword || !form.categoryId}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-all disabled:opacity-40">
                  {loading ? "A guardar..." : editingRule ? "Guardar" : "Criar Regra"}
                </button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
