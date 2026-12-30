import { useState, useEffect, useMemo, useCallback } from "react";
import VeltroDatePicker from "../components/VeltroDatePicker";
import VeltroCheckbox from "../components/VeltroCheckbox";
import VeltroTabs from "../components/VeltroTabs";
import DarkDropdown from "../components/DarkDropdown";
import PeriodSelector from "../components/PeriodSelector";
import VeltroEmptyState from "../components/VeltroEmptyState";
import ConfirmModal from "../components/ConfirmModal";
import ImportStatementModal from "../components/ImportStatementModal";
import MovimentosKpiBar from "./movimentos/MovimentosKpiBar";
import MovimentosContasTab from "./movimentos/MovimentosContasTab";
import MovimentosOrcamentosTab from "./movimentos/MovimentosOrcamentosTab";
import MovimentosAnaliseTab from "./movimentos/MovimentosAnaliseTab";
import MovimentosRecorrentesTab from "./movimentos/MovimentosRecorrentesTab";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import { Card, PageHeader, PageShell, Badge, TableHeader, TableRow, Slicer } from "../components/ui";
import { ff2 as ff, fData, mLabel } from "../engine";

import { TYPE_META, QUICK_AMOUNTS, UNIT_OPTIONS, unitsToMonths, calcFV, getAmortizedSliceForYm } from "./movimentos/movimentosHelpers";

export default function Movimentos() {
  const { T, realData, updateReal, refreshCashboardSummary, cfg, planStartYear, planStartMonth } = useApp();
  const [pendingDelete, setPendingDelete] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [isSubmittingTx, setIsSubmittingTx] = useState(false);
  const [isSubmittingTransfer, setIsSubmittingTransfer] = useState(false);
  const [transferAmount, setTransferAmount] = useState("");
  const { showToast } = useToast();
  const nav = useNavigate();

  const [subTab, setSubTab] = useState("transacoes"); // transacoes | contas | orcamentos | analise | recorrentes
  const [dbState, setDbState] = useState({
    accounts: [],
    categories: [],
    goals: [],
    transactions: [],
    rules: [],
    byPlanM: {},
    byYearMonth: {},
  });
  const [loading, setLoading] = useState(true);
  const [selectedYm, setSelectedYm] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [txLimit, setTxLimit] = useState(150);

  // Lente Amortizada & Stress Test (Tab Análise)
  const [isAmortizedMode, setIsAmortizedMode] = useState(false);
  const [stressTest, setStressTest] = useState(false);

  // Formulário Transação (com Edição, Amortização, Extras, Custo Oportunidade)
  const [editingTxId, setEditingTxId] = useState(null);
  const [txType, setTxType] = useState("expense");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [isAmortized, setIsAmortized] = useState(false);
  const [totalUnits, setTotalUnits] = useState("12");
  const [unitType, setUnitType] = useState("months");
  const [amortizationStart, setAmortizationStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [showExtras, setShowExtras] = useState(false);
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);

  // Contas & Metas form state
  const [accForm, setAccForm] = useState({ id: null, name: "", type: "checking", balance: "", color: "#22d3ee" });
  const [goalForm, setGoalForm] = useState({ id: null, name: "", target_amount: "", current_amount: "", deadline: "", color: "#34d399" });

  // Orçamentos local state
  const [localBudgets, setLocalBudgets] = useState({});

  // Regras state
  const [ruleKeyword, setRuleKeyword] = useState("");
  const [ruleCategoryId, setRuleCategoryId] = useState("");
  const [transferFromId, setTransferFromId] = useState("");
  const [transferToId, setTransferToId] = useState("");

  const loadCashboard = useCallback(async () => {
    if (!window.electronAPI?.cashboardLoad) {
      setLoading(false);
      return;
    }
    try {
      const data = await window.electronAPI.cashboardLoad();
      if (data) {
        setDbState(data);
        if (data.accounts?.length > 0) {
          setAccountId(prev => prev || data.accounts[0].id);
        }
        const ymList = Object.keys(data.byYearMonth || {}).sort().reverse();
        if (ymList.length > 0) {
          const currentYm = new Date().toISOString().slice(0, 7);
          setSelectedYm(prev => prev || (ymList.includes(currentYm) ? currentYm : ymList[0]));
        }
      }
    } catch (e) {
      console.error("Erro a carregar CashBoard SQLite:", e);
    } finally {
      setLoading(false);
      refreshCashboardSummary?.();
    }
  }, [refreshCashboardSummary]);

  useEffect(() => {
    loadCashboard();
  }, [loadCashboard]);

  const ymOptions = useMemo(
    () => Object.keys(dbState.byYearMonth || {}).sort().reverse(),
    [dbState.byYearMonth],
  );

  const activeYm = selectedYm && /^\d{4}-\d{2}$/.test(selectedYm) ? selectedYm : (ymOptions[0] || new Date().toISOString().slice(0, 7));

  const catMap = useMemo(
    () => new Map((dbState.categories || []).map(c => [c.id, c])),
    [dbState.categories],
  );
  const accMap = useMemo(
    () => new Map((dbState.accounts || []).map(a => [a.id, a])),
    [dbState.accounts],
  );

  // Auto-classificação por regras quando escreve a descrição
  const handleDescriptionChange = (val) => {
    setDescription(val);
    if (!categoryId && val.trim() && dbState.rules?.length) {
      const low = val.toLowerCase();
      const matched = dbState.rules.find(r => r.is_active !== 0 && r.condition_value && low.includes(String(r.condition_value).toLowerCase()));
      if (matched && matched.action_value) {
        const cat = catMap.get(matched.action_value);
        if (cat) {
          setTxType(cat.type || "expense");
          setCategoryId(cat.id);
        }
      }
    }
  };

  const filteredTxs = useMemo(() => {
    return (dbState.transactions || []).filter(tx => {
      if (selectedYm && selectedYm !== "all") {
        const dStr = tx.date || "";
        if (selectedYm.startsWith("year:")) {
          if (!dStr.startsWith(selectedYm.slice(5))) return false;
        } else if (selectedYm === "last3" || selectedYm === "last6") {
          const n = selectedYm === "last3" ? 3 : 6;
          const cutoffYms = new Set(ymOptions.slice(0, n));
          if (!cutoffYms.has(dStr.slice(0, 7))) return false;
        } else if (!dStr.startsWith(selectedYm)) {
          return false;
        }
      }
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const cName = (catMap.get(tx.category)?.name || "").toLowerCase();
        const aName = (accMap.get(tx.account_id)?.name || "").toLowerCase();
        const desc = (tx.description || "").toLowerCase();
        if (!desc.includes(q) && !cName.includes(q) && !aName.includes(q)) return false;
      }
      return true;
    });
  }, [dbState.transactions, selectedYm, typeFilter, search, catMap, accMap, ymOptions]);

  // Estatísticas do período (com suporte a Lente Amortizada)
  const monthStats = useMemo(() => {
    let inc = 0, expRaw = 0, sav = 0, inv = 0;
    filteredTxs.forEach(t => {
      const a = Number(t.amount) || 0;
      if (t.type === "income") inc += a;
      else if (t.type === "expense") expRaw += a;
      else if (t.type === "savings") sav += a;
      else if (t.type === "investment") inv += a;
    });

    let expAmort = expRaw;
    if (selectedYm && selectedYm !== "all") {
      let targetYms = [];
      if (selectedYm.startsWith("year:")) {
        const y = selectedYm.slice(5);
        if (/^\d{4}$/.test(y)) {
          targetYms = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);
        }
      } else if (selectedYm === "last3" || selectedYm === "last6") {
        const n = selectedYm === "last3" ? 3 : 6;
        targetYms = ymOptions.slice(0, n);
      } else if (/^\d{4}-\d{2}$/.test(selectedYm)) {
        targetYms = [selectedYm];
      }
      if (targetYms.length > 0) {
        const nonAmortExp = filteredTxs
          .filter(t => t.type === "expense" && !t.is_amortized)
          .reduce((s, t) => s + (Number(t.amount) || 0), 0);
        const slices = (dbState.transactions || [])
          .filter(t => t.type === "expense" && t.is_amortized)
          .reduce((s, t) => s + targetYms.reduce((accM, ym) => accM + getAmortizedSliceForYm(t, ym), 0), 0);
        expAmort = nonAmortExp + slices;
      }
    }

    const expEffective = isAmortizedMode ? expAmort : expRaw;
    return {
      inc,
      expRaw,
      expAmort,
      exp: expEffective,
      sav,
      inv,
      net: inc - expEffective - sav - inv,
    };
  }, [filteredTxs, dbState.transactions, selectedYm, ymOptions, isAmortizedMode]);

  const totalAccountsBalance = useMemo(
    () => (dbState.accounts || []).reduce((s, a) => s + (Number(a.balance) || 0), 0),
    [dbState.accounts],
  );

  const availableCategories = useMemo(
    () => (dbState.categories || []).filter(c => c.type === txType),
    [dbState.categories, txType],
  );

  // Preview de Amortização & Custo de Oportunidade
  const amortPreview = useMemo(() => {
    const amt = parseFloat(amount);
    const units = parseFloat(totalUnits);
    if (!isAmortized || isNaN(amt) || isNaN(units) || units <= 0) return null;
    const durMonths = unitsToMonths(units, unitType);
    return { durMonths: Math.round(durMonths * 10) / 10, monthly: amt / durMonths };
  }, [isAmortized, amount, totalUnits, unitType]);

  const opportunityCost = useMemo(() => {
    const amt = parseFloat(amount);
    if (txType !== "expense" || isNaN(amt) || amt <= 0) return null;
    return {
      y10: calcFV(amt, 0.07, 10),
      y20: calcFV(amt, 0.07, 20),
      y30: calcFV(amt, 0.07, 30),
    };
  }, [txType, amount]);

  const resetTxForm = () => {
    setEditingTxId(null);
    setAmount("");
    setDescription("");
    setIsAmortized(false);
    setNotes("");
    setTags("");
    setIsRecurring(false);
  };

  const handleEditTx = (tx) => {
    setEditingTxId(tx.id);
    setTxType(tx.type || "expense");
    setAmount(String(tx.amount || ""));
    setDescription(tx.description || "");
    setDate((tx.date || "").slice(0, 10));
    setCategoryId(tx.category || "");
    setAccountId(tx.account_id || "");
    setToAccountId(tx.to_account_id || "");
    setIsAmortized(!!tx.is_amortized);
    setTotalUnits(String(tx.total_units || "12"));
    setUnitType(tx.unit_type || "months");
    setAmortizationStart((tx.amortization_start || tx.date || "").slice(0, 10));
    setNotes(tx.notes || "");
    setTags(tx.tags || "");
    setIsRecurring(!!tx.is_recurring);
    setSubTab("transacoes");
  };

  const handleSubmitTx = async (e) => {
    e.preventDefault();
    if (isSubmittingTx) return;
    if (!amount || Number(amount) <= 0 || !accountId) {
      showToast("Preenche o valor e a conta de origem", "warn");
      return;
    }
    setIsSubmittingTx(true);
    const payload = {
      id: editingTxId || undefined,
      type: txType,
      amount: Number(amount),
      description: description || (catMap.get(categoryId)?.name || "Movimento"),
      date,
      category: categoryId || null,
      account_id: accountId,
      to_account_id: (txType === "savings" || txType === "investment") ? (toAccountId || null) : null,
      is_amortized: isAmortized,
      total_units: isAmortized ? Number(totalUnits) : null,
      unit_type: isAmortized ? unitType : null,
      amortization_start: isAmortized ? amortizationStart : null,
      notes: notes || null,
      tags: tags || null,
      is_recurring: isRecurring,
    };

    try {
      const res = editingTxId
        ? await window.electronAPI?.cashboardUpdateTx(payload)
        : await window.electronAPI?.cashboardAddTx(payload);

      if (res?.ok) {
        resetTxForm();
        showToast(editingTxId ? "✓ Movimento atualizado" : "✓ Movimento registado na base SQLite", "success");
        await loadCashboard();
      } else {
        showToast("Erro ao gravar movimento: " + (res?.error || "sem resposta"), "danger");
      }
    } catch (err) {
      showToast("Erro ao gravar movimento: " + (err?.message || "falha inesperada"), "danger");
    } finally {
      setIsSubmittingTx(false);
    }
  };

  const handleDeleteTx = async (id) => {
    try {
      const res = await window.electronAPI?.cashboardDeleteTx(id);
      if (res?.ok) {
        showToast("✓ Movimento revertido e saldo atualizado", "info");
        await loadCashboard();
      } else {
        showToast("Erro ao reverter movimento: " + (res?.error || "sem resposta"), "danger");
      }
    } catch (err) {
      showToast("Erro ao reverter movimento: " + (err?.message || "falha inesperada"), "danger");
    }
  };

  const handleSendMonthToTracker = () => {
    const ym = activeYm;
    const bucket = dbState.byYearMonth?.[ym];
    if (!bucket) {
      showToast("Sem dados agregados para este mês", "warn");
      return;
    }
    const [yrStr, moStr] = ym.split("-");
    const baseYr = Number(planStartYear) || 2026;
    const baseMo = Number(planStartMonth) || 4;
    const planM = (Number(yrStr) - baseYr) * 12 + (Number(moStr) - baseMo) + 1;
    if (planM < 1) {
      showToast(`Este mês (${ym}) é anterior ao início do plano (${baseYr}-${String(baseMo).padStart(2, "0")}) e não pode ser enviado para a Auditoria Mensal.`, "warn");
      return;
    }
    if (realData?.[planM]?.confirmado) {
      showToast(`🔒 ${mLabel(planM)} já está fechado (LOCKED). Reabre na Auditoria Mensal antes de sobrescrever.`, "warn");
      return;
    }
    const keys = [
      "sal_real", "d_renda", "d_alimentacao", "d_transporte",
      "d_saude", "d_lazer", "d_outros", "fm", "sp", "car", "cas", "crypto", "livre",
    ];
    keys.forEach(k => {
      if (bucket[k] !== undefined && updateReal) updateReal(planM, k, bucket[k]);
    });
    showToast(`⚡ ${ym} enviado para Auditoria Mensal (${mLabel(planM)})`, "success");
    nav("/tracker");
  };

  // ── Dados para Tab Orçamentos ─────────────────────────────────────────────
  const expenseCategoriesWithSpent = useMemo(() => {
    const spentMap = {};
    (dbState.transactions || []).forEach(tx => {
      if (tx.type === "expense" && tx.date && tx.date.startsWith(activeYm)) {
        const amt = isAmortizedMode && tx.is_amortized
          ? getAmortizedSliceForYm(tx, activeYm)
          : (Number(tx.amount) || 0);
        spentMap[tx.category] = (spentMap[tx.category] || 0) + amt;
      }
    });
    // Somar também fatias de amortizações iniciadas noutros meses se Lente Amortizada ativa
    if (isAmortizedMode) {
      (dbState.transactions || []).forEach(tx => {
        if (tx.type === "expense" && tx.is_amortized && (!tx.date || !tx.date.startsWith(activeYm))) {
          const sl = getAmortizedSliceForYm(tx, activeYm);
          if (sl > 0) spentMap[tx.category] = (spentMap[tx.category] || 0) + sl;
        }
      });
    }

    return (dbState.categories || [])
      .filter(c => c.type === "expense")
      .map(c => {
        const spent = Math.round((spentMap[c.id] || 0) * 100) / 100;
        const limit = Number(c.budget) || 0;
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        return { ...c, spent, limit, pct };
      })
      .sort((a, b) => (b.pct || 0) - (a.pct || 0) || b.spent - a.spent);
  }, [dbState.categories, dbState.transactions, activeYm, isAmortizedMode]);

  // ── Dados para Tab Recorrentes / Subscrições ──────────────────────────────
  const recurringDetected = useMemo(() => {
    const normDesc = (raw = "") => {
      const s = String(raw)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, " ");
      if (s === "subsidio de alimentacao" || s === "sub alimentacao" || s === "alimentacao") {
        return "alimentacao";
      }
      return s;
    };
    const expenses = (dbState.transactions || []).filter(t => t.type === "expense");
    const globalMonths = Math.max(
      1,
      new Set(expenses.map(x => String(x.date || "").slice(0, 7)).filter(Boolean)).size,
    );
    const map = {};
    expenses.forEach(t => {
      const key = `${normDesc(t.description)}|${t.category}`;
      if (!map[key]) map[key] = [];
      map[key].push(t);
    });
    return Object.entries(map)
      .filter(([, list]) => list.length >= 3 || list.some(x => x.is_recurring))
      .map(([key, list]) => {
        const totalSpent = list.reduce((s, x) => s + (Number(x.amount) || 0), 0);
        const monthlyAvg = totalSpent / globalMonths;
        const last = list[0];
        const cat = catMap.get(last.category);
        return {
          key,
          desc: last.description,
          catName: cat?.name || "Despesa",
          catColor: cat?.color || T.cyan,
          avgAmount: monthlyAvg,
          annualEst: monthlyAvg * 12,
          count: list.length,
          lastDate: last.date,
        };
      })
      .sort((a, b) => b.avgAmount - a.avgAmount);
  }, [dbState.transactions, catMap, T.cyan]);

  // ── Dados para Calendário do Mês Ativo ────────────────────────────────────
  const calendarDays = useMemo(() => {
    const [yr, mo] = activeYm.split("-").map(Number);
    if (!yr || !mo) return [];
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const byDay = {};
    (dbState.transactions || []).forEach(tx => {
      if (tx.date && tx.date.startsWith(activeYm)) {
        const d = Number(tx.date.slice(8, 10));
        if (!byDay[d]) byDay[d] = { inc: 0, exp: 0, count: 0 };
        byDay[d].count += 1;
        if (tx.type === "income") byDay[d].inc += Number(tx.amount) || 0;
        else if (tx.type === "expense") byDay[d].exp += Number(tx.amount) || 0;
      }
    });
    return Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      ...(byDay[i + 1] || { inc: 0, exp: 0, count: 0 }),
    }));
  }, [dbState.transactions, activeYm]);

  return (
    <PageShell gap={0}>
      {/* ── CABEÇALHO ────────────────────────────────────────────────────── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16, marginBottom: T.sp(20) }}>
        <PageHeader
          eyebrow="CashBoard · SQLite Local"
          title="MOVIMENTOS"
        />
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button
            onClick={() => setIsAmortizedMode(v => !v)}
            style={{
              padding: "10px 14px", borderRadius: 10, cursor: "pointer", fontSize: 12, fontWeight: 700,
              border: `1px solid ${isAmortizedMode ? T.violet : T.border}`,
              background: isAmortizedMode ? `${T.violet}18` : T.bgCard,
              color: isAmortizedMode ? T.violet : T.textSub,
            }}
          >
            {isAmortizedMode ? "● Lente Amortizada (Custo Real)" : "○ Modo Amortizado (Realidade Crua)"}
          </button>

          <PeriodSelector
            value={selectedYm}
            onChange={val => setSelectedYm(val)}
            activeYm={activeYm}
            ymOptions={ymOptions}
            byYearMonth={dbState.byYearMonth || {}}
            T={T}
          />

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            style={{
              padding: "10px 14px", borderRadius: 10, cursor: "pointer", fontSize: 12, fontWeight: 700,
              border: `1px solid ${T.border}`, background: T.bgCard, color: T.text,
            }}
          >
            📥 Importar CSV / OFX
          </button>

          <button
            onClick={handleSendMonthToTracker}
            style={{
              padding: "10px 16px", borderRadius: 10, cursor: "pointer", fontSize: 12, fontWeight: 800,
              border: `1px solid ${T.cyan}`, background: `${T.cyan}18`, color: T.cyan,
            }}
          >
            ⚡ Enviar {activeYm} → Auditoria Mensal
          </button>
        </div>
      </div>

      {/* ── BARRA DE SUB-TABS UNIFORMIZADA (VeltroTabs) ─────────────────── */}
      <VeltroTabs
        active={subTab}
        onChange={setSubTab}
        style={{ marginBottom: T.sp(20) }}
        tabs={[
          { id: "transacoes",  label: "Transações",          badge: filteredTxs.length || undefined },
          { id: "contas",      label: "Contas & Metas",      badge: dbState.accounts?.length || undefined },
          { id: "orcamentos",  label: "Orçamentos",          badge: (dbState.categories || []).filter(c => Number(c.budget ?? c.monthly_budget) > 0).length || undefined },
          { id: "analise",     label: "Análise & Stress" },
          { id: "recorrentes", label: "Recorrentes & Regras", badge: dbState.rules?.length || undefined },
        ]}
      />

      {/* ── KPIs DO PERÍODO (CONTEXTUAIS: TRANSAÇÕES E ANÁLISE) ──────────── */}
      <MovimentosKpiBar
        T={T}
        subTab={subTab}
        monthStats={monthStats}
        isAmortizedMode={isAmortizedMode}
        stressTest={stressTest}
        activeYm={activeYm}
        dbState={dbState}
        getAmortizedSliceForYm={getAmortizedSliceForYm}
        setSubTab={setSubTab}
        cfg={cfg}
        selectedYm={selectedYm}
        totalAccountsBalance={totalAccountsBalance}
      />

      {subTab === "transacoes" && (
        <div className="bento-grid">
          <Card style={{ gridColumn: "span 4", padding: T.sp(24) }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: editingTxId ? T.amber : T.green }}>
                {editingTxId ? "✎ Editar Movimento" : "+ Registar Movimento"}
              </div>
              {editingTxId && (
                <button onClick={resetTxForm} style={{ background: "transparent", border: "none", color: T.textSub, fontSize: 11, cursor: "pointer" }}>
                  Cancelar edição
                </button>
              )}
            </div>

            <form onSubmit={handleSubmitTx} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                {Object.entries(TYPE_META).map(([k, m]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => { setTxType(k); setCategoryId(""); }}
                    style={{
                      padding: "8px 4px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                      border: `1px solid ${txType === k ? T[m.colorKey] : T.border}`,
                      background: txType === k ? `${T[m.colorKey]}18` : T.bgInput,
                      color: txType === k ? T[m.colorKey] : T.textSub,
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div>
                <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Valor (€)</div>
                <input
                  type="number" step="0.01" placeholder="0.00" value={amount}
                  onChange={e => setAmount(e.target.value)}
                  style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.text, fontSize: 18, fontWeight: 800, outline: "none" }}
                />

                {/* Time-to-Earn (Horas de Trabalho Reais) */}
                {(() => {
                  const val = Number(amount);
                  if (!val || val <= 0 || txType !== "expense") return null;
                  const salLiquido = cfg?.sal || 1250;
                  // 160 horas mensais (40h/semana x 4 semanas)
                  const taxaHoraLiquida = Math.max(1, salLiquido / 160);
                  const horasTrabalho = val / taxaHoraLiquida;
                  const diasTrabalho = horasTrabalho / 8;
                  return (
                    <div style={{ marginTop: 6, padding: "6px 10px", borderRadius: 8, background: "rgba(255,255,255,0.03)", border: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>⏳ Custo em Trabalho</span>
                      <span style={{ fontSize: 10, fontWeight: 700, color: T.amber }}>
                        {horasTrabalho >= 8 ? `${diasTrabalho.toFixed(1)} dias (${horasTrabalho.toFixed(1)}h)` : `${horasTrabalho.toFixed(1)} horas de vida`}
                      </span>
                    </div>
                  );
                })()}

                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 6 }}>
                  {QUICK_AMOUNTS.map(q => (
                    <button
                      key={q} type="button" onClick={() => setAmount(String(q))}
                      style={{ padding: "4px 8px", borderRadius: 6, background: T.bgHover, border: `1px solid ${T.border}`, color: T.textSub, fontSize: 10, fontWeight: 700, cursor: "pointer" }}
                    >
                      {q}€
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Descrição (Auto-classifica por Regras)</div>
                <input
                  type="text" placeholder="ex: Seguro Automóvel Fidelidade" value={description}
                  onChange={e => handleDescriptionChange(e.target.value)}
                  style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.text, fontSize: 12, outline: "none" }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Categoria</div>
                  <DarkDropdown
                    value={categoryId}
                    onChange={val => setCategoryId(val)}
                    T={T}
                    style={{ width: "100%" }}
                    buttonStyle={{ background: T.bgInput, padding: "10px 10px", fontSize: 12 }}
                    options={[
                      { value: "", label: "Selecionar..." },
                      ...availableCategories.map(c => ({ value: c.id, label: c.name })),
                    ]}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Data</div>
                  <VeltroDatePicker
                    value={date}
                    onChange={e => { setDate(e.target.value); if (!editingTxId) setAmortizationStart(e.target.value); }}
                  />
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Conta de Origem</div>
                <DarkDropdown
                  value={accountId}
                  onChange={val => setAccountId(val)}
                  T={T}
                  style={{ width: "100%" }}
                  buttonStyle={{ background: T.bgInput, padding: "10px 10px", fontSize: 12 }}
                  options={[
                    { value: "", label: "Selecionar conta..." },
                    ...(dbState.accounts || []).map(a => ({ value: a.id, label: `${a.name} (${ff(a.balance)})` })),
                  ]}
                />
              </div>

              {(txType === "savings" || txType === "investment") && (
                <div>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Conta de Destino (opcional)</div>
                  <DarkDropdown
                    value={toAccountId}
                    onChange={val => setToAccountId(val)}
                    T={T}
                    style={{ width: "100%" }}
                    buttonStyle={{ background: T.bgInput, padding: "10px 10px", fontSize: 12 }}
                    options={[
                      { value: "", label: "Nenhuma (só registar)" },
                      ...(dbState.accounts || []).filter(a => a.id !== accountId).map(a => ({ value: a.id, label: a.name })),
                    ]}
                  />
                </div>
              )}

              {/* Distribuição no Tempo (Amortização) */}
              <div style={{ background: isAmortized ? `${T.violet}12` : T.bgInput, border: `1px solid ${isAmortized ? T.violet : T.border}`, borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }} onClick={() => setIsAmortized(v => !v)}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: isAmortized ? T.violet : T.textSub }}>
                    ⚡ Distribuição no Tempo (Amortização)
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: isAmortized ? T.violet : T.textMuted }}>
                    {isAmortized ? "ATIVO" : "OFF"}
                  </span>
                </div>
                {isAmortized && (
                  <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 3 }}>Unidade</div>
                      <DarkDropdown
                        value={unitType}
                        onChange={val => setUnitType(val)}
                        T={T}
                        style={{ width: "100%" }}
                        buttonStyle={{ background: T.bgCard, padding: 6, fontSize: 11, borderRadius: 6 }}
                        options={UNIT_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 3 }}>Nº Unidades</div>
                      <input type="number" step="0.5" min="0.5" value={totalUnits} onChange={e => setTotalUnits(e.target.value)} style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 6, padding: 6, color: T.text, fontSize: 11 }} />
                    </div>
                    {amortPreview && (
                      <div style={{ gridColumn: "span 2", fontSize: 11, color: T.violet, fontWeight: 700, marginTop: 2 }}>
                        ≈ {ff(amortPreview.monthly)} / mês durante {amortPreview.durMonths} meses
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Extras: Notas, Etiquetas e Recorrência */}
              <div>
                <button type="button" onClick={() => setShowExtras(v => !v)} style={{ background: "transparent", border: "none", color: T.textSub, fontSize: 11, cursor: "pointer", padding: 0 }}>
                  {showExtras ? "▲ Ocultar notas, etiquetas e recorrência" : "▼ Notas, etiquetas e recorrência"}
                </button>
                {showExtras && (
                  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8, background: T.bgInput, padding: 10, borderRadius: 8, border: `1px solid ${T.border}` }}>
                    <input type="text" placeholder="Nota opcional..." value={notes} onChange={e => setNotes(e.target.value)} style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 6, padding: "7px 10px", color: T.text, fontSize: 11 }} />
                    <input type="text" placeholder="Etiquetas (separadas por vírgula)..." value={tags} onChange={e => setTags(e.target.value)} style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 6, padding: "7px 10px", color: T.text, fontSize: 11 }} />
                    <VeltroCheckbox
                      checked={isRecurring}
                      onChange={setIsRecurring}
                      label="Movimento Recorrente Mensal"
                    />
                  </div>
                )}
              </div>

              {/* Custo de Oportunidade a 7%/ano */}
              {opportunityCost && (
                <div style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px" }}>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>
                    📈 Custo de Oportunidade (Se investido a 7%/ano)
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, textAlign: "center" }}>
                    <div>
                      <div style={{ fontSize: 10, color: T.textMuted }}>10 anos</div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: T.amber }}>{ff(opportunityCost.y10)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: T.textMuted }}>20 anos</div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: T.amber }}>{ff(opportunityCost.y20)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: T.textMuted }}>30 anos</div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: T.amber }}>{ff(opportunityCost.y30)}</div>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmittingTx}
                style={{
                  marginTop: 4, padding: "12px 16px", borderRadius: 10,
                  cursor: isSubmittingTx ? "wait" : "pointer",
                  opacity: isSubmittingTx ? 0.65 : 1,
                  background: editingTxId ? T.amber : T.green,
                  color: T.isDark ? "#000" : "#ffffff",
                  fontWeight: 800, fontSize: 12, border: "none",
                }}
              >
                {isSubmittingTx ? "A guardar..." : editingTxId ? "Guardar Alterações" : "Adicionar Movimento"}
              </button>
            </form>
          </Card>

          <Card style={{ gridColumn: "span 8", padding: T.sp(24) }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
              <Slicer
                size="sm"
                value={typeFilter}
                onChange={setTypeFilter}
                options={[
                  { value: "all", label: "Todos" },
                  { value: "income", label: "Receitas", color: T.green },
                  { value: "expense", label: "Despesas", color: T.rose },
                  { value: "savings", label: "Poupança", color: T.cyan },
                  { value: "investment", label: "Investimento", color: T.violet },
                ]}
              />
              <input
                type="text"
                placeholder="Pesquisar descrição, categoria ou conta..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{
                  background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8,
                  padding: "7px 12px", color: T.text, fontSize: 12, minWidth: 240, outline: "none",
                }}
              />
            </div>

            <TableHeader
              columns={["Data", "Descrição", "Categoria", "Conta", "Valor", "Ações"]}
              gridTemplateColumns="0.8fr 1.6fr 1.45fr 1fr 0.85fr 64px"
            />

            <div style={{ maxHeight: 520, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
              {loading ? (
                <div style={{ padding: 24, textAlign: "center", color: T.textSub, fontSize: 12 }}>A carregar base de dados SQLite...</div>
              ) : filteredTxs.length === 0 ? (
                <VeltroEmptyState
                  icon="⇄"
                  title="Sem movimentos neste filtro"
                  description="Regista um movimento ou ajusta o mês/categoria selecionados para ver o histórico."
                />
              ) : (
                <>
                  {filteredTxs.slice(0, txLimit).map((tx, idx) => {
                  const cat = catMap.get(tx.category);
                  const acc = accMap.get(tx.account_id);
                  const tm = TYPE_META[tx.type] || TYPE_META.expense;
                  const col = T[tm.colorKey] || T.text;
                  return (
                    <TableRow key={tx.id} index={idx} gridTemplateColumns="0.8fr 1.6fr 1.45fr 1fr 0.85fr 64px" style={{ padding: "10px 14px", alignItems: "center", gap: 8 }}>
                      <div style={{ fontSize: 11, color: T.textSub }}>{fData(tx.date)}</div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: T.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {tx.description || "—"}
                        {tx.notes && (
                          <div style={{ fontSize: 10, color: T.textSub, fontWeight: 400, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {tx.notes}
                          </div>
                        )}
                        {!!tx.is_amortized && (
                          <span style={{ marginLeft: 6, fontSize: 10, padding: "2px 6px", borderRadius: 6, background: `${T.violet}20`, color: T.violet, fontWeight: 700 }}>
                            Amort. {tx.total_units}{tx.unit_type === "years" ? "a" : "m"}
                          </span>
                        )}
                      </div>
                      <div style={{ minWidth: 0, overflow: "hidden", display: "flex", alignItems: "center" }}>
                        <Badge color={cat?.color || col}>{cat?.name || tx.category || tm.label}</Badge>
                      </div>
                      <div style={{ fontSize: 11, color: T.textSub }}>{acc?.name || "—"}</div>
                      <div className="money-blur v-num" style={{ fontSize: 13, fontWeight: 800, color: col }}>
                        {tx.type === "income" ? "+" : "-"}{ff(tx.amount)}
                      </div>
                      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                        <button
                          onClick={() => handleEditTx(tx)}
                          title="Editar movimento"
                          style={{ background: "transparent", border: "none", color: T.cyan, cursor: "pointer", fontSize: 12 }}
                        >
                          ✎
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete({
                            title: "Reverter movimento",
                            message: `Tens a certeza de que queres reverter "${tx.description || "este movimento"}" (${ff(tx.amount || 0)})?`,
                            detail: "O saldo da conta associada será automaticamente reposto.",
                            confirmLabel: "Reverter movimento",
                            onConfirm: () => handleDeleteTx(tx.id),
                          })}
                          title="Reverter movimento"
                          aria-label={`Reverter movimento ${tx.description || ""}`}
                          style={{ background: "transparent", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 12 }}
                        >
                          ✕
                        </button>
                      </div>
                    </TableRow>
                  );
                })}
                  {filteredTxs.length > txLimit && (
                    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, padding: "12px 0" }}>
                      <button
                        onClick={() => setTxLimit(l => l + 150)}
                        style={{ padding: "7px 14px", borderRadius: 8, border: `1px solid ${T.cyan}40`, background: `${T.cyan}12`, color: T.cyan, fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                      >
                        Carregar mais (+{Math.min(150, filteredTxs.length - txLimit)} de {filteredTxs.length - txLimit} restantes)
                      </button>
                      <button
                        onClick={() => setTxLimit(filteredTxs.length)}
                        style={{ padding: "7px 14px", borderRadius: 8, border: `1px solid ${T.border}`, background: "transparent", color: T.textSub, fontSize: 11, fontWeight: 600, cursor: "pointer" }}
                      >
                        Mostrar todos ({filteredTxs.length})
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </Card>

        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 2: CONTAS & METAS
         ══════════════════════════════════════════════════════════════════════ */}
      {subTab === "contas" && (
        <MovimentosContasTab
          T={T}
          dbState={dbState}
          accForm={accForm}
          setAccForm={setAccForm}
          goalForm={goalForm}
          setGoalForm={setGoalForm}
          transferFromId={transferFromId}
          setTransferFromId={setTransferFromId}
          transferToId={transferToId}
          setTransferToId={setTransferToId}
          transferAmount={transferAmount}
          setTransferAmount={setTransferAmount}
          isSubmittingTransfer={isSubmittingTransfer}
          setIsSubmittingTransfer={setIsSubmittingTransfer}
          setPendingDelete={setPendingDelete}
          loadCashboard={loadCashboard}
          showToast={showToast}
          unitsToMonths={unitsToMonths}
        />
      )}
      {subTab === "orcamentos" && (
        <MovimentosOrcamentosTab
          T={T}
          activeYm={activeYm}
          expenseCategoriesWithSpent={expenseCategoriesWithSpent}
          localBudgets={localBudgets}
          setLocalBudgets={setLocalBudgets}
          loadCashboard={loadCashboard}
          showToast={showToast}
        />
      )}
      {subTab === "analise" && (
        <MovimentosAnaliseTab
          T={T}
          activeYm={activeYm}
          dbState={dbState}
          monthStats={monthStats}
          expenseCategoriesWithSpent={expenseCategoriesWithSpent}
          isAmortizedMode={isAmortizedMode}
          stressTest={stressTest}
          setStressTest={setStressTest}
          getAmortizedSliceForYm={getAmortizedSliceForYm}
          unitsToMonths={unitsToMonths}
        />
      )}
      {subTab === "recorrentes" && (
        <MovimentosRecorrentesTab
          T={T}
          activeYm={activeYm}
          dbState={dbState}
          catMap={catMap}
          calendarDays={calendarDays}
          recurringDetected={recurringDetected}
          ruleKeyword={ruleKeyword}
          setRuleKeyword={setRuleKeyword}
          ruleCategoryId={ruleCategoryId}
          setRuleCategoryId={setRuleCategoryId}
          setPendingDelete={setPendingDelete}
          loadCashboard={loadCashboard}
          showToast={showToast}
        />
      )}
      <ImportStatementModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        T={T}
        accounts={dbState.accounts}
        categories={dbState.categories}
        existingTransactions={dbState.transactions}
        rules={dbState.rules}
        onImported={loadCashboard}
        showToast={showToast}
      />
      <ConfirmModal
        open={!!pendingDelete}
        title={pendingDelete?.title}
        message={pendingDelete?.message}
        detail={pendingDelete?.detail}
        confirmLabel={pendingDelete?.confirmLabel || "Confirmar"}
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          const fn = pendingDelete?.onConfirm;
          setPendingDelete(null);
          if (fn) await fn();
        }}
      />
    </PageShell>
  );
}
