// ─── Formatar duração desde uma data ─────────────────────────────────────────
export function timeAgo(isoString) {
  if (!isoString) return null
  const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000)
  if (diff < 60)   return `há ${diff}s`
  if (diff < 3600) return `há ${Math.floor(diff / 60)}min`
  if (diff < 86400) return `há ${Math.floor(diff / 3600)}h`
  return `há ${Math.floor(diff / 86400)} dias`
}

// ─── Verificar se cotações precisam de update (> 15 min) ─────────────────────
export function quotesAreStale(isoString, maxAgeMinutes = 15) {
  if (!isoString) return true
  const age = (Date.now() - new Date(isoString).getTime()) / 1000 / 60
  return age > maxAgeMinutes
}

// ─── Formatar data para display PT ───────────────────────────────────────────
export function fmtDatePT(isoString) {
  if (!isoString) return "—"
  return new Date(isoString).toLocaleString("pt-PT", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
  })
}

// ─── Truncar texto com ellipsis ───────────────────────────────────────────────
export function truncate(str, maxLen = 20) {
  if (!str) return ""
  return str.length > maxLen ? str.slice(0, maxLen - 1) + "…" : str
}
