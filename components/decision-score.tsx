"use client"

import { useState, useMemo } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { parseISO, startOfMonth, endOfMonth, isWithinInterval, subMonths } from "date-fns"
import { Calculator, TrendingDown, AlertTriangle, CheckCircle2 } from "lucide-react"

interface DecisionScoreProps {
  onClose?: () => void
}

export function DecisionScore({}: DecisionScoreProps) {
  const { transactions, accounts, budgets, categories } = useFinance()
  const { formatCurrency } = useCurrency()
  const [amount, setAmount] = useState("")
  const [category, setCategory] = useState("")
  const [description, setDescription] = useState("")
  const [analyzed, setAnalyzed] = useState(false)

  const netWorth = accounts.reduce((s, a) => s + a.balance, 0)

  const avgMonthlyExpense = useMemo(() => {
    const now = new Date()
    const months = Array.from({ length: 3 }, (_, i) => {
      const d = subMonths(now, i + 1)
      const start = startOfMonth(d), end = endOfMonth(d)
      return transactions.filter(t => { try { return t.type === "expense" && isWithinInterval(parseISO(t.date), { start, end }) } catch { return false } }).reduce((s, t) => s + t.amount, 0)
    }).filter(v => v > 0)
    return months.length > 0 ? months.reduce((s, v) => s + v, 0) / months.length : 1
  }, [transactions])

  const avgMonthlyIncome = useMemo(() => {
    const now = new Date()
    const months = Array.from({ length: 3 }, (_, i) => {
      const d = subMonths(now, i + 1)
      const start = startOfMonth(d), end = endOfMonth(d)
      return transactions.filter(t => { try { return t.type === "income" && isWithinInterval(parseISO(t.date), { start, end }) } catch { return false } }).reduce((s, t) => s + t.amount, 0)
    }).filter(v => v > 0)
    return months.length > 0 ? months.reduce((s, v) => s + v, 0) / months.length : 1
  }, [transactions])

  const analysis = useMemo(() => {
    if (!analyzed || !amount) return null
    const val = parseFloat(amount)
    if (isNaN(val) || val <= 0) return null
    const now = new Date()

    const criteria: { label: string; score: number; good: boolean; detail: string }[] = []

    // 1. % of monthly income
    const incomeRatio = (val / avgMonthlyIncome) * 100
    criteria.push({
      label: "% do Rendimento Mensal",
      score: incomeRatio <= 5 ? 100 : incomeRatio <= 10 ? 75 : incomeRatio <= 20 ? 50 : incomeRatio <= 30 ? 25 : 0,
      good: incomeRatio <= 10,
      detail: `${incomeRatio.toFixed(1)}% do teu rendimento médio mensal (${formatCurrency(avgMonthlyIncome)})`
    })

    // 2. % of net worth
    const worthRatio = netWorth > 0 ? (val / netWorth) * 100 : 100
    criteria.push({
      label: "% do Património",
      score: worthRatio <= 1 ? 100 : worthRatio <= 5 ? 75 : worthRatio <= 10 ? 50 : worthRatio <= 20 ? 25 : 0,
      good: worthRatio <= 5,
      detail: `${worthRatio.toFixed(1)}% do teu património total (${formatCurrency(netWorth)})`
    })

    // 3. Emergency fund impact
    const emergencyMonths = (netWorth - val) / avgMonthlyExpense
    criteria.push({
      label: "Impacto no Fundo de Emergência",
      score: emergencyMonths >= 6 ? 100 : emergencyMonths >= 3 ? 70 : emergencyMonths >= 1 ? 40 : 10,
      good: emergencyMonths >= 3,
      detail: `Após a compra, terás ${emergencyMonths.toFixed(1)} meses de fundo de emergência`
    })

    // 4. Category budget check
    const cat = categories.find(c => c.id === category)
    const budget = budgets.find(b => b.categoryId === category)
    if (budget && budget.limit > 0) {
      const monthStart = startOfMonth(now), monthEnd = endOfMonth(now)
      const spent = transactions.filter(t => { try { return t.type === "expense" && t.category === category && isWithinInterval(parseISO(t.date), { start: monthStart, end: monthEnd }) } catch { return false } }).reduce((s, t) => s + t.amount, 0)
      const remaining = budget.limit - spent
      const wouldExceed = val > remaining
      criteria.push({
        label: "Orçamento da Categoria",
        score: !wouldExceed ? 100 : remaining > 0 ? 40 : 0,
        good: !wouldExceed,
        detail: wouldExceed
          ? `Excede o orçamento em ${formatCurrency(val - remaining)} (${formatCurrency(remaining)} disponível em ${cat?.name})`
          : `Dentro do orçamento — ${formatCurrency(remaining - val)} disponível após a compra`
      })
    }

    // 5. 72-hour rule check (impulse)
    criteria.push({
      label: "Regra das 72 Horas",
      score: 70,
      good: true,
      detail: "Consideraste esta compra há pelo menos 3 dias? Se não, espera antes de decidir."
    })

    const totalScore = Math.round(criteria.reduce((s, c) => s + c.score, 0) / criteria.length)
    const verdict = totalScore >= 75 ? "Sim, podes comprar" : totalScore >= 50 ? "Pensa bem antes de comprar" : "Não é o momento ideal"
    const verdictColor = totalScore >= 75 ? "#10b981" : totalScore >= 50 ? "#f59e0b" : "#ef4444"

    // FIRE impact
    const ratePerMonth = 0.07 / 12
    let fireImpact = 0
    for (let i = 0; i < 240; i++) fireImpact = fireImpact * (1 + ratePerMonth) + (i === 0 ? val : 0)

    return { criteria, totalScore, verdict, verdictColor, val, fireImpact }
  }, [analyzed, amount, category, avgMonthlyIncome, avgMonthlyExpense, netWorth, budgets, transactions, categories, formatCurrency])

  const expenseCategories = categories.filter(c => c.type === "expense")

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <Calculator className="h-4 w-4 text-primary"/>
          </div>
          <div>
            <div className="font-bold text-sm">Score de Decisão</div>
            <div className="text-xs text-muted-foreground">Devo comprar isto?</div>
          </div>
        </div>
  
      </div>

      {/* Form */}
      <div className="p-5 space-y-4 overflow-y-auto flex-1">
        <div className="space-y-3">
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Quanto custa?</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">€</span>
              <input type="number" value={amount} onChange={e => { setAmount(e.target.value); setAnalyzed(false) }}
                placeholder="0.00"
                className="w-full pl-7 pr-4 py-3 text-xl font-black rounded-xl border border-border/50 bg-background border-border/60 focus:outline-none focus:ring-2 focus:ring-primary/20"/>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">O que é?</label>
            <input value={description} onChange={e => { setDescription(e.target.value); setAnalyzed(false) }}
              placeholder="ex: iPhone 15, Bicicleta, Curso..."
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-border/50 bg-background appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20"/>
          </div>

          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Categoria (opcional)</label>
            <select value={category} onChange={e => { setCategory(e.target.value); setAnalyzed(false) }}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-border/50 bg-background appearance-none focus:outline-none focus:ring-2 focus:ring-primary/20">
              <option value="">Selecionar...</option>
              {expenseCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <button onClick={() => setAnalyzed(true)} disabled={!amount || parseFloat(amount) <= 0}
            className="w-full py-2.5 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-all disabled:opacity-40">
            Analisar Compra
          </button>
        </div>

        {/* Results */}
        {analysis && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Verdict */}
            <div className="rounded-2xl p-5 text-white text-center" style={{background:`linear-gradient(135deg, ${analysis.verdictColor}dd, ${analysis.verdictColor}99)`}}>
              <div className="text-5xl font-black mb-1">{analysis.totalScore}</div>
              <div className="text-white/70 text-xs mb-2">/ 100</div>
              <div className="text-xl font-black">{analysis.verdict}</div>
              {description && <div className="text-white/60 text-sm mt-1">&ldquo;{description}&rdquo;</div>}
            </div>

            {/* Criteria */}
            <div className="space-y-2">
              {analysis.criteria.map((c, i) => (
                <div key={i} className="rounded-xl glass-panel p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {c.good
                        ? <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0"/>
                        : c.score >= 50
                        ? <AlertTriangle className="h-4 w-4 text-amber-500 flex-shrink-0"/>
                        : <TrendingDown className="h-4 w-4 text-red-500 flex-shrink-0"/>
                      }
                      <span className="text-sm font-semibold">{c.label}</span>
                    </div>
                    <span className="text-sm font-black" style={{color: c.score >= 75 ? "#10b981" : c.score >= 50 ? "#f59e0b" : "#ef4444"}}>{c.score}/100</span>
                  </div>
                  <div className="h-1.5 bg-secondary rounded-full overflow-hidden mb-2">
                    <div className="h-full rounded-full transition-all" style={{width:`${c.score}%`, background: c.score >= 75 ? "#10b981" : c.score >= 50 ? "#f59e0b" : "#ef4444"}}/>
                  </div>
                  <p className="text-xs text-muted-foreground">{c.detail}</p>
                </div>
              ))}
            </div>

            {/* FIRE impact */}
            <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-lg">🔥</span>
                <span className="text-sm font-bold">Impacto no FIRE</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Se investisses <span className="font-semibold text-foreground"><SensitiveValue>{formatCurrency(analysis.val)}</SensitiveValue></span> em vez de gastar, valeria{" "}
                <span className="font-bold text-orange-600"><SensitiveValue>{formatCurrency(analysis.fireImpact)}</SensitiveValue></span> em 20 anos (7% retorno).
              </p>
            </div>

            {/* Quick tips */}
            <div className="rounded-xl bg-secondary/60 p-4 space-y-2">
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Antes de decidir</p>
              {[
                "Já esperei 72 horas desde que quis comprar?",
                "Tenho o dinheiro disponível sem tocar no fundo de emergência?",
                "Vai melhorar a minha vida por mais de 1 mês?",
                "Há uma alternativa mais barata que serve o mesmo propósito?",
              ].map((q, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <span className="text-primary font-bold flex-shrink-0">{i+1}.</span>
                  <span>{q}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
