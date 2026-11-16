"use client"

import { useState, useEffect } from "react"
import { useTheme } from "next-themes"
import { CategoryManager } from "@/components/settings/category-manager"
import { BudgetManager } from "@/components/settings/budget-manager"
import { CurrencySelector } from "@/components/settings/currency-selector"
import {
  Tag, Target, Palette, Sun, Moon, Monitor,
  Info, Shield, Database, Zap, Download,
  RefreshCw, HardDrive, Focus,
  Check, Layers,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useFinance } from "@/components/providers/finance-provider"
import { useFocusMode } from "@/components/dashboard-shell"
import { CheckCircle2 } from "lucide-react"
import { useAccent } from "@/contexts/accent-context"

// ── Subsecções das Definições ─────────────────────────────────
const SECTIONS = [
  { id: "categorias", label: "Categorias",  icon: Tag,      desc: "Gere categorias de despesas e receitas" },
  { id: "orcamentos", label: "Orçamentos",  icon: Target,   desc: "Define limites mensais por categoria" },
  { id: "interface",  label: "Interface",   icon: Palette,  desc: "Tema, cores, densidade e modo foco" },
  { id: "dados",      label: "Dados",       icon: Database, desc: "Backup, exportação e base de dados" },
  { id: "sobre",      label: "Sobre",       icon: Info,     desc: "Versão e informações da aplicação" },
]

export function SettingsView() {
  const [section, setSection] = useState("categorias")
  const active = SECTIONS.find(s => s.id === section)!

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div>
        <h2 className="text-2xl font-black tracking-tight">Definições</h2>
        <p className="text-sm text-muted-foreground">Personaliza o Veltro ao teu gosto</p>
      </div>

      {/* Barra de abas horizontal — estilo macOS segmented control */}
      <div className="flex items-center gap-1 bg-card/75 backdrop-blur-xl rounded-2xl p-1.5 border border-border/50 shadow-sm overflow-x-auto">
        {SECTIONS.map(s => (
          <button key={s.id} onClick={() => setSection(s.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap",
              section === s.id
                ? "bg-background shadow-sm text-foreground border border-border/40"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            )}>
            <s.icon className="h-3.5 w-3.5" />
            {s.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground -mt-3 px-1">{active.desc}</p>

      {/* Conteúdo, agora a largura total */}
      <div className="min-w-0">
        {section === "categorias" && <CategoryManager />}
        {section === "orcamentos" && <BudgetManager />}
        {section === "interface"  && <InterfaceSection />}
        {section === "dados"      && <DadosSection />}
        {section === "sobre"      && <SobreSection />}
      </div>
    </div>
  )
}

// ── Interface ─────────────────────────────────────────────────
function InterfaceSection() {
  const { theme, setTheme } = useTheme()
  const { accent, setAccent, accents } = useAccent()
  const { isAmortizedMode, setIsAmortizedMode } = useFinance()
  const { focusMode, toggleFocus } = useFocusMode()

  return (
    <div className="space-y-5">
      {/* Tema */}
      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-6">
        <h3 className="font-semibold text-sm mb-1">Tema</h3>
        <p className="text-xs text-muted-foreground mb-5">Aspecto visual da interface</p>
        <div className="grid grid-cols-3 gap-3">
          {[
            { value: "light",  label: "Claro",   icon: Sun,     previewBg: "bg-white",         previewBorder: "border-gray-200" },
            { value: "dark",   label: "Escuro",  icon: Moon,    previewBg: "bg-zinc-900",      previewBorder: "border-zinc-700" },
            { value: "system", label: "Sistema", icon: Monitor, previewBg: "bg-gradient-to-br from-white to-zinc-900", previewBorder: "border-zinc-400" },
          ].map(t => (
            <button key={t.value} onClick={() => setTheme(t.value)}
              className={cn(
                "flex flex-col items-center gap-3 p-4 rounded-2xl border transition-all",
                theme === t.value
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "border-border/50 bg-secondary/30 hover:border-border hover:bg-secondary/50"
              )}>
              <div className={cn("h-14 w-full rounded-xl border", t.previewBg, t.previewBorder)} />
              <div className="flex items-center gap-2">
                <t.icon className={cn("h-4 w-4", theme === t.value ? "text-primary" : "text-muted-foreground")} />
                <span className={cn("text-sm font-semibold", theme === t.value ? "text-primary" : "")}>{t.label}</span>
              </div>
              {theme === t.value && (
                <div className="h-4 w-4 rounded-full bg-primary flex items-center justify-center">
                  <Check className="h-2.5 w-2.5 text-white" />
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Cor de Acento */}
      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-6">
        <h3 className="font-semibold text-sm mb-1">Cor de Acento</h3>
        <p className="text-xs text-muted-foreground mb-5">Cor principal da interface</p>
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
          {accents.map(a => (
            <button key={a.id} onClick={() => setAccent(a.id)}
              className={cn(
                "flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all",
                accent === a.id
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "border-border/50 bg-secondary/30 hover:border-border hover:bg-secondary/50"
              )}>
              <div className="relative h-8 w-8 rounded-full shadow-md transition-transform hover:scale-110"
                style={{ background: a.color }}>
                {accent === a.id && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Check className="h-4 w-4 text-white" />
                  </div>
                )}
              </div>
              <span className={cn("text-[10px] font-semibold", accent === a.id ? "text-primary" : "text-muted-foreground")}>
                {a.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Moeda */}
      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-6">
        <h3 className="font-semibold text-sm mb-1">Moeda</h3>
        <p className="text-xs text-muted-foreground mb-4">Moeda principal para exibição de valores</p>
        <div className="max-w-xs">
          <CurrencySelector />
        </div>
      </div>

      {/* Experiência */}
      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-6">
        <h3 className="font-semibold text-sm mb-1">Experiência de Utilização</h3>
        <p className="text-xs text-muted-foreground mb-5">Ajusta o comportamento da interface</p>
        <div className="divide-y divide-border/40 rounded-2xl border border-border/50 bg-secondary/20 overflow-hidden">

          {/* Modo Foco */}
          <div className={cn(
            "flex items-center justify-between p-4 transition-colors",
            focusMode ? "bg-primary/5" : "hover:bg-secondary/40"
          )}>
            <div className="flex items-center gap-3">
              <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center", focusMode ? "bg-primary/15" : "bg-secondary/80")}>
                <Focus className={cn("h-4 w-4", focusMode ? "text-primary" : "text-muted-foreground")} />
              </div>
              <div>
                <div className="text-sm font-semibold">Modo Foco</div>
                <div className="text-xs text-muted-foreground">Oculta KPIs secundários para sessões de planeamento</div>
              </div>
            </div>
            <button onClick={toggleFocus}
              className={cn("relative w-11 h-6 rounded-full transition-colors flex-shrink-0",
                focusMode ? "bg-primary" : "bg-secondary border border-border/50")}>
              <div className={cn("absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all",
                focusMode ? "left-6" : "left-1")} />
            </button>
          </div>

          {/* Modo Amortizado Global */}
          <div className={cn(
            "flex items-center justify-between p-4 transition-colors",
            isAmortizedMode ? "bg-violet-500/5" : "hover:bg-secondary/40"
          )}>
            <div className="flex items-center gap-3">
              <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center", isAmortizedMode ? "bg-violet-500/15" : "bg-secondary/80")}>
                <Layers className={cn("h-4 w-4", isAmortizedMode ? "text-violet-500" : "text-muted-foreground")} />
              </div>
              <div>
                <div className="text-sm font-semibold">Lente Amortizada</div>
                <div className="text-xs text-muted-foreground">Ativa globalmente a visão de custo de vida suavizado</div>
              </div>
            </div>
            <button onClick={() => setIsAmortizedMode(!isAmortizedMode)}
              className={cn("relative w-11 h-6 rounded-full transition-colors flex-shrink-0",
                isAmortizedMode ? "bg-violet-500" : "bg-secondary border border-border/50")}>
              <div className={cn("absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all",
                isAmortizedMode ? "left-6" : "left-1")} />
            </button>
          </div>

        </div>
      </div>
    </div>
  )
}

// ── Dados ─────────────────────────────────────────────────────
function DadosSection() {
  const { transactions, accounts, categories, goals, debts, budgets, rules, challenges } = useFinance()
  const [backups, setBackups]       = useState<{ filename: string; size: number; date: string }[]>([])
  const [loading, setLoading]       = useState(false)
  const [lastBackup, setLastBackup] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/backup").then(r => r.json()).then(d => setBackups(d.backups || []))
  }, [])

  const doBackup = async () => {
    setLoading(true)
    try {
      const res  = await fetch("/api/backup", { method: "POST" })
      const data = await res.json()
      if (data.success) {
        setLastBackup(data.filename)
        const res2  = await fetch("/api/backup")
        const data2 = await res2.json()
        setBackups(data2.backups || [])
      }
    } finally { setLoading(false) }
  }

  const formatSize = (bytes: number) => {
    if (bytes < 1024)         return `${bytes} B`
    if (bytes < 1024 * 1024)  return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const exportJSON = () => {
    const data = { transactions, accounts, categories, goals, debts, budgets, rules, challenges, exportedAt: new Date().toISOString() }
    const blob  = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url   = URL.createObjectURL(blob)
    const a     = document.createElement("a")
    a.href = url
    a.download = `cashboard-export-${new Date().toISOString().split("T")[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      {/* Estatísticas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Transações",   value: transactions.length },
          { label: "Contas",       value: accounts.length },
          { label: "Categorias",   value: categories.length },
          { label: "Metas",        value: goals.length },
        ].map((s, i) => (
          <div key={i} className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-4 text-center">
            <div className="text-2xl font-black text-primary font-mono">{s.value}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Backup */}
      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-1">
          <HardDrive className="h-4 w-4 text-primary" />
          <h3 className="font-semibold text-sm">Backup da Base de Dados</h3>
        </div>
        <p className="text-xs text-muted-foreground mb-5">
          Cópia de segurança dos dados. Os últimos 10 backups são mantidos automaticamente.
        </p>
        <button onClick={doBackup} disabled={loading}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-all disabled:opacity-50 mb-4">
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          {loading ? "A criar backup..." : "Criar Backup Agora"}
        </button>
        {lastBackup && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs mb-4">
            <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
            <span>Backup criado: <strong className="font-mono">{lastBackup}</strong></span>
          </div>
        )}
        {backups.length > 0 && (
          <div>
            <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
              Backups Recentes ({backups.length})
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {backups.map((b, i) => (
                <div key={i} className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/60 hover:bg-secondary/50 transition-all">
                  <div className="flex items-center gap-2">
                    <Database className="h-3.5 w-3.5 text-muted-foreground" />
                    <div>
                      <div className="text-xs font-mono">{b.filename}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {new Date(b.date).toLocaleString("pt-PT")} · {formatSize(b.size)}
                      </div>
                    </div>
                  </div>
                  {i === 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-bold">
                      Recente
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Exportar */}
      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-6">
        <div className="flex items-center gap-2 mb-1">
          <Download className="h-4 w-4 text-primary" />
          <h3 className="font-semibold text-sm">Exportar Dados</h3>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          Exporta todos os dados em JSON para migração ou análise externa.
        </p>
        <button onClick={exportJSON}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border/50 text-sm font-semibold hover:bg-secondary/50 transition-all">
          <Download className="h-4 w-4" /> Exportar JSON
        </button>
      </div>
    </div>
  )
}

// ── Sobre ─────────────────────────────────────────────────────
function SobreSection() {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 shadow-sm p-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="h-16 w-16 rounded-3xl flex items-center justify-center shadow-lg"
            style={{ background: "linear-gradient(135deg,#10b981,#0d9488)" }}>
            <span className="text-white font-black text-2xl">C</span>
          </div>
          <div>
            <h3 className="text-xl font-black">Veltro</h3>
            <p className="text-sm text-muted-foreground">Gestão financeira pessoal offline</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-semibold">v2.1.0</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground font-medium">Offline</span>
            </div>
          </div>
        </div>

        <div className="divide-y divide-border/40 mb-6 rounded-2xl overflow-hidden border border-border/50 bg-secondary/20">
          {[
            { label: "Versão",          value: "2.1.0" },
            { label: "Base de dados",   value: "SQLite (local)" },
            { label: "Framework",       value: "Next.js + TypeScript" },
            { label: "Modo",            value: "100% Offline" },
          ].map((item, i) => (
            <div key={i} className="flex justify-between items-center px-4 py-3">
              <span className="text-sm text-muted-foreground">{item.label}</span>
              <span className="text-sm font-semibold font-mono">{item.value}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { icon: Shield,   title: "Privacidade Total",  desc: "Os teus dados ficam exclusivamente no teu Mac — nunca são enviados para servidores externos." },
            { icon: Database, title: "SQLite Local",       desc: "Base de dados em ~/.cashboard/cashboard.db — robusta e portátil." },
            { icon: Zap,      title: "Offline-First",      desc: "Funciona sem internet. Rápido, seguro e sempre disponível." },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-3 p-4 rounded-2xl border border-border/40 bg-secondary/30">
              <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                <item.icon className="h-4 w-4 text-primary" />
              </div>
              <div>
                <div className="text-sm font-semibold">{item.title}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
