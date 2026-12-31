import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { withAlpha } from "../theme";
import { useNavigate } from "react-router-dom";
import { resolveTrackerBucket } from "../utils/trackerSync";
import { useApp } from "../context/AppContext";
import { ff, ff2, pp, mLabel } from "../engine";
import makeTheme from "../theme";
import { PageHeader, PageShell, Badge, KpiCard, Card } from "../components/ui";
import VeltroTabs from "../components/VeltroTabs";
import { useToast } from "../context/ToastContext";
import ConfirmModal from "../components/ConfirmModal";
import useModalA11y from "../hooks/useModalA11y";
import { DESP_CATS, INV_CATS_STATIC, getInvCats, CompactLedgerRow, ModalCompararMeses } from "./tracker/TrackerComponents";
import TrackerAnaliseTab from "./tracker/TrackerAnaliseTab";
import TrackerChecklistModal from "./tracker/TrackerChecklistModal";

const FALLBACK_T = makeTheme();

export default function Tracker() {
  const context = useApp();
  if (!context) return <div style={{ color: FALLBACK_T.text, padding: 40 }}>A carregar motor financeiro...</div>;
  return <TrackerContent context={context} />;
}

function TrackerContent({ context }) {
  const { T, plan, realData, updateReal, realKeys, despesasFIRE, savingsEff, saveRealData, saveStatus } = context;
  const INV_CATS = getInvCats(T);

  const currentM = (realKeys && realKeys.length > 0) ? realKeys[realKeys.length - 1] : 1;
  const [viewM, setViewM] = useState(currentM);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSelection, setCompareSelection] = useState([]);
  const [batchMode, setBatchMode] = useState(false);
  const [batchSelection, setBatchSelection] = useState([]);
  const [confirmBatchClear, setConfirmBatchClear] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const activeMonthRef = useRef(null);
  const { showToast } = useToast();

  const handleBatchConfirm = async () => {
    const novoRealData = { ...realData };
    let count = 0;
    batchSelection.forEach(m => {
      const rv = novoRealData[m];
      if (rv && Object.values(rv).some(v => v != null) && !rv.confirmado) {
        novoRealData[m] = { ...rv, confirmado: true };
        count++;
      }
    });
    if (count === 0) { showToast("Nenhum mês elegível para confirmar", "info"); return; }
    await saveRealData(novoRealData);
    showToast(`✓ ${count} ${count === 1 ? "mês confirmado" : "meses confirmados"}`, "success");
    setBatchSelection([]);
  };

  const handleBatchClear = async () => {
    const novoRealData = { ...realData };
    let count = 0;
    let lockedSkipped = 0;
    batchSelection.forEach(m => {
      if (novoRealData[m]?.confirmado) {
        lockedSkipped++;
        return;
      }
      if (novoRealData[m]) {
        delete novoRealData[m];
        count++;
      }
    });
    if (count === 0) {
      showToast(
        lockedSkipped > 0
          ? `🔒 ${lockedSkipped} ${lockedSkipped === 1 ? "mês fechado (LOCKED) protegido" : "meses fechados (LOCKED) protegidos"} — reabre-os primeiro para limpar`
          : "Nenhum mês selecionado tinha dados",
        lockedSkipped > 0 ? "warn" : "info"
      );
      return;
    }
    await saveRealData(novoRealData);
    const lockMsg = lockedSkipped > 0 ? ` (${lockedSkipped} fechado(s) protegido(s))` : "";
    showToast(`✓ Dados de ${count} ${count === 1 ? "mês limpos" : "meses limpos"}${lockMsg}`, "success");
    setBatchSelection([]);
  };

  const mPlan = useMemo(() => (plan && plan.monthly) ? (plan.monthly[viewM - 1] || {}) : {}, [plan, viewM]);
  const prevPlan = useMemo(() => (plan && plan.monthly && viewM > 1) ? (plan.monthly[viewM - 2] || {}) : {}, [plan, viewM]);
  const rv = useMemo(() => (realData && realData[viewM]) ? realData[viewM] : {}, [realData, viewM]);
  const isConfirmed = !!rv.confirmado;

  const handleUpdate = useCallback((k, v) => {
    if (!updateReal) return;
    if (k === "notas") {
      updateReal(viewM, k, v);
    } else {
      updateReal(viewM, k, v === "" ? null : Number(v));
    }
  }, [viewM, updateReal]);

  const toggleConfirm = async () => {
    const novoConfirmado = !isConfirmed;
    const novaRv = { ...rv, confirmado: novoConfirmado };
    const novoRealData = { ...realData, [viewM]: novaRv };
    if (updateReal) updateReal(viewM, "confirmado", novoConfirmado);
    if (saveRealData) await saveRealData(novoRealData);
  };

  const rvAnterior = realData?.[viewM - 1] || null;
  const mesVazio = !rv || Object.keys(rv).length === 0 || Object.values(rv).every(v => v == null || v === false);
  const [pendingSync, setPendingSync] = useState(null);
  const [showChecklist, setShowChecklist] = useState(false);
  const [trackerTab, setTrackerTab] = useState("fecho");
  const { dialogProps: checklistDialogProps } = useModalA11y(showChecklist, () => setShowChecklist(false));

  useEffect(() => {
    activeMonthRef.current?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [viewM]);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    if (isConfirmed || !window.electronAPI?.cashboardLoad) {
      setPendingSync(null);
      return;
    }
    window.electronAPI.cashboardLoad().then((res) => {
      if (cancelled) return;
      const resolved = resolveTrackerBucket(res, viewM, context?.planStartYear, context?.planStartMonth);
      if (!resolved) {
        setPendingSync(null);
        return;
      }
      const { bucket } = resolved;
      const SYNC_CHECK_KEYS = [
        "sal_real", "d_renda", "d_alimentacao", "d_transporte",
        "d_saude", "d_lazer", "d_outros", "fm", "sp", "car", "cas", "crypto", "livre",
      ];
      const differs = mesVazio || SYNC_CHECK_KEYS.some(
        (k) => Math.abs((Number(rv[k]) || 0) - (Number(bucket[k]) || 0)) > 0.01
      );
      setPendingSync(differs ? { txCount: bucket.txCount } : null);
    }).catch(() => {
      if (!cancelled) setPendingSync(null);
    });
    return () => { cancelled = true; };
  }, [viewM, isConfirmed, mesVazio, rv, context?.planStartYear, context?.planStartMonth]);

  const handleDuplicarMesAnterior = () => {
    if (!rvAnterior || !updateReal) return;
    const camposParaCopiar = ["sal_real", ...DESP_CATS.map(c => c.k), ...INV_CATS_STATIC.map(c => c.k)];
    camposParaCopiar.forEach(k => {
      if (rvAnterior[k] != null) updateReal(viewM, k, rvAnterior[k]);
    });
  };

  const handleSyncFromCashboard = async (syncAll = false) => {
    if (isSyncing) return;
    if (!window.electronAPI?.cashboardLoad || !updateReal) {
      showToast("Ponte SQLite disponível apenas na app Electron", "warn");
      return;
    }
    setIsSyncing(true);
    try {
      const res = await window.electronAPI.cashboardLoad();
      const keysToSync = [
        "sal_real", "d_renda", "d_alimentacao", "d_transporte",
        "d_saude", "d_lazer", "d_outros", "fm", "sp", "car", "cas", "crypto", "livre",
      ];
      if (syncAll) {
        const startYr = Number(context?.planStartYear) || 2026;
        const startMo = Number(context?.planStartMonth) || 4;
        const byYearMonth = res?.byYearMonth || {};
        const hasYm = Object.keys(byYearMonth).length > 0;
        const entriesToSync = hasYm
          ? Object.entries(byYearMonth).map(([ym, bucket]) => {
              const parts = String(ym).split("-").map(Number);
              const mNum = (parts.length === 2 && parts[0] && parts[1])
                ? (parts[0] - startYr) * 12 + (parts[1] - startMo) + 1
                : -1;
              return [mNum, bucket];
            }).filter(([mNum]) => mNum >= 1 && mNum <= 1200)
          : Object.entries(res?.byPlanM || {}).map(([mKey, bucket]) => [Number(mKey), bucket]);
        const novoRealData = { ...(realData || {}) };
        let syncedCount = 0;
        let lockedSkipped = 0;
        entriesToSync.forEach(([mNum, bucket]) => {
          if (!bucket || !bucket.txCount) return;
          if (novoRealData[mNum]?.confirmado) {
            lockedSkipped++;
            return;
          }
          const prevM = novoRealData[mNum] || {};
          const updatedM = { ...prevM };
          keysToSync.forEach(k => {
            if (bucket[k] !== undefined) updatedM[k] = bucket[k];
          });
          novoRealData[mNum] = updatedM;
          keysToSync.forEach(k => {
            if (bucket[k] !== undefined) updateReal(mNum, k, bucket[k]);
          });
          syncedCount++;
        });
        if (syncedCount > 0 && saveRealData) await saveRealData(novoRealData);
        showToast(syncedCount > 0 ? `⚡ ${syncedCount} meses em rascunho sincronizados (${lockedSkipped} meses fechados preservados intactos)` : `✓ Os ${lockedSkipped} meses auditados (LOCKED) estão protegidos e intactos`, "success");
        return;
      }
      if (isConfirmed) {
        showToast(`🔒 ${mLabel(viewM)} já está fechado (LOCKED). Clica primeiro em "Auditado (Reabrir)" se quiseres resincronizar este mês.`, "info");
        return;
      }
      const resolved = resolveTrackerBucket(res, viewM, context?.planStartYear, context?.planStartMonth);
      if (!resolved) {
        showToast("Sem movimentos encontrados no CashBoard para este mês", "info");
        return;
      }
      const bucket = resolved.bucket;
      const originLabel = resolved.originLabel || mLabel(viewM);
      const prevM = realData?.[viewM] || {};
      const updatedM = { ...prevM };
      keysToSync.forEach(k => {
        if (bucket[k] !== undefined) {
          updatedM[k] = bucket[k];
          updateReal(viewM, k, bucket[k]);
        }
      });
      if (saveRealData) {
        await saveRealData({ ...(realData || {}), [viewM]: updatedM });
      }
      setPendingSync(null);
      showToast(`⚡ Sincronizado de ${originLabel} (${bucket.txCount} movimentos do CashBoard)`, "success");
    } catch (e) {
      showToast("Erro ao sincronizar do CashBoard: " + e.message, "danger");
    } finally {
      setIsSyncing(false);
    }
  };

  const getP = useCallback((key, isInv = false) => {
    const mapToFlow = { fm: "afm", sp: "asp", car: "acar", cas: "acas", crypto: "acrp" };
    if (isInv && mapToFlow[key] && mPlan[mapToFlow[key]] !== undefined) {
      return mPlan[mapToFlow[key]] || 0;
    }
    const curr = mPlan[key] || 0;
    if (isInv && viewM > 1) {
      const prev = prevPlan[key] || 0;
      return Math.max(0, curr - prev);
    }
    return curr;
  }, [mPlan, prevPlan, viewM]);

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const totalSubCats = useMemo(() => round2(DESP_CATS.reduce((acc, cat) => acc + (Number(rv[cat.k]) || 0), 0)), [rv]);
  const despFinal = round2(totalSubCats > 0 ? totalSubCats : (Number(rv.desp_real) || 0));

  const audit = useMemo(() => {
    const sal = round2(rv.sal_real);
    const inv = round2(INV_CATS_STATIC.reduce((acc, cat) => acc + (Number(rv[cat.k]) || 0), 0));
    const livre = round2(rv.livre);
    const totalOut = round2(despFinal + inv + livre);
    const desvio = round2(sal - totalOut);
    const isBalanced = Math.abs(desvio) < 1;
    const sr = sal > 0 ? ((inv / sal) * 100) : 0;
    return { sal, despFinal, inv, livre, desvio, isBalanced, sr };
  }, [rv, despFinal]);

  const planInvTotal = useMemo(
    () => INV_CATS.reduce((s, c) => s + getP(c.p, true), 0),
    [INV_CATS, getP]
  );

  const waterfallSteps = useMemo(() => [
    { label: "Salário", value: audit.sal, rawValue: audit.sal, color: T.green },
    { label: "Despesas", value: audit.despFinal, rawValue: audit.despFinal, color: T.rose },
    { label: "Investido", value: audit.inv, rawValue: audit.inv, color: T.cyan },
    { label: "Livre", value: Math.abs(audit.livre), rawValue: audit.livre, color: audit.livre >= 0 ? T.amber : T.rose },
  ], [audit, T]);

  const thisMonthDespesas = useMemo(() => {
    if (!despesasFIRE) return [];
    return despesasFIRE.map(cat => {
      const thisVal = rv[cat.k] ?? 0;
      const fireCostThisMonth = thisVal * 12 * 25;
      const fireDaysThisMonth = plan?.fire_n1 > 0 ? (fireCostThisMonth / plan.fire_n1) * 30 : 0;
      return { ...cat, thisVal, fireCostThisMonth, fireDaysThisMonth: +fireDaysThisMonth.toFixed(1) };
    }).filter(c => c.thisVal > 0);
  }, [despesasFIRE, rv, plan]);

  return (
    <PageShell gap={20}>
      <style>{`
        .ledger-num-input::-webkit-outer-spin-button,
        .ledger-num-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .ledger-num-input { -moz-appearance: textfield; }
      `}</style>

        {/* ── 1. CABEÇALHO + ABAS IMEDIATAMENTE ABAIXO ─────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 14 }}>
          <PageHeader eyebrow="Fecho & Reconciliação Mensal" title="AUDITORIA MENSAL" />
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button type="button" aria-label="Mês anterior" onClick={() => setViewM(Math.max(1, viewM - 1))} style={{ padding: "8px 11px", background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: T.radiusSm || 8, cursor: "pointer", fontSize: 11, fontWeight: 700 }}>◀</button>
              <div className="v-num" style={{ padding: "7px 16px", background: `${withAlpha(T.cyan, 8)}`, border: `1px solid ${withAlpha(T.cyan, 31)}`, color: T.cyan, fontSize: 14, fontWeight: 800, borderRadius: T.radiusSm || 8, minWidth: 124, textAlign: "center" }}>
                {mLabel(viewM).toUpperCase()}
              </div>
              <button type="button" aria-label="Mês seguinte" onClick={() => setViewM(viewM + 1)} style={{ padding: "8px 11px", background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: T.radiusSm || 8, cursor: "pointer", fontSize: 11, fontWeight: 700 }}>▶</button>
            </div>
            <Badge color={isConfirmed ? T.green : T.amber} filled>
              {isConfirmed ? "✓ Auditado" : "● Em Aberto"}
            </Badge>
            <button
              type="button"
              aria-label={isConfirmed ? "Reabrir auditoria do mês" : "Fechar e bloquear auditoria do mês"}
              onClick={toggleConfirm}
              style={{
                padding: "9px 15px", borderRadius: T.radiusSm || 8, cursor: "pointer", fontSize: 11, fontWeight: 800,
                background: isConfirmed ? `${withAlpha(T.green, 9)}` : T.accent,
                border: `1px solid ${isConfirmed ? T.green : T.accent}`,
                color: isConfirmed ? T.green : (T.onAccent || "var(--v-on-accent)"),
              }}
            >
              {isConfirmed ? "🔒 Auditado (Reabrir)" : "✓ Validar & Fechar Mês"}
            </button>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <VeltroTabs
            active={trackerTab}
            onChange={setTrackerTab}
            tabs={[
              { id: "fecho", label: "Fecho do Mês", badge: isConfirmed ? "OK" : "Aberto" },
              { id: "analise", label: "Fluxo & Eficiência" },
            ]}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={isSyncing}
              aria-label="Sincronizar este mês a partir do CashBoard SQLite"
              onClick={() => handleSyncFromCashboard(false)}
              title="Preenche automaticamente salários, despesas e aportes deste mês a partir do CashBoard SQLite"
              style={{
                padding: "7px 12px", borderRadius: T.radiusSm || 8, cursor: isSyncing ? "wait" : "pointer", fontSize: 11, fontWeight: 800,
                background: pendingSync ? `${withAlpha(T.green, 14)}` : `${withAlpha(T.green, 8)}`,
                border: `1px solid ${pendingSync ? T.green : `${withAlpha(T.green, 33)}`}`,
                color: T.green, opacity: isSyncing ? 0.65 : 1, display: "inline-flex", alignItems: "center", gap: 6,
              }}
            >
              {isSyncing ? "⏳ A sincronizar…" : `⚡ Sincronizar ${mLabel(viewM)}`}
              {pendingSync && (
                <span style={{ background: T.cyan, color: T.onAccent || "var(--v-on-accent)", borderRadius: 999, padding: "1px 6px", fontSize: 10, fontWeight: 900 }}>
                  {pendingSync.txCount} novo(s)
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label="Abrir checklist de fim de mês"
              onClick={() => setShowChecklist(true)}
              style={{
                padding: "7px 12px", borderRadius: T.radiusSm || 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                background: T.bgElevated, border: `1px solid ${T.border}`, color: T.text,
              }}
            >
              📋 Fecho Guiado
            </button>
            <button
              type="button"
              aria-label="Alternar modo de comparação de meses"
              onClick={() => { setCompareMode(m => !m); setCompareSelection([]); setBatchMode(false); setBatchSelection([]); }}
              style={{
                padding: "7px 11px", borderRadius: T.radiusSm || 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                background: compareMode ? `${withAlpha(T.violet, 8)}` : T.bgCard,
                border: `1px solid ${compareMode ? T.violet : T.border}`,
                color: compareMode ? T.violet : T.textSub,
              }}
            >{compareMode ? "✕ Cancelar" : "⇄ Comparar"}</button>
            <button
              type="button"
              aria-label="Alternar seleção de meses em lote"
              onClick={() => { setBatchMode(m => !m); setBatchSelection([]); setCompareMode(false); setCompareSelection([]); }}
              style={{
                padding: "7px 11px", borderRadius: T.radiusSm || 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                background: batchMode ? `${withAlpha(T.amber, 8)}` : T.bgCard,
                border: `1px solid ${batchMode ? T.amber : T.border}`,
                color: batchMode ? T.amber : T.textSub,
              }}
            >{batchMode ? "✕ Cancelar" : "☑ Lote"}</button>
            <button
              type="button"
              disabled={isSyncing}
              aria-label="Sincronizar todos os meses em aberto"
              onClick={() => handleSyncFromCashboard(true)}
              title="Sincroniza apenas meses em aberto (rascunho). Meses já auditados/fechados (LOCKED) nunca são alterados."
              style={{
                padding: "7px 11px", borderRadius: T.radiusSm || 8, cursor: isSyncing ? "wait" : "pointer", fontSize: 11, fontWeight: 700,
                background: `${withAlpha(T.cyan, 7)}`, border: `1px solid ${withAlpha(T.cyan, 27)}`, color: T.cyan, opacity: isSyncing ? 0.65 : 1,
              }}
            >{isSyncing ? "⏳…" : "⚡ Sincronizar Abertos"}</button>
            <button
              type="button"
              onClick={() => saveRealData()}
              disabled={saveStatus === "saving"}
              style={{
                padding: "7px 11px", borderRadius: T.radiusSm || 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub,
              }}
            >
              {saveStatus === "saving" ? "…" : saveStatus === "saved" ? "✓ Guardado" : "💾 Guardar"}
            </button>
          </div>
        </div>

        {/* ── 2. TOPO EXECUTIVO: 4 KPIs LIMPOS (ENTRADAS · DESPESAS · POUPANÇA · DESVIO) ── */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
          <KpiCard
            label="Entradas (Salário Real)"
            value={ff2(audit.sal)}
            sub={`Plano: ${ff2(getP("sal"))} (${audit.sal - getP("sal") >= 0 ? "+" : ""}${ff2(audit.sal - getP("sal"))})`}
            color={T.green}
          />
          <KpiCard
            label="Despesas Operacionais"
            value={ff2(audit.despFinal)}
            sub={`Orçamento: ${ff2(getP("desp"))} (${audit.despFinal - getP("desp") > 0 ? "+" : ""}${ff2(audit.despFinal - getP("desp"))})`}
            color={audit.despFinal <= getP("desp") ? T.cyan : T.rose}
          />
          <KpiCard
            label="Poupança Real vs. Plano"
            value={ff2(audit.inv)}
            sub={`Alvo: ${ff2(planInvTotal)} · Taxa: ${audit.sr.toFixed(1)}%`}
            color={audit.inv >= planInvTotal ? T.green : T.amber}
          />
          <KpiCard
            label="Desvio & Fecho de Caixa"
            value={audit.isBalanced ? "✓ Equilibrado" : `Δ ${ff2(audit.desvio)}`}
            sub={`Liquidez livre: ${ff2(audit.livre)} · ${isConfirmed ? "Mês bloqueado" : "Em aberto"}`}
            color={audit.isBalanced ? T.green : T.rose}
          />
        </div>

        {compareMode && (
          <div style={{ fontSize: 11, color: T.violet, background: `${withAlpha(T.violet, 6)}`, border: `1px solid ${withAlpha(T.violet, 19)}`, borderRadius: 10, padding: "9px 14px" }}>
            Seleciona 2 meses na linha temporal abaixo para comparar lado a lado ({compareSelection.length}/2 selecionados).
          </div>
        )}

        {batchMode && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, color: T.amber, background: `${withAlpha(T.amber, 6)}`, border: `1px solid ${withAlpha(T.amber, 19)}`, borderRadius: 10, padding: "9px 14px" }}>
            <span>Seleciona vários meses na barra abaixo ({batchSelection.length} selecionados).</span>
            {batchSelection.length > 0 && (
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={handleBatchConfirm} style={{ padding: "5px 12px", fontSize: 10, fontWeight: 700, background: `${withAlpha(T.green, 8)}`, border: `1px solid ${withAlpha(T.green, 25)}`, color: T.green, borderRadius: 6, cursor: "pointer" }}>Confirmar</button>
                <button type="button" onClick={() => setConfirmBatchClear(true)} style={{ padding: "5px 12px", fontSize: 10, fontWeight: 700, background: `${withAlpha(T.rose, 8)}`, border: `1px solid ${withAlpha(T.rose, 25)}`, color: T.rose, borderRadius: 6, cursor: "pointer" }}>Limpar</button>
              </div>
            )}
          </div>
        )}

        {/* ── 3. FITA COMPACTA DE MESES ─────────────────────────────────── */}
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>
          {(() => {
            const maxHist = realKeys.length > 0 ? realKeys[realKeys.length - 1] : 1;
            const maxPlanM = plan?.monthly?.length || 417;
            const upperBound = Math.min(maxPlanM, Math.max(maxHist + 3, viewM + 2, 8));
            return Array.from({ length: upperBound }, (_, i) => i + 1).map(m => {
              const r = realData?.[m];
              const hasData = !!(r && Object.values(r).some(x => x != null && x !== false));
              const isLocked = !!r?.confirmado;
              const isActive = m === viewM;
              const isSelected = compareSelection.includes(m);
              const isBatchSelected = batchSelection.includes(m);
              const totalInv = r ? (Number(r.sp || 0) + Number(r.fm || 0) + Number(r.car || 0) + Number(r.cas || 0) + Number(r.crypto || 0)) : 0;

              const handleClick = () => {
                if (batchMode) {
                  setBatchSelection(sel => sel.includes(m) ? sel.filter(x => x !== m) : [...sel, m]);
                  return;
                }
                if (!compareMode) { setViewM(m); return; }
                setCompareSelection(sel => {
                  if (sel.includes(m)) return sel.filter(x => x !== m);
                  if (sel.length >= 2) return [sel[1], m];
                  return [...sel, m];
                });
              };

              return (
                <button
                  key={m}
                  ref={isActive ? activeMonthRef : undefined}
                  type="button"
                  onClick={handleClick}
                  style={{
                    flex: "0 0 auto", minWidth: 88, padding: "7px 11px", borderRadius: 10,
                    background: isBatchSelected ? `${withAlpha(T.amber, 8)}` : isSelected ? `${withAlpha(T.violet, 8)}` : isActive ? `${withAlpha(T.cyan, 8)}` : T.bgCard,
                    border: `1px solid ${isBatchSelected ? T.amber : isSelected ? T.violet : isActive ? T.cyan : hasData ? T.border : T.borderSubtle}`,
                    cursor: "pointer", textAlign: "left",
                    transition: "border-color 0.14s ease, background 0.14s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
                    <span style={{ fontSize: 10, color: isActive ? T.cyan : T.textMuted, fontWeight: 700, textTransform: "uppercase" }}>{mLabel(m)}</span>
                    {hasData && (
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: isLocked ? T.green : T.amber }} title={isLocked ? "Auditado" : "Rascunho"} />
                    )}
                  </div>
                  {hasData ? (
                    <div className="v-num" style={{ fontSize: 11, fontWeight: 800, color: T.text, marginTop: 3 }}>
                      <span className="money-blur">{ff2(totalInv)}</span>
                    </div>
                  ) : (
                    <div style={{ fontSize: 10, color: T.textFaint, marginTop: 3 }}>vazio</div>
                  )}
                </button>
              );
            });
          })()}
        </div>

        {/* ── ABA 1: FECHO DO MÊS (FLUXO GUIADO + RECONCILIAÇÃO LIMPA) ──── */}
        {trackerTab === "fecho" && (
          <div key="tracker-fecho" className="veltro-tab-panel" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Barra de Progresso do Fecho Guiado (3 passos simples) */}
            <Card style={{ padding: "12px 16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 12px", borderRadius: 10, background: T.bgInput, border: `1px solid ${pendingSync ? `${withAlpha(T.amber, 33)}` : `${withAlpha(T.green, 27)}`}` }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: pendingSync ? T.amber : T.green }}>
                      {pendingSync ? "1. Movimentos por sincronizar" : "1. SQLite sincronizado"}
                    </div>
                    <div style={{ fontSize: 10, color: T.textSub }}>
                      {pendingSync ? `${pendingSync.txCount} novo(s) no CashBoard` : "Sem movimentos pendentes"}
                    </div>
                  </div>
                  {pendingSync && !isConfirmed && (
                    <button type="button" onClick={() => handleSyncFromCashboard(false)} style={{ padding: "5px 9px", borderRadius: 7, background: T.cyan, color: T.onAccent || "var(--v-on-accent)", border: "none", fontSize: 10, fontWeight: 800, cursor: "pointer", flexShrink: 0 }}>
                      Puxar
                    </button>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 12px", borderRadius: 10, background: T.bgInput, border: `1px solid ${audit.isBalanced ? `${withAlpha(T.green, 27)}` : `${withAlpha(T.rose, 33)}`}` }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: audit.isBalanced ? T.green : T.rose }}>
                      {audit.isBalanced ? "2. Caixa reconciliada" : "2. Rever desvio de caixa"}
                    </div>
                    <div className="v-num" style={{ fontSize: 10, color: T.textSub }}>
                      {audit.isBalanced ? "Entradas = Saídas + Aportes + Livre" : <span className="money-blur">Diferença atual: {ff2(audit.desvio)}</span>}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 12px", borderRadius: 10, background: T.bgInput, border: `1px solid ${isConfirmed ? `${withAlpha(T.green, 33)}` : T.border}` }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: isConfirmed ? T.green : T.text }}>
                      {isConfirmed ? "3. Mês fechado (LOCKED)" : "3. Fechar auditoria"}
                    </div>
                    <div style={{ fontSize: 10, color: T.textSub }}>
                      {isConfirmed ? "Protegido contra edições acidentais" : "Bloqueia os valores após revisão"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleConfirm}
                    style={{
                      padding: "5px 10px", borderRadius: 7, cursor: "pointer", fontSize: 10, fontWeight: 800, flexShrink: 0,
                      background: isConfirmed ? "transparent" : `${withAlpha(T.green, 13)}`,
                      border: `1px solid ${withAlpha(T.green, 38)}`, color: T.green,
                    }}
                  >
                    {isConfirmed ? "Reabrir" : "Fechar"}
                  </button>
                </div>
              </div>
            </Card>

            {/* Grelha Lado a Lado: Entradas & Despesas vs. Alocação de Capital */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
              <Card style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Entradas & Despesas
                    </div>
                    <div style={{ fontSize: 11, color: T.textMuted }}>Sincronizado do CashBoard ou editado manualmente</div>
                  </div>
                  {mesVazio && rvAnterior && !isConfirmed && (
                    <button
                      type="button"
                      onClick={handleDuplicarMesAnterior}
                      style={{ background: "transparent", border: `1px solid ${withAlpha(T.violet, 31)}`, color: T.violet, padding: "5px 10px", borderRadius: 6, cursor: "pointer", fontSize: 10, fontWeight: 700 }}
                    >⧉ Copiar {mLabel(viewM - 1)}</button>
                  )}
                </div>

                <CompactLedgerRow
                  icon="💰"
                  label="Salário Líquido / Rendimento do Mês"
                  value={rv.sal_real}
                  planValue={getP("sal")}
                  onChange={v => handleUpdate("sal_real", v)}
                  disabled={isConfirmed}
                  isReadOnly={false}
                  color={T.green}
                  isOutflow={false}
                />

                <div style={{ fontSize: 10, fontWeight: 800, color: T.rose, textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 2 }}>
                  Despesas por Rubrica (Orçamento: <span className="money-blur">{ff2(getP("desp"))}</span>)
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                  {DESP_CATS.map(cat => (
                    <CompactLedgerRow
                      key={cat.k}
                      icon={cat.icon}
                      label={cat.l}
                      value={rv[cat.k]}
                      onChange={v => handleUpdate(cat.k, v)}
                      disabled={isConfirmed}
                      isReadOnly={false}
                      color={T.rose}
                      isOutflow={true}
                      compact={true}
                    />
                  ))}
                </div>

                <CompactLedgerRow
                  icon="∑"
                  label="Total Despesas Operacionais"
                  value={despFinal}
                  planValue={getP("desp")}
                  disabled={isConfirmed}
                  color={T.rose}
                  isReadOnly={totalSubCats > 0}
                  isOutflow={true}
                  onChange={v => totalSubCats === 0 && handleUpdate("desp_real", v)}
                />
              </Card>

              <Card style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12, justifyContent: "space-between" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        Alocação de Capital & Liquidez
                      </div>
                      <div style={{ fontSize: 11, color: T.textMuted }}>Aportes do mês face à regra ativa em O Meu Plano</div>
                    </div>
                    <span className="v-num" style={{ fontSize: 12, fontWeight: 800, color: T.cyan }}>
                      Total: <span className="money-blur">{ff2(audit.inv)}</span>
                    </span>
                  </div>

                  {INV_CATS.map(cat => (
                    <CompactLedgerRow
                      key={cat.k}
                      icon={cat.icon}
                      label={cat.l}
                      value={rv[cat.k]}
                      planValue={getP(cat.p, true)}
                      onChange={v => handleUpdate(cat.k, v)}
                      disabled={isConfirmed}
                      isReadOnly={false}
                      color={cat.c}
                      isOutflow={false}
                    />
                  ))}

                  <CompactLedgerRow
                    icon="🏦"
                    label="Liquidez Retida (Livre na Conta)"
                    value={rv.livre}
                    planValue={getP("livre")}
                    onChange={v => handleUpdate("livre", v)}
                    disabled={isConfirmed}
                    isReadOnly={false}
                    color={T.amber}
                    isOutflow={false}
                  />
                </div>

                <div>
                  <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>
                    Notas do Fecho Mensal
                  </div>
                  <input
                    type="text"
                    disabled={isConfirmed}
                    value={rv.notas || ""}
                    onChange={e => handleUpdate("notas", e.target.value)}
                    placeholder="Ex.: Subsídio de férias, revisão do carro, bónus extraordinário..."
                    style={{
                      width: "100%", background: T.bgInput, border: `1px solid ${T.border}`,
                      borderRadius: 8, padding: "9px 12px", color: T.text, fontSize: 11, outline: "none",
                    }}
                  />
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ── ABA 2: FLUXO & EFICIÊNCIA (ANALÍTICA EXECUTIVA DO MÊS) ────── */}
        {/* ── ABA 2: FLUXO & EFICIÊNCIA (ANALÍTICA EXECUTIVA DO MÊS) ────── */}
        {trackerTab === "analise" && (
          <TrackerAnaliseTab
            T={T}
            viewM={viewM}
            realKeys={realKeys}
            realData={realData}
            audit={audit}
            getP={getP}
            waterfallSteps={waterfallSteps}
            thisMonthDespesas={thisMonthDespesas}
            savingsEff={savingsEff}
          />
        )}

        {compareSelection.length === 2 && (
          <ModalCompararMeses
            mesesA={Math.min(...compareSelection)}
            mesesB={Math.max(...compareSelection)}
            realData={realData}
            T={T}
            onClose={() => setCompareSelection([])}
          />
        )}
      {showChecklist && (
        <TrackerChecklistModal
          T={T}
          viewM={viewM}
          dialogProps={checklistDialogProps}
          pendingSync={pendingSync}
          isConfirmed={isConfirmed}
          rv={rv}
          onClose={() => setShowChecklist(false)}
          onSync={() => handleSyncFromCashboard(false)}
          onOpenPortfolio={() => { setShowChecklist(false); navigate("/portfolio"); }}
          onToggleConfirm={async () => { await toggleConfirm(); setShowChecklist(false); }}
        />
      )}
      <ConfirmModal
        open={confirmBatchClear}
        title="Limpar meses selecionados"
        message={`Tens a certeza de que queres apagar os dados reais de ${batchSelection.length} ${batchSelection.length === 1 ? "mês selecionado" : "meses selecionados"}?`}
        detail="Esta ação remove os valores reais guardados na auditoria destes meses (os movimentos no CashBoard SQLite permanecem intactos)."
        confirmLabel="Sim, limpar meses"
        tone="danger"
        onCancel={() => setConfirmBatchClear(false)}
        onConfirm={async () => {
          setConfirmBatchClear(false);
          await handleBatchClear();
        }}
      />
    </PageShell>
  );
}
