"use client"

import { format, addMonths } from "date-fns"
import { pt } from "date-fns/locale"

export interface ChartTooltipPayloadItem {
  name?: string
  dataKey?: string | number
  value?: number
  color?: string
  stroke?: string
  fill?: string
  payload?: Record<string, unknown>
}

interface ChartTooltipProps {
  active?: boolean
  payload?: ChartTooltipPayloadItem[]
  label?: string | number
  formatCurrency: (v: number) => string
  /** "currency" (default): cada série formatada como moeda.
   *  "pct": cada série formatada como percentagem.
   *  "count": usa renderRows customizado (ex: histograma). */
  unit?: "currency" | "pct" | "count"
  /** Se o label é um índice de mês relativo a hoje (0 = hoje), formata como data. */
  monthOffsetLabel?: boolean
  /** Formatter customizado do label (sobrepõe monthOffsetLabel). */
  labelFormatter?: (label: string) => string
  /** Renderização customizada das linhas (sobrepõe o default por série). */
  renderRows?: (payload: ChartTooltipPayloadItem[]) => React.ReactNode
  /** Remove entradas duplicadas do mesmo dataKey (útil quando Area+Line geram duplicados). */
  dedupe?: boolean
}

export function ChartTooltip({
  active,
  payload,
  label,
  formatCurrency,
  unit = "currency",
  monthOffsetLabel = false,
  labelFormatter,
  renderRows,
  dedupe = false,
}: ChartTooltipProps) {
  if (!active || !payload?.length) return null

  const rows = dedupe
    ? (() => {
        const seen = new Set<string>()
        return payload.filter((p) => {
          const key = String(p.dataKey || p.name || "")
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
      })()
    : payload

  const isPrivacy =
    typeof document !== "undefined" && document.documentElement.dataset.privacy === "true"

  const resolvedLabel = labelFormatter
    ? labelFormatter(String(label ?? ""))
    : monthOffsetLabel && typeof label === "number"
    ? label === 0
      ? "Hoje"
      : `Fim de ${format(addMonths(new Date(), label - 1), "MMMM", { locale: pt })}`
    : label

  return (
    <div
      className="rounded-xl border p-3 shadow-2xl text-xs min-w-36"
      style={{ background: "var(--card)", borderColor: "var(--border)", opacity: 0.98 }}
    >
      {resolvedLabel !== undefined && resolvedLabel !== null && (
        <p className="font-bold mb-1.5" style={{ color: "var(--foreground)" }}>
          {resolvedLabel}
        </p>
      )}
      {renderRows ? (
        renderRows(rows)
      ) : (
        rows.map((p, i) => {
          const val = Number(p.value ?? 0)
          return (
            <p
              key={i}
              className="font-semibold font-mono flex items-center justify-between gap-4"
              style={{ color: p.color || p.stroke || p.fill }}
            >
              <span>{p.name}</span>
              <span>
                {unit === "pct"
                  ? `${val.toFixed(0)}%`
                  : isPrivacy
                  ? "••••"
                  : `${val < 0 ? "-" : ""}${formatCurrency(Math.abs(val))}`}
              </span>
            </p>
          )
        })
      )}
    </div>
  )
}
