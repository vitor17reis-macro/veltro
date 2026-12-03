"use client"

import React, { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  History,
  Wallet,
  CalendarDays,
  BarChart3,
  HeartPulse,
  CalendarClock,
  Zap,
  FileText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export interface NavRouteItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

export const SIDEBAR_ROUTES: NavRouteItem[] = [
  { href: "/",           label: "Visão Geral",   icon: LayoutDashboard },
  { href: "/historico",  label: "Transações",    icon: History },
  { href: "/contas",     label: "Contas & Metas", icon: Wallet },
  { href: "/calendario", label: "Calendário",    icon: CalendarDays },
  { href: "/analise",    label: "Análise",       icon: BarChart3 },
  { href: "/saude",      label: "Saúde",         icon: HeartPulse },
  { href: "/assinaturas", label: "Assinaturas",  icon: CalendarClock },
  { href: "/regras",      label: "Regras",        icon: Zap },
  { href: "/relatorio",   label: "Relatório",     icon: FileText },
  { href: "/definicoes",  label: "Definições",    icon: Settings },
]

export interface CompactSidebarProps {
  isCollapsed?: boolean
  onToggleCollapse?: () => void
  onItemClick?: () => void
  className?: string
}

export function CompactSidebar({
  isCollapsed: controlledCollapsed,
  onToggleCollapse,
  onItemClick,
  className,
}: CompactSidebarProps) {
  const pathname = usePathname()
  const [internalCollapsed, setInternalCollapsed] = useState(false)

  const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed

  const handleToggle = useCallback(() => {
    if (onToggleCollapse) {
      onToggleCollapse()
    } else {
      setInternalCollapsed(prev => !prev)
    }
  }, [onToggleCollapse])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault()
        handleToggle()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleToggle])

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        className={cn(
          "h-screen border-r border-border/80 bg-background/95 backdrop-blur-xl flex flex-col justify-between select-none transition-all duration-200 ease-in-out shrink-0",
          isCollapsed ? "w-[60px]" : "w-[220px]",
          className
        )}
      >
        <div className="flex flex-col">
          <div className="h-12 border-b border-zinc-800/80 px-3 flex items-center justify-between">
            <Link
              href="/"
              onClick={onItemClick}
              className={cn(
                "flex items-center gap-2.5 overflow-hidden transition-all group",
                isCollapsed && "mx-auto justify-center"
              )}
            >
              <div className="h-7 w-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0 group-hover:bg-emerald-500/20 transition-colors">
                <span className="text-emerald-400 font-bold text-xs tracking-tight">V</span>
              </div>
              {!isCollapsed && (
                <div className="flex items-center gap-1.5 truncate">
                  <span className="font-semibold text-sm tracking-tight text-zinc-100">
                    Veltro
                  </span>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Pro
                  </span>
                </div>
              )}
            </Link>
          </div>

          <nav className="p-2 space-y-1">
            {SIDEBAR_ROUTES.map((route) => {
              const Icon = route.icon
              const isActive = pathname === route.href

              if (isCollapsed) {
                return (
                  <Tooltip key={route.href}>
                    <TooltipTrigger asChild>
                      <Link
                        href={route.href}
                        onClick={onItemClick}
                        className={cn(
                          "h-9 w-9 mx-auto rounded-lg flex items-center justify-center transition-colors relative",
                          isActive
                            ? "bg-zinc-800/80 text-zinc-100 shadow-sm"
                            : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40"
                        )}
                      >
                        {isActive && (
                          <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-emerald-500 rounded-r-full" />
                        )}
                        <Icon className="h-4 w-4 shrink-0" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="bg-zinc-900 border-zinc-800 text-zinc-100 text-xs font-medium">
                      {route.label}
                    </TooltipContent>
                  </Tooltip>
                )
              }

              return (
                <Link
                  key={route.href}
                  href={route.href}
                  onClick={onItemClick}
                  className={cn(
                    "flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors relative group",
                    isActive
                      ? "bg-zinc-800/80 text-zinc-100 font-semibold shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40"
                  )}
                >
                  {isActive && (
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-emerald-500 rounded-r-full" />
                  )}
                  <Icon className={cn("h-4 w-4 shrink-0 transition-colors", isActive ? "text-emerald-400" : "text-zinc-400 group-hover:text-zinc-200")} />
                  <span className="truncate">{route.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="p-2 border-t border-zinc-800/80">
          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleToggle}
                  aria-label="Expandir barra lateral"
                  className="h-9 w-9 mx-auto rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" className="bg-zinc-900 border-zinc-800 text-zinc-100 text-xs">
                Expandir (⌘B)
              </TooltipContent>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={handleToggle}
              aria-label="Recolher barra lateral"
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors group"
            >
              <div className="flex items-center gap-2.5">
                <PanelLeftClose className="h-4 w-4 text-zinc-400 group-hover:text-zinc-200" />
                <span>Recolher</span>
              </div>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                ⌘B
              </kbd>
            </button>
          )}
        </div>
      </aside>
    </TooltipProvider>
  )
}
