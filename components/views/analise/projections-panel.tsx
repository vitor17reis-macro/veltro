"use client"
import { useState, useMemo } from "react"
import { FlaskConical, Scissors, LineChart as LineChartIcon, Target, Gauge, AlertTriangle as AlertIcon, Calendar as CalendarIcon, type LucideIcon } from "lucide-react"
import { Line, XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area, ComposedChart } from "recharts"
import { addMonths, format } from "date-fns"
import { pt } from "date-fns/locale"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Category, Transaction } from "@/lib/types"
import {
  applyCustomStressTest, simulateCategoryCut, computeBudgetComplianceHistory,
  projectNetWorthSmart, computeHistoricalVolatility, type MonthlyBalancePoint,
  type CurrentMonthEstimate,
} from "@/lib/analytics"
import type { MonthlyBucket } from "@/lib/amortization"
import { ChartTooltip } from "@/components/ui/chart-tooltip"
import { SafeResponsiveContainer } from "@/components/ui/safe-chart"
import { RangeSlider } from "@/components/ui/range-slider"

function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }

// Tooltip customizado extraído para components/ui/chart-tooltip.tsx

function EmptyState({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 border-2 border-dashed border-border/25 rounded-2xl">
      <Icon className="h-8 w-8 mb-2.5 text-muted-foreground/40" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-[11px] text-muted-foreground mt-1 text-center max-w-[260px]">{sub}</p>
    </div>
  )
}

const confidenceConfig = {
  alta:  { label: "Confiança Alta",  color: "#10b981", sub: "8+ meses de histórico real" },
  media: { label: "Confiança Média", color: "#f59e0b", sub: "4-7 meses de histórico" },
  baixa: { label: "Confiança Baixa", color: "#ef4444", sub: "Poucos meses de histórico — resultado indicativo" },
}

export function ProjectionsPanel({
  rawBucket, netWorth, monthlyBalances, currentMonthEstimate, categories, transactions, monthKeys, formatCurrency, getCategoryName,
}: {
  rawBucket: MonthlyBucket
  netWorth: number
  monthlyBalances: MonthlyBalancePoint[]
  currentMonthEstimate: CurrentMonthEstimate
  categories: Category[]
  transactions: Transaction[]
  monthKeys: string[]
  formatCurrency: (v: number) => string
  getCategoryName: (id: string) => string
}) {
  // ── Volatilidade real detetada no histórico ──────────────────
  const volatility = useMemo(
    () => computeHistoricalVolatility(monthlyBalances.filter(m => !m.isFuture)),
    [monthlyBalances]
  )

  const [customIncomeDropPct, setCustomIncomeDropPct] = useState<number | null>(null)
  const [customExpenseRisePct, setCustomExpenseRisePct] = useState<number | null>(null)
  const usedCustomStress = customIncomeDropPct !== null || customExpenseRisePct !== null
  // Sem useEffect: deriva diretamente do estado, sem risco de loop de re-render
  const incomeDropPct = customIncomeDropPct ?? volatility.suggestedIncomeDropPct
  const expenseRisePct = customExpenseRisePct ?? volatility.suggestedExpenseRisePct
  const setIncomeDropPct = (v: number) => setCustomIncomeDropPct(v)
  const setExpenseRisePct = (v: number) => setCustomExpenseRisePct(v)

  const [cutPct, setCutPct] = useState(15)
  const [projMonths, setProjMonths] = useState(12)

  const topSpendCategoryId = useMemo(() => {
    const totals: Record<string, number> = {}
    transactions.filter(t => t.type === "expense").forEach(t => { totals[t.category] = (totals[t.category] || 0) + t.amount })
    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1])
    return sorted[0]?.[0] || categories.find(c => c.type === "expense")?.id || ""
  }, [transactions, categories])

  const [cutCategoryId, setCutCategoryId] = useState<string>("")
  const effectiveCutCategoryId = cutCategoryId || topSpendCategoryId

  const stressed = useMemo(() => applyCustomStressTest(rawBucket, { incomeDropPct, expenseRisePct }), [rawBucket, incomeDropPct, expenseRisePct])
  const netStress = stressed.income - stressed.expense - stressed.savings - stressed.investment
  const netNormal = rawBucket.income - rawBucket.expense - rawBucket.savings - rawBucket.investment
  const stressDelta = netStress - netNormal

  const cutCategoryAvgSpend = useMemo(() => {
    if (!effectiveCutCategoryId) return 0
    const monthsSet = new Set(monthKeys)
    // Só conta meses desde o primeiro registo da app (não divide por 12 se só há 9 meses de dados)
    const firstMk = transactions.reduce((min, t) => { const mk = t.date.slice(0, 7); return mk < min ? mk : min }, "9999-99")
    const activeMonths = monthKeys.filter(mk => mk >= firstMk).length
    const total = transactions
      .filter(t => t.type === "expense" && t.category === effectiveCutCategoryId && monthsSet.has(t.date.slice(0, 7)))
      .reduce((s, t) => s + t.amount, 0)
    return activeMonths > 0 ? total / activeMonths : 0
  }, [effectiveCutCategoryId, transactions, monthKeys])

  const cutResult = useMemo(() => simulateCategoryCut(cutCategoryAvgSpend, cutPct), [cutCategoryAvgSpend, cutPct])
  const cutCategoryName = categories.find(c => c.id === effectiveCutCategoryId)?.name || "—"
  const cutCategoryColor = categories.find(c => c.id === effectiveCutCategoryId)?.color || "#8b5cf6"

  // ── Projeção inteligente ──────────────────────────────────────
  const smartProjection = useMemo(
    () => projectNetWorthSmart(netWorth, monthlyBalances, projMonths, currentMonthEstimate),
    [netWorth, monthlyBalances, projMonths, currentMonthEstimate]
  )
  const projectionChartData = useMemo(() => [
    { month: 0, likely: netWorth, optimistic: netWorth, pessimistic: netWorth, rangeDelta: 0 },
    ...smartProjection.months.map((m) => ({ ...m, rangeDelta: m.optimistic - m.pessimistic })),
  ], [netWorth, smartProjection])
  const finalLikely = smartProjection.months[smartProjection.months.length - 1]?.likely ?? netWorth
  const finalOptimistic = smartProjection.months[smartProjection.months.length - 1]?.optimistic ?? netWorth
  const finalPessimistic = smartProjection.months[smartProjection.months.length - 1]?.pessimistic ?? netWorth
  const projectionGrowing = finalLikely >= netWorth
  const cfg = confidenceConfig[smartProjection.confidence]

  const complianceHistory = useMemo(() => computeBudgetComplianceHistory(transactions, categories, monthKeys), [transactions, categories, monthKeys])
  const hasBudgets = categories.some(c => c.budget && c.budget > 0)
  const avgCompliance = complianceHistory.length > 0 ? complianceHistory.reduce((s, c) => s + c.compliancePct, 0) / complianceHistory.length : 0
  const complianceColor = avgCompliance >= 70 ? "#10b981" : avgCompliance >= 40 ? "#f59e0b" : "#ef4444"

  return (
    <div className="space-y-4">
      {/* Fim de mês corrente — âncora real do motor obsessivo */}
      <div className={cn("rounded-2xl border p-5",
        currentMonthEstimate.incomeDelayed
          ? "border-red-500/30 bg-gradient-to-br from-red-500/6 via-transparent to-transparent"
          : "glass-panel")}>
        <div className="flex items-center gap-2 mb-4">
          <div className={cn("h-8 w-8 rounded-xl flex items-center justify-center", currentMonthEstimate.incomeDelayed ? "bg-red-500/12" : "bg-blue-500/12")}>
            <CalendarIcon className={cn("h-4 w-4", currentMonthEstimate.incomeDelayed ? "text-red-500" : "text-blue-500")} />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-sm">Fim do Mês Atual — Estimativa Real</h3>
            <p className="text-[10px] text-muted-foreground">Dia {currentMonthEstimate.dayOfMonth} de {currentMonthEstimate.daysInMonth} · combina o que já aconteceu com o teu padrão habitual</p>
          </div>
        </div>
        <div className="h-1.5 bg-secondary rounded-full overflow-hidden mb-4">
          <div className="h-full rounded-full transition-all duration-700"
            style={{ width: `${(currentMonthEstimate.dayOfMonth / currentMonthEstimate.daysInMonth) * 100}%`,
              background: "linear-gradient(90deg, var(--primary), var(--accent))" }} />
        </div>

        {currentMonthEstimate.incomeDelayed && currentMonthEstimate.incomeDelayedDetail && (
          <div className="flex items-start gap-2 mb-4 text-xs text-red-600 bg-red-500/8 border border-red-500/20 rounded-xl p-3">
            <AlertIcon className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <span><strong>Rendimento atrasado:</strong> {currentMonthEstimate.incomeDelayedDetail}</span>
          </div>
        )}

        {currentMonthEstimate.paceAlert && (
          <div className="flex items-start gap-2 mb-4 text-xs text-orange-600 bg-orange-500/8 border border-orange-500/20 rounded-xl p-3">
            <AlertIcon className="h-4 w-4 flex-shrink-0 mt-0.5" />
            <span><strong>Ritmo de gasto elevado:</strong> excluindo imprevistos pontuais, o teu ritmo diário normal este mês já está acima do habitual — vale a pena rever as próximas despesas.</span>
          </div>
        )}

        {currentMonthEstimate.pendingRecurringItems.length > 0 && (
          <div className="mb-4 text-xs bg-amber-500/8 border border-amber-500/20 rounded-xl p-3">
            <div className="font-bold text-amber-700 mb-1.5">Compromissos ainda por pagar este mês:</div>
            <div className="space-y-1">
              {currentMonthEstimate.pendingRecurringItems.map((p, i) => (
                <div key={i} className="flex justify-between text-amber-700/90">
                  <span>{getCategoryName(p.categoryId)}</span>
                  <span className="font-mono font-bold">{formatCurrency(p.expectedAmount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border p-3.5 text-center" style={{ background: "var(--secondary)", borderColor: "var(--border)" }}>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Saldo real até hoje</div>
            <div className={cn("text-lg font-black font-mono", currentMonthEstimate.actualNetSoFar >= 0 ? "text-emerald-500" : "text-red-500")}>
              {formatCurrency(currentMonthEstimate.actualNetSoFar)}
            </div>
          </div>
          <div className="rounded-xl bg-primary/8 border border-primary/20 p-3.5 text-center">
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Estimativa fim do mês</div>
            <div className={cn("text-lg font-black font-mono", currentMonthEstimate.projectedNet >= 0 ? "text-emerald-500" : "text-red-500")}>
              {formatCurrency(currentMonthEstimate.projectedNet)}
            </div>
          </div>
        </div>
      </div>

      {/* Stress Test + "E se cortasses" lado a lado — ambos simuladores interativos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className={cn("rounded-2xl border p-5 transition-all duration-500",
        netStress >= 0
          ? "border-emerald-500/25 bg-gradient-to-br from-emerald-500/6 via-transparent to-transparent"
          : "border-red-500/25 bg-gradient-to-br from-red-500/6 via-transparent to-transparent")}>
        <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className={cn("h-8 w-8 rounded-xl flex items-center justify-center", netStress >= 0 ? "bg-emerald-500/12" : "bg-red-500/12")}>
              <FlaskConical className={cn("h-4 w-4", netStress >= 0 ? "text-emerald-500" : "text-red-500")} />
            </div>
            <div>
              <h3 className="font-bold text-sm">Stress Test Calibrado</h3>
              <p className="text-[10px] text-muted-foreground">Baseado na tua volatilidade histórica real</p>
            </div>
          </div>
          {!usedCustomStress && (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-violet-600 bg-violet-500/10 px-2.5 py-1 rounded-full">
              <Gauge className="h-3 w-3" />
              Sugestão automática: rendimento oscila {volatility.incomeVolatilityPct}%, despesas {volatility.expenseVolatilityPct}%
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 mb-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Quebra de rendimento</label>
              <span className="text-xs font-black font-mono text-red-500">-{incomeDropPct}%</span>
            </div>
            <RangeSlider value={incomeDropPct} onChange={setIncomeDropPct}
              accentClassName="accent-red-500 text-red-500"
              formatValue={v => `-${v}%`} />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Aumento de despesas</label>
              <span className="text-xs font-black font-mono text-orange-500">+{expenseRisePct}%</span>
            </div>
            <RangeSlider value={expenseRisePct} onChange={setExpenseRisePct}
              accentClassName="accent-orange-500 text-orange-500"
              formatValue={v => `+${v}%`} />
          </div>
        </div>
        {usedCustomStress && (
          <button onClick={() => { setCustomIncomeDropPct(null); setCustomExpenseRisePct(null) }}
            className="text-[10px] text-violet-600 hover:underline mb-3 -mt-2">
            ← voltar à sugestão calibrada automaticamente
          </button>
        )}
        <div className={cn("rounded-xl border p-5 text-center",
          netStress >= 0 ? "border-emerald-500/30 bg-emerald-500/8" : "border-red-500/30 bg-red-500/8")}>
          <div className={cn("text-3xl font-black mb-1.5", netStress >= 0 ? "text-emerald-500" : "text-red-500")}>
            {netStress >= 0 ? "✓ SOBREVIVES" : "✗ RUPTURA"}
          </div>
          <div className="text-sm text-muted-foreground">
            Net Flow em crise: <span className={cn("font-black font-mono", netStress >= 0 ? "text-emerald-500" : "text-red-500")}>{formatCurrency(netStress)}</span>
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            vs normal <span className="font-bold font-mono text-foreground">{formatCurrency(netNormal)}</span>
            {" "}· impacto de <span className="font-bold font-mono text-red-500">{formatCurrency(stressDelta)}</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl glass-panel p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="h-8 w-8 rounded-xl bg-violet-500/12 flex items-center justify-center">
            <Scissors className="h-4 w-4 text-violet-500" />
          </div>
          <div>
            <h3 className="font-bold text-sm">E se cortasses...?</h3>
            <p className="text-[10px] text-muted-foreground">Simula o impacto de reduzir uma categoria</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-5">
          <select value={effectiveCutCategoryId} onChange={e => setCutCategoryId(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-border/50 bg-secondary/60 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-500/20">
            {categories.filter(c => c.type === "expense").map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Corte</span>
              <span className="text-xs font-black font-mono text-violet-600">{cutPct}%</span>
            </div>
            <RangeSlider value={cutPct} onChange={setCutPct}
              accentClassName="accent-violet-500 text-violet-500"
              formatValue={v => `${v}%`} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl p-3.5" style={{ borderLeft: "3px solid #8b5cf6", background: "color-mix(in srgb, #8b5cf6 8%, var(--card))" }}>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1.5">Poupança/mês</div>
            <div className="text-lg font-black font-mono text-violet-600">{formatCurrency(cutResult.monthlySaving)}</div>
          </div>
          <div className="rounded-xl p-3.5" style={{ borderLeft: "3px solid #8b5cf6", background: "color-mix(in srgb, #8b5cf6 8%, var(--card))" }}>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1.5">Poupança/ano</div>
            <div className="text-lg font-black font-mono text-violet-600">{formatCurrency(cutResult.annualSaving)}</div>
          </div>
          <div className="rounded-xl border p-3.5" style={{ background: "var(--secondary)", borderColor: "var(--border)" }}>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center justify-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: cutCategoryColor }} />
              Base mensal
            </div>
            <div className="text-base font-black font-mono" style={{ color: "var(--foreground)" }}>{formatCurrency(cutCategoryAvgSpend)}</div>
          </div>
        </div>
        {cutCategoryAvgSpend === 0 && (
          <p className="text-[11px] text-muted-foreground text-center mt-3">Sem gastos registados em &ldquo;{cutCategoryName}&rdquo; no período analisado</p>
        )}
      </div>

      </div>

      {/* Projeção de património — inteligente, com cenários */}
      <div className="rounded-2xl glass-panel p-5">
        <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className={cn("h-8 w-8 rounded-xl flex items-center justify-center", projectionGrowing ? "bg-emerald-500/12" : "bg-red-500/12")}>
              <LineChartIcon className={cn("h-4 w-4", projectionGrowing ? "text-emerald-500" : "text-red-500")} />
            </div>
            <h3 className="font-bold text-sm">Projeção Inteligente de Património</h3>
          </div>
          <div className="flex gap-1 bg-secondary/50 rounded-full p-1">
            {[6, 12, 24].map(m => (
              <button key={m} onClick={() => setProjMonths(m)}
                className={cn("px-3 py-1 text-xs font-semibold rounded-full transition-all",
                  projMonths === m ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {m}m
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 mb-4 mt-2">
          <div className="flex items-end gap-0.5">
            {[1,2,3].map(bar => {
              const activeBars = smartProjection.confidence === "alta" ? 3 : smartProjection.confidence === "media" ? 2 : 1
              return <span key={bar} className="rounded-sm transition-all"
                style={{ width: 4, height: 6 + bar * 4, background: bar <= activeBars ? cfg.color : "var(--border)" }} />
            })}
          </div>
          <span className="text-xs font-bold" style={{ color: cfg.color }}>{cfg.label}</span>
          <span className="text-[11px] text-muted-foreground">— {cfg.sub}</span>
        </div>

        <p className="text-xs text-muted-foreground mb-4">
          Tendência real detetada: <span className="font-bold font-mono text-foreground">{formatCurrency(smartProjection.trendPerMonth)}</span>/mês
          {" "}(volatilidade ±{formatCurrency(smartProjection.volatility)})
        </p>

        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="rounded-xl p-3 text-center" style={{ borderLeft: "3px solid #ef4444", background: "color-mix(in srgb, #ef4444 6%, var(--card))" }}>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Pessimista</div>
            <div className="text-base font-black font-mono text-red-500">{formatCurrency(finalPessimistic)}</div>
          </div>
          <div className="rounded-xl p-3 text-center relative" style={{ borderLeft: `3px solid ${projectionGrowing ? "#10b981" : "#ef4444"}`, background: projectionGrowing ? "color-mix(in srgb, #10b981 10%, var(--card))" : "color-mix(in srgb, #ef4444 10%, var(--card))" }}>
            <div className="text-[9px] font-bold uppercase tracking-wider mb-1" style={{ color: projectionGrowing ? "#10b981" : "#ef4444" }}>Provável</div>
            <div className="text-xl font-black font-mono" style={{ color: projectionGrowing ? "#10b981" : "#ef4444" }}>{formatCurrency(finalLikely)}</div>
          </div>
          <div className="rounded-xl p-3 text-center" style={{ borderLeft: "3px solid #10b981", background: "color-mix(in srgb, #10b981 6%, var(--card))" }}>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Otimista</div>
            <div className="text-base font-black font-mono text-emerald-500">{formatCurrency(finalOptimistic)}</div>
          </div>
        </div>

        <div className="h-56">
          <SafeResponsiveContainer width="100%" height="100%">
            <ComposedChart data={projectionChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gProjBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.08} />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                const order = ["likely", "optimistic", "pessimistic"]
                const names: Record<string, string> = { likely: "Provável", optimistic: "Otimista", pessimistic: "Pessimista" }
                const colors: Record<string, string> = { likely: "#6366f1", optimistic: "#10b981", pessimistic: "#ef4444" }
                const seen = new Set<string>()
                const rows = payload.filter((p) => {
                  const key = String(p.dataKey ?? "")
                  if (!order.includes(key) || seen.has(key)) return false
                  seen.add(key); return true
                }).sort((a, b) => order.indexOf(String(a.dataKey ?? "")) - order.indexOf(String(b.dataKey ?? "")))
                return (
                  <div className="rounded-xl border p-3 shadow-2xl text-xs min-w-36" style={{ background: "var(--card)", borderColor: "var(--border)" }}>
                    <p className="font-bold mb-1.5" style={{ color: "var(--foreground)" }}>
                      {label === 0 ? "Hoje" : `Fim de ${format(addMonths(new Date(), Number(label ?? 1) - 1), "MMMM", { locale: pt })}`}
                    </p>
                    {rows.map((p, i) => {
                      const key = String(p.dataKey ?? "")
                      return (
                        <p key={i} className="font-semibold font-mono flex items-center justify-between gap-4" style={{ color: colors[key] }}>
                          <span>{names[key]}</span><span>{formatCurrency(Number(p.value ?? 0))}</span>
                        </p>
                      )
                    })}
                  </div>
                )
              }} />
              {/* Banda de incerteza — zona sombreada entre Pessimista e Otimista */}
              <Area type="monotone" dataKey="pessimistic" stackId="band" stroke="none" fill="transparent" isAnimationActive={false} />
              <Area type="monotone" dataKey="rangeDelta" stackId="band" stroke="none" fill="url(#gProjBand)" isAnimationActive={false} />
              <Line type="monotone" dataKey="pessimistic" name="Pessimista" stroke="#ef4444" strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="optimistic" name="Otimista" stroke="#10b981" strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="likely" name="Provável" stroke="#6366f1" strokeWidth={3} dot={false}
                activeDot={{ r: 6, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />
            </ComposedChart>
          </SafeResponsiveContainer>
        </div>
      </div>

      {/* Cumprimento histórico de orçamento */}
      <div className="rounded-2xl glass-panel p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-blue-500/12 flex items-center justify-center">
              <Target className="h-4 w-4 text-blue-500" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Cumprimento de Orçamento</h3>
              <p className="text-[10px] text-muted-foreground">Últimos {monthKeys.length} meses</p>
            </div>
          </div>
          {hasBudgets && (() => {
            const r = 16, circ = 2 * Math.PI * r, dash = (Math.min(avgCompliance, 100) / 100) * circ
            return (
              <div className="relative h-10 w-10 flex-shrink-0">
                <svg viewBox="0 0 40 40" className="h-10 w-10 -rotate-90">
                  <circle cx="20" cy="20" r={r} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="4" />
                  <circle cx="20" cy="20" r={r} fill="none" stroke={complianceColor} strokeWidth="4" strokeLinecap="round"
                    strokeDasharray={`${dash} ${circ}`} style={{ transition: "stroke-dasharray 0.7s cubic-bezier(0.16,1,0.3,1)" }} />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-[10px] font-black font-mono" style={{ color: complianceColor }}>
                  {avgCompliance.toFixed(0)}
                </div>
              </div>
            )
          })()}
        </div>
        {!hasBudgets ? (
          <EmptyState icon={Target} title="Sem orçamentos definidos" sub="Define orçamentos por categoria em Definições para acompanhares o teu histórico de cumprimento aqui" />
        ) : (
          <div className="h-48">
            <SafeResponsiveContainer width="100%" height="100%">
              <AreaChart data={complianceHistory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gCompliance" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={complianceColor} stopOpacity={0.3}/>
                    <stop offset="100%" stopColor={complianceColor} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.08} />
                <XAxis dataKey="mk" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis hide domain={[0, 100]} />
                <Tooltip content={<ChartTooltip formatCurrency={formatCurrency} unit="pct" labelFormatter={(mk: string) => {
                  const [y, m] = mk.split("-").map(Number)
                  return format(new Date(y, m - 1, 1), "MMMM yyyy", { locale: pt })
                }} />} cursor={{ stroke: "var(--foreground)", strokeOpacity: 0.15 }} />
                <Area type="monotone" dataKey="compliancePct" name="Cumprimento" stroke={complianceColor} strokeWidth={2.5}
                  fill="url(#gCompliance)" dot={{ r: 3, strokeWidth: 0, fill: complianceColor }} activeDot={{ r: 6, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />
              </AreaChart>
            </SafeResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  )
}
