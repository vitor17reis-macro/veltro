"use client"

import React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import { FinanceProvider } from "./finance-provider"
import { CurrencyProvider } from "@/contexts/currency-context"
import { Toaster } from "@/components/ui/toaster"
import { AccentProvider } from "@/contexts/accent-context"
import { AutoBackup } from "@/components/providers/auto-backup"
import { ErrorBoundary } from "@/components/providers/error-boundary"

/**
 * Consolidated App Providers
 * 
 * Wraps all global providers in a single component to reduce nesting and prop-drilling.
 * Order matters: Theme > Currency > Finance (dependencies flow top-down)
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary>
      <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <AccentProvider>
        <CurrencyProvider>
          <FinanceProvider>
            {children}
            <Toaster />
            <AutoBackup />
          </FinanceProvider>
        </CurrencyProvider>
        </AccentProvider>
      </NextThemesProvider>
    </ErrorBoundary>
  )
}
