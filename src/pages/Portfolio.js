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
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* 1. Executive 4-KPI Command Strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            {/* KPI 1: Património */}
            <div style={{ ...cardSurfaceStyle, padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.textMuted }}>
                Património de Mercado
              </div>
              <div className="v-num font-syne money-blur" style={{ fontSize: 28, fontWeight: 800, color: T.text, letterSpacing: "-0.02em" }}>
                {ff(totais.current)}
              </div>
              <div style={{ fontSize: 11, color: T.textSub }}>
                Capital investido: <strong className="v-num money-blur" style={{ color: T.text }}>{ff(totais.invested)}</strong>
              </div>
            </div>

            {/* KPI 2: Retorno TWR/MWR & P&L */}
            <div style={{ ...cardSurfaceStyle, padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.textMuted }}>
                  Retorno &amp; P&amp;L Latente
                </span>
                <Badge color={plColor} filled>{plSign}{totais.pct.toFixed(2)}%</Badge>
              </div>
              <div className="v-num font-syne money-blur" style={{ fontSize: 26, fontWeight: 800, color: plColor, letterSpacing: "-0.02em" }}>
                {plSign}{ff(totais.pl)}
              </div>
              <div style={{ display: "flex", gap: 12, fontSize: 11, color: T.textSub, flexWrap: "wrap" }}>
                <span>TWR: <strong className="v-num" style={{ color: returnsMetrics.twrPct >= 0 ? T.green : T.rose }}>{returnsMetrics.twrPct >= 0 ? "+" : ""}{returnsMetrics.twrPct.toFixed(1)}%</strong></span>
                <span>MWR: <strong className="v-num" style={{ color: returnsMetrics.mwrPct >= 0 ? T.green : T.rose }}>{returnsMetrics.mwrPct >= 0 ? "+" : ""}{returnsMetrics.mwrPct.toFixed(1)}%</strong></span>
                <span>Max DD: <strong className="v-num" style={{ color: T.amber }}>-{Math.abs(Number(returnsMetrics.maxDrawdownPct || 0)).toFixed(1)}%</strong></span>
              </div>
            </div>

            {/* KPI 3: Saúde Estrutural */}
            <div style={{ ...cardSurfaceStyle, padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.textMuted }}>
                  Saúde Estrutural
                </span>
                <Badge color={portfolioHealth.score >= 75 ? T.green : portfolioHealth.score >= 50 ? T.amber : T.rose} filled>
                  {portfolioHealth.grade}
                </Badge>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span className="v-num font-syne" style={{ fontSize: 28, fontWeight: 800, color: T.text }}>{portfolioHealth.score}</span>
                <span style={{ fontSize: 12, color: T.textMuted }}>/100</span>
                <span style={{ fontSize: 11, color: T.textSub, marginLeft: "auto" }}>1/HHI: <strong className="v-num" style={{ color: T.text }}>{Number(portfolioHealth.effectivePositions || 0).toFixed(1)}</strong></span>
              </div>
              <div style={{ fontSize: 11, color: T.textSub, display: "flex", justifyContent: "space-between" }}>
                <span>Drift máx: <strong className="v-num" style={{ color: T.text }}>{Number(portfolioHealth.maxDriftPct || 0).toFixed(1)}%</strong></span>
                <button type="button" onClick={() => setVista("alocacao")} style={{ background: "none", border: "none", color: T.cyan, fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0 }}>
                  Diagnóstico →
                </button>
              </div>
            </div>

            {/* KPI 4: Próxima Ação */}
            <div style={{ ...cardSurfaceStyle, padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8, borderColor: `${nextAction.color}40` }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: nextAction.color }}>
                Próxima Ação Recomendada
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, color: T.text, lineHeight: 1.25 }}>
                {nextAction.title}
              </div>
              <div style={{ fontSize: 11, color: T.textSub, lineHeight: 1.4 }}>
                {nextAction.detail}
              </div>
              <div>
                <button
                  type="button"
                  onClick={nextAction.onClick}
                  style={{
                    padding: "5px 10px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em",
                    background: `${nextAction.color}18`, color: nextAction.color, border: `1px solid ${nextAction.color}40`,
                    borderRadius: 6, cursor: "pointer",
                  }}
                >
                  {nextAction.cta}
                </button>
              </div>
            </div>
          </div>

          {/* 2. Barra Interativa de Alocação por Classe */}
          {porCategoria.length > 0 && totais.current > 0 && (
            <div style={{ ...cardSurfaceStyle, padding: "14px 20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.textMuted }}>
                  Alocação Real (clica numa classe para filtrar)
                </span>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                  {porCategoria.map(c => {
                    const pct = (c.value / totais.current) * 100;
                    const active = filter === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setFilter(active ? "Todos" : c.name)}
                        style={{
                          display: "flex", alignItems: "center", gap: 6, background: "none", border: "none",
                          cursor: "pointer", padding: 0, opacity: filter === "Todos" || active ? 1 : 0.45,
                        }}
                      >
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: c.color }} />
                        <span style={{ fontSize: 11, fontWeight: 700, color: T.text }}>{c.name}</span>
                        <span className="v-num" style={{ fontSize: 11, color: T.textSub }}>{pct.toFixed(1)}%</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div style={{ display: "flex", height: 8, borderRadius: 999, overflow: "hidden", background: T.bgElevated, gap: 2 }}>
                {porCategoria.map(c => {
                  const pct = (c.value / totais.current) * 100;
                  return (
                    <div
                      key={c.name}
                      onClick={() => setFilter(filter === c.name ? "Todos" : c.name)}
                      title={`${c.name}: ${pct.toFixed(1)}%`}
                      style={{
                        width: `${Math.max(pct, 1.5)}%`, background: c.color, cursor: "pointer",
                        opacity: filter === "Todos" || filter === c.name ? 1 : 0.3,
                        transition: "opacity 0.2s",
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Tabela de Posições */}
          <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                {categorias.map(c => <FilterBtn key={c} k={c} />)}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Pesquisar nome, ticker, ISIN ou geografia..."
                  style={{
                    padding: "6px 12px", fontSize: 11, background: T.bgInput, color: T.text,
                    border: `1px solid ${T.border}`, borderRadius: 8, outline: "none", minWidth: 210,
                  }}
                />
                <SortBtn k="valor" label="Valor" />
                <SortBtn k="pl" label="P&L €" />
                <SortBtn k="pct" label="P&L %" />
                <SortBtn k="change" label="24h" />
                <SortBtn k="manual" label="Manual" />
              </div>
            </div>

            {posicoes.length === 0 ? (
              <EmptyState
                icon="📊"
                title="Ainda não tens posições na carteira"
                text="Adiciona o teu primeiro ETF, ação ou criptoativo para ativar o acompanhamento de mercado, TWR/MWR, bandas de rebalanceamento e FIFO fiscal PT."
                action={{ label: "+ Adicionar Posição", onClick: () => setModalNovo(true) }}
              />
            ) : filtered.length === 0 ? (
              <div style={{ padding: "28px 16px", textAlign: "center", fontSize: 12, color: T.textSub }}>
                Nenhuma posição corresponde ao filtro ou pesquisa atual.
              </div>
            ) : (
              <DndContext sensors={dndSensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={filtered.map(p => p.id)} strategy={verticalListSortingStrategy}>
                  <div style={{ overflowX: "auto" }}>
                    <TableHeader
                      gridTemplateColumns="minmax(190px, 2.2fr) minmax(90px, 0.9fr) minmax(95px, 1fr) minmax(95px, 1fr) minmax(105px, 1.1fr) minmax(115px, 1.2fr) minmax(76px, 0.8fr)"
                      columns={["Ativo", "Peso", "Preço Médio", "Preço Atual", "Valor Atual", "P&L Latente", "24h"]}
                    />
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                      {filtered.map(pos => {
                        const peso = totais.current > 0 ? (pos.current / totais.current) * 100 : 0;
                        const alerta = getAlerta(pos);
                        const catCor = CAT_COLORS[pos.categoria] || T.textSub;
                        const rowPlColor = pos.pl >= 0 ? T.green : T.rose;
                        const chColor = pos.change24 >= 0 ? T.green : T.rose;
                        return (
                          <DraggableRow key={pos.id} id={pos.id} dragEnabled={sort === "manual"} dragHandleColor={T.textMuted}>
                            <TableRow
                              gridTemplateColumns="minmax(190px, 2.2fr) minmax(90px, 0.9fr) minmax(95px, 1fr) minmax(95px, 1fr) minmax(105px, 1.1fr) minmax(115px, 1.2fr) minmax(76px, 0.8fr)"
                              onClick={() => setAtivoSel(pos)}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{pos.nome}</span>
                                  <Badge color={catCor}>{pos.categoria}</Badge>
                                  {alerta && <Badge color={alerta.cor} filled>{alerta.label}</Badge>}
                                </div>
                                <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>
                                  {pos.ticker} · {pos.geografia || "Global"}{pos.isin ? ` · ${pos.isin}` : ""}
                                </div>
                              </div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                <span className="v-num" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>
                                  {peso.toFixed(1)}%
                                  {pos.alvoPct != null && <span style={{ fontSize: 10, color: T.textMuted, fontWeight: 500 }}> / {pos.alvoPct}%</span>}
                                </span>
                                <div style={{ height: 4, borderRadius: 2, background: T.bgElevated, overflow: "hidden" }}>
                                  <div style={{ width: `${Math.min(peso, 100)}%`, height: "100%", background: catCor }} />
                                </div>
                              </div>
                              <div className="v-num money-blur" style={{ fontSize: 12, color: T.textSub }}>
                                €{Number(pos.precoMedio || 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                              </div>
                              <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>
                                €{Number(pos.precoActual || 0).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                              </div>
                              <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.text }}>
                                {ff(pos.current)}
                              </div>
                              <div style={{ display: "flex", flexDirection: "column" }}>
                                <span className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: rowPlColor }}>
                                  {pos.pl >= 0 ? "+" : ""}{ff(pos.pl)}
                                </span>
                                <span className="v-num" style={{ fontSize: 10, color: rowPlColor }}>
                                  {pos.pct >= 0 ? "+" : ""}{pos.pct.toFixed(2)}%
                                </span>
                              </div>
                              <div className="v-num" style={{ fontSize: 11, fontWeight: 700, color: chColor }}>
                                {pos.change24 >= 0 ? "▲" : "▼"} {fmtPctSafe(pos.change24)}
                              </div>
                            </TableRow>
                          </DraggableRow>
                        );
                      })}
                    </div>
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>

          {/* 4. Evolução Histórica (Snapshots v2) + Exposição por Classe/Geografia */}
          {posicoes.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
              <div ref={evolucaoChartRef} style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.textMuted }}>
                      Evolução Patrimonial (Snapshots v2)
                    </div>
                    <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                      {storeV2.snapshots.length} registos · TWR {returnsMetrics.twrPct >= 0 ? "+" : ""}{returnsMetrics.twrPct.toFixed(1)}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => exportChartAsPng(evolucaoChartRef, "veltro-evolucao-portfolio.png")}
                    style={{ padding: "5px 10px", fontSize: 10, fontWeight: 700, background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 6, cursor: "pointer" }}
                  >
                    PNG
                  </button>
                </div>
                {historicoData.length >= 2 ? (
                  <div style={{ width: "100%", height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={historicoData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        {renderAreaGradients([{ id: "portValGrad", color: T.cyan }])}
                        <CartesianGrid {...getChartGridProps(T)} />
                        <XAxis dataKey="label" {...getXAxisProps(T)} />
                        <YAxis {...getYAxisProps(T, (v) => fmt(v))} />
                        <Tooltip cursor={getCursorProps(T)} content={<VeltroChartTooltip T={T} />} />
                        <Area type="monotone" dataKey="Valor" name="Valor de Mercado" stroke={T.cyan} strokeWidth={2.2} fill="url(#portValGrad)" activeDot={getActiveDot(T.cyan)} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div style={{ padding: "48px 16px", textAlign: "center", fontSize: 12, color: T.textSub }}>
                    Os snapshots diários serão acumulados automaticamente a cada atualização de cotações.
                  </div>
                )}
              </div>

              <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.textMuted }}>
                    Onde Estou Exposto
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {[
                      { id: "classe", label: "Por Classe" },
                      { id: "geografia", label: "Por Geografia" },
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setExposureMode(opt.id)}
                        style={{
                          padding: "4px 10px", fontSize: 10, fontWeight: 700, textTransform: "uppercase",
                          background: exposureMode === opt.id ? T.text : "transparent",
                          color: exposureMode === opt.id ? T.bg : T.textSub,
                          border: `1px solid ${exposureMode === opt.id ? T.text : T.border}`, borderRadius: 6, cursor: "pointer",
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {(exposureMode === "classe" ? porCategoria : porGeografia).map(item => {
                    const pct = totais.current > 0 ? (item.value / totais.current) * 100 : 0;
                    return (
                      <div key={item.name}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                          <span style={{ fontWeight: 700, color: T.text }}>{item.name}</span>
                          <span className="v-num" style={{ color: T.textSub }}>
                            <strong className="money-blur" style={{ color: T.text }}>{ff(item.value)}</strong> · {pct.toFixed(1)}%
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 999, background: T.bgElevated, overflow: "hidden" }}>
                          <div style={{ width: `${Math.min(pct, 100)}%`, height: "100%", background: item.color, borderRadius: 999 }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 2: ESTRATÉGIA & RISCO (PROGRESSIVE DISCLOSURE EM 3 NÍVEIS)
         ══════════════════════════════════════════════════════════════════ */}
      {vista === "alocacao" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* NÍVEL 1: Diagnóstico Estrutural + Bandas de Rebalanceamento & Smart Aporte */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 16 }}>
            {/* Card 1A: Raio-X & Saúde Estrutural */}
            <div style={{ ...cardSurfaceStyle, padding: "22px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.cyan }}>
                    Raio-X &amp; Saúde Estrutural
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginTop: 4 }}>
                    Qualidade e Concentração da Carteira
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="v-num font-syne" style={{ fontSize: 28, fontWeight: 800, color: portfolioHealth.score >= 75 ? T.green : portfolioHealth.score >= 50 ? T.amber : T.rose }}>
                    {portfolioHealth.score}<span style={{ fontSize: 12, color: T.textMuted }}>/100</span>
                  </div>
                  <Badge color={portfolioHealth.score >= 75 ? T.green : portfolioHealth.score >= 50 ? T.amber : T.rose} filled>
                    {portfolioHealth.grade}
                  </Badge>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                {[
                  { label: "Diversif. (1/HHI)", value: `${Number(portfolioHealth.effectivePositions || 0).toFixed(1)} ativos` },
                  { label: "Top-1 Ativo", value: `${Number(portfolioHealth.maxWeightPct || 0).toFixed(1)}%` },
                  { label: "Exposição USD", value: `${Number(portfolioHealth.usdExposurePct || 0).toFixed(1)}%` },
                ].map((m, i) => (
                  <div key={i} style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textMuted }}>{m.label}</div>
                    <div className="v-num" style={{ fontSize: 14, fontWeight: 800, color: T.text, marginTop: 4 }}>{m.value}</div>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(!portfolioHealth.actions || portfolioHealth.actions.length === 0) ? (
                  <div style={{ fontSize: 12, color: T.green, background: `${T.green}12`, border: `1px solid ${T.green}30`, borderRadius: 10, padding: "10px 14px" }}>
                    ✓ Sem alertas estruturais críticos — concentração, câmbio e drift sob controlo.
                  </div>
                ) : (
                  portfolioHealth.actions.map((act, idx) => (
                    <div key={idx} style={{ background: `${T.amber}10`, border: `1px solid ${T.amber}35`, borderRadius: 10, padding: "10px 14px", fontSize: 11, color: T.textSub, lineHeight: 1.45 }}>
                      • {act}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Card 1B: Bandas de Rebalanceamento & Smart Aporte sem IRS */}
            <div style={{ ...cardSurfaceStyle, padding: "22px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.purple }}>
                    Rebalanceamento por Bandas (±{storeV2.strategy.bandaToleranciaPct}%)
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginTop: 4 }}>
                    Smart Aporte sem Vender (Zero IRS)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!editingStrategy) {
                      setStrategyDraft(JSON.parse(JSON.stringify(storeV2.strategy)));
                      setEditingStrategy(true);
                    } else {
                      setEditingStrategy(false);
                    }
                  }}
                  style={{
                    padding: "6px 12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
                    background: editingStrategy ? `${T.rose}18` : T.bgElevated, color: editingStrategy ? T.rose : T.text,
                    border: `1px solid ${editingStrategy ? T.rose : T.border}`, borderRadius: 8, cursor: "pointer",
                  }}
                >
                  {editingStrategy ? "Cancelar" : "⚙ Configurar Bandas"}
                </button>
              </div>

              {editingStrategy && strategyDraft ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12, background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 12, padding: 14 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Banda ± (%)</label>
                      <input
                        type="number" min="1" max="25"
                        value={strategyDraft.bandaToleranciaPct}
                        onChange={e => setStrategyDraft(d => ({ ...d, bandaToleranciaPct: Number(e.target.value) || 5 }))}
                        style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Cap Ativo (%)</label>
                      <input
                        type="number" min="5" max="100"
                        value={strategyDraft.capAtivoPct}
                        onChange={e => setStrategyDraft(d => ({ ...d, capAtivoPct: Number(e.target.value) || 25 }))}
                        style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Cap Crypto (%)</label>
                      <input
                        type="number" min="0" max="100"
                        value={strategyDraft.capCryptoPct}
                        onChange={e => setStrategyDraft(d => ({ ...d, capCryptoPct: Number(e.target.value) || 20 }))}
                        style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                      />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8 }}>
                    {Object.entries(strategyDraft.alvosPorClasse || {}).map(([cls, val]) => (
                      <div key={cls}>
                        <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Alvo {cls} (%)</label>
                        <input
                          type="number" min="0" max="100"
                          value={val}
                          onChange={e => setStrategyDraft(d => ({
                            ...d,
                            alvosPorClasse: { ...d.alvosPorClasse, [cls]: Number(e.target.value) || 0 },
                          }))}
                          style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveStrategy}
                    style={{
                      padding: "9px 14px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em",
                      background: T.text, color: T.bg, border: "none", borderRadius: 8, cursor: "pointer",
                    }}
                  >
                    Guardar Estratégia
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 11, color: T.textSub }}>Aporte mensal a distribuir (€):</span>
                    <input
                      type="number" min="0" step="50"
                      value={aporteSmart}
                      onChange={e => setAporteSmart(e.target.value)}
                      style={{
                        width: 110, padding: "6px 10px", fontSize: 12, fontWeight: 700,
                        background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8,
                      }}
                    />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {bandRebalance.rows.map(row => {
                      const cor = !row.foraBanda ? T.green : row.estado === "reduzir" ? T.rose : T.amber;
                      const label = !row.foraBanda ? "Na Banda" : row.estado === "reduzir" ? "Acima da Banda" : "Abaixo da Banda";
                      const smartVal = (bandRebalance.aportePlan || []).find(a => a.categoria === row.categoria)?.valor || 0;
                      return (
                        <div key={row.categoria} style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 14px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <span style={{ fontSize: 12, fontWeight: 800, color: T.text }}>{row.categoria}</span>
                              <Badge color={cor}>{label}</Badge>
                            </div>
                            <span className="v-num" style={{ fontSize: 12, color: T.textSub }}>
                              <strong style={{ color: T.text }}>{Number(row.pesoAtual || 0).toFixed(1)}%</strong> / {Number(row.alvoPct || 0).toFixed(1)}%
                              <span style={{ color: cor, marginLeft: 6 }}>({Number(row.desvioPp || 0) >= 0 ? "+" : ""}{Number(row.desvioPp || 0).toFixed(1)}%)</span>
                            </span>
                          </div>
                          {smartVal > 0 && (
                            <div style={{ fontSize: 11, color: T.cyan, marginTop: 6, fontWeight: 700 }}>
                              → Alocar <span className="v-num money-blur">{formatEur(smartVal)}</span> do próximo aporte aqui
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* NÍVEL 2: Core vs Satélite + Stress Test de Choques */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 16 }}>
            <CoreSatellite posicoes={posicoes} />

            <div style={{ ...cardSurfaceStyle, padding: "22px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.rose }}>
                  Stress Test de Cenários Extremos
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: T.text, marginTop: 4 }}>
                  Impacto Estimado na Tua Carteira Atual
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                {[
                  { nome: "Correção Global", desc: "Ações/ETF -20% · Crypto -30%", eq: -0.20, cr: -0.30 },
                  { nome: "Bear Market Severo", desc: "Ações/ETF -40% · Crypto -55%", eq: -0.40, cr: -0.55 },
                  { nome: "Inverno Crypto", desc: "Ações/ETF -5% · Crypto -65%", eq: -0.05, cr: -0.65 },
                  { nome: "Choque Cambial USD", desc: "Ativos USD -15% face ao EUR", usdOnly: -0.15 },
                ].map(sc => {
                  const perda = posicoes.reduce((s, p) => {
                    if (sc.usdOnly) {
                      const isUsd = (p.moeda || "").toUpperCase() === "USD" || p.geografia === "EUA";
                      return s + (isUsd ? p.current * sc.usdOnly : 0);
                    }
                    const isCr = (p.categoria || "").toLowerCase() === "crypto";
                    return s + p.current * (isCr ? sc.cr : sc.eq);
                  }, 0);
                  const posChoque = Math.max(0, totais.current + perda);
                  const pctImpact = totais.current > 0 ? (perda / totais.current) * 100 : 0;
                  return (
                    <div key={sc.nome} style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px" }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: T.text }}>{sc.nome}</div>
                      <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>{sc.desc}</div>
                      <div className="v-num money-blur" style={{ fontSize: 16, fontWeight: 800, color: T.rose, marginTop: 8 }}>
                        {ff(perda)} <span style={{ fontSize: 11 }}>({pctImpact.toFixed(1)}%)</span>
                      </div>
                      <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>
                        Saldo após choque: <strong className="v-num money-blur" style={{ color: T.text }}>{ff(posChoque)}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* NÍVEL 3: Progressive Disclosure — Análise Quantitativa Avançada */}
          <div style={{ ...cardSurfaceStyle, padding: "16px 22px" }}>
            <button
              type="button"
              onClick={() => setShowQuantAdvanced(v => !v)}
              style={{
                width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center",
                background: "transparent", border: "none", padding: 0, cursor: "pointer",
              }}
            >
              <div style={{ textAlign: "left" }}>
                <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                  Análise Quantitativa Avançada
                </div>
                <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                  Contribuição FIRE, Volatilidade/Sharpe, Fronteira Eficiente, Distribuição P&amp;L e Benchmark S&amp;P 500
                </div>
              </div>
              <Badge color={T.cyan}>{showQuantAdvanced ? "▲ Ocultar" : "▼ Expandir"}</Badge>
            </button>

            {showQuantAdvanced && (
              <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 18, paddingTop: 18, borderTop: `1px solid ${T.border}` }}>
                <FIREContributionTable portfolio_posicoes={posicoes} sp_ret={sp_ret} fire_n1={plan?.fire_n1 || 300000} />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
                  <RiskPanel portfolio_posicoes={posicoes} portfolio_historico={portfolio_historico} totalCurrent={totais.current} />
                  <PLDistribution portfolio_posicoes={posicoes} />
                </div>
                <EfficientFrontierChart portfolio_posicoes={posicoes} portfolio_historico={portfolio_historico} sp_ret={sp_ret} />
                <BenchmarkChart portfolio_historico={portfolio_historico} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          ABA 3: MERCADO & DCA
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
      {vista === "irs" && (() => {
        const anos = [...new Set(portfolio_posicoes.flatMap(p => (p.transacoes || []).map(t => Number((t.data || "").slice(0, 4))).filter(Boolean)))].sort((a, b) => b - a);
        if (!anos.includes(new Date().getFullYear())) anos.unshift(new Date().getFullYear());
        const disposalsAno = (storeV2.realizedDisposals || []).filter(d => d.anoFiscal === anoFiscal && !d.deferred);
        const linhasAnexoG = disposalsAno.filter(d => d.anexo === "G");
        const linhasAnexoG1 = disposalsAno.filter(d => d.anexo === "G1");
        const saldoRealizadoG = linhasAnexoG.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizadoG1 = linhasAnexoG1.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizado = saldoRealizadoG;
        const impostoLatenteTotal = storeV2.taxLots.reduce((s, l) => s + (l.impostoEstimado || 0), 0);
        const lotesIsentosCrypto = storeV2.taxLots.filter(l => l.isento365d);
        const ganhoIsentoCrypto = lotesIsentosCrypto.reduce((s, l) => s + Math.max(0, l.maisValiaLatente), 0);

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Barra Superior Fiscal */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div style={{ fontSize: 12, color: T.textSub, maxWidth: 640, lineHeight: 1.5 }}>
                Motor fiscal português baseado em <strong style={{ color: T.text }}>lotes FIFO (Art. 43.º CIRS)</strong>, isenção de criptoativos ≥ 365 dias (Art. 10.º n.º 22) e reduções de longo prazo da <strong style={{ color: T.text }}>Lei n.º 31/2024</strong>.
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <DarkDropdown
                  value={anoFiscal}
                  onChange={v => setAnoFiscal(Number(v))}
                  options={anos.map(a => ({ value: a, label: `Ano fiscal ${a}` }))}
                  buttonStyle={{ padding: "8px 12px", fontSize: 12, minWidth: 145 }}
                />
                <button
                  type="button"
                  onClick={handleExportTaxCsv}
                  style={{
                    padding: "8px 14px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em",
                    background: T.bgCard, color: T.cyan, border: `1px solid ${T.cyan}45`, borderRadius: 8, cursor: "pointer",
                  }}
                >
                  ⬇ Exportar Dossier FIFO (CSV)
                </button>
              </div>
            </div>

            {/* Executive 4-KPI Tax Strip */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
              {[
                { label: `Saldo Tributável Anexo G (${anoFiscal})`, value: `${saldoRealizado >= 0 ? "+" : ""}${formatEur(saldoRealizado)}`, color: saldoRealizado >= 0 ? T.green : T.rose, sub: `${linhasAnexoG.length} Anexo G · ${linhasAnexoG1.length} Anexo G1 (isento)` },
                { label: "Imposto Latente (FIFO)", value: formatEur(impostoLatenteTotal), color: T.amber, sub: `${storeV2.taxLots.length} lotes abertos avaliados` },
                { label: "Crypto Isento (0% ≥365d)", value: formatEur(ganhoIsentoCrypto), color: T.green, sub: `${lotesIsentosCrypto.length} lotes elegíveis` },
                { label: "Poupança Tax-Loss Harvesting", value: formatEur(taxOpps.totalPotentialTaxOffset || 0), color: T.cyan, sub: `${taxOpps.harvesting.length} posições em menos-valia` },
              ].map((k, idx) => (
                <div key={idx} style={{ ...cardSurfaceStyle, padding: "16px 20px" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textMuted, marginBottom: 6 }}>{k.label}</div>
                  <div className="v-num font-syne money-blur" style={{ fontSize: 22, fontWeight: 800, color: k.color }}>{k.value}</div>
                  <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>{k.sub}</div>
                </div>
              ))}
            </div>

            {/* 2-Column Actionable Tax Opportunities */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
              <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.cyan, marginBottom: 10 }}>
                  Tax-Loss Harvesting (Compensação IRS)
                </div>
                {taxOpps.harvesting.length === 0 ? (
                  <div style={{ fontSize: 12, color: T.textSub }}>Sem posições em menos-valia elegíveis para compensação fiscal neste momento.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {taxOpps.harvesting.map(h => (
                      <div key={h.ticker} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10 }}>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{h.nome} <span style={{ color: T.textMuted }}>({h.ticker})</span></div>
                          <div style={{ fontSize: 10, color: T.textSub }}>Menos-valia: <span className="v-num money-blur" style={{ color: T.rose }}>{formatEur(h.perdaLatente)}</span></div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 800, color: T.green }}>+{formatEur((h.poupancaIrs28 || 0))}</div>
                          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>
                            {h.bolsaFiscal} · {h.poupancaIrs28 > 0 ? "Abate imediato" : "Reporte 5a (englob.)"}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {taxOpps.avisoEnglobamento && (
                  <div style={{ fontSize: 10, color: T.textMuted, marginTop: 10, lineHeight: 1.45 }}>
                    {taxOpps.avisoEnglobamento}
                  </div>
                )}
              </div>

              <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.green, marginBottom: 10 }}>
                  Próximas Janelas Fiscais (≤ 180 dias)
                </div>
                {(taxOpps.upcomingWindows || []).length === 0 ? (
                  <div style={{ fontSize: 12, color: T.textSub }}>Nenhum lote entra numa nova faixa de redução fiscal nos próximos 180 dias.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {(taxOpps.upcomingWindows || []).map((j, idx) => (
                      <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10 }}>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{j.nome}</div>
                          <div style={{ fontSize: 10, color: T.textSub }}>{j.categoria} → <strong style={{ color: T.green }}>{j.marco}</strong></div>
                        </div>
                        <Badge color={T.cyan} filled>em {j.diasRestantes}d</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Tabela de Lotes Fiscais FIFO */}
            <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                    Lotes Fiscais Abertos (FIFO · Art. 43.º CIRS)
                  </div>
                  <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                    Cada compra gera um lote independente abatido por ordem cronológica nas vendas.
                  </div>
                </div>
                <Badge color={T.purple}>{storeV2.taxLots.length} lotes</Badge>
              </div>
              {storeV2.taxLots.length === 0 ? (
                <div style={{ padding: "24px 12px", textAlign: "center", fontSize: 12, color: T.textSub }}>
                  Sem lotes abertos. Adiciona uma posição ou regista transações de compra.
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <TableHeader
                    gridTemplateColumns="minmax(140px, 1.5fr) 92px 80px 92px 96px 104px minmax(135px, 1.4fr) 92px"
                    columns={["Ativo", "Aquisição", "Qtd", "Custo Unit.", "Valor Atual", "P&L Latente", "Regime PT", "IRS Est."]}
                  />
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                    {storeV2.taxLots.map(lot => (
                      <TableRow
                        key={lot.lotId}
                        gridTemplateColumns="minmax(140px, 1.5fr) 92px 80px 92px 96px 104px minmax(135px, 1.4fr) 92px"
                      >
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{lot.nome}</div>
                          <div style={{ fontSize: 10, color: T.textMuted }}>{lot.ticker} · {lot.diasDetencao}d</div>
                        </div>
                        <div className="v-num" style={{ fontSize: 11, color: T.textSub }}>{lot.dataCompra}</div>
                        <div className="v-num" style={{ fontSize: 11, color: T.text }}>{Number(lot.quantidadeRemanescente).toLocaleString("pt-PT", { maximumFractionDigits: 4 })}</div>
                        <div className="v-num money-blur" style={{ fontSize: 11, color: T.textSub }}>{formatEur(lot.precoUnitario)}</div>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{formatEur(lot.valorAtual)}</div>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: lot.maisValiaLatente >= 0 ? T.green : T.rose }}>
                          {lot.maisValiaLatente >= 0 ? "+" : ""}{formatEur(lot.maisValiaLatente)}
                        </div>
                        <div>
                          <Badge color={lot.taxaIrsAplicavel === 0 ? T.green : lot.taxaIrsAplicavel < 0.28 ? T.cyan : T.amber}>
                            {lot.regimeLabel}
                          </Badge>
                        </div>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: lot.impostoEstimado > 0 ? T.amber : T.green }}>
                          {formatEur(lot.impostoEstimado)}
                        </div>
                      </TableRow>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Vendas Realizadas no Ano — Anexo G (Tributável FIFO) */}
            <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text, marginBottom: 12 }}>
                Alienações Tributáveis em {anoFiscal} — Anexo G (FIFO · Art. 43.º CIRS)
              </div>
              {linhasAnexoG.length === 0 ? (
                <div style={{ fontSize: 12, color: T.textSub }}>Sem alienações tributáveis (Anexo G) no ano fiscal {anoFiscal}.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {linhasAnexoG.map((l) => (
                    <div key={l.disposalId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{l.nome}</span>
                        <span style={{ fontSize: 11, color: T.textMuted, marginLeft: 8 }}>
                          Compra {l.dataCompra} → Venda {l.dataVenda} · Qtd {Number(l.quantidade).toLocaleString("pt-PT", { maximumFractionDigits: 6 })} · {l.regimeLabel}
                        </span>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 800, color: l.ganho >= 0 ? T.green : T.rose }}>
                          {l.ganho >= 0 ? "+" : ""}{formatEur(l.ganho)}
                        </div>
                        {l.impostoEstimado > 0 && (
                          <div className="v-num money-blur" style={{ fontSize: 10, color: T.amber }}>
                            IRS est.: {formatEur(l.impostoEstimado)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Vendas Realizadas no Ano — Anexo G1 (Cripto ≥ 365d Isento) */}
            {linhasAnexoG1.length > 0 && (
              <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green }}>
                    Alienações Isentas em {anoFiscal} — Anexo G1 (Cripto ≥ 365d · Art. 10.º n.º 22 CIRS)
                  </div>
                  <Badge color={T.green} filled>Total: {saldoRealizadoG1 >= 0 ? "+" : ""}{formatEur(saldoRealizadoG1)}</Badge>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {linhasAnexoG1.map((l) => (
                    <div key={l.disposalId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{l.nome}</span>
                        <span style={{ fontSize: 11, color: T.textMuted, marginLeft: 8 }}>
                          Compra {l.dataCompra} → Venda {l.dataVenda} ({l.diasDetencao}d) · Qtd {Number(l.quantidade).toLocaleString("pt-PT", { maximumFractionDigits: 6 })}
                        </span>
                      </div>
                      <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 800, color: T.green }}>
                        {l.ganho >= 0 ? "+" : ""}{formatEur(l.ganho)} · 0% IRS
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guia Legal Colapsável */}
            <div style={{ ...cardSurfaceStyle, padding: "14px 20px" }}>
              <button
                type="button"
                onClick={() => setShowLegalGuide(v => !v)}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "transparent", border: "none", padding: 0, cursor: "pointer" }}
              >
                <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                  ⚖️ Guia Legal de Critérios IRS Categoria G (Portugal)
                </span>
                <Badge color={T.textSub}>{showLegalGuide ? "▲ Ocultar" : "▼ Consultar"}</Badge>
              </button>
              {showLegalGuide && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16, fontSize: 11, color: T.textSub, lineHeight: 1.6, marginTop: 14, paddingTop: 14, borderTop: `1px solid ${T.border}` }}>
                  <div>
                    <strong style={{ color: T.text }}>1. Criptoativos (Art. 10.º n.º 22 CIRS)</strong>
                    <ul style={{ paddingLeft: 16, margin: "6px 0 0" }}>
                      <li><strong style={{ color: T.green }}>Isenção ≥ 365 dias</strong>: Mais-valias de cripto detido há 1 ano ou mais pagam 0% de IRS.</li>
                      <li><strong style={{ color: T.cyan }}>Permutas Crypto-to-Crypto</strong>: Não tributam imediatamente; transportam o custo e a antiguidade.</li>
                      <li><strong>Menos de 365 dias</strong>: Taxa autónoma de 28% na alienação para fiat.</li>
                    </ul>
                  </div>
                  <div>
                    <strong style={{ color: T.text }}>2. Ações &amp; ETFs (Lei n.º 31/2024 · Art. 43.º n.º 5 CIRS)</strong>
                    <ul style={{ paddingLeft: 16, margin: "6px 0 0" }}>
                      <li><strong>&lt; 2 anos</strong>: 28,0% · <strong>2–5 anos</strong>: 25,2% (10% isento) · <strong>5–8 anos</strong>: 22,4% (20% isento) · <strong style={{ color: T.green }}>≥ 8 anos</strong>: 19,6% (30% isento).</li>
                      <li><em>FIFO obrigatório</em> por intermediário financeiro (Art. 43.º, n.º 8, al. d) CIRS).</li>
                    </ul>
                  </div>
                </div>
              )}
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
