import React from "react";
import { withAlpha } from "../../theme";
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { DndContext, closestCenter } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ff, fmt } from "../../engine";
import { Badge, EmptyState, TableHeader, TableRow, exportChartAsPng } from "../../components/ui";
import VeltroChartTooltip from "../../components/VeltroChartTooltip";
import {
  getActiveDot,
  getCursorProps,
  renderAreaGradients,
  getChartGridProps,
  getXAxisProps,
  getYAxisProps,
} from "../../components/charts/chartTheme";
import { fmtPctSafe, getAlerta } from "../portfolioHelpers";

export default function PortfolioPosicoesTab({
  T,
  cardSurfaceStyle,
  CAT_COLORS,
  DraggableRow,
  FilterBtn,
  SortBtn,
  totais,
  posicoes,
  filtered,
  categorias,
  filter,
  setFilter,
  searchQuery,
  setSearchQuery,
  sort,
  plColor,
  plSign,
  nextAction,
  returnsMetrics,
  portfolioHealth,
  storeV2,
  historicoData,
  evolucaoChartRef,
  exposureMode,
  setExposureMode,
  porCategoria,
  porGeografia,
  dndSensors,
  handleDragEnd,
  setAtivoSel,
  setModalNovo,
  setVista,
}) {
  return (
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
            <div style={{ ...cardSurfaceStyle, padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8, borderColor: `${withAlpha(nextAction.color, 25)}` }}>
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
                    background: `${withAlpha(nextAction.color, 9)}`, color: nextAction.color, border: `1px solid ${withAlpha(nextAction.color, 25)}`,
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
  );
}
