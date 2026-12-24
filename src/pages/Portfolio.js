import React, { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { ResponsiveContainer, AreaChart, XAxis, YAxis, Tooltip, Area, Brush, CartesianGrid, ReferenceLine } from "recharts";
import {
  getChartGridProps,
  getXAxisProps,
  getYAxisProps,
  getActiveDot,
  getCursorProps,
  renderAreaGradients,
} from "../components/charts/chartTheme";
import { ModalForm, ModalConfirmar, ModalTransacoes } from "./GestaoPortfolio";
import { ff, ff2, fmt, calcPosicaoFromTransacoes, calcMaisValiasRealizadas } from "../engine";
import { PageHeader, PageShell, Badge, TableHeader, TableRow, Slicer, exportChartAsPng } from "../components/ui";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useToast } from "../context/ToastContext";
import VeltroChartTooltip from "../components/VeltroChartTooltip";
import { getPL, getAlerta, getCatColors, fmtPctSafe } from "./portfolioHelpers";
import { DetalheAtivo, DCAModal } from "./PortfolioModais";
import VeltroTabs from "../components/VeltroTabs";
import { ScoreConcentracao, Alocacao, Rebalanceamento, FIREContributionTable, CoreSatellite, MercadoView } from "./PortfolioPaineis";
import { RiskPanel, PLDistribution, EfficientFrontierChart, BenchmarkChart, Heatmap } from "./PortfolioCharts";
import DarkDropdown from "../components/DarkDropdown";
import useModalA11y from "../hooks/useModalA11y";

function DraggableRow({ id, dragEnabled, dragHandleColor, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !dragEnabled });
  const style = {
    transform: CSS.Transform.toString(transform), transition,
    opacity: isDragging ? 0.4 : 1, display: "flex", alignItems: "stretch", gap: 6,
  };
  return (
    <div ref={setNodeRef} style={style}>
      {dragEnabled && (
        <div {...attributes} {...listeners} style={{ display: "flex", alignItems: "center", cursor: "grab", color: dragHandleColor, padding: "0 6px", userSelect: "none", fontSize: 14 }}>⠿</div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  );
}

export default function Portfolio() {
  const context = useApp();
  const {
    portfolio_posicoes = [], portfolio_historico = [], T, quotes_last_update,
    onPortfolioUpdate, sp_ret, plan, preferencias, savePreferencias,
    sqliteAccounts = [],
  } = context;
  const CAT_COLORS = getCatColors(T);

  const location = useLocation();
  const navigate = useNavigate();
  const [vista, setVista] = useState(location.state?.vista || "posicoes"); // "posicoes" | "alocacao" | "mercado" | "transacoes"
  const [filtroTxTipo, setFiltroTxTipo] = useState("todos");
  const [filtroTxAtivo, setFiltroTxAtivo] = useState("todos");
  const [pesquisaTx, setPesquisaTx] = useState("");
  const [alocarPick, setAlocarPick] = useState(null);
  const { dialogProps: alocarDialogProps } = useModalA11y(!!alocarPick, () => setAlocarPick(null)); // { tipo: "crypto"|"trad", valor }
  const [alocarValor, setAlocarValor] = useState(null);
  const [anoFiscal, setAnoFiscal] = useState(new Date().getFullYear());
  const [sort, setSort] = useState("valor");
  const evolucaoChartRef = useRef(null);
  const [filter, setFilter] = useState("Todos");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState(null);
  const [refreshFailed, setRefreshFailed] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [ativoSel, setAtivoSel] = useState(null);
  const [modalNovo, setModalNovo] = useState(false);
  const [modalEditar, setModalEditar] = useState(null);
  const [modalRemover, setModalRemover] = useState(null);
  const { showToast } = useToast();
  const [dcaAtivo, setDcaAtivo] = useState(null);
  const [modalTransacoes, setModalTransacoes] = useState(null);
  const [prefilNovo, setPrefilNovo] = useState(null);

  const posicoes = useMemo(() => portfolio_posicoes.map(p => ({ ...p, ...getPL(p) })), [portfolio_posicoes]);

  const categorias = useMemo(() => {
    const cats = [...new Set(posicoes.map(p => p.categoria))];
    return ["Todos", ...cats];
  }, [posicoes]);

  const assetOrder = preferencias?.assetOrder || [];

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const baseList = filter === "Todos" ? posicoes : posicoes.filter(p => p.categoria === filter);
    const list = q ? baseList.filter(p => (p.nome || "").toLowerCase().includes(q) || (p.ticker || "").toLowerCase().includes(q)) : baseList;
    if (sort === "manual") {
      return [...list].sort((a, b) => {
        const ia = assetOrder.indexOf(a.id), ib = assetOrder.indexOf(b.id);
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    }
    return [...list].sort((a, b) => {
      if (sort === "valor")  return b.current - a.current;
      if (sort === "pl")     return b.pl - a.pl;
      if (sort === "pct")    return b.pct - a.pct;
      if (sort === "change") return b.change24 - a.change24;
      return 0;
    });
  }, [posicoes, sort, filter, assetOrder, searchQuery]);

  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = filtered.map(p => p.id);
    const oldIndex = ids.indexOf(active.id);
    const newIndex = ids.indexOf(over.id);
    const novaOrdem = arrayMove(ids, oldIndex, newIndex);
    savePreferencias({ assetOrder: novaOrdem });
  };

  const totais = useMemo(() => {
    const invested = posicoes.reduce((s, p) => s + p.invested, 0);
    const current  = posicoes.reduce((s, p) => s + p.current, 0);
    const pl = current - invested;
    return { invested, current, pl, pct: invested > 0 ? (pl / invested) * 100 : 0 };
  }, [posicoes]);

  const porCategoria = useMemo(() => {
    const map = {};
    posicoes.forEach(p => { if (!map[p.categoria]) map[p.categoria] = 0; map[p.categoria] += p.current; });
    return Object.entries(map).map(([name, value]) => ({ name, value, color: CAT_COLORS[name] || T.textSub }));
  }, [posicoes, CAT_COLORS, T.textSub]);

  const historicoData = useMemo(() => portfolio_historico.map(h => ({ label: h.data.slice(5), Valor: h.valor })), [portfolio_historico]);

  const handleRefresh = useCallback(async (force = false) => {
    if (!window.electronAPI?.refreshPrices) return;
    if (!force && quotes_last_update) {
      const ageMs = Date.now() - new Date(quotes_last_update).getTime();
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 2 * 60 * 1000) return;
    }
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const res = await window.electronAPI.refreshPrices();
      const secs = typeof res?.durationMs === "number" ? ` · ${(res.durationMs / 1000).toFixed(1)}s` : "";
      setRefreshFailed(Array.isArray(res?.failedTickers) ? res.failedTickers : []);
      setRefreshMsg(
        res.updated === 0 && res.total > 0
          ? `⚠️ 0/${res.total} ativos atualizados${secs} — verifica a ligação ou tenta novamente`
          : `✓ ${res.updated}/${res.total} ativos atualizados${secs}`
      );
      const dados = await window.electronAPI.loadData();
      if (dados?.portfolio_posicoes && onPortfolioUpdate) {
        onPortfolioUpdate(dados.portfolio_posicoes);
      }
    } catch (e) {
      setRefreshMsg("Erro ao atualizar preços");
    } finally {
      setRefreshing(false);
      setTimeout(() => setRefreshMsg(null), 4000);
    }
  }, [onPortfolioUpdate, quotes_last_update]);

  useEffect(() => {
    handleRefresh(false);
    const id = setInterval(() => handleRefresh(true), 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [handleRefresh]);

  const guardarPosicoes = async (novas) => {
    try {
      const dados = await window.electronAPI.loadData();
      const res = await window.electronAPI.saveData({ ...dados, portfolio_posicoes: novas });
      if (res && res.ok === false) {
        showToast(res.error || "Erro ao guardar posições", "error");
        return false;
      }
      if (onPortfolioUpdate) onPortfolioUpdate(novas);
      return true;
    } catch (e) {
      showToast("Erro ao guardar", "error");
      return false;
    }
  };

  const defaultAlvos = useMemo(() => {
    const cats = [...new Set(posicoes.map(p => p.categoria))];
    if (!cats.length) return {};
    const pct = +(100 / cats.length).toFixed(1);
    return Object.fromEntries(cats.map(c => [c, pct]));
  }, [posicoes]);

  const [alvosOverride, setAlvosOverride] = useState(null);
  const alocacaoAlvo = alvosOverride || (context.alocacaoAlvo && Object.keys(context.alocacaoAlvo).length > 0 ? context.alocacaoAlvo : defaultAlvos);

  const handleSaveAlvos = async (novosAlvos) => {
    try {
      const dados = await window.electronAPI.loadData();
      const updated = { ...dados, alocacaoAlvo: novosAlvos };
      await window.electronAPI.saveData(updated);
      setAlvosOverride(novosAlvos);
      context.reloadAppData?.(updated);
      showToast("✓ Alvos de alocação atualizados", "success");
    } catch (e) { showToast("Erro ao guardar alvos", "error"); }
  };

  const handleSaveAtivo = async (ativo) => {
    const existe = portfolio_posicoes.find(p => p.id === ativo.id);
    const novas = existe
      ? portfolio_posicoes.map(p => p.id === ativo.id ? ativo : p)
      : [...portfolio_posicoes, ativo];
    const ok = await guardarPosicoes(novas);
    if (!ok) return;
    showToast(existe ? `✓ ${ativo.nome} atualizado` : `✓ ${ativo.nome} adicionado`, "success");
    setModalNovo(false); setModalEditar(null); setAtivoSel(null); setPrefilNovo(null);
  };

  const handleAdicionarDoMercado = (dadosAtivo) => {
    setPrefilNovo(dadosAtivo);
    setModalNovo(true);
  };

  const handleTrocaDireta = async (origemId, txOrigem, txDestinoInfo) => {
    const origem = portfolio_posicoes.find(p => p.id === origemId);
    if (!origem) { showToast("Erro: ativo de origem não encontrado", "error"); return; }

    const txOrigemCompleta = { id: `${origem.id}_${Date.now()}`, tipo: "venda", quantidade: txOrigem.quantidade, preco: txOrigem.preco, data: txOrigem.data, nota: `Troca por ${txDestinoInfo.nome}` };
    const txsOrigem = [...(origem.transacoes || []), txOrigemCompleta];
    const calcOrigem = calcPosicaoFromTransacoes(txsOrigem);

    let novas = portfolio_posicoes.map(p => p.id === origemId ? { ...p, transacoes: txsOrigem, quantidade: calcOrigem.quantidade, precoMedio: calcOrigem.precoMedio } : p);

    const existente = novas.find(p => p.ticker === txDestinoInfo.ticker);
    const custoTotalTransportado = Number(txOrigem.quantidade) * (Number(origem.precoMedio) || 0);
    const custoTransportado = Number(txDestinoInfo.quantidade) > 0 ? custoTotalTransportado / Number(txDestinoInfo.quantidade) : 0;
    const txDestinoCompleta = { id: `${txDestinoInfo.ticker}_${Date.now()}_dest`, tipo: "compra", quantidade: txDestinoInfo.quantidade, preco: custoTransportado, data: txDestinoInfo.data, nota: `Troca de ${origem.nome} (custo transportado)` };

    if (existente) {
      const txsDestino = [...(existente.transacoes || []), txDestinoCompleta];
      const calcDestino = calcPosicaoFromTransacoes(txsDestino);
      novas = novas.map(p => p.id === existente.id ? { ...p, transacoes: txsDestino, quantidade: calcDestino.quantidade, precoMedio: calcDestino.precoMedio } : p);
    } else {
      novas = [...novas, {
        id: `${txDestinoInfo.ticker}_${Date.now()}`,
        nome: txDestinoInfo.nome, ticker: txDestinoInfo.ticker, categoria: txDestinoInfo.categoria, moeda: "EUR",
        quantidade: txDestinoInfo.quantidade, precoMedio: custoTransportado, precoActual: txDestinoInfo.preco,
        precoAnterior: txDestinoInfo.preco, change24: 0,
        transacoes: [txDestinoCompleta],
      }];
    }

    await guardarPosicoes(novas);
    showToast(`✓ Trocado ${origem.nome} por ${txDestinoInfo.nome}`, "success");
  };

  const handleSaveTransacoes = async (ativoId, novasTransacoes, swaps = []) => {
    const { quantidade, precoMedio } = calcPosicaoFromTransacoes(novasTransacoes);
    let novas = portfolio_posicoes.map(p =>
      p.id === ativoId ? { ...p, transacoes: novasTransacoes, quantidade, precoMedio } : p
    );
    swaps.forEach(({ destinoId, transacao }) => {
      novas = novas.map(p => {
        if (String(p.id) !== String(destinoId)) return p;
        const txs = [...(p.transacoes || []), transacao];
        const calc = calcPosicaoFromTransacoes(txs);
        return { ...p, transacoes: txs, quantidade: calc.quantidade, precoMedio: calc.precoMedio };
      });
    });
    await guardarPosicoes(novas);
    showToast(swaps.length ? "✓ Troca registada" : "✓ Transações atualizadas", "success");
    setModalTransacoes(null);
  };

  const handleRemover = async () => {
    const novas = portfolio_posicoes.filter(p => p.id !== modalRemover.id);
    await guardarPosicoes(novas);
    showToast(`${modalRemover.nome} removido`, "info");
    setModalRemover(null); setAtivoSel(null);
  };

  const plColor = totais.pl >= 0 ? T.green : T.rose;
  const plSign  = totais.pl >= 0 ? "+" : "";

  const lastUpdate = quotes_last_update
    ? new Date(quotes_last_update).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "—";

  const SortBtn = ({ k, label }) => (
    <button onClick={() => setSort(k)} style={{ padding: "5px 12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: sort === k ? T.text : "transparent", color: sort === k ? T.bg : T.textMuted, border: `1px solid ${sort === k ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>{label}</button>
  );



  const FilterBtn = ({ k }) => (
    <button onClick={() => setFilter(k)} style={{ padding: "5px 12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: filter === k ? (CAT_COLORS[k] || T.text) : "transparent", color: filter === k ? T.bg : T.textMuted, border: `1px solid ${filter === k ? (CAT_COLORS[k] || T.text) : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>{k}</button>
  );

  return (
    <PageShell gap={22}>
        <PageHeader eyebrow={`Carteira de Mercado & Alocação · ${posicoes.length} Ativos`} title="PORTFÓLIO" />

        {/* ── 2. SUB-ABAS UNIFORMIZADAS (VeltroTabs) ── */}
        <VeltroTabs
          active={vista}
          onChange={setVista}
          tabs={[
            { id: "posicoes",   label: "Posições",          badge: posicoes.length || undefined },
            { id: "alocacao",   label: "Alocação & Risco" },
            { id: "mercado",    label: "Radar & Simulador" },
            { id: "transacoes", label: "Transações",        badge: posicoes.reduce((s, p) => s + (p.transacoes?.length || 0), 0) || undefined },
            { id: "irs",        label: "Fiscalidade & IRS" },
          ]}
        />

        {/* ── 1. HERO PATRIMONIAL UNIFICADO + BARRA DE ALOCAÇÃO INTERATIVA ── */}
        <div style={{
          background: T.cardSurface?.background || T.bgCard,
          border: `1px solid ${T.cardSurface?.borderColor || T.border}`,
          borderRadius: T.radiusCard || T.radius,
          boxShadow: T.cardSurface?.boxShadow || T.shadow,
          backdropFilter: T.cardSurface?.backdropFilter !== "none" ? T.cardSurface?.backdropFilter : undefined,
          WebkitBackdropFilter: T.cardSurface?.backdropFilter !== "none" ? T.cardSurface?.backdropFilter : undefined,
          padding: "24px 28px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 320px", minWidth: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.14em", marginBottom: 6 }}>
                Carteira de Mercado & Alocação · {posicoes.length} Ativos
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 14, flexWrap: "wrap" }}>
                <div
                  className="v-num"
                  onClick={() => { navigator.clipboard.writeText(ff2(totais.current)); showToast(`✓ Copiado: ${ff2(totais.current)}`, "success"); }}
                  style={{ fontSize: 38, fontWeight: 800, color: T.text, cursor: "pointer", lineHeight: 1, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.03em" }}
                >
                  <span className="money-blur">{ff2(totais.current)}</span>
                </div>
                <span style={{
                  fontSize: 12, fontWeight: 800, padding: "5px 11px", borderRadius: 999,
                  background: `${plColor}18`, color: plColor, border: `1px solid ${plColor}45`,
                }}>
                  {plSign}<span className="money-blur">{ff2(totais.pl)}</span> ({plSign}{totais.pct.toFixed(2)}%)
                </span>
              </div>
              <div style={{ display: "flex", gap: 18, marginTop: 10, fontSize: 11, color: T.textSub, flexWrap: "wrap" }}>
                <span>Investido: <strong style={{ color: T.text }} className="money-blur">{ff2(totais.invested)}</strong></span>
                <span>Cotação: <strong style={{ color: T.text }}>{lastUpdate}</strong></span>
                {refreshMsg && <span title={refreshFailed.length ? `Sem cotação: ${refreshFailed.join(", ")}` : undefined} style={{ color: refreshMsg.startsWith("✓") ? (refreshFailed.length ? T.amber : T.green) : T.rose, fontFamily: "monospace", cursor: refreshFailed.length ? "help" : "default" }}>{refreshMsg}{refreshFailed.length ? ` (falhou: ${refreshFailed.join(", ")})` : ""}</span>}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10, flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => navigate("/movimentos")}
                  title="Registar aportes em Operações para manter a Auditoria Mensal alinhada"
                  style={{ padding: "9px 13px", fontSize: 11, fontWeight: 700, background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: T.radiusSm || 10, cursor: "pointer" }}
                >Movimentos →</button>
                <button
                  onClick={() => setModalNovo(true)}
                  style={{ padding: "9px 15px", fontSize: 11, fontWeight: 700, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: T.radiusSm || 10, cursor: "pointer" }}
                >+ Novo Ativo</button>
                <button
                  onClick={() => handleRefresh(true)}
                  disabled={refreshing}
                  style={{
                    padding: "9px 16px", fontSize: 11, fontWeight: 800,
                    background: refreshing ? "transparent" : T.cyan,
                    color: refreshing ? T.textMuted : (T.accentContrast || "#04131c"),
                    border: `1px solid ${refreshing ? T.border : T.cyan}`,
                    borderRadius: T.radiusSm || 10, cursor: refreshing ? "default" : "pointer",
                    display: "flex", alignItems: "center", gap: 6,
                  }}
                >
                  <span style={{ display: "inline-block", animation: refreshing ? "spin 1s linear infinite" : "none" }}>↻</span>
                  {refreshing ? "A atualizar..." : "Atualizar Preços"}
                </button>
              </div>
              {posicoes.length > 0 && (() => {
                const validas = posicoes.filter(p => p.invested >= 10);
                const sorted = [...(validas.length ? validas : posicoes)].sort((a, b) => b.pct - a.pct);
                const best = sorted[0], worst = sorted[sorted.length - 1];
                return (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {best && (
                      <button type="button" onClick={() => setAtivoSel(best)} style={{ fontSize: 10, padding: "4px 9px", borderRadius: 8, background: `${T.green}12`, border: `1px solid ${T.green}35`, color: T.green, cursor: "pointer", fontWeight: 700 }}>
                        ▲ Melhor: {best.ticker} ({best.pct >= 0 ? "+" : ""}{best.pct.toFixed(1)}%)
                      </button>
                    )}
                    {worst && worst.id !== best?.id && (
                      <button type="button" onClick={() => setAtivoSel(worst)} style={{ fontSize: 10, padding: "4px 9px", borderRadius: 8, background: `${T.rose}12`, border: `1px solid ${T.rose}35`, color: T.rose, cursor: "pointer", fontWeight: 700 }}>
                        ▼ Pior: {worst.ticker} ({worst.pct >= 0 ? "+" : ""}{worst.pct.toFixed(1)}%)
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Barra de Alocação Interativa por Categoria */}
          {totais.current > 0 && porCategoria.length > 0 && (
            <div>
              <div style={{ display: "flex", height: 7, borderRadius: 999, overflow: "hidden", gap: 2, background: T.bgInput }}>
                {porCategoria.map(({ name: cat, value: val, color }) => {
                  const pct = (val / totais.current) * 100;
                  if (pct < 0.5) return null;
                  return (
                    <div
                      key={cat}
                      onClick={() => { setFilter(filter === cat ? "Todos" : cat); setVista("posicoes"); }}
                      title={`${cat}: ${pct.toFixed(1)}% (${ff2(val)})`}
                      style={{ width: `${pct}%`, background: color || CAT_COLORS[cat] || T.cyan, cursor: "pointer", opacity: filter === "Todos" || filter === cat ? 1 : 0.35, transition: "opacity 0.15s ease" }}
                    />
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 14, marginTop: 8, flexWrap: "wrap" }}>
                {porCategoria.map(({ name: cat, value: val, color }) => {
                  const pct = (val / totais.current) * 100;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => { setFilter(filter === cat ? "Todos" : cat); setVista("posicoes"); }}
                      style={{ display: "flex", alignItems: "center", gap: 5, background: "transparent", border: "none", padding: 0, cursor: "pointer", fontSize: 10, color: filter === cat ? T.text : T.textSub, fontWeight: filter === cat ? 800 : 500 }}
                    >
                      <span style={{ width: 7, height: 7, borderRadius: "50%", background: color || CAT_COLORS[cat] || T.cyan }} />
                      {cat} <strong>{pct.toFixed(1)}%</strong>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>


        {/* ══════════════════════════════════════════════════════════════════
            ABA 1: AS MINHAS POSIÇÕES (TABELA NO TOPO + EVOLUÇÃO + ALOCAÇÃO)
           ══════════════════════════════════════════════════════════════════ */}
        {vista === "posicoes" && (
          <>

            {/* TABELA DE POSIÇÕES EM PRIMEIRO PLANO */}
            <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 18, padding: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div style={{ fontSize: 11, color: T.text, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    Posições em Carteira <span style={{ color: T.accent, marginLeft: 6 }}>({filtered.length})</span>
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrar ativo ou ticker..."
                    style={{
                      background: T.bgInput,
                      border: `1px solid ${T.border}`,
                      borderRadius: T.radiusSm || 9,
                      padding: "6px 11px",
                      fontSize: 11,
                      color: T.text,
                      outline: "none",
                      width: 190,
                    }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <Slicer
                    size="sm"
                    value={filter}
                    onChange={setFilter}
                    options={categorias.map(k => ({ value: k, label: k, color: CAT_COLORS[k] }))}
                  />
                  <Slicer
                    size="sm"
                    value={sort}
                    onChange={setSort}
                    options={[
                      { value: "manual", label: "Manual" },
                      { value: "valor", label: "Valor" },
                      { value: "pl", label: "P&L €" },
                      { value: "pct", label: "P&L %" },
                      { value: "change", label: "24h" },
                    ]}
                  />
                </div>
              </div>

              <TableHeader columns={["Ativo", "Qtd", "Preço Médio", "Preço Atual", "Valor Atual", "P&L", "24h"]} gridTemplateColumns="2fr 1fr 1fr 1fr 1fr 1fr 0.8fr" />

              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {(() => {
                  const dragEnabled = sort === "manual" && filter === "Todos";
                  const rows = filtered.map((pos, i) => {
                    const c24 = pos.change24 >= 0 ? T.green : T.rose;
                    const cp  = pos.pl >= 0 ? T.green : T.rose;
                    const catColor = CAT_COLORS[pos.categoria] || T.textSub;
                    return (
                      <DraggableRow key={pos.id || i} id={pos.id} dragEnabled={dragEnabled} dragHandleColor={T.textFaint}>
                        <TableRow index={i} onClick={() => setAtivoSel(pos)} gridTemplateColumns="2fr 1fr 1fr 1fr 1fr 1fr 0.8fr">
                          <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                            <div style={{
                              width: 34, height: 34, borderRadius: T.radiusSm || 10, flexShrink: 0,
                              background: `${catColor}18`, border: `1px solid ${catColor}38`,
                              color: catColor, display: "flex", alignItems: "center", justifyContent: "center",
                              fontSize: 10, fontWeight: 800, letterSpacing: "0.02em",
                            }}>
                              {String(pos.ticker || pos.nome || "?").replace(/-(EUR|USD)$/i, "").slice(0, 4).toUpperCase()}
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ fontSize: 13, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pos.nome}</span>
                                {(() => {
                                  const alerta = getAlerta(pos);
                                  if (!alerta) return null;
                                  const cor = alerta.tipo === "cima" ? T.green : T.rose;
                                  return <Badge color={cor} filled size="sm">{alerta.tipo === "cima" ? "▲ ALVO" : "▼ ALVO"}</Badge>;
                                })()}
                              </div>
                              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                <span style={{ fontSize: 10, color: T.textMuted, fontFamily: "monospace" }}>{pos.ticker}</span>
                                <Badge color={catColor} filled size="sm">{pos.categoria}</Badge>
                                {Math.abs(Number(pos.variacao24h ?? pos.var24h ?? 0)) >= 60 && (
                                  <span title="Variação ≥ 60% em 24h — verifica se houve stock split ou mudança de ticker">
                                    <Badge color={T.amber} filled size="sm">⚠ Split?</Badge>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="num-tabular" style={{ fontSize: 12.5, fontWeight: 500, color: T.textSub, alignSelf: "center" }}>
                            {(() => {
                              const q = Number(pos.quantidade || 0);
                              if (q === 0) return "0";
                              return (Math.abs(q) < 1 ? q.toFixed(6) : q.toFixed(4)).replace(/\.?0+$/, "");
                            })()}
                          </div>
                          <div className="num-tabular" style={{ fontSize: 12.5, color: T.textMuted, alignSelf: "center" }}>
                            <span className="money-blur">
                              €{Number(pos.precoMedio || 0).toLocaleString("pt-PT", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: Number(pos.precoMedio || 0) >= 10 ? 2 : 4,
                              })}
                            </span>
                          </div>
                          <div className="num-tabular" style={{ fontSize: 12.5, fontWeight: 600, color: T.textSub, alignSelf: "center" }}><span className="money-blur">€{pos.precoActual.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span></div>
                          <div className="num-tabular" style={{ fontSize: 13.5, fontWeight: 700, color: T.text, alignSelf: "center" }}><span className="money-blur">{ff2(pos.current)}</span></div>
                          <div className="num-tabular" style={{ alignSelf: "center" }}>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: cp }}>{pos.pl >= 0 ? "+" : ""}<span className="money-blur">{ff2(pos.pl)}</span></div>
                            <div style={{ fontSize: 10, color: cp, opacity: 0.8 }}>{pos.pct >= 0 ? "+" : ""}{pos.pct.toFixed(2)}%</div>
                          </div>
                          <div className="num-tabular" style={{ display: "flex", alignItems: "center", gap: 6, alignSelf: "center" }}>
                            <span style={{
                              fontSize: 11, fontWeight: 700, color: c24,
                              background: `${c24}14`, border: `1px solid ${c24}2e`,
                              padding: "3px 7px", borderRadius: 6,
                            }}>
                              {pos.change24 >= 0 ? "▲" : "▼"} {fmtPctSafe(pos.change24)}
                            </span>
                            <span style={{ fontSize: 11, color: T.textFaint }}>›</span>
                          </div>
                        </TableRow>
                      </DraggableRow>
                    );
                  });
                  if (!dragEnabled) return rows;
                  return (
                    <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                      <SortableContext items={filtered.map(p => p.id)} strategy={verticalListSortingStrategy}>
                        {rows}
                      </SortableContext>
                    </DndContext>
                  );
                })()}
              </div>
            </div>

            {/* EVOLUÇÃO HISTÓRICA + DISTRIBUIÇÃO */}
            <div style={{ display: "grid", gridTemplateColumns: "1.8fr 1fr", gap: 20 }}>
              <div ref={evolucaoChartRef} style={{ background: T.cardSurface?.background || T.bgCard, border: `1px solid ${T.cardSurface?.borderColor || T.border}`, borderRadius: T.radiusCard || T.radius, boxShadow: T.cardSurface?.boxShadow || T.shadow, padding: 24, display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ fontSize: 11, color: T.text, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>Evolução Histórica da Carteira</div>
                    {totais.invested > 0 && (
                      <span className="v-num" style={{ fontSize: 10, color: T.textMuted }}>
                        · Custo base: <span className="money-blur">{ff2(totais.invested)}</span>
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => exportChartAsPng(evolucaoChartRef.current, "veltro-evolucao-portfolio", T.bgCard)}
                    title="Exportar como PNG"
                    style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 6, width: 26, height: 26, cursor: "pointer", fontSize: 12 }}
                  >⬇</button>
                </div>
                <ResponsiveContainer width="100%" height={230}>
                  <AreaChart data={historicoData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                    <defs>{renderAreaGradients([{ id: "gradPortV3", color: T.accent || T.cyan, topOpacity: 0.34, bottomOpacity: 0.03 }])}</defs>
                    <CartesianGrid {...getChartGridProps(T)} />
                    <XAxis dataKey="label" {...getXAxisProps(T)} />
                    <YAxis domain={["auto", "auto"]} {...getYAxisProps(T, fmt, { width: 52 })} />
                    <Tooltip
                      cursor={getCursorProps(T)}
                      content={<VeltroChartTooltip valueFormatter={(v) => ff2(v)} />}
                    />
                    {totais.invested > 0 && (
                      <ReferenceLine
                        y={totais.invested}
                        stroke={T.amber}
                        strokeDasharray="4 4"
                        strokeOpacity={0.55}
                        label={{ value: "Investido", position: "insideTopRight", fill: T.amber, fontSize: 10, fontWeight: 700 }}
                      />
                    )}
                    <Area type="monotone" dataKey="Valor" name="Valor de Mercado" stroke={T.accent || T.cyan} fill="url(#gradPortV3)" strokeWidth={2.3} dot={false} activeDot={getActiveDot(T.accent || T.cyan, T)} />
                    <Brush dataKey="label" height={20} stroke={T.accent || T.cyan} fill={T.bgCardAlt || T.bgHover} travellerWidth={8} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <Alocacao posicoes={posicoes} porCategoria={porCategoria} totais={totais} />
            </div>

            <Heatmap posicoes={posicoes} />
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            ABA 2: ALOCAÇÃO, RISCO & REBALANCEAMENTO
           ══════════════════════════════════════════════════════════════════ */}
        {vista === "alocacao" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              <Rebalanceamento posicoes={posicoes} alvos={alocacaoAlvo} onSaveAlvos={handleSaveAlvos} onFiltrarCategoria={(cat) => { setFilter(cat); setVista("posicoes"); }} />
              <ScoreConcentracao posicoes={posicoes} totais={totais} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              <CoreSatellite portfolio_posicoes={portfolio_posicoes} />
              <PLDistribution portfolio_posicoes={portfolio_posicoes} />
            </div>

            <FIREContributionTable portfolio_posicoes={portfolio_posicoes} sp_ret={sp_ret} fire_n1={plan?.fire_n1} />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              <RiskPanel portfolio_historico={portfolio_historico} portfolio_posicoes={portfolio_posicoes} totalCurrent={totais.current} />
              <EfficientFrontierChart portfolio_posicoes={portfolio_posicoes} portfolio_historico={portfolio_historico} sp_ret={sp_ret} />
            </div>

            {/* STRESS TEST DE CRISES HISTÓRICAS & FASE DO CICLO CRYPTO (DINÂMICOS) */}
            {(() => {
              const cryptoVal = posicoes.filter(p => p.categoria === "Crypto").reduce((s, p) => s + (p.current || 0), 0);
              const cryptoCost = posicoes.filter(p => p.categoria === "Crypto").reduce((s, p) => s + (p.invested || 0), 0);
              const tradVal = posicoes.filter(p => p.categoria === "ETF" || p.categoria === "Ação").reduce((s, p) => s + (p.current || 0), 0);
              const outrosVal = Math.max(0, totais.current - cryptoVal - tradVal);

              const stressScenarios = [
                {
                  cenario: "Crash Covid (2020)",
                  desc: "Ações/ETF -34% · Crypto -45%",
                  perda: tradVal * 0.34 + cryptoVal * 0.45 + outrosVal * 0.05,
                },
                {
                  cenario: "Crise Subprime (2008)",
                  desc: "Ações/ETF -50% · Crypto -35%",
                  perda: tradVal * 0.50 + cryptoVal * 0.35 + outrosVal * 0.10,
                },
                {
                  cenario: "Crypto Winter (2022)",
                  desc: "Crypto -65% · Ações/ETF -20%",
                  perda: tradVal * 0.20 + cryptoVal * 0.65 + outrosVal * 0.02,
                },
              ];

              // Ciclo de 4 anos dinâmico com base no último Halving BTC (19 Abr 2024)
              const halvingDate = new Date("2024-04-19T00:00:00Z");
              const now = new Date();
              const mesesDesdeHalving = Math.max(0, Math.round((now - halvingDate) / (1000 * 60 * 60 * 24 * 30.4375)));
              const cicloMes = mesesDesdeHalving % 48;
              const cicloPct = Math.min(100, Math.round((cicloMes / 48) * 100));

              const cryptoPLPct = cryptoCost > 0 ? ((cryptoVal - cryptoCost) / cryptoCost) * 100 : 0;
              const cryptoPesoPct = totais.current > 0 ? (cryptoVal / totais.current) * 100 : 0;

              let faseTitulo = "Fim do Bear Market / Acumulação";
              let faseBadge = "Fase de Acumulação";
              let faseCor = T.green;
              let faseDesc = "Historicamente, a fase pós-bear e de consolidação oferece a melhor relação risco/retorno para DCA disciplinado.";
              let dicas = [
                "Manter DCA contínuo nos ativos Core (BTC/ETH)",
                "Evitar rotações para altcoins de micro-capitalização até confirmação de liquidez macro",
                "Garantir contagem ≥ 365 dias para isenção total de IRS",
              ];

              if (cicloMes < 6) {
                faseTitulo = "Pós-Halving / Re-acumulação";
                faseBadge = "Pós-Halving";
                faseCor = T.cyan;
                faseDesc = "Período imediato após o Halving, marcado por absorção do choque de oferta e consolidação lateral.";
              } else if (cicloMes < 18) {
                faseTitulo = "Expansão / Bull Market";
                faseBadge = "Expansão";
                faseCor = T.amber;
                faseDesc = "Fase de aceleração de liquidez e valorização. Atenção redobrada à gestão de risco e rebalanceamento.";
                dicas = [
                  "Realizar lucros parciais apenas em lotes com ≥ 365 dias (0% IRS)",
                  "Rebalancear excesso de Crypto para ETFs/Liquidez via novos aportes",
                  "Evitar FOMO e alavancagem em topos locais",
                ];
              } else if (cicloMes < 30) {
                faseTitulo = "Distribuição / Bear Market";
                faseBadge = "Bear Market";
                faseCor = T.rose;
                faseDesc = "Fase corretiva do ciclo de 4 anos. Prioridade à preservação de capital e paciência para acumular a desconto.";
                dicas = [
                  "Privilegiar liquidez e ativos de menor volatilidade",
                  "Acumular apenas em zonas de suporte estrutural (DCA espaçado)",
                  "Aproveitar menos-valias ou aguardar ≥ 365 dias antes de rodar",
                ];
              }

              return (
                <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 20 }}>
                  <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: 24 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                        💥 Stress Test de Choques de Mercado
                      </div>
                      <Badge color={T.rose} filled>Resiliência</Badge>
                    </div>
                    <div style={{ fontSize: 11, color: T.textSub, marginBottom: 16 }}>
                      Impacto ponderado pela tua alocação atual (<strong style={{ color: T.text }}>{cryptoPesoPct.toFixed(1)}% Crypto</strong> · {ff2(totais.current)} total):
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                      {stressScenarios.map((st, i) => {
                        const restante = Math.max(0, totais.current - st.perda);
                        const quedaPct = totais.current > 0 ? (st.perda / totais.current) * 100 : 0;
                        return (
                          <div key={i} style={{ background: T.bgHover, border: `1px solid ${T.rose}25`, borderRadius: 12, padding: "12px 14px" }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: T.text }}>{st.cenario}</div>
                            <div style={{ fontSize: 10, color: T.rose, marginTop: 2 }}>{st.desc}</div>
                            <div className="v-num" style={{ fontSize: 16, fontWeight: 900, color: T.rose, margin: "8px 0 2px" }}>
                              -<span className="money-blur">{ff2(st.perda)}</span> <span style={{ fontSize: 10, fontWeight: 700 }}>(-{quedaPct.toFixed(1)}%)</span>
                            </div>
                            <div style={{ fontSize: 10, color: T.textSub }}>
                              Património pós-queda: <strong className="money-blur" style={{ color: T.text }}>{ff2(restante)}</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ANÁLISE DE FASE DO CICLO CRYPTO (HALVING & MACRO) */}
                  <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: 24, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan }}>
                          🔄 Ciclo de Mercado Crypto (4 Anos)
                        </div>
                        <Badge color={faseCor} filled>{faseBadge}</Badge>
                      </div>
                      <div style={{ fontSize: 11, color: T.textSub, lineHeight: 1.5 }}>
                        <strong style={{ color: T.text }}>Mês {cicloMes}/48 pós-Halving · {faseTitulo}</strong><br />
                        {faseDesc}
                      </div>
                      <div style={{ display: "flex", gap: 12, marginTop: 10, fontSize: 10, color: T.textSub }}>
                        <span>Progresso do ciclo: <strong style={{ color: T.text }}>{cicloPct}%</strong></span>
                        <span>P&L Crypto atual: <strong style={{ color: cryptoPLPct >= 0 ? T.green : T.rose }}>{cryptoPLPct >= 0 ? "+" : ""}{cryptoPLPct.toFixed(1)}%</strong></span>
                      </div>
                    </div>
                    <div style={{ marginTop: 12, padding: "10px 14px", background: "rgba(0,245,212,0.06)", border: `1px solid ${T.cyan}30`, borderRadius: 10 }}>
                      <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase" }}>Estratégia Recomendada pelo Ciclo</div>
                      <div style={{ fontSize: 10, color: T.text, marginTop: 4, lineHeight: 1.45 }}>
                        {dicas.map((d, idx) => (
                          <div key={idx}>• {d}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            <BenchmarkChart portfolio_historico={portfolio_historico} />
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            ABA 3: EXPLORAR MERCADO & WATCHLIST
           ══════════════════════════════════════════════════════════════════ */}
        {vista === "mercado" && (
          <MercadoView
            onAdicionar={handleAdicionarDoMercado}
            onVerPosicao={(ticker) => {
              const pos = posicoes.find(p => p.ticker === ticker);
              if (pos) { setVista("posicoes"); setAtivoSel(pos); }
            }}
            onTrocarDireta={handleTrocaDireta}
            portfolio_posicoes={portfolio_posicoes}
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            ABA 4: TODAS AS TRANSAÇÕES (ORDENADAS POR DATA)
           ══════════════════════════════════════════════════════════════════ */}
        {vista === "transacoes" && (() => {
          const todasTx = portfolio_posicoes
            .flatMap(pos => (pos.transacoes || []).map(tx => ({ ...tx, _pos: pos })))
            .sort((a, b) => (b.data || "").localeCompare(a.data || ""));

          let posInicial = 0;
          let cryptoApos = 0;
          let tradApos = 0;
          todasTx.forEach(tx => {
            if (tx.tipo !== "compra") return;
            const val = Number(tx.quantidade) * Number(tx.preco);
            const nota = tx.nota || "";
            if (nota.includes("Posição inicial")) {
              posInicial += val;
            } else if ((tx._pos.categoria || "").toLowerCase() === "crypto" && tx._pos.ticker !== "USDC-EUR") {
              cryptoApos += val;
            } else if (tx._pos.ticker !== "USDC-EUR") {
              tradApos += val;
            }
          });

          const q = pesquisaTx.trim().toLowerCase();
          const filtradas = todasTx.filter(tx => {
            if (filtroTxTipo !== "todos" && tx.tipo !== filtroTxTipo) return false;
            if (filtroTxAtivo !== "todos" && String(tx._pos.id) !== String(filtroTxAtivo)) return false;
            if (q && !tx._pos.nome.toLowerCase().includes(q) && !tx._pos.ticker.toLowerCase().includes(q) && !(tx.nota || "").toLowerCase().includes(q)) return false;
            return true;
          });

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 14, padding: "16px 20px" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textSub, marginBottom: 6 }}>Posição Inicial</div>
                  <div className="v-num" style={{ fontSize: 22, fontWeight: 800, color: T.text }}>€{posInicial.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </div>
                <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 14, padding: "16px 20px" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textSub, marginBottom: 6 }}>Crypto após posição inicial</div>
                  <div className="v-num" style={{ fontSize: 22, fontWeight: 800, color: T.cyan }}>€{cryptoApos.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </div>
                <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 14, padding: "16px 20px" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textSub, marginBottom: 6 }}>Mercado Tradicional após inicial</div>
                  <div className="v-num" style={{ fontSize: 22, fontWeight: 800, color: T.green }}>€{tradApos.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </div>
              </div>

              {(() => {
                const accCrypto = sqliteAccounts.find(a => (a.name || "").toLowerCase().includes("investimentos crypto"));
                const accTrad = sqliteAccounts.find(a => (a.name || "").toLowerCase().includes("investimentos tradicional"));
                const checks = [
                  accCrypto && { label: "Conta Investimentos Crypto", tipo: "crypto", sqliteVal: Number(accCrypto.balance) || 0, portVal: cryptoApos },
                  accTrad && { label: "Conta Investimentos Tradicional", tipo: "trad", sqliteVal: Number(accTrad.balance) || 0, portVal: tradApos },
                ].filter(Boolean);
                if (checks.length === 0) return null;
                return (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
                    {checks.map(c => {
                      const diff = c.sqliteVal - c.portVal;
                      const ok = Math.abs(diff) <= 1;
                      const cor = ok ? T.green : "#f59e0b";
                      return (
                        <div key={c.label} style={{ background: `${cor}0d`, border: `1px solid ${cor}35`, borderRadius: 12, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                          <div>
                            <div style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: cor }}>
                              {ok ? "✓ Reconciliado" : "⚠ Alerta de Reconciliação"} · {c.label}
                            </div>
                            <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
                              SQLite: <strong style={{ color: T.text }}>€{c.sqliteVal.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> · Portfólio: <strong style={{ color: T.text }}>€{c.portVal.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                            </div>
                          </div>
                          {!ok && (
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: cor }}>
                                {diff > 0
                                  ? `Faltam €${diff.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por alocar`
                                  : `Excesso de €${Math.abs(diff).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} no portfólio`}
                              </div>
                              {diff > 0 && (
                                <button
                                  onClick={() => setAlocarPick({ tipo: c.tipo, valor: +diff.toFixed(2) })}
                                  style={{ padding: "6px 12px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", background: cor, color: "#000", border: "none", borderRadius: 6, cursor: "pointer" }}
                                >
                                  Alocar →
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: "20px 24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                    Histórico Global de Transações <span style={{ color: T.cyan, marginLeft: 6 }}>({filtradas.length})</span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      type="text"
                      value={pesquisaTx}
                      onChange={e => setPesquisaTx(e.target.value)}
                      placeholder="Pesquisar ativo ou nota..."
                      style={{ padding: "7px 12px", fontSize: 11, background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, outline: "none" }}
                    />
                    <DarkDropdown
                      value={filtroTxTipo}
                      onChange={setFiltroTxTipo}
                      T={T}
                      options={[
                        { value: "todos", label: "Todos os tipos" },
                        { value: "compra", label: "Compra" },
                        { value: "venda", label: "Venda" },
                        { value: "ajuste", label: "Ajuste" },
                      ]}
                    />
                    <DarkDropdown
                      value={filtroTxAtivo}
                      onChange={setFiltroTxAtivo}
                      T={T}
                      options={[
                        { value: "todos", label: "Todos os ativos" },
                        ...portfolio_posicoes.map(p => ({ value: p.id, label: `${p.nome} (${p.ticker})` })),
                      ]}
                    />
                  </div>
                </div>

                {filtradas.length === 0 ? (
                  <div style={{ padding: "32px 16px", textAlign: "center", color: T.textSub, fontSize: 12 }}>
                    Nenhuma transação encontrada para os filtros selecionados.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {filtradas.map(tx => {
                      const isTroca = (tx.nota || "").toLowerCase().startsWith("troca");
                      const tipoLabel = isTroca ? "troca" : tx.tipo;
                      const cor = isTroca ? T.cyan : (tx.tipo === "compra" ? T.green : T.rose);
                      const totalEur = Number(tx.quantidade) * Number(tx.preco);
                      return (
                        <div
                          key={`${tx._pos.id}-${tx.id}`}
                          style={{
                            display: "flex", justifyContent: "space-between", alignItems: "center",
                            padding: "12px 16px", background: T.bg, border: `1px solid ${T.border}`,
                            borderRadius: 10, gap: 12, flexWrap: "wrap",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", minWidth: 0 }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: cor, background: `${cor}15`, border: `1px solid ${cor}30`, borderRadius: 4, padding: "3px 7px", textTransform: "uppercase" }}>
                              {tipoLabel}
                            </span>
                            <span style={{ fontSize: 12, color: T.textSub, minWidth: 82 }}>{tx.data ? tx.data.split("-").reverse().join("/") : "—"}</span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>
                              {tx._pos.nome} <span style={{ fontSize: 11, color: T.textSub, fontWeight: 500 }}>({tx._pos.ticker})</span>
                            </span>
                            <span className="v-num" style={{ fontSize: 12, color: T.text }}>
                              {tx.quantidade} × €{Number(tx.preco).toLocaleString("pt-PT", { maximumFractionDigits: 4 })}
                            </span>
                            <span style={{ fontSize: 12, fontWeight: 700, color: T.cyan }}>
                              €{totalEur.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            {tx.nota && <span style={{ fontSize: 11, color: T.textSub, fontStyle: "italic" }}>{tx.nota}</span>}
                          </div>
                          <button
                            onClick={() => setModalTransacoes(tx._pos)}
                            style={{
                              padding: "6px 12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase",
                              letterSpacing: "0.06em", background: "transparent", color: T.textSub,
                              border: `1px solid ${T.border}`, borderRadius: 6, cursor: "pointer",
                            }}
                          >
                            Gerir / Editar
                          </button>
                        </div>
                      );
                    })}
                    {(() => {
                      let totalCompras = 0;
                      let totalVendas = 0;
                      let qtdLiquida = 0;
                      filtradas.forEach(tx => {
                        const val = Number(tx.quantidade) * Number(tx.preco);
                        const q = Number(tx.quantidade) || 0;
                        if (tx.tipo === "compra") { totalCompras += val; qtdLiquida += q; }
                        else if (tx.tipo === "venda") { totalVendas += val; qtdLiquida -= q; }
                        else if (tx.tipo === "ajuste") { qtdLiquida += q; }
                      });
                      const liquido = totalCompras - totalVendas;
                      return (
                        <div style={{
                          marginTop: 8, padding: "12px 16px", background: T.bg,
                          border: `1px solid ${T.border}`, borderRadius: 10,
                          display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12,
                        }}>
                          <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: T.textSub }}>
                            Totais do filtro ({filtradas.length})
                          </div>
                          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center", fontSize: 12 }}>
                            {filtroTxAtivo !== "todos" && (
                              <span style={{ color: T.textSub }}>Qtd: <strong style={{ color: T.text }}>{+qtdLiquida.toFixed(8)}</strong></span>
                            )}
                            <span style={{ color: T.textSub }}>Compras: <strong style={{ color: T.green }}>€{totalCompras.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                            <span style={{ color: T.textSub }}>Vendas: <strong style={{ color: T.rose }}>€{totalVendas.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                            <span style={{ color: T.textSub }}>Líquido: <strong style={{ color: T.cyan }}>€{liquido.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ABA 5: FISCALIDADE & IRS (ANEXO G) */}
        {vista === "irs" && (() => {
          const anos = [...new Set(portfolio_posicoes.flatMap(p => (p.transacoes || []).map(t => Number((t.data || "").slice(0, 4))).filter(Boolean)))].sort((a, b) => b - a);
          if (!anos.includes(new Date().getFullYear())) anos.unshift(new Date().getFullYear());
          const linhas = calcMaisValiasRealizadas(portfolio_posicoes, anoFiscal);
          const totalVenda = linhas.reduce((s, l) => s + l.precoVenda * l.quantidade, 0);
          const totalCusto = linhas.reduce((s, l) => s + l.custoMedio * l.quantidade, 0);
          const saldo = linhas.reduce((s, l) => s + l.ganho, 0);
          const eur = v => `€${v.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          const card = (label, val, color) => (
            <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 14, padding: "16px 20px" }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textSub, marginBottom: 6 }}>{label}</div>
              <div className="v-num" style={{ fontSize: 22, fontWeight: 800, color }}>{val}</div>
            </div>
          );
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div style={{ fontSize: 12, color: T.textSub, maxWidth: 620, lineHeight: 1.5 }}>
                  Mais/menos-valias realizadas pelo método do <strong style={{ color: T.text }}>custo médio ponderado</strong>. Valores indicativos para o Anexo G do IRS — confirma sempre com o extrato da corretora.
                </div>
                <DarkDropdown
                  value={anoFiscal}
                  onChange={v => setAnoFiscal(Number(v))}
                  options={anos.map(a => ({ value: a, label: `Ano fiscal ${a}` }))}
                  buttonStyle={{ padding: "8px 12px", fontSize: 12, minWidth: 148 }}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                {card("Valor de Realização", eur(totalVenda), T.text)}
                {card("Valor de Aquisição", eur(totalCusto), T.text)}
                {card("Saldo Mais-Valias", eur(saldo), saldo >= 0 ? T.green : T.rose)}
              </div>
              <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: "20px 24px" }}>
                <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text, marginBottom: 14 }}>
                  Vendas realizadas em {anoFiscal} <span style={{ color: T.cyan, marginLeft: 6 }}>({linhas.length})</span>
                </div>
                {linhas.length === 0 ? (
                  <div style={{ padding: "24px 0", textAlign: "center", color: T.textSub, fontSize: 12 }}>Sem vendas registadas neste ano.</div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                      <thead>
                        <tr style={{ color: T.textSub, textAlign: "left", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                          {["Data", "Ativo", "Qtd", "Custo médio", "Preço venda", "Aquisição", "Realização", "Resultado"].map(h => <th key={h} style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>{h}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {linhas.map((l, i) => (
                          <tr key={i} style={{ color: T.text }}>
                            <td style={{ padding: "8px 6px" }}>{l.data.split("-").reverse().join("/")}</td>
                            <td style={{ padding: "8px 6px" }}>{l.nome} <span style={{ color: T.textSub }}>({l.ticker})</span></td>
                            <td style={{ padding: "8px 6px" }}>{+Number(l.quantidade).toFixed(8)}</td>
                            <td style={{ padding: "8px 6px" }}>{eur(l.custoMedio)}</td>
                            <td style={{ padding: "8px 6px" }}>{eur(l.precoVenda)}</td>
                            <td style={{ padding: "8px 6px" }}>{eur(l.custoMedio * l.quantidade)}</td>
                            <td style={{ padding: "8px 6px" }}>{eur(l.precoVenda * l.quantidade)}</td>
                            <td style={{ padding: "8px 6px", fontWeight: 700, color: l.ganho >= 0 ? T.green : T.rose }}>{eur(l.ganho)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* SIMULAÇÃO DE MAIS-VALIAS LATENTES (REGRA DOS 365 DIAS - CIRS PT) */}
              <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: "20px 24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                      Simulador de Mais-Valias Latentes &amp; Isenção 365 Dias (CIRS Portugal)
                    </div>
                    <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
                      Separação por ativo entre parcelas isentas de imposto (detidas há ≥ 365 dias, taxa 0%) e parcelas tributáveis (&lt; 365 dias, taxa autónoma 28%).
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      // Gerar ficheiro CSV de apoio ao IRS (Anexo G e G1)
                      const linhas = [
                        ["ANEXO / QUADRO", "TICKER", "ATIVO", "CATEGORIA", "QUANTIDADE", "ISENCAO / REGIME", "CUSTO TOTAL (EUR)", "VALOR MERCADO (EUR)", "MAIS/MENOS-VALIA (EUR)", "IMPOSTO ESTIMADO (EUR)"],
                      ];
                      portfolio_posicoes.filter(p => p.ticker !== "USDC-EUR" && Number(p.quantidade) > 0).forEach(p => {
                        const isCrypto = (p.categoria || "").toLowerCase() === "crypto";
                        const prAct = Number(p.precoActual) || 0;
                        (p.transacoes || []).filter(t => t.tipo === "compra").forEach(t => {
                          const q = Number(t.quantidade) || 0;
                          const pr = Number(t.preco) || 0;
                          const d = t.data ? new Date(t.data) : null;
                          const dias = d ? Math.floor((new Date() - d) / (1000 * 60 * 60 * 24)) : 0;
                          const custo = q * pr;
                          const val = q * prAct;
                          const mv = val - custo;
                          let anexo = "Anexo G - Quadro 9.2A";
                          let regime = `Tributável 28% (< 2 anos)`;
                          let imposto = Math.max(0, mv) * 0.28;
                          if (isCrypto) {
                            if (dias >= 365) {
                              anexo = "Anexo G1 (Isento Art. 10.º n.º 22 CIRS)";
                              regime = "Isento 0% (>= 365 dias)";
                              imposto = 0;
                            } else {
                              anexo = "Anexo G - Categoria G (Crypto < 365d)";
                              regime = `Tributável 28% (faltam ${Math.max(0, 365 - dias)}d)`;
                            }
                          } else {
                            const anos = dias / 365.25;
                            if (anos >= 8) { regime = "Lei 31/2024 (19,6% - >= 8 anos)"; imposto = Math.max(0, mv) * 0.196; }
                            else if (anos >= 5) { regime = "Lei 31/2024 (22,4% - 5 a 8 anos)"; imposto = Math.max(0, mv) * 0.224; }
                            else if (anos > 2) { regime = "Lei 31/2024 (25,2% - > 2 a 5 anos)"; imposto = Math.max(0, mv) * 0.252; }
                          }
                          linhas.push([
                            anexo, p.ticker, `"${p.nome}"`, p.categoria, q.toFixed(6), `"${regime}"`,
                            custo.toFixed(2), val.toFixed(2), mv.toFixed(2), imposto.toFixed(2)
                          ]);
                        });
                      });
                      const csvContent = "data:text/csv;charset=utf-8," + linhas.map(e => e.join(";")).join("\n");
                      const encodedUri = encodeURI(csvContent);
                      const link = document.createElement("a");
                      link.setAttribute("href", encodedUri);
                      link.setAttribute("download", `dossier_irs_veltro_${new Date().toISOString().slice(0, 10)}.csv`);
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      showToast?.("✓ Dossier de Apoio ao IRS descarregado (CSV)", "success");
                    }}
                    title="Exporta todas as posições e lotes formatados para apoio ao preenchimento dos Anexos G e G1 do IRS"
                    style={{
                      padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
                      background: "rgba(0,245,212,0.12)", border: `1px solid ${T.cyan}60`, color: T.cyan,
                      display: "flex", alignItems: "center", gap: 6,
                    }}
                  >
                    📄 Exportar Dossier IRS (Anexos G & G1)
                  </button>
                </div>

                {(() => {
                  const hoje = new Date();
                  const getTaxaAcoes = (dias) => {
                    const anos = dias / 365.25;
                    if (anos >= 8) return { taxa: 0.196, isencao: "30% (≥8a)", label: "19,6%" };
                    if (anos >= 5) return { taxa: 0.224, isencao: "20% (5-8a)", label: "22,4%" };
                    if (anos > 2) return { taxa: 0.252, isencao: "10% (>2-5a)", label: "25,2%" };
                    return { taxa: 0.28, isencao: "0% (<2a)", label: "28,0%" };
                  };

                  const ativosSim = portfolio_posicoes
                    .filter(p => p.ticker !== "USDC-EUR" && Number(p.quantidade) > 0)
                    .map(p => {
                      const isCrypto = (p.categoria || "").toLowerCase() === "crypto";
                      let totalQtd = 0, qtdIsenta = 0, qtdTrib = 0;
                      let custoIsento = 0, custoTrib = 0;
                      let impostoEstTotal = 0;
                      let regimeDesc = "";

                      const precoActual = Number(p.precoActual) || 0;

                      let taxaMediaAcoes = 0.28;
                      const lotesCountdown = [];

                      (p.transacoes || []).filter(t => t.tipo === "compra").forEach(t => {
                        const q = Number(t.quantidade) || 0;
                        const pr = Number(t.preco) || 0;
                        const d = t.data ? new Date(t.data) : null;
                        const dias = d ? Math.floor((hoje - d) / (1000 * 60 * 60 * 24)) : 0;
                        totalQtd += q;

                        if (isCrypto) {
                          if (dias >= 365) {
                            qtdIsenta += q;
                            custoIsento += q * pr;
                          } else {
                            qtdTrib += q;
                            custoTrib += q * pr;
                            const diasRestantes = Math.max(0, 365 - dias);
                            lotesCountdown.push({
                              qtd: q,
                              data: t.data,
                              diasDetidos: dias,
                              diasRestantes,
                              pctConcluido: Math.min(100, (dias / 365) * 100),
                            });
                          }
                          regimeDesc = "Isenção ≥365d (Art. 10.º n.º 19 CIRS)";
                        } else {
                          // Ações / ETFs (Lei n.º 31/2024 - Art. 43.º n.º 5 CIRS)
                          qtdTrib += q;
                          custoTrib += q * pr;
                          const escalao = getTaxaAcoes(dias);
                          taxaMediaAcoes = escalao.taxa;
                          regimeDesc = `Desconto Lei 31/2024: taxa ${escalao.label}`;
                        }
                      });

                      const valTrib = qtdTrib * precoActual;
                      const maisValiaTrib = valTrib - custoTrib;

                      if (maisValiaTrib > 0) {
                        if (isCrypto) {
                          impostoEstTotal = maisValiaTrib * 0.28;
                        } else {
                          impostoEstTotal = maisValiaTrib * taxaMediaAcoes;
                        }
                      }

                      return {
                        id: p.id, nome: p.nome, ticker: p.ticker, categoria: p.categoria, isCrypto,
                        qtdTotal: totalQtd, qtdIsenta, custoIsento, valIsento: qtdIsenta * precoActual,
                        qtdTrib, custoTrib, valTrib, maisValiaTrib, impostoEst: impostoEstTotal, regimeDesc,
                        lotesCountdown,
                      };
                    });

                  const totalImpostoEst = ativosSim.reduce((s, a) => s + a.impostoEst, 0);

                  return (
                    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
                        <div style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: 12, padding: "12px 16px" }}>
                          <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: T.textSub }}>Imposto Latente Estimado</div>
                          <div className="v-num" style={{ fontSize: 18, fontWeight: 800, color: totalImpostoEst > 0 ? "#f59e0b" : T.green, marginTop: 4 }}>
                            €{totalImpostoEst.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>

                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                          <thead>
                            <tr style={{ color: T.textSub, textAlign: "left", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Ativo</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Qtd Total</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Isento (0%)</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Tributável</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Custo Trib.</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Valor Trib.</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Mais/Menos-valia Trib.</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Imposto Estimado</th>
                              <th style={{ padding: "8px 6px", borderBottom: `1px solid ${T.border}` }}>Regime Aplicado</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ativosSim.map(a => (
                              <tr key={a.id} style={{ color: T.text, borderBottom: `1px solid ${T.border}30` }}>
                                <td style={{ padding: "8px 6px", fontWeight: 700 }}>{a.nome} <span style={{ color: T.textSub, fontWeight: 400 }}>({a.ticker})</span></td>
                                <td style={{ padding: "8px 6px" }}>{+a.qtdTotal.toFixed(6)}</td>
                                <td style={{ padding: "8px 6px", color: a.qtdIsenta > 0 ? T.green : T.textSub }}>
                                  {a.qtdIsenta > 0 ? `${+a.qtdIsenta.toFixed(4)} (0%)` : "—"}
                                </td>
                                <td style={{ padding: "8px 6px" }}>{+a.qtdTrib.toFixed(4)}</td>
                                <td style={{ padding: "8px 6px" }}>€{a.custoTrib.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                <td style={{ padding: "8px 6px" }}>€{a.valTrib.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                <td style={{ padding: "8px 6px", fontWeight: 700, color: a.maisValiaTrib >= 0 ? T.green : T.rose }}>
                                  {a.maisValiaTrib >= 0 ? "+" : ""}€{a.maisValiaTrib.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td style={{ padding: "8px 6px", fontWeight: 700, color: a.impostoEst > 0 ? "#f59e0b" : T.green }}>
                                  €{a.impostoEst.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td style={{ padding: "8px 6px", fontSize: 10, color: T.textSub }}>
                                  <div>{a.regimeDesc}</div>
                                  {a.isCrypto && a.lotesCountdown?.length > 0 && (
                                    <div style={{ marginTop: 4, display: "flex", flexDirection: "column", gap: 2 }}>
                                      {a.lotesCountdown.map((lc, lidx) => (
                                        <div key={lidx} style={{ fontSize: 10, color: T.amber, display: "flex", alignItems: "center", gap: 6 }}>
                                          <span>⏱ Lote {+lc.qtd.toFixed(4)}: faltam <strong>{lc.diasRestantes}d</strong> ({lc.data || "data N/D"})</span>
                                          <div style={{ width: 45, height: 4, background: "rgba(255,255,255,0.1)", borderRadius: 2, overflow: "hidden" }}>
                                            <div style={{ width: `${lc.pctConcluido}%`, height: "100%", background: lc.pctConcluido >= 80 ? T.green : T.amber }} />
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* OTIMIZADOR FISCAL DE DESINVESTIMENTO (FIFO VS HIFO VS ISENÇÃO) */}
                      <div style={{ marginTop: 16, padding: "16px 20px", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                          <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan }}>
                            🎯 Otimizador Fiscal de Vendas (Simulação de Ordem de Lotes)
                          </div>
                          <Badge color={T.green} filled>Planeamento Fiscal</Badge>
                        </div>
                        <div style={{ fontSize: 11, color: T.textSub, marginBottom: 14 }}>
                          Compara estratégias de realização de capital para minimizar o pagamento imediato de imposto:
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                          <div style={{ padding: "12px 14px", borderRadius: 10, background: T.bgHover, border: `1px solid ${T.border}` }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: T.text }}>1. Isenção Prioritária (≥365d)</div>
                            <div style={{ fontSize: 10, color: T.green, marginTop: 4, fontWeight: 700 }}>Taxa Efetiva: 0,0% IRS</div>
                            <div style={{ fontSize: 10, color: T.textSub, marginTop: 4, lineHeight: 1.4 }}>
                              Vende exclusivamente lotes cripto com mais de 1 ano de antiguidade. Isenção total e sem retenção na fonte.
                            </div>
                          </div>
                          <div style={{ padding: "12px 14px", borderRadius: 10, background: T.bgHover, border: `1px solid ${T.border}` }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: T.text }}>2. Regra FIFO (Legal PT)</div>
                            <div style={{ fontSize: 10, color: T.amber, marginTop: 4, fontWeight: 700 }}>First In, First Out</div>
                            <div style={{ fontSize: 10, color: T.textSub, marginTop: 4, lineHeight: 1.4 }}>
                              Regra padrão da AT: abate primeiro os lotes mais antigos. Se foram comprados a preços mais baixos, a mais-valia é maior.
                            </div>
                          </div>
                          <div style={{ padding: "12px 14px", borderRadius: 10, background: T.bgHover, border: `1px solid ${T.border}` }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: T.text }}>3. HIFO (Highest In, First Out)</div>
                            <div style={{ fontSize: 10, color: T.cyan, marginTop: 4, fontWeight: 700 }}>Minimização de Ganho</div>
                            <div style={{ fontSize: 10, color: T.textSub, marginTop: 4, lineHeight: 1.4 }}>
                              Informativo apenas quando deténs o mesmo ativo em corretoras distintas: em Portugal a AT impõe FIFO obrigatório por intermediário (Art. 43.º, n.º 8, al. d) CIRS).
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* GUIA LEGAL DE CRITÉRIOS E NORMAS DE IRS */}
                      <div style={{ marginTop: 16, padding: "16px 20px", background: T.bg, border: `1px solid ${T.border}`, borderRadius: 12 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text, marginBottom: 10 }}>
                          ⚖️ Guia de Critérios e Legislação Fiscal Aplicável (IRS Categoria G)
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16, fontSize: 11, color: T.textSub, lineHeight: 1.6 }}>
                          <div>
                            <strong style={{ color: T.text }}>1. Criptoativos (Art. 10.º n.º 22 CIRS · DL n.º 97/2026)</strong>
                            <ul style={{ paddingLeft: 16, margin: "6px 0 0" }}>
                              <li><strong style={{ color: T.green }}>Isenção ≥ 365 dias</strong>: Ganhos na alienação de cripto detido há 1 ano ou mais ficam totalmente isentos de IRS (taxa 0%).</li>
                              <li><strong style={{ color: T.cyan }}>Permutas Crypto-to-Crypto</strong>: Trocar uma criptomoeda por outra (ex: USDC por BTC ou ONDO) não paga imposto imediato; o custo de aquisição e a antiguidade transmitem-se para o novo ativo.</li>
                              <li><strong>Tributação &lt; 365 dias</strong>: A venda para moeda fiduciária (Euros) com menos de 1 ano paga taxa autónoma de 28% (ou englobamento obrigatório no último escalão de IRS — Art. 72.º, n.º 14 CIRS).</li>
                            </ul>
                          </div>
                          <div>
                            <strong style={{ color: T.text }}>2. Ações &amp; ETFs (Lei n.º 31/2024 — Art. 43.º n.º 5 CIRS)</strong>
                            <ul style={{ paddingLeft: 16, margin: "6px 0 0" }}>
                              <li><strong>Menos de 2 anos</strong>: Taxa autónoma padrão de <strong>28,0%</strong>.</li>
                              <li><strong>2 a 5 anos</strong>: 10% da mais-valia fica isenta ➔ Taxa efetiva de <strong>25,2%</strong>.</li>
                              <li><strong>5 a 8 anos</strong>: 20% da mais-valia fica isenta ➔ Taxa efetiva de <strong>22,4%</strong>.</li>
                              <li><strong style={{ color: T.green }}>8 ou mais anos</strong>: 30% da mais-valia fica isenta ➔ Taxa efetiva de <strong>19,6%</strong>.</li>
                              <li><em>Correção Monetária (Art. 50.º CIRS)</em>: Detenção &gt; 24 meses atualiza o custo de aquisição pelo coeficiente oficial de inflação publicado anualmente pelo Ministério das Finanças.</li>
                            </ul>
                          </div>
                        </div>
                      </div>

                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })()}


      {ativoSel && <DetalheAtivo pos={ativoSel} onClose={() => setAtivoSel(null)} onEdit={setModalEditar} onRemove={setModalRemover} onDCA={setDcaAtivo} onTransacoes={setModalTransacoes} T={T} />}
      {dcaAtivo && <DCAModal pos={dcaAtivo} onClose={() => setDcaAtivo(null)} />}
      {modalTransacoes && <ModalTransacoes ativo={modalTransacoes} initialValorEur={alocarValor} outrosAtivos={portfolio_posicoes.filter(p => p.id !== modalTransacoes.id)} onSave={(txs, swaps) => { setAlocarValor(null); handleSaveTransacoes(modalTransacoes.id, txs, swaps); }} onClose={() => { setAlocarValor(null); setModalTransacoes(null); }} />}
      {alocarPick && (() => {
        const isCrypto = p => (p.categoria || "").toLowerCase() === "crypto";
        const lista = portfolio_posicoes.filter(p => p.ticker !== "USDC-EUR" && (alocarPick.tipo === "crypto" ? isCrypto(p) : !isCrypto(p)));
        return (
          <div onClick={() => setAlocarPick(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: 24, width: 420, maxHeight: "80vh", overflowY: "auto" }}>
              <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.08em" }}>Alocar capital disponível</div>
              <div className="v-num" style={{ fontSize: 22, fontWeight: 800, color: T.text, margin: "6px 0 4px" }}>€{alocarPick.valor.toLocaleString("pt-PT", { minimumFractionDigits: 2 })}</div>
              <div style={{ fontSize: 11, color: T.textSub, marginBottom: 10 }}>Escolhe o ativo. O valor fica pré-preenchido — revê preço e quantidade antes de guardar (podes alocar só parte).</div>
              <div style={{ fontSize: 10, color: T.amber, background: `${T.amber}12`, border: `1px solid ${T.amber}30`, borderRadius: 8, padding: "8px 10px", marginBottom: 14 }}>
                💡 Fluxo recomendado: confirma que já registaste este aporte em <strong>Movimentos</strong> para manter o saldo líquido alinhado.
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {lista.map(p => (
                  <button key={p.id} onClick={() => { setAlocarValor(alocarPick.valor); setModalTransacoes(p); setAlocarPick(null); }}
                    style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer", fontSize: 12 }}>
                    <span><strong>{p.nome}</strong> <span style={{ color: T.textSub }}>({p.ticker})</span></span>
                    <span style={{ color: T.textSub }}>€{Number(p.precoActual || 0).toLocaleString("pt-PT", { maximumFractionDigits: 2 })}</span>
                  </button>
                ))}
                {lista.length === 0 && <div style={{ fontSize: 12, color: T.textSub }}>Sem ativos nesta categoria.</div>}
              </div>
              <button onClick={() => setAlocarPick(null)} style={{ marginTop: 16, width: "100%", padding: 10, fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer" }}>Cancelar</button>
            </div>
          </div>
        );
      })()}
      {modalNovo && <ModalForm ativo={null} prefil={prefilNovo} onSave={handleSaveAtivo} onClose={() => { setModalNovo(false); setPrefilNovo(null); }} />}
      {modalEditar && <ModalForm ativo={modalEditar} onSave={handleSaveAtivo} onClose={() => setModalEditar(null)} />}
      {modalRemover && <ModalConfirmar ativo={modalRemover} onConfirm={handleRemover} onClose={() => setModalRemover(null)} />}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </PageShell>
  );
}
