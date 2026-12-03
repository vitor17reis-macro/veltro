"use client"

import { createPortal } from "react-dom"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useHydrated } from "@/hooks/use-storage"

interface ModalProps {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  title?: string
  maxWidth?: string
  scrollable?: boolean
}

export function Modal({ open, onClose, children, title, maxWidth = "max-w-md", scrollable = false }: ModalProps) {
  const mounted = useHydrated()

  if (!mounted || !open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.7)" }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className={cn(
        "bg-white dark:bg-[#1c1917] rounded-2xl border border-border/50 shadow-2xl w-full",
        maxWidth,
        scrollable ? "max-h-[90vh] overflow-y-auto" : ""
      )}>
        {title && (
          <div className="flex items-center justify-between p-6 pb-0">
            <h3 className="font-bold text-lg">{title}</h3>
            <button onClick={onClose} aria-label="Fechar" className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-secondary/50 transition-colors text-muted-foreground">
              <X className="h-4 w-4"/>
            </button>
          </div>
        )}
        <div className="p-6">
          {children}
        </div>
      </div>
    </div>,
    document.body
  )
}
