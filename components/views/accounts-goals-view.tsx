"use client"

import { useState } from "react"
import { useFinance } from "@/components/providers/finance-provider"
import { useCurrency } from "@/contexts/currency-context"
import { SensitiveValue } from "@/components/ui/sensitive-value"
import { Plus, Pencil, Trash2, Target, Wallet, ArrowLeftRight, CreditCard, PiggyBank, Banknote, BarChart2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { format } from "date-fns"
import { pt } from "date-fns/locale"
import { useToast } from "@/hooks/use-toast"
import { ToastAction } from "@/components/ui/toast"
import { usePendingDelete } from "@/hooks/use-pending-delete"
import type { Account, Goal } from "@/lib/types"
import { motion, type Variants } from "framer-motion"

const ACCOUNT_TYPES: { value: Account["type"]; label: string; icon: typeof CreditCard; color: string }[] = [
  { value: "checking",   label: "Conta à Ordem", icon: CreditCard, color: "#6366f1" },
  { value: "savings",    label: "Poupança",       icon: PiggyBank,  color: "#f59e0b" },
  { value: "investment", label: "Investimento",   icon: BarChart2,  color: "#10b981" },
  { value: "cash",       label: "Numerário",      icon: Banknote,   color: "#64748b" },
]

const COLORS = ["#10b981","#6366f1","#f59e0b","#ef4444","#0ea5e9","#a855f7","#ec4899","#14b8a6","#f97316","#64748b"]

const EMPTY_ACCOUNT = { name: "", type: "checking" as Account["type"], balance: "", color: "#6366f1" }
const EMPTY_GOAL = { name: "", targetAmount: "", currentAmount: "", deadline: "", color: "#10b981" }

const containerAnim: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } }
}
const itemAnim: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
}

export function AccountsGoalsView() {
  const { accounts, goals, addAccount, updateAccount, deleteAccount, addGoal, updateGoal, deleteGoal, addTransaction, transactions } = useFinance()
  const { formatCurrency } = useCurrency()
  const { toast } = useToast()

  const [tab, setTab] = useState<"accounts"|"goals">("accounts")
  const [showAccountForm, setShowAccountForm] = useState(false)
  const [showGoalForm, setShowGoalForm] = useState(false)
  const [editingAccount, setEditingAccount] = useState<Account | null>(null)
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null)

  const [accountForm, setAccountForm] = useState(EMPTY_ACCOUNT)
  const [goalForm, setGoalForm] = useState(EMPTY_GOAL)

  const [showTransfer, setShowTransfer] = useState(false)
  const [transfer, setTransfer] = useState({ from: "", to: "", amount: "" })
  const [loading, setLoading] = useState(false)
  const { scheduleDelete: scheduleAccountDelete, undoDelete: undoAccountDelete, isPending: isAccountPending } = usePendingDelete()
  const { scheduleDelete: scheduleGoalDelete, undoDelete: undoGoalDelete, isPending: isGoalPending } = usePendingDelete()

  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0)
  const totalGoalTarget = goals.reduce((s, g) => s + g.targetAmount, 0)
  const totalGoalCurrent = goals.reduce((s, g) => s + g.currentAmount, 0)
  const goalsPct = totalGoalTarget > 0 ? Math.min((totalGoalCurrent / totalGoalTarget) * 100, 100) : 0

  const openEditAccount = (acc: Account) => { setAccountForm({ name: acc.name, type: acc.type, balance: acc.balance.toString(), color: acc.color }); setEditingAccount(acc); setShowAccountForm(true) }
  const openEditGoal = (goal: Goal) => { setGoalForm({ name: goal.name, targetAmount: goal.targetAmount.toString(), currentAmount: goal.currentAmount.toString(), deadline: goal.deadline || "", color: goal.color }); setEditingGoal(goal); setShowGoalForm(true) }

  const handleSaveAccount = async () => {
    if (!accountForm.name || !accountForm.balance) return
    setLoading(true)
    try {
      const data = { name: accountForm.name, type: accountForm.type, balance: parseFloat(accountForm.balance), color: accountForm.color, icon: "" }
      if (editingAccount) await updateAccount(editingAccount.id, data)
      else await addAccount(data)
      setShowAccountForm(false); setEditingAccount(null); setAccountForm(EMPTY_ACCOUNT)
      toast({ title: editingAccount ? "Conta atualizada" : "Conta criada" })
    } finally { setLoading(false) }
  }

  const handleDeleteAccount = (id: string) => {
    scheduleAccountDelete(id, () => { deleteAccount(id) })
    toast({
      title: "Conta apagada",
      action: <ToastAction altText="Desfazer" onClick={() => undoAccountDelete(id)}>Desfazer</ToastAction>,
    })
  }

  const handleSaveGoal = async () => {
    if (!goalForm.name || !goalForm.targetAmount || parseFloat(goalForm.targetAmount) <= 0) return
    if (goalForm.currentAmount && parseFloat(goalForm.currentAmount) < 0) return
    setLoading(true)
    try {
      const data = { name: goalForm.name, targetAmount: parseFloat(goalForm.targetAmount), currentAmount: parseFloat(goalForm.currentAmount || "0"), deadline: goalForm.deadline || undefined, color: goalForm.color, icon: "" }
      if (editingGoal) await updateGoal(editingGoal.id, data)
      else await addGoal(data)
      setShowGoalForm(false); setEditingGoal(null); setGoalForm(EMPTY_GOAL)
      toast({ title: editingGoal ? "Meta atualizada" : "Meta criada" })
    } finally { setLoading(false) }
  }

  const handleDeleteGoal = (id: string) => {
    scheduleGoalDelete(id, () => { deleteGoal(id) })
    toast({
      title: "Meta apagada",
      action: <ToastAction altText="Desfazer" onClick={() => undoGoalDelete(id)}>Desfazer</ToastAction>,
    })
  }

  const handleTransfer = async () => {
    if (!transfer.from || !transfer.to || !transfer.amount || transfer.from === transfer.to) return
    if (parseFloat(transfer.amount) <= 0) return
    setLoading(true)
    try {
      const amt = parseFloat(transfer.amount)
      const fromAcc = accounts.find(a => a.id === transfer.from)!
      const toAcc = accounts.find(a => a.id === transfer.to)!
      await addTransaction({
        date: new Date().toISOString(),
        description: `Transferência: ${fromAcc.name} → ${toAcc.name}`,
        amount: amt,
        type: "transfer",
        category: "transfer",
        accountId: transfer.from,
        toAccountId: transfer.to,
      })
      setShowTransfer(false); setTransfer({ from: "", to: "", amount: "" })
      toast({ title: "Transferência realizada", description: `${formatCurrency(amt)} de ${fromAcc.name} para ${toAcc.name}` })
    } finally { setLoading(false) }
  }

  const getAccTypeConfig = (type: string) => ACCOUNT_TYPES.find(t => t.value === type) || ACCOUNT_TYPES[0]

  return (
    <motion.div variants={containerAnim} initial="hidden" animate="show" className="space-y-5 h-full flex flex-col">

      {/* Header */}
      <motion.div variants={itemAnim} className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Contas & Objetivos</h2>
          <p className="text-sm text-muted-foreground">Gere dinheiro e metas</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowTransfer(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border/50 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-all">
            <ArrowLeftRight className="h-4 w-4" /> Transferir
          </button>
          <button onClick={() => tab === "accounts" ? (setEditingAccount(null), setAccountForm(EMPTY_ACCOUNT), setShowAccountForm(true)) : (setEditingGoal(null), setGoalForm(EMPTY_GOAL), setShowGoalForm(true))}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5" style={{ background: "var(--primary)" }}>
            <Plus className="h-4 w-4" /> {tab === "accounts" ? "Nova Conta" : "Nova Meta"}
          </button>
        </div>
      </motion.div>

      {/* ── Faixa de instrumento única: os dois totais sempre visíveis ── */}
      <motion.div variants={itemAnim} className="hud-corner rounded-2xl overflow-hidden relative text-white border border-white/15 backdrop-blur-xl shadow-lg"
        style={{ background: "linear-gradient(120deg, var(--accent) 0%, #4c3aad 55%, var(--primary) 140%)" }}>
        <div className="relative flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-white/15">
          <div className="p-6 flex-1 flex flex-col justify-center">
            <div className="text-white/70 text-[10px] font-bold uppercase tracking-[0.25em] mb-1.5 flex items-center gap-1.5 font-mono">
              <Wallet className="h-3.5 w-3.5" /> Saldo Total
            </div>
            <div className="text-4xl font-black tracking-tighter leading-none font-mono tabular-nums">
              <SensitiveValue>{formatCurrency(totalBalance)}</SensitiveValue>
            </div>
            <div className="text-xs font-semibold text-white/60 mt-2 tabular-nums">{accounts.length} conta{accounts.length !== 1 ? "s" : ""}</div>
          </div>
          <div className="p-6 flex-1 flex flex-col justify-center">
            <div className="text-white/70 text-[10px] font-bold uppercase tracking-[0.25em] mb-1.5 flex items-center gap-1.5 font-mono">
              <Target className="h-3.5 w-3.5" /> Progresso Metas
            </div>
            <div className="text-4xl font-black tracking-tighter leading-none font-mono tabular-nums">
              <SensitiveValue>{formatCurrency(totalGoalCurrent)}</SensitiveValue>
            </div>
            <div className="h-1.5 bg-black/20 rounded-full overflow-hidden mt-3 mb-1.5 max-w-xs">
              <div className="h-full bg-white rounded-full transition-all duration-1000 ease-out" style={{width: `${goalsPct}%`}}/>
            </div>
            <div className="text-xs font-semibold text-white/60 tabular-nums">de <SensitiveValue>{formatCurrency(totalGoalTarget)}</SensitiveValue> · {goals.length} meta{goals.length !== 1 ? "s" : ""}</div>
          </div>
        </div>
      </motion.div>

      {/* Tabs — só filtram a lista abaixo */}
      <motion.div variants={itemAnim} className="flex gap-1 bg-secondary/50 rounded-2xl p-1 border border-border/50 backdrop-blur-xl w-fit">
        {[
          { id: "accounts" as const, label: "Contas", count: accounts.length },
          { id: "goals" as const, label: "Metas", count: goals.length },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cn("flex items-center justify-center gap-1.5 px-5 py-2 text-sm font-bold rounded-xl transition-all duration-300",
              tab === t.id ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}>
            {t.label}
            {t.count > 0 && <span className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-black tabular-nums", tab === t.id ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground")}>{t.count}</span>}
          </button>
        ))}
      </motion.div>

      {/* ── Lista filtrada ── */}
      {tab === "accounts" && (
        accounts.length === 0 ? (
          <motion.div variants={itemAnim} className="flex flex-col items-center justify-center py-20 border border-dashed border-border/50 bg-card/40 backdrop-blur-xl rounded-2xl text-muted-foreground">
            <Wallet className="h-12 w-12 mb-3 opacity-20"/>
            <p className="font-bold">Sem contas</p>
            <p className="text-sm mt-1">Cria a tua primeira conta bancária</p>
          </motion.div>
        ) : (
          <motion.div variants={itemAnim} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {accounts.filter(acc => !isAccountPending(acc.id)).map(acc => {
              const cfg = getAccTypeConfig(acc.type)
              const AccIcon = cfg.icon
              const txCount = transactions.filter(t => t.accountId === acc.id).length
              return (
                <div key={acc.id} className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5 shadow-sm hover:shadow-md hover:border-border/80 group hover:-translate-y-0.5 transition-all duration-300">
                  <div className="flex items-start justify-between mb-4">
                    <div className="h-11 w-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 border border-border/40" style={{background:acc.color+"15"}}>
                      <AccIcon className="h-5 w-5" style={{color:acc.color}}/>
                    </div>
                    <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => openEditAccount(acc)} className="h-8 w-8 flex items-center justify-center rounded-xl border border-border/50 text-muted-foreground hover:text-blue-500 hover:border-blue-500/40 hover:bg-blue-500/10 transition-all"><Pencil className="h-3.5 w-3.5"/></button>
                      <button onClick={() => handleDeleteAccount(acc.id)} className="h-8 w-8 flex items-center justify-center rounded-xl border border-border/50 text-muted-foreground hover:text-red-500 hover:border-red-500/40 hover:bg-red-500/10 transition-all"><Trash2 className="h-3.5 w-3.5"/></button>
                    </div>
                  </div>
                  <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.18em] mb-1">{cfg.label}</div>
                  <div className="font-bold text-base tracking-tight mb-2 truncate text-foreground">{acc.name}</div>
                  <div className={cn("text-2xl font-black font-mono tracking-tight tabular-nums", acc.balance < 0 && "text-red-500")}>
                    <SensitiveValue>{formatCurrency(acc.balance)}</SensitiveValue>
                  </div>
                  <div className="text-[11px] font-semibold text-muted-foreground mt-3.5 bg-secondary/60 border border-border/40 inline-flex items-center px-2.5 py-1 rounded-lg tabular-nums">{txCount} transações</div>
                </div>
              )
            })}
          </motion.div>
        )
      )}

      {tab === "goals" && (
        goals.length === 0 ? (
          <motion.div variants={itemAnim} className="flex flex-col items-center justify-center py-20 border border-dashed border-border/50 bg-card/40 backdrop-blur-xl rounded-2xl text-muted-foreground">
            <Target className="h-12 w-12 mb-3 opacity-20"/>
            <p className="font-bold">Sem metas</p>
            <p className="text-sm mt-1">Define o teu primeiro objetivo financeiro</p>
          </motion.div>
        ) : (
          <motion.div variants={itemAnim} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {goals.filter(goal => !isGoalPending(goal.id)).map(goal => {
              const pct = goal.targetAmount > 0 ? Math.min((goal.currentAmount/goal.targetAmount)*100,100) : 0
              const remaining = goal.targetAmount - goal.currentAmount
              return (
                <div key={goal.id} className="rounded-2xl bg-card/75 backdrop-blur-xl border border-border/50 p-5 shadow-sm hover:shadow-md hover:border-border/80 group hover:-translate-y-0.5 transition-all duration-300">
                  <div className="flex items-start justify-between mb-4">
                    <div className="h-11 w-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 border border-border/40" style={{background:goal.color+"15"}}>
                      <Target className="h-5 w-5" style={{color:goal.color}}/>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xl font-black font-mono tabular-nums" style={{color:goal.color}}>{pct.toFixed(0)}%</span>
                      <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEditGoal(goal)} className="h-8 w-8 flex items-center justify-center rounded-xl border border-border/50 text-muted-foreground hover:text-blue-500 hover:border-blue-500/40 hover:bg-blue-500/10 transition-all"><Pencil className="h-3.5 w-3.5"/></button>
                        <button onClick={() => handleDeleteGoal(goal.id)} className="h-8 w-8 flex items-center justify-center rounded-xl border border-border/50 text-muted-foreground hover:text-red-500 hover:border-red-500/40 hover:bg-red-500/10 transition-all"><Trash2 className="h-3.5 w-3.5"/></button>
                      </div>
                    </div>
                  </div>
                  <div className="font-bold text-base tracking-tight mb-1 truncate text-foreground">{goal.name}</div>
                  {goal.deadline && <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.16em] mb-3.5">Prazo: {format(new Date(goal.deadline),"d MMM yyyy",{locale:pt})}</div>}
                  <div className="h-2 bg-secondary/80 rounded-full overflow-hidden mb-3.5">
                    <div className="h-full rounded-full transition-all duration-1000 ease-out" style={{width:`${pct}%`,background:goal.color}}/>
                  </div>
                  <div className="flex justify-between items-baseline text-xs font-mono tabular-nums">
                    <span className="font-black text-sm" style={{color:goal.color}}><SensitiveValue>{formatCurrency(goal.currentAmount)}</SensitiveValue></span>
                    {remaining > 0 ? <span className="font-semibold text-muted-foreground">FALTAM <span className="text-foreground"><SensitiveValue>{formatCurrency(remaining)}</SensitiveValue></span></span> : <span className="text-emerald-500 font-black">✓ CONCLUÍDO</span>}
                    <span className="font-bold text-muted-foreground"><SensitiveValue>{formatCurrency(goal.targetAmount)}</SensitiveValue></span>
                  </div>
                </div>
              )
            })}
          </motion.div>
        )
      )}

      {/* ── MODALS ── */}
      <Dialog open={showAccountForm} onOpenChange={v => { if(!v){setShowAccountForm(false);setEditingAccount(null);setAccountForm(EMPTY_ACCOUNT)} }}>
        <DialogContent className="max-w-md rounded-3xl border-border/50 shadow-2xl">
          <DialogHeader><DialogTitle className="font-black text-xl">{editingAccount ? "Editar Conta" : "Nova Conta"}</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Nome</label>
              <input value={accountForm.name} onChange={e => setAccountForm(f=>({...f,name:e.target.value}))} placeholder="ex: Conta Caixa..." className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all"/>
            </div>
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Tipo</label>
              <div className="grid grid-cols-2 gap-2">
                {ACCOUNT_TYPES.map(t => (
                  <button key={t.value} type="button" onClick={() => setAccountForm(f=>({...f,type:t.value}))}
                    className={cn("flex items-center gap-2 px-3 py-3 rounded-xl border text-sm font-bold transition-all", accountForm.type===t.value ? "border-primary bg-primary/10 text-primary" : "border-border/50 text-muted-foreground hover:bg-secondary/50")}>
                    <t.icon className="h-4 w-4"/>{t.label}
                  </button>
                ))}
              </div>
            </div>
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Saldo Atual</label>
              <input type="number" value={accountForm.balance} onChange={e => setAccountForm(f=>({...f,balance:e.target.value}))} placeholder="0.00" className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all font-mono"/>
            </div>
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Cor</label>
              <div className="flex gap-2 flex-wrap">{COLORS.map(c => <button key={c} type="button" onClick={() => setAccountForm(f=>({...f,color:c}))} className={cn("h-8 w-8 rounded-full transition-all hover:scale-110",accountForm.color===c?"ring-2 ring-offset-2 ring-primary scale-110":"")} style={{background:c}}/>)}</div>
            </div>
            <button onClick={handleSaveAccount} disabled={loading} className="w-full py-3.5 mt-2 rounded-2xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40 disabled:opacity-50">
              {loading ? "A guardar..." : editingAccount ? "Guardar" : "Criar Conta"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showGoalForm} onOpenChange={v => { if(!v){setShowGoalForm(false);setEditingGoal(null);setGoalForm(EMPTY_GOAL)} }}>
        <DialogContent className="max-w-md rounded-3xl border-border/50 shadow-2xl">
          <DialogHeader><DialogTitle className="font-black text-xl">{editingGoal ? "Editar Meta" : "Nova Meta"}</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Nome da Meta</label>
              <input value={goalForm.name} onChange={e => setGoalForm(f=>({...f,name:e.target.value}))} placeholder="ex: Fundo de emergência..." className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all"/>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Objetivo</label>
                <input type="number" value={goalForm.targetAmount} onChange={e => setGoalForm(f=>({...f,targetAmount:e.target.value}))} placeholder="0.00" className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all font-mono"/>
              </div>
              <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Atual</label>
                <input type="number" value={goalForm.currentAmount} onChange={e => setGoalForm(f=>({...f,currentAmount:e.target.value}))} placeholder="0.00" className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all font-mono"/>
              </div>
            </div>
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Cor</label>
              <div className="flex gap-2 flex-wrap">{COLORS.map(c => <button key={c} type="button" onClick={() => setGoalForm(f=>({...f,color:c}))} className={cn("h-8 w-8 rounded-full transition-all hover:scale-110",goalForm.color===c?"ring-2 ring-offset-2 ring-primary scale-110":"")} style={{background:c}}/>)}</div>
            </div>
            <button onClick={handleSaveGoal} disabled={loading} className="w-full py-3.5 mt-2 rounded-2xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40 disabled:opacity-50">
              {loading ? "A guardar..." : editingGoal ? "Guardar" : "Criar Meta"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showTransfer} onOpenChange={setShowTransfer}>
        <DialogContent className="max-w-md rounded-3xl border-border/50 shadow-2xl">
          <DialogHeader><DialogTitle className="font-black text-xl">Transferir entre Contas</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">De</label>
              <select value={transfer.from} onChange={e => setTransfer(f=>({...f,from:e.target.value}))} className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all">
                <option value="">Selecionar...</option>
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Para</label>
              <select value={transfer.to} onChange={e => setTransfer(f=>({...f,to:e.target.value}))} className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all">
                <option value="">Selecionar...</option>
                {accounts.filter(a => a.id !== transfer.from).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div><label className="text-[10px] font-black text-muted-foreground uppercase tracking-wider mb-1.5 block">Valor</label>
              <input type="number" value={transfer.amount} onChange={e => setTransfer(f=>({...f,amount:e.target.value}))} placeholder="0.00" className="w-full px-4 py-3 text-sm font-semibold rounded-xl border border-border/50 bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all font-mono"/>
            </div>
            <button onClick={handleTransfer} disabled={loading} className="w-full py-3.5 mt-2 rounded-2xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:shadow-primary/40 disabled:opacity-50">
              {loading ? "A transferir..." : "Confirmar Transferência"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}
