import React, { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { ResponsiveContainer, AreaChart, XAxis, YAxis, Tooltip, Area, CartesianGrid } from "recharts";
import {
  getChartGridProps,
  getXAxisProps,
  getYAxisProps,
  getActiveDot,
  getCursorProps,
  renderAreaGradients,
} from "../components/charts/chartTheme";
import { ModalForm, ModalConfirmar, ModalTransacoes } from "./GestaoPortfolio";
import { ff, fmt, calcPosicaoFromTransacoes, calcMaisValiasRealizadas } from "../engine";
import { analyzePortfolioHealth, calcTaxOpportunitiesPT } from "../engine/marketAnalytics";
import {
  migratePortfolioToV2,
  serializePortfolioV2ForStorage,
  calcPortfolioReturns,
  calcBandRebalance,
} from "../engine/portfolioStore";
import { PageHeader, PageShell, Badge, TableHeader, TableRow, EmptyState, exportChartAsPng } from "../components/ui";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useToast } from "../context/ToastContext";
import VeltroChartTooltip from "../components/VeltroChartTooltip";
import { getPL, getAlerta, getCatColors, fmtPctSafe } from "./portfolioHelpers";
import { DetalheAtivo, DCAModal } from "./PortfolioModais";
import VeltroTabs from "../components/VeltroTabs";
import { FIREContributionTable, CoreSatellite, MercadoView } from "./PortfolioPaineis";
import { RiskPanel, PLDistribution, EfficientFrontierChart, BenchmarkChart } from "./PortfolioCharts";
import DarkDropdown from "../components/DarkDropdown";
import useModalA11y from "../hooks/useModalA11y";
import PortfolioPosicoesTab from "./portfolio/PortfolioPosicoesTab";
import PortfolioEstrategiaTab from "./portfolio/PortfolioEstrategiaTab";
import PortfolioFiscalidadeTab from "./portfolio/PortfolioFiscalidadeTab";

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

const formatEur = (v) => `€${Number(v || 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Portfolio() {
  const context = useApp();
  const {
    portfolio_posicoes = [], portfolio_historico = [], portfolio_v2 = null, T, quotes_last_update,
    onPortfolioUpdate, sp_ret, plan, preferencias, savePreferencias,
    sqliteAccounts = [],
  } = context;
  const CAT_COLORS = getCatColors(T);

  const location = useLocation();
  const [vista, setVista] = useState(location.state?.vista || "posicoes");
  const [filtroTxTipo, setFiltroTxTipo] = useState("todos");
  const [filtroTxAtivo, setFiltroTxAtivo] = useState("todos");
  const [pesquisaTx, setPesquisaTx] = useState("");
  const [alocarPick, setAlocarPick] = useState(null);
  const { dialogProps: alocarDialogProps } = useModalA11y(!!alocarPick, () => setAlocarPick(null));
  const [alocarValor, setAlocarValor] = useState(null);
  const [anoFiscal, setAnoFiscal] = useState(new Date().getFullYear());
  const [sort, setSort] = useState("valor");
  const evolucaoChartRef = useRef(null);
  const [filter, setFilter] = useState("Todos");
  const [exposureMode, setExposureMode] = useState("classe"); // "classe" | "geografia"
  const [showQuantAdvanced, setShowQuantAdvanced] = useState(false);
  const [showLegalGuide, setShowLegalGuide] = useState(false);
  const [aporteSmart, setAporteSmart] = useState(500);
  const [strategyOverride, setStrategyOverride] = useState(null);
  const [editingStrategy, setEditingStrategy] = useState(false);
  const [strategyDraft, setStrategyDraft] = useState(null);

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

  // ── Arquitetura Normalizada v2 (migração idempotente e sem perdas) ──
  const storeV2 = useMemo(() => {
    const base = migratePortfolioToV2({
      portfolio_posicoes,
      portfolio_historico,
      alocacaoAlvo: context.alocacaoAlvo,
      portfolio_v2: portfolio_v2 || undefined,
    });
    if (strategyOverride) {
      return { ...base, strategy: strategyOverride };
    }
    return base;
  }, [portfolio_posicoes, portfolio_historico, context.alocacaoAlvo, portfolio_v2, strategyOverride]);

  const posicoes = useMemo(
    () => storeV2.assets.map(p => ({ ...p, ...getPL(p) })),
    [storeV2.assets]
  );

  const returnsMetrics = useMemo(
    () => calcPortfolioReturns(storeV2.snapshots, storeV2.assets.reduce((a, x) => a + (Number(x.quantidade) || 0) * (Number(x.precoMedio) || 0), 0), storeV2.assets.reduce((a, x) => a + (Number(x.quantidade) || 0) * (Number(x.precoActual) || 0), 0)),
    [storeV2.snapshots, storeV2.assets]
  );

  const alocacaoAlvo = storeV2.strategy.alvosPorClasse;

  const bandRebalance = useMemo(
    () => calcBandRebalance(storeV2.assets, storeV2.strategy, Number(aporteSmart) || 0),
    [storeV2.assets, storeV2.strategy, aporteSmart]
  );

  const portfolioHealth = useMemo(
    () => analyzePortfolioHealth(posicoes, alocacaoAlvo),
    [posicoes, alocacaoAlvo]
  );

  const taxOpps = useMemo(
    () => calcTaxOpportunitiesPT(posicoes, new Date(), {
      taxLots: storeV2.taxLots,
      realizedDisposals: storeV2.realizedDisposals,
      anoFiscal,
    }),
    [posicoes, storeV2.taxLots, storeV2.realizedDisposals, anoFiscal]
  );

  const categorias = useMemo(() => {
    const cats = [...new Set(posicoes.map(p => p.categoria))];
    return ["Todos", ...cats];
  }, [posicoes]);

  const assetOrder = preferencias?.assetOrder || [];

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const baseList = filter === "Todos" ? posicoes : posicoes.filter(p => p.categoria === filter);
    const list = q
      ? baseList.filter(p =>
          (p.nome || "").toLowerCase().includes(q)
          || (p.ticker || "").toLowerCase().includes(q)
          || (p.geografia || "").toLowerCase().includes(q)
          || (p.isin || "").toLowerCase().includes(q)
        )
      : baseList;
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
    savePreferencias({ assetOrder: arrayMove(ids, oldIndex, newIndex) });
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
    return Object.entries(map)
      .map(([name, value]) => ({ name, value, color: CAT_COLORS[name] || T.textSub }))
      .sort((a, b) => b.value - a.value);
  }, [posicoes, CAT_COLORS, T.textSub]);

  const porGeografia = useMemo(() => {
    const palette = [T.cyan, T.purple, T.green, T.amber, T.rose, T.textSub];
    const map = {};
    posicoes.forEach(p => {
      const g = p.geografia || "Global";
      map[g] = (map[g] || 0) + p.current;
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({ name, value, color: palette[idx % palette.length] }));
  }, [posicoes, T]);

  const historicoData = useMemo(
    () => storeV2.snapshots.map(s => ({ label: s.date.slice(5), Valor: s.valor, Investido: s.investido })),
    [storeV2.snapshots]
  );

  // ── Persistência Dual-Write v2 (preserva 100% compatibilidade com Transações e SQLite AES-256-GCM) ──
  const persistStoreV2 = async (nextPositions, nextStrategy = storeV2.strategy) => {
    try {
      const dados = await window.electronAPI.loadData();
      const nextStore = migratePortfolioToV2({
        portfolio_posicoes: nextPositions,
        portfolio_historico: dados?.portfolio_historico || portfolio_historico,
        alocacaoAlvo: nextStrategy.alvosPorClasse,
        portfolio_v2: { ...storeV2, strategy: nextStrategy },
      });
      nextStore.strategy = nextStrategy;
      const payload = serializePortfolioV2ForStorage(dados || {}, nextStore);
      const res = await window.electronAPI.saveData(payload);
      if (res && res.ok === false) {
        showToast(res.error || "Erro ao guardar portfólio", "error");
        return false;
      }
      if (onPortfolioUpdate) onPortfolioUpdate(nextStore.assets);
      context.reloadAppData?.(payload);
      return true;
    } catch (e) {
      showToast("Erro ao guardar", "error");
      return false;
    }
  };

  const handleRefresh = useCallback(async (force = false) => {
    if (!window.electronAPI?.refreshPrices) return;
    if (!force && quotes_last_update) {
      const ageMs = Date.now() - new Date(quotes_last_update).getTime();
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 2 * 60 * 1000) return;
    }
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const res = await window.electronAPI.refreshPrices({ force });
      const secs = typeof res?.durationMs === "number" ? ` · ${(res.durationMs / 1000).toFixed(1)}s` : "";
      const failed = Array.isArray(res?.failedTickers) ? res.failedTickers : [];
      setRefreshFailed(failed);
      setRefreshMsg(
        res?.updated === 0 && res?.total > 0
          ? `⚠️ 0/${res.total} ativos atualizados${secs}`
          : `✓ ${res?.updated ?? 0}/${res?.total ?? 0} cotações atualizadas${secs}`
      );
      const dados = await window.electronAPI.loadData();
      if (dados) {
        if (dados.portfolio_posicoes && onPortfolioUpdate) {
          onPortfolioUpdate(dados.portfolio_posicoes);
        }
        context.reloadAppData?.(dados);
      }
    } catch (e) {
      setRefreshMsg("⚠️ Erro ao atualizar cotações — verifica a ligação à internet");
    } finally {
      setRefreshing(false);
      setTimeout(() => setRefreshMsg(null), 7000);
    }
  }, [onPortfolioUpdate, quotes_last_update, context]);

  useEffect(() => {
    handleRefresh(false);
    const id = setInterval(() => handleRefresh(true), 10 * 60 * 1000);
    return () => clearInterval(id);
  }, [handleRefresh]);

  const handleSaveStrategy = async () => {
    if (!strategyDraft) return;
    const totalAlvos = Object.values(strategyDraft.alvosPorClasse || {}).reduce((s, v) => s + (Number(v) || 0), 0);
    if (totalAlvos > 0 && Math.abs(totalAlvos - 100) > 1.5) {
      showToast(`A soma dos alvos por classe é ${totalAlvos.toFixed(1)}% (deve somar ~100%)`, "error");
      return;
    }
    const ok = await persistStoreV2(storeV2.assets, strategyDraft);
    if (ok) {
      setStrategyOverride(strategyDraft);
      setEditingStrategy(false);
      showToast("✓ Estratégia e bandas de rebalanceamento guardadas", "success");
    }
  };

  const handleSaveAtivo = async (ativo) => {
    const existe = storeV2.assets.find(p => p.id === ativo.id);
    const novas = existe
      ? storeV2.assets.map(p => p.id === ativo.id ? { ...p, ...ativo } : p)
      : [...storeV2.assets, ativo];
    const ok = await persistStoreV2(novas);
    if (!ok) return;
    showToast(existe ? `✓ ${ativo.nome} atualizado` : `✓ ${ativo.nome} adicionado`, "success");
    setModalNovo(false); setModalEditar(null); setAtivoSel(null); setPrefilNovo(null);
  };

  const handleAdicionarDoMercado = (dadosAtivo) => {
    setPrefilNovo(dadosAtivo);
    setModalNovo(true);
  };

  const handleTrocaDireta = async (origemId, txOrigem, txDestinoInfo) => {
    const origem = storeV2.assets.find(p => p.id === origemId);
    if (!origem) { showToast("Erro: ativo de origem não encontrado", "error"); return; }

    const txOrigemCompleta = { id: `${origem.id}_${Date.now()}`, tipo: "venda", quantidade: txOrigem.quantidade, preco: txOrigem.preco, data: txOrigem.data, nota: `Troca por ${txDestinoInfo.nome}` };
    const txsOrigem = [...(origem.transacoes || []), txOrigemCompleta];
    const calcOrigem = calcPosicaoFromTransacoes(txsOrigem);

    let novas = storeV2.assets.map(p => p.id === origemId ? { ...p, transacoes: txsOrigem, quantidade: calcOrigem.quantidade, precoMedio: calcOrigem.precoMedio } : p);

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

    await persistStoreV2(novas);
    showToast(`✓ Trocado ${origem.nome} por ${txDestinoInfo.nome}`, "success");
  };

  const handleSaveTransacoes = async (ativoId, novasTransacoes, swaps = []) => {
    const { quantidade, precoMedio } = calcPosicaoFromTransacoes(novasTransacoes);
    let novas = storeV2.assets.map(p =>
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
    await persistStoreV2(novas);
    showToast(swaps.length ? "✓ Troca registada" : "✓ Transações atualizadas", "success");
    setModalTransacoes(null);
  };

  const handleRemover = async () => {
    const novas = storeV2.assets.filter(p => p.id !== modalRemover.id);
    await persistStoreV2(novas);
    showToast(`${modalRemover.nome} removido`, "info");
    setModalRemover(null); setAtivoSel(null);
  };

  const handleExportTaxCsv = () => {
    const header = ["Ativo", "Ticker", "Classe", "Data Compra", "Dias Detenção", "Qtd Restante", "Custo Unit EUR", "Valor Atual EUR", "P&L Latente EUR", "Regime PT", "Taxa Efetiva %", "Imposto Estimado EUR"];
    const rows = storeV2.taxLots.map(l => [
      `"${(l.nome || "").replace(/"/g, '""')}"`,
      l.ticker,
      l.classe,
      l.dataCompra,
      l.diasDetencao,
      l.quantidadeRemanescente,
      l.precoUnitario.toFixed(4),
      Number(l.valorAtual || 0).toFixed(2),
      Number(l.maisValiaLatente || 0).toFixed(2),
      `"${l.regimeLabel}"`,
      (Number(l.taxaIrsAplicavel || 0) * 100).toFixed(1),
      Number(l.impostoEstimado || 0).toFixed(2),
    ].join(";"));
    const csv = "\uFEFF" + [header.join(";"), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `veltro-dossier-fiscal-fifo-${anoFiscal}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("✓ Dossier Fiscal FIFO exportado (CSV)", "success");
  };

  const plColor = totais.pl >= 0 ? T.green : T.rose;
  const plSign  = totais.pl >= 0 ? "+" : "";

  const lastUpdate = quotes_last_update
    ? new Date(quotes_last_update).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "—";

  // Próxima ação contextual (1 insight principal para o Command Strip)
  const nextAction = useMemo(() => {
    if (posicoes.length === 0) {
      return { title: "Começar carteira", detail: "Adiciona a tua primeira posição para ativar o Raio-X e FIFO.", cta: "+ Novo Ativo", onClick: () => setModalNovo(true), color: T.cyan };
    }
    const outOfBand = (bandRebalance.rows || []).find(r => r.foraBanda);
    if (outOfBand) {
      return {
        title: `Desvio em ${outOfBand.categoria}`,
        detail: `${Number(outOfBand.pesoAtual || 0).toFixed(1)}% atual vs. ${Number(outOfBand.alvoPct || 0).toFixed(1)}% alvo (banda ±${storeV2.strategy.bandaToleranciaPct}%).`,
        cta: "Rebalancear →",
        onClick: () => setVista("alocacao"),
        color: T.amber,
      };
    }
    if ((taxOpps.upcomingWindows || []).length > 0) {
      const nextWin = taxOpps.upcomingWindows[0];
      return {
        title: `Janela Fiscal em ${nextWin.diasRestantes}d`,
        detail: `${nextWin.nome} atinge ${nextWin.marco} em breve.`,
        cta: "Ver Fiscalidade →",
        onClick: () => setVista("irs"),
        color: T.cyan,
      };
    }
    if ((taxOpps.totalPotentialTaxOffset || 0) > 20) {
      return {
        title: "Tax-Loss Harvesting",
        detail: `Poupança potencial de ${formatEur(taxOpps.totalPotentialTaxOffset || 0)} em IRS.`,
        cta: "Ver Oportunidades →",
        onClick: () => setVista("irs"),
        color: T.green,
      };
    }
    return {
      title: "Carteira equilibrada",
      detail: `Todas as classes dentro da banda de tolerância ±${storeV2.strategy.bandaToleranciaPct}%.`,
      cta: "Simular Aporte →",
      onClick: () => setVista("alocacao"),
      color: T.green,
    };
  }, [posicoes.length, bandRebalance, storeV2.strategy.bandaToleranciaPct, taxOpps, T]);

  const cardSurfaceStyle = {
    background: T.cardSurface?.background || T.bgCard,
    border: `1px solid ${T.cardSurface?.borderColor || T.border}`,
    borderRadius: T.radiusCard || T.radius || 16,
    boxShadow: T.cardSurface?.boxShadow || T.shadow,
    backdropFilter: T.cardSurface?.backdropFilter !== "none" ? T.cardSurface?.backdropFilter : undefined,
    WebkitBackdropFilter: T.cardSurface?.backdropFilter !== "none" ? T.cardSurface?.backdropFilter : undefined,
  };

  const SortBtn = ({ k, label }) => (
    <button
      type="button"
      onClick={() => setSort(k)}
      style={{
        padding: "5px 11px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
        background: sort === k ? T.text : "transparent", color: sort === k ? T.bg : T.textMuted,
        border: `1px solid ${sort === k ? T.text : T.border}`, borderRadius: 6, cursor: "pointer",
      }}
    >
      {label}
    </button>
  );

  const FilterBtn = ({ k }) => (
    <button
      type="button"
      onClick={() => setFilter(k)}
      style={{
        padding: "5px 11px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
        background: filter === k ? (CAT_COLORS[k] || T.text) : "transparent",
        color: filter === k ? T.bg : T.textMuted,
        border: `1px solid ${filter === k ? (CAT_COLORS[k] || T.text) : T.border}`, borderRadius: 6, cursor: "pointer",
      }}
    >
      {k}
    </button>
  );

  const totalTxCount = portfolio_posicoes.reduce((s, p) => s + (p.transacoes?.length || 0), 0);

  return (
    <PageShell gap={20}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <PageHeader
          eyebrow={`Carteira Normalizada v2 · ${posicoes.length} Ativos · Atualizado ${lastUpdate}`}
          title="PORTFÓLIO"
        />
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {refreshMsg && (
              <span style={{ fontSize: 11, color: refreshFailed.length ? T.amber : T.green, fontWeight: 600 }}>
                {refreshMsg}
              </span>
            )}
            <button
              type="button"
              onClick={() => handleRefresh(true)}
              disabled={refreshing}
              style={{
                padding: "9px 14px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
                background: T.bgCard, color: T.textSub, border: `1px solid ${T.border}`, borderRadius: T.radiusSm || 8,
                cursor: refreshing ? "wait" : "pointer", display: "flex", alignItems: "center", gap: 6,
              }}
            >
              <span style={{ display: "inline-block", animation: refreshing ? "spin 1s linear infinite" : "none" }}>↻</span>
              {refreshing ? "A atualizar..." : "Atualizar Cotações"}
            </button>
            <button
              type="button"
              onClick={() => setModalNovo(true)}
              style={{
                padding: "9px 16px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em",
                background: T.text, color: T.bg, border: "none", borderRadius: T.radiusSm || 8, cursor: "pointer",
              }}
            >
              + Novo Ativo
            </button>
        </div>
      </div>

      {refreshFailed.length > 0 && (
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12,
          background: `${T.amber}12`, border: `1px solid ${T.amber}40`, borderRadius: 10,
          padding: "8px 14px", fontSize: 11, color: T.textSub,
        }}>
          <span>
            <strong style={{ color: T.amber }}>Sem cotação em tempo real:</strong>{" "}
            {refreshFailed.join(", ")} — mantido último preço conhecido.
          </span>
          <button
            type="button"
            onClick={() => setRefreshFailed([])}
            aria-label="Fechar aviso de cotações"
            style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 13, fontWeight: 700, padding: "0 4px" }}
          >
            ×
          </button>
        </div>
      )}

      {/* ── SUB-ABAS UNIFORMIZADAS IMEDIATAMENTE ABAIXO DE PageHeader ── */}
      <VeltroTabs
        active={vista}
        onChange={setVista}
        tabs={[
          { id: "posicoes",   label: "Posições",           badge: posicoes.length || undefined },
          { id: "alocacao",   label: "Estratégia & Risco" },
          { id: "mercado",    label: "Mercado & DCA" },
          { id: "transacoes", label: "Transações",         badge: totalTxCount || undefined },
          { id: "irs",        label: "Fiscalidade PT" },
        ]}
      />

      {/* ══════════════════════════════════════════════════════════════════
          ABA 1: POSIÇÕES — COMMAND STRIP + TABELA + EVOLUÇÃO & EXPOSIÇÃO
         ══════════════════════════════════════════════════════════════════ */}
      {vista === "posicoes" && (
        <PortfolioPosicoesTab
          T={T}
          cardSurfaceStyle={cardSurfaceStyle}
          CAT_COLORS={CAT_COLORS}
          DraggableRow={DraggableRow}
          FilterBtn={FilterBtn}
          SortBtn={SortBtn}
          totais={totais}
          posicoes={posicoes}
          filtered={filtered}
          categorias={categorias}
          filter={filter}
          setFilter={setFilter}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          sort={sort}
          plColor={plColor}
          plSign={plSign}
          nextAction={nextAction}
          returnsMetrics={returnsMetrics}
          portfolioHealth={portfolioHealth}
          storeV2={storeV2}
          historicoData={historicoData}
          evolucaoChartRef={evolucaoChartRef}
          exposureMode={exposureMode}
          setExposureMode={setExposureMode}
          porCategoria={porCategoria}
          porGeografia={porGeografia}
          dndSensors={dndSensors}
          handleDragEnd={handleDragEnd}
          setAtivoSel={setAtivoSel}
          setModalNovo={setModalNovo}
          setVista={setVista}
        />
      )}

      {vista === "alocacao" && (
        <PortfolioEstrategiaTab
          T={T}
          cardSurfaceStyle={cardSurfaceStyle}
          formatEur={formatEur}
          storeV2={storeV2}
          portfolioHealth={portfolioHealth}
          bandRebalance={bandRebalance}
          editingStrategy={editingStrategy}
          setEditingStrategy={setEditingStrategy}
          strategyDraft={strategyDraft}
          setStrategyDraft={setStrategyDraft}
          handleSaveStrategy={handleSaveStrategy}
          aporteSmart={aporteSmart}
          setAporteSmart={setAporteSmart}
          showQuantAdvanced={showQuantAdvanced}
          setShowQuantAdvanced={setShowQuantAdvanced}
          portfolio_historico={portfolio_historico}
          portfolio_posicoes={portfolio_posicoes}
          posicoes={posicoes}
          totais={totais}
          sp_ret={sp_ret}
          plan={plan}
        />
      )}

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
                  <div className="v-num money-blur" style={{ fontSize: 22, fontWeight: 800, color: T.text }}>€{posInicial.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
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

      {/* ══════════════════════════════════════════════════════════════════
          ABA 5: FISCALIDADE PT (FIFO ART. 43.º CIRS · LEI 31/2024 · CRYPTO 365D)
         ══════════════════════════════════════════════════════════════════ */}
      {vista === "irs" && (
        <PortfolioFiscalidadeTab
          T={T}
          cardSurfaceStyle={cardSurfaceStyle}
          formatEur={formatEur}
          anoFiscal={anoFiscal}
          setAnoFiscal={setAnoFiscal}
          portfolio_posicoes={portfolio_posicoes}
          storeV2={storeV2}
          taxOpps={taxOpps}
          showLegalGuide={showLegalGuide}
          setShowLegalGuide={setShowLegalGuide}
          handleExportTaxCsv={handleExportTaxCsv}
        />
      )}

      {ativoSel && <DetalheAtivo pos={ativoSel} onClose={() => setAtivoSel(null)} onEdit={setModalEditar} onRemove={setModalRemover} onDCA={setDcaAtivo} onTransacoes={setModalTransacoes} T={T} />}
      {dcaAtivo && <DCAModal pos={dcaAtivo} onClose={() => setDcaAtivo(null)} />}
      {modalTransacoes && <ModalTransacoes ativo={modalTransacoes} initialValorEur={alocarValor} outrosAtivos={portfolio_posicoes.filter(p => p.id !== modalTransacoes.id)} onSave={(txs, swaps) => { setAlocarValor(null); handleSaveTransacoes(modalTransacoes.id, txs, swaps); }} onClose={() => { setAlocarValor(null); setModalTransacoes(null); }} />}
      {alocarPick && (() => {
        const isCrypto = p => (p.categoria || "").toLowerCase() === "crypto";
        const lista = portfolio_posicoes.filter(p => p.ticker !== "USDC-EUR" && (alocarPick.tipo === "crypto" ? isCrypto(p) : !isCrypto(p)));
        return (
          <div onClick={() => setAlocarPick(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
            <div {...alocarDialogProps} onClick={e => e.stopPropagation()} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: 24, width: 420, maxHeight: "80vh", overflowY: "auto" }}>
              <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.08em" }}>Alocar capital disponível</div>
              <div className="v-num money-blur" style={{ fontSize: 22, fontWeight: 800, color: T.text, margin: "6px 0 4px" }}>{formatEur(alocarPick.valor)}</div>
              <div style={{ fontSize: 11, color: T.textSub, marginBottom: 10 }}>Escolhe o ativo. O valor fica pré-preenchido — revê preço e quantidade antes de guardar.</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {lista.map(p => (
                  <button key={p.id} type="button" onClick={() => { setAlocarValor(alocarPick.valor); setModalTransacoes(p); setAlocarPick(null); }}
                    style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", background: T.bg, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer", fontSize: 12 }}>
                    <span><strong>{p.nome}</strong> <span style={{ color: T.textSub }}>({p.ticker})</span></span>
                    <span className="v-num" style={{ color: T.textSub }}>€{Number(p.precoActual || 0).toLocaleString("pt-PT", { maximumFractionDigits: 2 })}</span>
                  </button>
                ))}
                {lista.length === 0 && <div style={{ fontSize: 12, color: T.textSub }}>Sem ativos nesta categoria.</div>}
              </div>
              <button type="button" onClick={() => setAlocarPick(null)} style={{ marginTop: 16, width: "100%", padding: 10, fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer" }}>Cancelar</button>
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
