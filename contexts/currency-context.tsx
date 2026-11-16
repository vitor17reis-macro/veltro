"use client"

import { createContext, useContext, type ReactNode } from "react"
import { type CurrencyCode, CURRENCIES, formatCurrency as formatCurrencyUtil } from "@/lib/currency"
import { useLocalStorageValue } from "@/hooks/use-storage"

interface CurrencyContextType {
  currency: CurrencyCode
  setCurrency: (currency: CurrencyCode) => void
  formatCurrency: (amount: number) => string
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined)

const STORAGE_KEY = "vitoreis-currency"

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [storedCurrency, setStoredCurrency] = useLocalStorageValue(STORAGE_KEY, "EUR")
  const currency: CurrencyCode = CURRENCIES.some((c) => c.code === storedCurrency)
    ? (storedCurrency as CurrencyCode)
    : "EUR"

  const setCurrency = (newCurrency: CurrencyCode) => {
    setStoredCurrency(newCurrency)
  }

  const formatCurrency = (amount: number) => {
    return formatCurrencyUtil(amount, currency)
  }

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency, formatCurrency }}>{children}</CurrencyContext.Provider>
  )
}

export function useCurrency() {
  const context = useContext(CurrencyContext)
  if (context === undefined) {
    throw new Error("useCurrency must be used within a CurrencyProvider")
  }
  return context
}
