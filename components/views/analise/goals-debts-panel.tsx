"use client"
import { useMemo } from "react"
import { Target, TrendingUp, CheckCircle2, AlertTriangle, HandCoins, Landmark, PiggyBank, Sparkles, type LucideIcon } from "lucide-react"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Goal, Debt, Transaction } from "@/lib/types"
import { computeGoalPace, computeDebtSummary } from "@/lib/analytics"

function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }

// ── Gauge radial (SVG puro, sem libs extra) ───────────────────
function RiskGauge({ score, color }: { score: number; color: string }) {
  const size = 128, stroke = 10, r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const arcFraction = 0.75 // 270° de arco (gauge aberto em baixo)
  const arcLen = circumference * arcFraction
  const offset = arcLen - (score / 100) * arcLen
  const rotation = 135 // começa em 135° (canto inferior esquerdo)
  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: `rotate(${rotation}deg)` }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.08}
          strokeWidth={stroke} strokeDasharray={`${arcLen} ${circumference}`} strokeLinecap="round" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color}
          strokeWidth={stroke} strokeDasharray={`${arcLen} ${circumference}`} strokeDashoffset={offset}
          strokeLinecap="round" style={{ transition: "stroke-dashoffset 0.8s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-black font-mono" style={{ color }}>{score}</span>
        <span className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">/ 100</span>
      </div>
    </div>
  )
}

function EmptyState({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 border-2 border-dashed border-border/25 rounded-2xl">
      <Icon className="h-8 w-8 mb-2.5 text-emerald-500/50" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-[11px] text-muted-foreground mt-1 text-center max-w-[220px]">{sub}</p>
    </div>
  )
}

export function GoalsDebtsPanel({
  goals, debts, transactions, formatCurrency, sustainabilityRatio, monthSurplus,
}: {
  goals: Goal[]
  debts: Debt[]
  transactions: Transaction[]
  formatCurrency: (v: number) => string
  sustainabilityRatio?: number | null
  monthSurplus?: number
}) {
  const goalPaces = useMemo(() => goals.map(g => ({ goal: g, pace: computeGoalPace(g, transactions) })), [goals, transactions])
  const debtSummary = useMemo(() => computeDebtSummary(debts), [debts])

  const priorityGoal = useMemo(() => {
    const offTrack = goalPaces.filter(g => g.pace.onTrack === false)
    if (offTrack.length === 0) return null
    return [...offTrack].sort((a, b) => b.pace.progressPct - a.pace.progressPct)[0]
  }, [goalPaces])

  const riskScore = useMemo(() => {
    let score = 100
    if (sustainabilityRatio != null) {
      if (sustainabilityRatio >= 0.9) score -= 45
      else if (sustainabilityRatio >= 0.7) score -= 20
    }
    if (debtSummary.netDebtPosition < 0) score -= Math.min(30, Math.abs(debtSummary.netDebtPosition) / 1000 * 10)
    const offTrackGoals = goalPaces.filter(g => g.pace.onTrack === false).length
    score -= offTrackGoals * 8
    return Math.max(0, Math.min(100, Math.round(score)))
  }, [debtSummary, goalPaces, sustainabilityRatio])

  const riskLevel = riskScore >= 70 ? "green" : riskScore >= 40 ? "yellow" : "red"
  const riskConfig = {
    green:  { color: "#10b981", label: "Posição Sólida",     sub: "Dívida, metas e custo de vida sob controlo" },
    yellow: { color: "#f59e0b", label: "Atenção Necessária", sub: "Um ou mais fatores precisam de atenção" },
    red:    { color: "#ef4444", label: "Posição Frágil",     sub: "Vários fatores de risco combinados" },
  }[riskLevel]

  // Fatores que compõem o score, para dar contexto ao número
  const factors = useMemo(() => {
    const list: { label: string; ok: boolean }[] = []
    if (sustainabilityRatio != null) {
      list.push({ label: "Custo de vida sustentável", ok: sustainabilityRatio < 0.9 })
    }
    list.push({ label: "Posição de dívida líquida positiva", ok: debtSummary.netDebtPosition >= 0 })
    if (goalPaces.length > 0) {
      list.push({ label: "Metas no ritmo certo", ok: goalPaces.every(g => g.pace.onTrack !== false) })
    }
    return list
  }, [sustainabilityRatio, debtSummary, goalPaces])

  return (
    <div className="space-y-4">
      {/* Score de risco combinado */}
      <div className="rounded-2xl glass-panel p-6">
        <div className="flex items-center gap-6 flex-wrap">
          <RiskGauge score={riskScore} color={riskConfig.color} />
          <div className="flex-1 min-w-[200px]">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mb-1">Score de Risco Combinado</div>
            <div className="text-lg font-black mb-1" style={{ color: riskConfig.color }}>{riskConfig.label}</div>
            <p className="text-xs text-muted-foreground mb-3">{riskConfig.sub}</p>
            <div className="space-y-1.5">
              {factors.map((f, i) => (
                <div key={i} className="flex items-center gap-2 text-[11px]">
                  {f.ok
                    ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 flex-shrink-0" />
                    : <AlertTriangle className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />}
                  <span className={cn(f.ok ? "text-muted-foreground" : "text-foreground font-medium")}>{f.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recommendation Card: sugere alocar folga do mês à meta mais urgente */}
      {monthSurplus != null && monthSurplus > 0 && priorityGoal && (
        <div className="rounded-2xl border border-border/40 bg-background p-4">
          <div className="flex items-start gap-3 mb-3">
            <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Sparkles className="h-4 w-4 text-primary" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-snug">
                Tens <span className="font-mono text-primary">{formatCurrency(monthSurplus)}</span> de folga este mês
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                A meta <span className="font-semibold" style={{ color: priorityGoal.goal.color || "inherit" }}>{priorityGoal.goal.name}</span> está fora do ritmo — alocar aqui ajuda a recuperar.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Painel de dívidas */}
      <div className="rounded-2xl glass-panel p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="h-8 w-8 rounded-xl bg-red-500/10 flex items-center justify-center">
            <Landmark className="h-4 w-4 text-red-500" />
          </div>
          <h3 className="font-bold text-sm">Dívidas</h3>
        </div>
        {debts.length === 0 ? (
          <EmptyState icon={HandCoins} title="Sem dívidas registadas" sub="Boa posição — nada a reportar aqui" />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              <div className="rounded-xl bg-red-500/6 border border-red-500/15 p-3.5">
                <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1.5">Devo</div>
                <div className="text-base font-black font-mono text-red-500">{formatCurrency(debtSummary.totalOwed)}</div>
              </div>
              <div className="rounded-xl bg-emerald-500/6 border border-emerald-500/15 p-3.5">
                <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1.5">Devem-me</div>
                <div className="text-base font-black font-mono text-emerald-500">{formatCurrency(debtSummary.totalOwedToMe)}</div>
              </div>
              <div className={cn("rounded-xl border p-3.5", debtSummary.netDebtPosition >= 0 ? "bg-emerald-500/6 border-emerald-500/15" : "bg-red-500/6 border-red-500/15")}>
                <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1.5">Posição líquida</div>
                <div className={cn("text-base font-black font-mono", debtSummary.netDebtPosition >= 0 ? "text-emerald-500" : "text-red-500")}>
                  {formatCurrency(debtSummary.netDebtPosition)}
                </div>
              </div>
            </div>
            {debtSummary.estimatedMonthlyInterest > 0 && (
              <div className="text-xs text-muted-foreground p-3 rounded-xl bg-amber-500/8 border border-amber-500/20 flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />
                Juros estimados: <span className="font-bold font-mono text-foreground">{formatCurrency(debtSummary.estimatedMonthlyInterest)}/mês</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Painel de metas */}
      <div className="rounded-2xl glass-panel p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center">
            <Target className="h-4 w-4 text-primary" />
          </div>
          <h3 className="font-bold text-sm">Ritmo de Metas</h3>
        </div>
        {goalPaces.length === 0 ? (
          <EmptyState icon={PiggyBank} title="Sem metas registadas" sub="Cria uma meta em Contas & Metas para veres o ritmo aqui" />
        ) : (
          <div className="space-y-3">
            {[...goalPaces].sort((a, b) => b.pace.progressPct - a.pace.progressPct).map(({ goal, pace }) => {
              const barColor = pace.onTrack === false ? "#ef4444" : pace.onTrack === true ? "#10b981" : goal.color || "#6366f1"
              const isNearlyDone = pace.progressPct >= 90 && pace.progressPct < 100
              return (
                <div key={goal.id} className="rounded-xl border border-border/30 p-4 hover:border-border/50 transition-colors">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-sm font-semibold flex items-center gap-1.5">
                      {goal.name}
                      {isNearlyDone && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary flex-shrink-0">
                          Quase lá
                        </span>
                      )}
                    </span>
                    {pace.onTrack !== null && (
                      <span className={cn("flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0",
                        pace.onTrack ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600")}>
                        {pace.onTrack ? <CheckCircle2 className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
                        {pace.onTrack ? "No ritmo" : "Fora do ritmo"}
                      </span>
                    )}
                  </div>
                  <div className="h-2.5 bg-secondary rounded-full overflow-hidden mb-2.5">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(pace.progressPct, 100)}%`, background: barColor }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">
                      <span className="font-bold font-mono text-foreground">{formatCurrency(goal.currentAmount)}</span> / {formatCurrency(goal.targetAmount)}
                    </span>
                    <span className="font-bold" style={{ color: barColor }}>{Math.min(pace.progressPct, 100).toFixed(0)}%</span>
                  </div>
                  {pace.requiredMonthlyPace !== null && (
                    <div className="grid grid-cols-2 gap-2 mt-2.5 pt-2.5 border-t border-border/20 text-[11px]">
                      <div>
                        <div className="text-muted-foreground">Ritmo necessário</div>
                        <div className="font-bold font-mono">{formatCurrency(pace.requiredMonthlyPace)}/mês</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Ritmo atual</div>
                        <div className={cn("font-bold font-mono", pace.onTrack ? "text-emerald-500" : "text-red-500")}>{formatCurrency(pace.currentMonthlyPace)}/mês</div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
