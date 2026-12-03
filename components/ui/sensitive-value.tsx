"use client"
import { useFocusMode } from "@/components/dashboard-shell"
import { cn } from "@/lib/utils"

export function SensitiveValue({ children, className }: { children: React.ReactNode, className?: string }) {
  const { focusMode } = useFocusMode()
  return (
    <span className={cn(className, focusMode && "blur-md hover:blur-none transition-all duration-200 select-none cursor-pointer")}>
      {children}
    </span>
  )
}
