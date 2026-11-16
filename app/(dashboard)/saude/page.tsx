"use client"

import dynamic from "next/dynamic"
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton"

const HealthView = dynamic(
  () => import("@/components/views/health-view").then((m) => m.HealthView),
  { ssr: false, loading: () => <DashboardSkeleton /> }
)

export default function SaudePage() {
  return <HealthView />
}
