"use client"

import { useState, useMemo } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { parseISO, startOfMonth, endOfMonth, isWithinInterval, subMonths, addMonths, format } from "date-fns"
import { pt } from "date-fns/locale"
import {
  Plus, Trash2,
  AlertTriangle, CheckCircle2, Layers, Lock, Unlock,
  ArrowRight,
} from "lucide-react"
import { PieChart, Pie, Cell, Tooltip, AreaChart, Area, XAxis, CartesianGrid } from "recharts"
import { SafeResponsiveContainer } from "@/components/ui/safe-chart"
import { cn } from "@/lib/utils"
import { computeAmortizationSlices, toMonthKey } from "@/lib/amortization"
import type { AmortizedTransaction } from "@/lib/amortization"
import { ChartTooltip } from "@/components/ui/chart-tooltip"

const PRESETS = [
  {
    name: "50/30/20",
    desc: "Necessidades / Desejos / Poupança",
    icon: "🏠",
    buckets: [
      { label: "Necessidades", pct: 50, color: "#00f5d4", examples: "Renda, alimentação, transporte, utilities" },
      { label: "Desejos",      pct: 30, color: "#f15bb5", examples: "Lazer, restaurantes, compras, subscrições" },
      { label: "Poupança",     pct: 20, color: "#00bbf9", examples: "Fundo emergência, investimentos, metas" },
    ],
  },
  {
    name: "70/20/10",
    desc: "Despesas / Poupança / Dívidas",
    icon: "💰",
    buckets: [
      { label: "Despesas",       pct: 70, color: "#ff006e", examples: "Todas as despesas mensais" },
      { label: "Poupança",       pct: 20, color: "#00f5d4", examples: "Poupança e investimentos" },
      { label: "Dívidas/Doações",pct: 10, color: "#9b5de5", examples: "Pagamento de dívidas ou doações" },
    ],
  },
  {
    name: "FIRE 40/40/20",
    desc: "Máxima poupança para IF",
    icon: "🔥",
    buckets: [
      { label: "Necessidades",  pct: 40, color: "#00bbf9", examples: "Apenas o essencial" },
      { label: "Investimentos", pct: 40, color: "#00f5d4", examples: "ETFs, ações, imobiliário" },
      { label: "Lazer & Extras",pct: 20, color: "#fee440", examples: "Tudo o resto" },
    ],
  },
]

const COLORS = ["#00f5d4","#f15bb5","#fee440","#00bbf9","#9b5de5","#fb5607","#ff006e","#8338ec"]

export function AlocacaoView() {
  const { transactions, accounts, goals, isAmortizedMode } = useFinance()
  const { formatCurrency } = useCurrency()
  const avgIncome = useMemo(() => {
    const now = new Date()
    const months = Array.from({ length: 3 }, (_, i) => {
      const d = subMonths(now, i + 1)
      const start = startOfMonth(d), end = endOfMonth(d)
      return transactions
        .filter(t => { try { return t.type === "income" && isWithinInterval(parseISO(t.date), { start, end }) } catch { return false } })
        .reduce((s, t) => s + t.amount, 0)
    }).filter(v => v > 0)
    return months.length > 0 ? months.reduce((s, v) => s + v, 0) / months.length : 0
  }, [transactions])

  // Derivado: enquanto o utilizador não escreve, segue a média real (que só existe depois de /api/data responder)
  const [salaryInput, setSalaryInput] = useState<string | null>(null)
  const salary = salaryInput ?? (avgIncome > 0 ? avgIncome.toFixed(0) : "")
  const setSalary = (v: string) => setSalaryInput(v)
  const [preset, setPreset]   = useState(0)
  const [buckets, setBuckets] = useState(PRESETS[0].buckets.map(b => ({ ...b })))

  const totalPct = buckets.reduce((s, b) => s + b.pct, 0)
  const salaryVal = parseFloat(salary) || 0

  const applyPreset = (idx: number) => {
    setPreset(idx)
    setBuckets(PRESETS[idx].buckets.map(b => ({ ...b })))
  }
  const addBucket = () => {
    if (totalPct >= 100) return
    setBuckets(prev => [...prev, { label: "Nova Categoria", pct: Math.max(0, 100 - totalPct), color: COLORS[prev.length % COLORS.length], examples: "" }])
  }
  const removeBucket    = (i: number) => setBuckets(prev => prev.filter((_, idx) => idx !== i))
  const updateBucket    = (i: number, field: "label" | "pct" | "color" | "examples", value: string | number) =>
    setBuckets(prev => prev.map((b, idx) => idx === i ? { ...b, [field]: value } : b))

  // ── Amortizações futuras (capital "preso") ─────────────────
  const amortizedTxs = useMemo((): AmortizedTransaction[] =>
    transactions
      .filter(t => t.isAmortized && t.totalUnits && t.unitType)
      .map(t => ({
        id: t.id, date: t.date, description: t.description,
        amount: t.amount, type: t.type, category: t.category,
        isAmortized: true as const,
        amortizationType: t.amortizationType || "linear",
        unitType: t.unitType!, totalUnits: t.totalUnits!,
        amortizationStart: t.amortizationStart || t.date,
      })),
  [transactions])

  const futureCommitmentsTotal = useMemo(() => {
    const mk = toMonthKey(addMonths(new Date(), 1))
    let total = 0
    amortizedTxs.forEach(tx => {
      computeAmortizationSlices({
        startDate: tx.amortizationStart || tx.date,
        totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits,
      }).filter(s => s.monthKey === mk).forEach(s => { total += s.amount })
    })
    return total
  }, [amortizedTxs])

  const futureCommitmentsChart = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }, (_, i) => {
      const d  = addMonths(now, i + 1)
      const mk = toMonthKey(d)
      let committed = 0
      amortizedTxs.forEach(tx => {
        computeAmortizationSlices({
          startDate: tx.amortizationStart || tx.date,
          totalAmount: tx.amount, unitType: tx.unitType, totalUnits: tx.totalUnits,
        }).filter(s => s.monthKey === mk).forEach(s => { committed += s.amount })
      })
      const libre = salaryVal > 0 ? Math.max(salaryVal - committed, 0) : 0
      return { month: format(d, "MMM", { locale: pt }), comprometido: Math.round(committed), livre: Math.round(libre) }
    })
  }, [amortizedTxs, salaryVal])

  // ── Comparação real ─────────────────────────────────────────
  const actualSpending = useMemo(() => {
    const now = new Date()
    const start = startOfMonth(now), end = endOfMonth(now)
    const monthTxs = transactions.filter(t => { try { return isWithinInterval(parseISO(t.date), { start, end }) } catch { return false } })
    return {
      expense: monthTxs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0),
      savings: monthTxs.filter(t => t.type === "savings" || t.type === "investment").reduce((s, t) => s + t.amount, 0),
      income:  monthTxs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0),
    }
  }, [transactions])

  // ── Distribuição de activos ─────────────────────────────────
  const assetDistribution = useMemo(() => {
    const checking   = accounts.filter(a => a.type === "checking" || a.type === "cash").reduce((s, a) => s + a.balance, 0)
    const savings    = accounts.filter(a => a.type === "savings").reduce((s, a) => s + a.balance, 0)
    const investment = accounts.filter(a => a.type === "investment").reduce((s, a) => s + a.balance, 0)
    const goalsTotal = goals.reduce((s, g) => s + g.currentAmount, 0)
    const total      = Math.max(checking + savings + investment + goalsTotal, 1)
    return [
      { name: "Conta Corrente", value: checking,   color: "#00bbf9", pct: (checking / total) * 100 },
      { name: "Poupança",       value: savings,    color: "#00f5d4", pct: (savings / total) * 100 },
      { name: "Investimentos",  value: investment, color: "#9b5de5", pct: (investment / total) * 100 },
      { name: "Metas",          value: goalsTotal, color: "#f15bb5", pct: (goalsTotal / total) * 100 },
    ].filter(a => a.value > 0)
  }, [accounts, goals])

  // Alvo de poupança = soma dos buckets de poupança/investimento (fallback 20%); alvo de despesas = tudo o resto
  const savingsBucketPct = (() => {
    const matched = buckets.filter(b => b.label.toLowerCase().includes("poupan") || b.label.toLowerCase().includes("invest"))
    return matched.length > 0 ? matched.reduce((sum, b) => sum + b.pct, 0) : 20
  })()
  const expenseBucketPct = Math.max(100 - savingsBucketPct, 0)
  const totalNetWorth = accounts.reduce((s, a) => s + a.balance, 0)
  const pieData       = buckets.map(b => ({ name: b.label, value: b.pct, color: b.color }))

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-10">
      
      {/* ── HEADER NEON ── */}
      <div className="flex flex-col gap-1 mb-8">
        <span className="text-[10px] text-white/40 font-bold uppercase tracking-[0.3em]">Gestão & Estratégia</span>
        <h2 className="text-4xl md:text-5xl font-black tracking-[0.15em] uppercase text-transparent bg-clip-text bg-gradient-to-r from-white to-white/40">
          PLANNING
        </h2>
      </div>

      {/* ── Distribuição do Património ── */}
      <div className="rounded-[24px] border border-white/10 bg-[#0a0a0a] p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#00f5d4]/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3" />
        
        <div className="flex items-center justify-between mb-8 relative z-10">
          <div>
            <h3 className="text-[10px] text-white/40 font-bold uppercase tracking-widest mb-1">Distribuição Atual</h3>
            <p className="text-xs text-white/60">Capital total disponível</p>
          </div>
          <div className="text-right">
            <div className="text-2xl md:text-3xl font-black font-mono tracking-tighter text-white">
              <SensitiveValue>{formatCurrency(totalNetWorth)}</SensitiveValue>
            </div>
          </div>
        </div>

        {assetDistribution.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-sm text-white/30 uppercase tracking-widest font-bold">
            Sem dados de contas
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center relative z-10">
            <div className="h-48 drop-shadow-[0_0_15px_rgba(0,245,212,0.15)]">
              <SafeResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={assetDistribution} dataKey="value" cx="50%" cy="50%" outerRadius={85} innerRadius={60} stroke="none" paddingAngle={4} isAnimationActive={false}>
                    {assetDistribution.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />}
                  />
                </PieChart>
              </SafeResponsiveContainer>
            </div>
            <div className="space-y-4">
              {assetDistribution.map((a, i) => (
                <div key={i} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full shadow-[0_0_8px_currentColor]" style={{ backgroundColor: a.color, color: a.color }} />
                      <span className="text-xs font-bold tracking-wider uppercase text-white/80">{a.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-black font-mono tracking-tight" style={{ color: a.color }}>
                        <SensitiveValue>{formatCurrency(a.value)}</SensitiveValue>
                      </span>
                      <span className="text-[10px] font-bold text-white/30 w-8 text-right">{a.pct.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-1000 ease-out shadow-[0_0_10px_currentColor]" style={{ width: `${a.pct}%`, backgroundColor: a.color, color: a.color }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Capital Preso vs Livre (só com amortizações) ── */}
      {isAmortizedMode && futureCommitmentsTotal > 0 && (
        <div className="rounded-[24px] border border-[#9b5de5]/20 bg-[#9b5de5]/5 p-6 shadow-[0_0_30px_rgba(155,93,229,0.05)] relative overflow-hidden">
          <div className="absolute top-0 right-0 w-full h-1 bg-gradient-to-r from-transparent via-[#9b5de5]/50 to-transparent opacity-50" />
          
          <div className="flex items-center gap-3 mb-2">
            <Layers className="h-5 w-5 text-[#9b5de5]" />
            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9b5de5]">Fluxo de Capital Futuro</h3>
          </div>
          <p className="text-xs text-white/50 mb-6 font-medium">
            Projeção de impacto das amortizações na liquidez mensal.
          </p>
          
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="rounded-[16px] border border-[#9b5de5]/20 bg-black/40 p-4 text-center backdrop-blur-sm">
              <Lock className="h-4 w-4 text-[#9b5de5] mx-auto mb-2 opacity-80" />
              <div className="text-[9px] uppercase tracking-widest text-white/40 mb-1 font-bold">Comprometido</div>
              <div className="text-xl md:text-2xl font-black font-mono text-[#9b5de5]">
                {formatCurrency(futureCommitmentsTotal)}
              </div>
            </div>
            <div className="rounded-[16px] border border-[#00f5d4]/20 bg-black/40 p-4 text-center backdrop-blur-sm">
              <Unlock className="h-4 w-4 text-[#00f5d4] mx-auto mb-2 opacity-80" />
              <div className="text-[9px] uppercase tracking-widest text-white/40 mb-1 font-bold">Capital Livre</div>
              <div className="text-xl md:text-2xl font-black font-mono text-[#00f5d4]">
                {formatCurrency(Math.max((salaryVal || avgIncome) - futureCommitmentsTotal, 0))}
              </div>
            </div>
          </div>

          {salaryVal > 0 && (
            <div className="h-48 mt-4">
              <SafeResponsiveContainer width="100%" height="100%">
                <AreaChart data={futureCommitmentsChart}>
                  <defs>
                    <linearGradient id="neonPurple" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#9b5de5" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#9b5de5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="neonCyan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00f5d4" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#00f5d4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff" strokeOpacity={0.05} />
                  <XAxis dataKey="month" tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 'bold' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} />} />
                  <Area type="monotone" dataKey="comprometido" name="Comprometido" stroke="#9b5de5" strokeWidth={3} fill="url(#neonPurple)" dot={{ r: 0, fill: '#9b5de5', strokeWidth: 2, stroke: '#000' }} activeDot={{ r: 6, strokeWidth: 0 }} isAnimationActive={false} />
                  <Area type="monotone" dataKey="livre" name="Livre" stroke="#00f5d4" strokeWidth={3} fill="url(#neonCyan)" dot={{ r: 0, fill: '#00f5d4', strokeWidth: 2, stroke: '#000' }} activeDot={{ r: 6, strokeWidth: 0 }} isAnimationActive={false} />
                </AreaChart>
              </SafeResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* ── Rendimento + Preset + Editor ── */}
      <div className="rounded-[24px] border border-white/10 bg-[#0a0a0a] p-6 shadow-2xl">
        <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] mb-3 block">Rendimento Alvo</label>
        <div className="relative mb-3">
          <span className="absolute left-5 top-1/2 -translate-y-1/2 text-[#00f5d4] font-black text-xl">€</span>
          <input type="number" value={salary} onChange={e => setSalary(e.target.value)} placeholder="0.00"
            className="w-full pl-10 pr-5 py-4 text-3xl font-black rounded-[16px] border border-white/10 bg-black/50 text-white placeholder:text-white/20 focus:outline-none focus:border-[#00f5d4]/50 focus:bg-white/5 transition-all font-mono shadow-inner" />
        </div>
        {avgIncome > 0 && (
          <button onClick={() => setSalary(avgIncome.toFixed(0))}
            className="text-[10px] uppercase tracking-widest text-[#00bbf9] hover:text-white transition-colors mb-6 flex items-center gap-2 font-bold">
            <ArrowRight className="h-3 w-3" /> Usar média real ({formatCurrency(avgIncome)})
          </button>
        )}

        <div className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] mb-4">Estratégias Base</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
          {PRESETS.map((p, i) => (
            <button key={i} onClick={() => applyPreset(i)}
              className={cn("p-4 rounded-[16px] border text-left transition-all duration-300 relative overflow-hidden",
                preset === i ? "border-[#00f5d4]/50 bg-[#00f5d4]/5" : "border-white/5 bg-white/5 hover:border-white/20")}>
              {preset === i && <div className="absolute top-0 left-0 w-full h-0.5 bg-[#00f5d4] shadow-[0_0_10px_#00f5d4]" />}
              <div className="text-2xl mb-2 opacity-80">{p.icon}</div>
              <div className={cn("font-bold text-xs uppercase tracking-wider mb-1", preset === i ? "text-[#00f5d4]" : "text-white")}>{p.name}</div>
              <div className="text-[10px] text-white/40 font-medium">{p.desc}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center border-t border-white/5 pt-8">
          <div className="h-56 drop-shadow-[0_0_15px_rgba(255,255,255,0.05)]">
            <SafeResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" cx="50%" cy="50%" outerRadius={90} innerRadius={65} stroke="none" paddingAngle={4} isAnimationActive={false}>
                  {pieData.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} unit="pct" />}
                />
              </PieChart>
            </SafeResponsiveContainer>
          </div>

          <div>
            <div className="flex items-center justify-between mb-5">
              <div className={cn("text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-lg border",
                totalPct === 100 ? "border-[#00f5d4]/30 bg-[#00f5d4]/10 text-[#00f5d4]"
                  : totalPct > 100 ? "border-[#ff006e]/30 bg-[#ff006e]/10 text-[#ff006e]" : "border-[#fee440]/30 bg-[#fee440]/10 text-[#fee440]")}>
                {totalPct}% / 100%
              </div>
              <button onClick={addBucket} disabled={totalPct >= 100}
                className="text-[10px] uppercase tracking-widest font-bold text-white/50 hover:text-white flex items-center gap-2 disabled:opacity-30 transition-colors border border-white/10 px-3 py-1.5 rounded-lg bg-black/50">
                <Plus className="h-3 w-3" /> Nova Label
              </button>
            </div>
            <div className="space-y-3">
              {buckets.map((b, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="h-3 w-3 rounded-full flex-shrink-0 shadow-[0_0_8px_currentColor]" style={{ backgroundColor: b.color, color: b.color }} />
                  <input value={b.label} onChange={e => updateBucket(i, "label", e.target.value)}
                    className="flex-1 px-3 py-2 text-xs font-bold uppercase tracking-wider rounded-[10px] border border-white/10 bg-black/50 text-white focus:outline-none focus:border-white/30 min-w-0 transition-colors" />
                  <div className="flex items-center gap-1">
                    <input type="number" value={b.pct}
                      onChange={e => updateBucket(i, "pct", Math.max(0, Math.min(100, parseInt(e.target.value) || 0)))}
                      className="w-14 px-2 py-2 text-sm font-black rounded-[10px] border border-white/10 bg-black/50 focus:outline-none focus:border-white/30 text-center font-mono text-white transition-colors" />
                  </div>
                  {buckets.length > 2 && (
                    <button onClick={() => removeBucket(i)}
                      className="h-8 w-8 flex items-center justify-center rounded-[10px] text-white/30 hover:text-[#ff006e] hover:bg-[#ff006e]/10 hover:border-[#ff006e]/30 border border-transparent transition-all flex-shrink-0">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Valores do Plano (Cards Individuais) ── */}
      {salaryVal > 0 && totalPct === 100 && (
        <div className="rounded-[24px] border border-white/10 bg-[#0a0a0a] p-6 shadow-2xl">
          <h3 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] mb-6 block">
            Projeção em Dinheiro (<span className="text-white/80">{formatCurrency(salaryVal)}</span>)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {buckets.map((b, i) => {
              const allocated = (salaryVal * b.pct) / 100
              const isAmortComm = isAmortizedMode && futureCommitmentsTotal > 0 && i === 0
              return (
                <div key={i} className={cn(
                  "rounded-[16px] border p-5 transition-all relative overflow-hidden",
                  isAmortComm ? "border-[#9b5de5]/30 bg-[#9b5de5]/5" : "border-white/5 bg-black/40 hover:bg-white/5"
                )}>
                  {isAmortComm && <div className="absolute top-0 right-0 w-16 h-16 bg-[#9b5de5]/20 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2" />}
                  
                  <div className="flex items-start justify-between mb-4 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full flex items-center justify-center shadow-[0_0_15px_currentColor]" style={{ backgroundColor: b.color + "15", color: b.color }}>
                        <div className="h-3 w-3 rounded-full" style={{ backgroundColor: b.color }} />
                      </div>
                      <span className="font-bold text-xs uppercase tracking-wider text-white/90">{b.label}</span>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-white/30">{b.pct}%</span>
                  </div>
                  
                  <div className="text-2xl md:text-3xl font-black font-mono tracking-tighter relative z-10" style={{ color: b.color }}>
                    <SensitiveValue>{formatCurrency(allocated)}</SensitiveValue>
                  </div>
                  
                  <div className="h-1 bg-white/5 rounded-full overflow-hidden mt-4 relative z-10">
                    <div className="h-full rounded-full shadow-[0_0_8px_currentColor]" style={{ width: `100%`, backgroundColor: b.color, color: b.color }} />
                  </div>

                  {isAmortComm && futureCommitmentsTotal > 0 && (
                    <div className="mt-4 pt-3 border-t border-[#9b5de5]/20 flex items-start gap-2 text-[10px] text-[#9b5de5] font-bold uppercase tracking-wider leading-relaxed relative z-10">
                      <Lock className="h-3 w-3 shrink-0 mt-0.5" />
                      <span>
                        {formatCurrency(futureCommitmentsTotal)} Preso em amortização.<br/>
                        <span className="text-[#00f5d4]">{formatCurrency(Math.max(allocated - futureCommitmentsTotal, 0))} Totalmente Livre.</span>
                      </span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Plano vs Realidade ── */}
      {salaryVal > 0 && actualSpending.income > 0 && (
        <div className="rounded-[24px] border border-white/10 bg-[#0a0a0a] p-6 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-64 h-64 bg-[#f15bb5]/5 rounded-full blur-3xl -translate-y-1/2 -translate-x-1/3 pointer-events-none" />
          
          <div className="flex flex-col mb-6 relative z-10">
            <h3 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] mb-1">Mês Corrente</h3>
            <span className="text-xl font-black uppercase tracking-widest text-white">Plano <span className="text-white/20">VS</span> Realidade</span>
          </div>

          <div className="space-y-4 relative z-10">
            {[
              {
                label: "Despesas & Necessidades",
                planned: (salaryVal * expenseBucketPct) / 100,
                actual: actualSpending.expense, 
                colorPlanned: "#ff006e", colorActual: "#ff006e"
              },
              {
                label: "Poupança & Investimento",
                planned: (salaryVal * savingsBucketPct) / 100,
                actual: actualSpending.savings, 
                colorPlanned: "#00f5d4", colorActual: "#00f5d4"
              },
            ].map((s, i) => {
              const diff    = s.actual - s.planned
              const isOver  = diff > 0
              const isExpense = s.label.includes("Despesas")
              const isGood  = isExpense ? !isOver : isOver
              return (
                <div key={i} className="p-5 rounded-[16px] border border-white/5 bg-black/40 hover:bg-white/5 transition-colors">
                  <div className="flex items-center justify-between mb-5">
                    <span className="text-xs font-bold uppercase tracking-widest text-white/80">{s.label}</span>
                    <div className={cn("flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg border shadow-sm",
                      isGood ? "border-[#00f5d4]/30 bg-[#00f5d4]/10 text-[#00f5d4] shadow-[#00f5d4]/10" : "border-[#ff006e]/30 bg-[#ff006e]/10 text-[#ff006e] shadow-[#ff006e]/10")}>
                      {isGood ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                      {isOver ? "+" : ""}{formatCurrency(Math.abs(diff))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-6 text-xs mb-4">
                    <div>
                      <div className="text-[10px] uppercase font-bold tracking-widest text-white/30 mb-1">Alvo do Plano</div>
                      <div className="font-black text-xl font-mono text-white/60">
                        <SensitiveValue>{formatCurrency(s.planned)}</SensitiveValue>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold tracking-widest text-white/30 mb-1">Gasto Real</div>
                      <div className="font-black text-xl font-mono drop-shadow-[0_0_8px_currentColor]" style={{ color: s.colorActual }}>
                        <SensitiveValue>{formatCurrency(s.actual)}</SensitiveValue>
                      </div>
                    </div>
                  </div>
                  <div className="h-1.5 bg-white/5 rounded-full overflow-hidden relative">
                    <div className="absolute top-0 left-0 h-full bg-white/20 z-0" style={{ width: `100%` }} />
                    <div className="absolute top-0 left-0 h-full rounded-full transition-all duration-1000 z-10 shadow-[0_0_10px_currentColor]" style={{
                      width: `${Math.min((s.actual / Math.max(s.planned, 1)) * 100, 100)}%`,
                      backgroundColor: s.colorActual, color: s.colorActual
                    }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {totalPct !== 100 && salaryVal > 0 && (
        <div className="flex items-center gap-4 p-5 rounded-[16px] border border-[#fee440]/30 bg-[#fee440]/10 shadow-[0_0_15px_rgba(254,228,64,0.1)]">
          <AlertTriangle className="h-6 w-6 text-[#fee440] flex-shrink-0 animate-pulse" />
          <p className="text-xs uppercase font-bold tracking-widest text-[#fee440]">
            Erro de Alocação: O plano atual soma <strong className="font-black font-mono text-sm">{totalPct}%</strong>. Ajusta para atingir exatos 100%.
          </p>
        </div>
      )}
    </div>
  )
}
