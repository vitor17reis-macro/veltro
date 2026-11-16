"use client"
import { useMemo } from "react"
import { Flame, TrendingUp, Repeat, Sun, Moon, BarChart3, AlertTriangle, CalendarClock, type LucideIcon } from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Category, Transaction } from "@/lib/types"
import {
  computeNoSpendStreak, computeBurnRates, computeWeekdayWeekendSplit,
  detectUndeclaredRecurring, computeTransactionHistogram,
} from "@/lib/analytics"
import { ChartTooltip, type ChartTooltipPayloadItem } from "@/components/ui/chart-tooltip"
import { SafeResponsiveContainer } from "@/components/ui/safe-chart"

function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }

// Tooltip customizado extraído para components/ui/chart-tooltip.tsx

function EmptyState({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 border-2 border-dashed border-border/25 rounded-2xl h-full">
      <Icon className="h-8 w-8 mb-2.5 text-muted-foreground/40" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-[11px] text-muted-foreground mt-1 text-center max-w-[260px]">{sub}</p>
    </div>
  )
}

// Cartão de estatística compacto — mesma linguagem visual dos KPIs do Cockpit
function StatTile({ icon: Icon, label, value, unit, color, sub }: { icon: LucideIcon; label: string; value: React.ReactNode; unit?: string; color: string; sub?: string }) {
  return (
    <div className="rounded-2xl glass-panel p-4" style={{ borderLeft: `3px solid ${color}` }}>
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
        <Icon className="h-3 w-3" style={{ color }} /> {label}
      </div>
      <div className="text-2xl font-black font-mono flex items-baseline gap-1" style={{ color }}>
        {value}{unit && <span className="text-xs font-semibold text-muted-foreground">{unit}</span>}
      </div>
      {sub && <div className="text-[11px] text-muted-foreground mt-0.5">{sub}</div>}
    </div>
  )
}

export function PatternsPanel({
  transactions, categories, selectedStart, selectedEnd, dayOfMonth, daysInMonth, getCategoryName, formatCurrency,
}: {
  transactions: Transaction[]
  categories: Category[]
  selectedStart: Date
  selectedEnd: Date
  dayOfMonth: number
  daysInMonth: number
  getCategoryName: (id: string) => string
  formatCurrency: (v: number) => string
}) {
  const streak = useMemo(() => computeNoSpendStreak(transactions, categories), [transactions, categories])
  const burnRates = useMemo(
    () => computeBurnRates(transactions, categories, selectedStart, selectedEnd, dayOfMonth, daysInMonth)
      .filter(b => b.budget > 0)
      .sort((a, b) => (b.projectedTotal / b.budget) - (a.projectedTotal / a.budget)),
    [transactions, categories, selectedStart, selectedEnd, dayOfMonth, daysInMonth]
  )
  const weekSplit = useMemo(() => computeWeekdayWeekendSplit(transactions), [transactions])
  const undeclared = useMemo(() => detectUndeclaredRecurring(transactions), [transactions])
  const histogram = useMemo(() => computeTransactionHistogram(transactions, "expense", 8), [transactions])
  const hasEssentialCats = categories.some(c => c.type === "expense" && c.isEssential)
  const weekWinner = weekSplit.weekdayAvgPerDay >= weekSplit.weekendAvgPerDay ? "weekday" : "weekend"
  const weekRatio = (Math.max(weekSplit.weekdayAvgPerDay, weekSplit.weekendAvgPerDay) / Math.max(Math.min(weekSplit.weekdayAvgPerDay, weekSplit.weekendAvgPerDay), 1))
  const weekMax = Math.max(weekSplit.weekdayAvgPerDay, weekSplit.weekendAvgPerDay, 1)

  return (
    <div className="space-y-4">

      {/* ── Faixa de estatísticas rápidas ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatTile icon={Flame} label="Streak Atual" color="#f97316"
          value={<>{streak.currentStreak}{streak.currentStreak >= 7 && <Flame className="h-4 w-4 inline ml-1" />}</>}
          unit="dias" />
        <StatTile icon={Flame} label="Recorde Histórico" color="var(--muted-foreground)"
          value={streak.longestStreak} unit="dias" />
        <div className="col-span-2 sm:col-span-1">
          <StatTile icon={weekWinner === "weekend" ? Moon : Sun} label="Padrão Semanal"
            color={weekWinner === "weekend" ? "#6366f1" : "#f59e0b"}
            value={`${weekRatio.toFixed(1)}x`}
            sub={`mais ${weekWinner === "weekend" ? "ao fim de semana" : "em dias úteis"}`} />
        </div>
      </div>

      {!hasEssentialCats && (
        <div className="flex items-center gap-2 text-[11px] text-amber-600 bg-amber-500/8 border border-amber-500/20 rounded-xl p-2.5">
          <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
          Marca categorias como &ldquo;Essencial&rdquo; em Definições para o streak ser preciso
        </div>
      )}

      {/* ── Grelha principal: burn rate + semana detalhada lado a lado ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        <div className="rounded-2xl glass-panel p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-xl bg-red-500/10 flex items-center justify-center">
              <TrendingUp className="h-4 w-4 text-red-500" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Burn Rate por Categoria</h3>
              <p className="text-[10px] text-muted-foreground">Projeção de estouro dentro do orçamento</p>
            </div>
          </div>
          {burnRates.length === 0 ? (
            <EmptyState icon={TrendingUp} title="Sem categorias com orçamento" sub="Define orçamentos por categoria em Definições para acompanhares o ritmo de gasto aqui" />
          ) : (
            <div className="space-y-3">
              {burnRates.slice(0, 5).map(b => {
                const pct = b.budget > 0 ? (b.projectedTotal / b.budget) * 100 : 0
                return (
                  <div key={b.categoryId}>
                    <div className="flex justify-between items-center mb-1.5 text-xs">
                      <span className="font-semibold">{getCategoryName(b.categoryId)}</span>
                      <span className={cn("flex items-center gap-1 font-bold", b.willExceed ? "text-red-500" : "text-emerald-500")}>
                        {b.willExceed && <AlertTriangle className="h-3 w-3" />}
                        {b.willExceed ? `Estoura dia ${b.exceedDay}` : `Projeção: ${formatCurrency(b.projectedTotal)}`}
                      </span>
                    </div>
                    <div className="h-2.5 bg-secondary rounded-full overflow-hidden">
                      <div className={cn("h-full rounded-full transition-all", b.willExceed ? "bg-red-500" : "bg-emerald-500")}
                        style={{ width: `${Math.min(pct, 100)}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl glass-panel p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-xl bg-indigo-500/10 flex items-center justify-center">
              <BarChart3 className="h-4 w-4 text-indigo-500" />
            </div>
            <h3 className="font-bold text-sm">Semana vs Fim de Semana</h3>
          </div>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1.5 text-xs">
                <span className="font-semibold flex items-center gap-1.5"><Sun className="h-3.5 w-3.5 text-amber-500" />Dias úteis</span>
                <span className="font-mono font-bold">{formatCurrency(weekSplit.weekdayAvgPerDay)}<span className="text-muted-foreground font-normal">/dia</span></span>
              </div>
              <div className="h-3 bg-secondary rounded-full overflow-hidden">
                <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${(weekSplit.weekdayAvgPerDay / weekMax) * 100}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between items-center mb-1.5 text-xs">
                <span className="font-semibold flex items-center gap-1.5"><Moon className="h-3.5 w-3.5 text-indigo-500" />Fim de semana</span>
                <span className="font-mono font-bold">{formatCurrency(weekSplit.weekendAvgPerDay)}<span className="text-muted-foreground font-normal">/dia</span></span>
              </div>
              <div className="h-3 bg-secondary rounded-full overflow-hidden">
                <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${(weekSplit.weekendAvgPerDay / weekMax) * 100}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Assinaturas não marcadas + histograma lado a lado ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        <div className={cn("rounded-2xl p-5", undeclared.length > 0 ? "border border-blue-500/25 bg-gradient-to-br from-blue-500/6 via-transparent to-transparent" : "glass-panel")}>
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-xl bg-blue-500/12 flex items-center justify-center">
              <Repeat className="h-4 w-4 text-blue-500" />
            </div>
            <div>
              <h3 className={cn("font-bold text-sm", undeclared.length > 0 && "text-blue-700")}>Possíveis Assinaturas Não Marcadas</h3>
              <p className="text-[10px] text-muted-foreground">Padrões regulares detetados automaticamente</p>
            </div>
          </div>
          {undeclared.length === 0 ? (
            <EmptyState icon={CalendarClock} title="Nada detetado" sub="Ainda não há padrões regulares suficientes nas tuas transações para sugerir assinaturas" />
          ) : (
            <div className="space-y-2">
              {undeclared.slice(0, 5).map((u, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-card border border-border/30 hover:border-blue-500/25 transition-colors">
                  <div>
                    <div className="text-xs font-semibold">{u.description}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {u.occurrences}x · a cada ~{u.avgIntervalDays.toFixed(0)} dias
                    </div>
                  </div>
                  <div className="text-xs font-black font-mono text-blue-600">{formatCurrency(u.avgAmount)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl glass-panel p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 rounded-xl bg-violet-500/10 flex items-center justify-center">
              <BarChart3 className="h-4 w-4 text-violet-500" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Distribuição de Valores por Transação</h3>
              <p className="text-[10px] text-muted-foreground">Muitos pequenos gastos ou poucos grandes?</p>
            </div>
          </div>
          <div className="h-44">
            <SafeResponsiveContainer width="100%" height="100%">
              <BarChart data={histogram} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.08} />
                <XAxis dataKey="rangeEnd" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false}
                  tickFormatter={(v) => formatCurrency(v).replace("€", "").trim()} />
                <YAxis hide />
                <Tooltip content={<ChartTooltip
                  formatCurrency={formatCurrency}
                  unit="count"
                  labelFormatter={(label: string) => `até ${formatCurrency(Number(label)).replace("€", "").trim()}€`}
                  renderRows={(rows: ChartTooltipPayloadItem[]) => (
                    <p className="font-mono font-semibold text-violet-500">
                      {rows[0].value} transaç{rows[0].value === 1 ? "ão" : "ões"}
                    </p>
                  )}
                />} cursor={{ fill: "var(--foreground)", fillOpacity: 0.05 }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} fill="#8b5cf6" maxBarSize={36} isAnimationActive={false} />
              </BarChart>
            </SafeResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
