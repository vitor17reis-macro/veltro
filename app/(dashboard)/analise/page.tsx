"use client"

import dynamic from "next/dynamic"
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton"

const AnaliseView = dynamic(
  () => import("@/components/views/analise-view").then((m) => m.AnaliseView),
  { ssr: false, loading: () => <DashboardSkeleton /> }
)

export default function AnalisePage() {
  return <AnaliseView />
}
