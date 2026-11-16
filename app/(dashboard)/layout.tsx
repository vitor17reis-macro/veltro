import type React from "react"
import { DashboardShell } from "@/components/dashboard-shell"

// NOTA: FinanceProvider já está montado uma única vez em AppProviders (root layout).
// Havia uma segunda instância aqui, aninhada dentro da primeira — o contexto interno
// sombreava o externo, duplicando o fetch inicial de /api/data e deixando o provider
// de fora com um state nunca lido por ninguém. Consolidado numa só instância.
const offlineUser = {
  id: "offline-user-local",
  email: "local@cashboard.app",
  user_metadata: { full_name: "Utilizador Local" },
  app_metadata: {},
  aud: "authenticated",
  created_at: new Date().toISOString(),
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <DashboardShell user={offlineUser}>{children}</DashboardShell>
  )
}
