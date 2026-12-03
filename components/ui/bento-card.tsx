"use client"

import React from "react"
import { cn } from "@/lib/utils"

export interface BentoCardProps {
  title?: string
  subtitle?: string
  badge?: React.ReactNode
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}

export function BentoCard({
  title,
  subtitle,
  badge,
  action,
  className,
  children,
}: BentoCardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-zinc-800/80 bg-zinc-900/60 backdrop-blur-md p-5 transition-colors hover:border-zinc-700/80",
        className
      )}
    >
      {(title || subtitle || badge || action) && (
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h3 className="text-sm font-semibold tracking-tight text-zinc-100 truncate">
                  {title}
                </h3>
              )}
              {badge}
            </div>
            {subtitle && (
              <p className="text-xs text-zinc-400 mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </div>
  )
}
