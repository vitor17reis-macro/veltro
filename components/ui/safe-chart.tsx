"use client"

import { ResponsiveContainer, type ResponsiveContainerProps } from "recharts"
import { useHydrated } from "@/hooks/use-storage"

export function SafeResponsiveContainer({ children, ...props }: ResponsiveContainerProps) {
  const hydrated = useHydrated()
  if (!hydrated) return <div className="h-full w-full" />
  return (
    <ResponsiveContainer minWidth={0} {...props}>
      {children}
    </ResponsiveContainer>
  )
}
