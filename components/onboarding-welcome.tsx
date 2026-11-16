"use client"

import { useState } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { CURRENCIES, type CurrencyCode } from "@/lib/currency"
import { CreditCard, PiggyBank, BarChart2, Banknote, Check, Wallet } from "lucide-react"
import { cn } from "@/lib/utils"

const ACCOUNT_TYPES = [
  { value: "checking" as const,   label: "Conta à Ordem", icon: CreditCard, color: "#6366f1" },
  { value: "savings" as const,    label: "Poupança",       icon: PiggyBank,  color: "#f59e0b" },
  { value: "investment" as const, label: "Investimento",   icon: BarChart2,  color: "#10b981" },
  { value: "cash" as const,       label: "Numerário",      icon: Banknote,   color: "#64748b" },
]

const DISMISS_KEY = "cashboard-onboarding-dismissed"

export function OnboardingWelcome({ onDone }: { onDone: () => void }) {
  const { addAccount } = useFinance()
  const { currency, setCurrency } = useCurrency()
  const [step, setStep] = useState<1 | 2>(1)
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(currency)
  const [accountName, setAccountName] = useState("")
  const [accountType, setAccountType] = useState<typeof ACCOUNT_TYPES[number]["value"]>("checking")
  const [accountBalance, setAccountBalance] = useState("")
  const [saving, setSaving] = useState(false)

  const skip = () => {
    localStorage.setItem(DISMISS_KEY, "1")
    onDone()
  }

  const finish = async () => {
    setCurrency(selectedCurrency)
    if (accountName.trim()) {
      setSaving(true)
      try {
        const cfg = ACCOUNT_TYPES.find(t => t.value === accountType)!
        await addAccount({
          name: accountName.trim(),
          type: accountType,
          balance: parseFloat(accountBalance || "0"),
          color: cfg.color,
        })
      } finally {
        setSaving(false)
      }
    }
    localStorage.setItem(DISMISS_KEY, "1")
    onDone()
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6" style={{ background: "rgba(10,14,20,0.72)", backdropFilter: "blur(6px)" }}>
      <div className="w-full max-w-md rounded-3xl p-8" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
        <div className="h-14 w-14 rounded-2xl flex items-center justify-center mb-5"
          style={{ background: "linear-gradient(120deg, var(--primary) 0%, #0d9488 100%)" }}>
          <Wallet className="h-7 w-7 text-white" />
        </div>

        {step === 1 && (
          <>
            <h2 className="text-xl font-black mb-1.5">Bem-vindo ao Veltro</h2>
            <p className="text-sm text-muted-foreground mb-6">Antes de começar, em que moeda queres acompanhar as tuas finanças?</p>
            <div className="grid grid-cols-2 gap-2 mb-6">
              {CURRENCIES.map(c => (
                <button key={c.code} onClick={() => setSelectedCurrency(c.code)}
                  className={cn("flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition-all",
                    selectedCurrency === c.code
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border/50 text-muted-foreground hover:border-border")}>
                  <span className="font-mono">{c.symbol}</span>
                  <span className="truncate">{c.name}</span>
                  {selectedCurrency === c.code && <Check className="h-3.5 w-3.5 ml-auto flex-shrink-0" />}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3">
              <button onClick={skip} className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors">
                Saltar por agora
              </button>
              <button onClick={() => setStep(2)}
                className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5"
                style={{ background: "var(--primary)" }}>
                Continuar
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-xl font-black mb-1.5">A tua primeira conta</h2>
            <p className="text-sm text-muted-foreground mb-6">Cria a tua primeira conta para começares a registar transações. Podes adicionar mais depois.</p>

            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Nome</label>
            <input value={accountName} onChange={e => setAccountName(e.target.value)} placeholder="Ex: Conta à Ordem"
              className="w-full px-3 py-2.5 rounded-xl border border-border/50 bg-secondary/60 text-sm font-semibold mb-4 focus:outline-none focus:ring-2 focus:ring-primary/20" />

            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Tipo</label>
            <div className="grid grid-cols-2 gap-2 mb-4">
              {ACCOUNT_TYPES.map(t => {
                const Icon = t.icon
                return (
                  <button key={t.value} onClick={() => setAccountType(t.value)}
                    className={cn("flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition-all",
                      accountType === t.value ? "border-primary bg-primary/10 text-primary" : "border-border/50 text-muted-foreground hover:border-border")}>
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                )
              })}
            </div>

            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 block">Saldo inicial (opcional)</label>
            <input value={accountBalance} onChange={e => setAccountBalance(e.target.value)} placeholder="0,00" type="number" step="0.01"
              className="w-full px-3 py-2.5 rounded-xl border border-border/50 bg-secondary/60 text-sm font-semibold mb-6 focus:outline-none focus:ring-2 focus:ring-primary/20" />

            <div className="flex items-center justify-between gap-3">
              <button onClick={skip} className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors">
                Saltar por agora
              </button>
              <button onClick={finish} disabled={saving}
                className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5 disabled:opacity-50"
                style={{ background: "var(--primary)" }}>
                {saving ? "A guardar..." : "Começar"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function shouldShowOnboarding(): boolean {
  if (typeof window === "undefined") return false
  return localStorage.getItem(DISMISS_KEY) !== "1"
}
