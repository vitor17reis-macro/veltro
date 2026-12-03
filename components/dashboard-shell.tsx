"use client"

import React, { useState, useCallback, useEffect, createContext, useContext } from "react"
import { usePathname } from "next/navigation"
import {
  Plus,
  Eye,
  EyeOff,
  Menu,
  ChevronRight,
  SlidersHorizontal,
  Target,
  Tag,
  Palette,
  Calculator,
  Sun,
  Moon,
  Monitor,
  Check,
  Layers,
} from "lucide-react"

import { CompactSidebar, SIDEBAR_ROUTES } from "@/components/navigation/compact-sidebar"
import { CommandPalette } from "@/components/navigation/command-palette"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

import { TransactionForm } from "@/features/transactions/components/transaction-form"
import { BudgetManager } from "@/components/settings/budget-manager"
import { CategoryManager } from "@/components/settings/category-manager"
import { BudgetAlerts } from "@/components/notifications/budget-alerts"
import { BudgetToastNotifications } from "@/components/notifications/toast-notifications"
import { CurrencySelector } from "@/components/settings/currency-selector"
import { DecisionScore } from "@/components/decision-score"
import { OnboardingWelcome, shouldShowOnboarding } from "@/components/onboarding-welcome"

import { useFinance } from "@/components/providers/finance-provider"
import { useAccent } from "@/contexts/accent-context"
import { useTheme } from "next-themes"
import { useHydrated, useLocalStorageValue } from "@/hooks/use-storage"
import { cn } from "@/lib/utils"

export const FocusModeContext = createContext({ focusMode: false, toggleFocus: () => {} })
export const useFocusMode = () => useContext(FocusModeContext)

interface DashboardShellProps {
  user?: { email?: string; id?: string }
  children: React.ReactNode
}

export function DashboardShell({ children }: DashboardShellProps) {
  const pathname = usePathname()
  const { theme, setTheme } = useTheme()
  const { accent, setAccent, accents } = useAccent()
  const { accounts = [], isAmortizedMode, setIsAmortizedMode, isLoading } = useFinance()
  const hydrated = useHydrated()

  const [isAddOpen,        setIsAddOpen]        = useState(false)
  const [isDecisionOpen,   setIsDecisionOpen]   = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false)
  const [isBudgetsOpen,    setIsBudgetsOpen]    = useState(false)
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false)
  const [onboardingDismissed, setOnboardingDismissed] = useState(false)

  const [sidebarStored, setSidebarStored] = useLocalStorageValue("cashboard-sidebar-collapsed", "false")
  const isSidebarCollapsed = sidebarStored === "true"

  const toggleSidebar = useCallback(() => {
    setSidebarStored(isSidebarCollapsed ? "false" : "true")
  }, [isSidebarCollapsed, setSidebarStored])

  const [privacyStored, setPrivacyStored] = useLocalStorageValue("cashboard-privacy-mode", "false")
  const focusMode = privacyStored === "true"

  useEffect(() => {
    document.documentElement.dataset.privacy = focusMode ? "true" : "false"
  }, [focusMode])

  const toggleFocus = useCallback(() => {
    setPrivacyStored(focusMode ? "false" : "true")
  }, [focusMode, setPrivacyStored])

  const showOnboarding =
    hydrated && !onboardingDismissed && !isLoading && accounts.length === 0 && shouldShowOnboarding()

  const currentRoute = SIDEBAR_ROUTES.find(r => r.href === pathname)
  const currentTitle = currentRoute ? currentRoute.label : "Visão Geral"

  return (
    <FocusModeContext.Provider value={{ focusMode, toggleFocus }}>
      <TooltipProvider delayDuration={150}>
        <div className="h-screen w-screen overflow-hidden flex bg-background text-foreground">
          <CommandPalette
            onNewTransaction={() => setIsAddOpen(true)}
            onTogglePrivacy={toggleFocus}
            onToggleSidebar={toggleSidebar}
            focusMode={focusMode}
          />
          <BudgetToastNotifications />
          {showOnboarding && <OnboardingWelcome onDone={() => setOnboardingDismissed(true)} />}

          <div className="hidden md:flex shrink-0">
            <CompactSidebar
              isCollapsed={isSidebarCollapsed}
              onToggleCollapse={toggleSidebar}
            />
          </div>

          <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
            <header className="h-12 border-b border-border/80 px-5 flex items-center justify-between shrink-0 bg-background/90 backdrop-blur-xl z-20">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(true)}
                  aria-label="Abrir menu de navegação"
                  className="md:hidden p-1.5 -ml-1 text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary/60 transition-colors"
                >
                  <Menu className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-2 text-xs min-w-0">
                  <span className="text-muted-foreground font-medium tracking-tight hidden sm:inline">Veltro</span>
                  <ChevronRight className="h-3 w-3 text-muted-foreground/60 hidden sm:inline" />
                  <span className="text-foreground font-semibold tracking-tight truncate">{currentTitle}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <BudgetAlerts />

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Ferramentas e Configurações"
                      className="h-8 w-8 flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56 rounded-xl border border-zinc-800 bg-zinc-900/95 backdrop-blur-2xl text-zinc-100 shadow-2xl">
                    <DropdownMenuLabel className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider px-2.5 py-1.5">
                      Gestão Financeira
                    </DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setIsBudgetsOpen(true)} className="flex items-center gap-2.5 px-2.5 py-2 cursor-pointer text-xs rounded-lg hover:bg-zinc-800">
                      <Target className="h-3.5 w-3.5 text-amber-400" />
                      <span>Orçamentos</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setIsCategoriesOpen(true)} className="flex items-center gap-2.5 px-2.5 py-2 cursor-pointer text-xs rounded-lg hover:bg-zinc-800">
                      <Tag className="h-3.5 w-3.5 text-teal-400" />
                      <span>Categorias</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setIsDecisionOpen(true)} className="flex items-center gap-2.5 px-2.5 py-2 cursor-pointer text-xs rounded-lg hover:bg-zinc-800">
                      <Calculator className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Score de Decisão</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="bg-zinc-800 my-1" />
                    <DropdownMenuItem onClick={() => setIsAppearanceOpen(true)} className="flex items-center gap-2.5 px-2.5 py-2 cursor-pointer text-xs rounded-lg hover:bg-zinc-800">
                      <Palette className="h-3.5 w-3.5 text-purple-400" />
                      <span>Aparência & Moeda</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={toggleFocus}
                      aria-label={focusMode ? "Desativar modo privacidade" : "Ativar modo privacidade"}
                      className={cn(
                        "h-8 px-2.5 flex items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors",
                        focusMode
                          ? "bg-amber-500/15 border-amber-500/40 text-amber-400 hover:bg-amber-500/25"
                          : "border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
                      )}
                    >
                      {focusMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span className="hidden sm:inline text-xs">{focusMode ? "Privado" : "Privacidade"}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="bg-zinc-900 border-zinc-800 text-zinc-100 text-xs">
                    {focusMode ? "Desativar Modo Privacidade" : "Ativar Modo Privacidade (ocultar valores)"}
                  </TooltipContent>
                </Tooltip>

                <button
                  type="button"
                  onClick={() => setIsAddOpen(true)}
                  aria-label="Criar nova transação"
                  className="h-8 text-xs font-semibold px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-colors flex items-center gap-1.5 shadow-sm active:scale-[0.98]"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span className="hidden sm:inline">Nova Transação</span>
                </button>
              </div>
            </header>

            <main className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 bg-background">
              <div className="max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8">
                {children}
              </div>
            </main>
          </div>

          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetContent side="left" className="w-[240px] p-0 border-r border-zinc-800 bg-zinc-950 text-zinc-100">
              <CompactSidebar
                isCollapsed={false}
                onItemClick={() => setIsMobileMenuOpen(false)}
                className="w-full h-full border-r-0"
              />
            </SheetContent>
          </Sheet>

          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogContent className="sm:max-w-[460px] bg-zinc-950 border-zinc-800 text-zinc-100">
              <DialogHeader>
                <DialogTitle className="text-lg font-bold">Nova Transação</DialogTitle>
                <DialogDescription className="text-xs text-zinc-400">
                  Registe uma receita, despesa, poupança ou investimento.
                </DialogDescription>
              </DialogHeader>
              <TransactionForm onSuccess={() => setIsAddOpen(false)} />
            </DialogContent>
          </Dialog>

          <Sheet open={isCategoriesOpen} onOpenChange={setIsCategoriesOpen}>
            <SheetContent className="w-[640px] sm:w-[720px] max-w-full p-0 border-l border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden">
              <div className="flex flex-col h-full">
                <div className="px-6 py-5 border-b border-zinc-800 flex items-center gap-3 shrink-0">
                  <div className="h-8 w-8 rounded-lg bg-teal-500/15 flex items-center justify-center">
                    <Tag className="h-4 w-4 text-teal-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-zinc-100">Categorias</h2>
                    <p className="text-xs text-zinc-400">Gerir categorias e subcategorias de transações</p>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-6">
                  <CategoryManager />
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <Sheet open={isBudgetsOpen} onOpenChange={setIsBudgetsOpen}>
            <SheetContent className="w-[640px] sm:w-[720px] max-w-full p-0 border-l border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden">
              <div className="flex flex-col h-full">
                <div className="px-6 py-5 border-b border-zinc-800 flex items-center gap-3 shrink-0">
                  <div className="h-8 w-8 rounded-lg bg-amber-500/15 flex items-center justify-center">
                    <Target className="h-4 w-4 text-amber-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-zinc-100">Orçamentos</h2>
                    <p className="text-xs text-zinc-400">Definir e monitorizar limites mensais por categoria</p>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-6">
                  <BudgetManager />
                </div>
              </div>
            </SheetContent>
          </Sheet>

          <Sheet open={isDecisionOpen} onOpenChange={setIsDecisionOpen}>
            <SheetContent side="right" className="w-[420px] sm:w-[480px] max-w-full p-0 border-l border-zinc-800 bg-zinc-950 text-zinc-100">
              <DecisionScore onClose={() => setIsDecisionOpen(false)} />
            </SheetContent>
          </Sheet>

          <Sheet open={isAppearanceOpen} onOpenChange={setIsAppearanceOpen}>
            <SheetContent className="w-[420px] max-w-full p-0 border-l border-zinc-800 bg-zinc-950 text-zinc-100 overflow-hidden">
              <div className="flex flex-col h-full">
                <div className="px-6 py-5 border-b border-zinc-800 flex items-center gap-3 shrink-0">
                  <div className="h-8 w-8 rounded-lg bg-purple-500/15 flex items-center justify-center">
                    <Palette className="h-4 w-4 text-purple-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-zinc-100">Aparência & Moeda</h2>
                    <p className="text-xs text-zinc-400">Tema, paleta de destaque e moeda da conta</p>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  <div>
                    <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">Tema</div>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "light",  label: "Claro",   icon: Sun },
                        { id: "dark",   label: "Escuro",  icon: Moon },
                        { id: "system", label: "Sistema", icon: Monitor },
                      ].map(t => {
                        const Icon = t.icon
                        const active = theme === t.id
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTheme(t.id)}
                            className={cn(
                              "flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-medium transition-all",
                              active
                                ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-400"
                                : "border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800 text-zinc-400"
                            )}
                          >
                            <Icon className="h-4 w-4" />
                            <span>{t.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">Cor de Destaque</div>
                    <div className="grid grid-cols-5 gap-2">
                      {accents.map(a => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setAccent(a.id)}
                          className={cn(
                            "h-10 rounded-xl border flex items-center justify-center transition-all",
                            accent === a.id
                              ? "border-zinc-100 scale-105 shadow-md"
                              : "border-zinc-800 opacity-80 hover:opacity-100"
                          )}
                          style={{ background: a.color }}
                          title={a.label}
                        >
                          {accent === a.id && <Check className="h-4 w-4 text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-3">Moeda Base</div>
                    <CurrencySelector />
                  </div>

                  <div
                    className={cn(
                      "flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer",
                      isAmortizedMode ? "border-emerald-500/40 bg-emerald-500/10" : "border-zinc-800 bg-zinc-900/50"
                    )}
                    onClick={() => setIsAmortizedMode(!isAmortizedMode)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-lg bg-zinc-800 flex items-center justify-center">
                        <Layers className="h-4 w-4 text-emerald-400" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-zinc-100">Modo Amortizado</div>
                        <div className="text-[11px] text-zinc-400">Dilui pagamentos anuais pelos 12 meses</div>
                      </div>
                    </div>
                    <div
                      className={cn(
                        "relative w-10 h-5 rounded-full transition-colors shrink-0",
                        isAmortizedMode ? "bg-emerald-500" : "bg-zinc-800 border border-zinc-700"
                      )}
                    >
                      <div
                        className={cn(
                          "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
                          isAmortizedMode ? "left-5" : "left-0.5"
                        )}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </TooltipProvider>
    </FocusModeContext.Provider>
  )
}
