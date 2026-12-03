"use client"
import { createPortal } from "react-dom"
import { useHydrated } from "@/hooks/use-storage"

export function ModalPortal({ children }: { children: React.ReactNode }) {
  const mounted = useHydrated()
  if (!mounted) return null
  return createPortal(children, document.body)
}
