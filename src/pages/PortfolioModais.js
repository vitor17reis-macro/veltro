import React, { useMemo, useState, useCallback, useEffect } from "react";
import { withAlpha } from "../theme";
import { AreaChart, Area, Line, XAxis, YAxis, ResponsiveContainer, Tooltip, ReferenceLine, ComposedChart, Bar } from "recharts";
import { ff, fmt } from "../engine";
import { InfoTip, Badge, TableHeader, TableRow, ChartSkeleton } from "../components/ui";
import { useApp } from "../context/AppContext";
import DarkDropdown from "../components/DarkDropdown";
import { getPL, getAlerta, formatarPreco, getCatColors, fmtPctSafe } from "./portfolioHelpers";
import { WATCHLIST } from "../data/watchlist";
import {
  analyzePriceSeries,
  calcDCABacktest,
  calcReverseAverageDown,
  calcCryptoTaxExemption,
  detectETFOverlap,
  calcPortfolioAllocationImpact,
} from "../engine/marketAnalytics";
import VeltroTabs from "../components/VeltroTabs";
import useModalA11y from "../hooks/useModalA11y";

export function DetalheAtivo({ pos, onClose, onEdit, onRemove, onDCA, onTransacoes, T }) {
  const { dialogProps } = useModalA11y(true, onClose);

  const CAT_COLORS = getCatColors(T);
  const pl     = pos.pl;
  const plPct  = pos.pct;
  const plColor = pl >= 0 ? T.green : T.rose;
  const catColor = CAT_COLORS[pos.categoria] || T.textSub;
  const change24Color = pos.change24 >= 0 ? T.green : T.rose;

  // Simulação de cenários
  const cenarios = useMemo(() => [
    { label: "-30%", mult: 0.70 }, { label: "-15%", mult: 0.85 },
    { label: "Atual", mult: 1.00 }, { label: "+15%", mult: 1.15 },
    { label: "+30%", mult: 1.30 }, { label: "+50%", mult: 1.50 },
    { label: "+100%", mult: 2.00 },
  ].map(c => ({
    ...c,
    valor: pos.precoActual * c.mult * pos.quantidade,
    pl: (pos.precoActual * c.mult - pos.precoMedio) * pos.quantidade,
  })), [pos]);

  // Gráfico de break-even visual
  const beData = useMemo(() => {
    const pts = [];
    for (let m = -50; m <= 200; m += 10) {
      const p = pos.precoMedio * (1 + m / 100);
      pts.push({ pct: `${m}%`, valor: p * pos.quantidade, pl: (p - pos.precoMedio) * pos.quantidade });
    }
    return pts;
  }, [pos]);

  // Histórico de preço real (Yahoo/CoinGecko) — tipo CoinMarketCap
  const [priceHistory, setPriceHistory] = useState(null);
  const [historyRange, setHistoryRange] = useState("3mo");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [tab, setTab] = useState("geral");
  const [chartType, setChartType] = useState("linha");

  useEffect(() => {
    if (!window.electronAPI?.fetchPriceHistory) return;
    setHistoryLoading(true);
    setPriceHistory(null);
    window.electronAPI.fetchPriceHistory(pos.ticker, historyRange, pos.nome)
      .then(data => setPriceHistory(data || []))
      .catch(() => setPriceHistory([]))
      .finally(() => setHistoryLoading(false));
  }, [pos.ticker, historyRange, pos.nome]);

  const formatHistLabel = (dateStr, range) => {
    if (["4h", "1d", "1sem"].includes(range)) return dateStr.slice(11, 16); // HH:MM
    if (["2sem"].includes(range)) return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`; // DD/MM
    if (["5y", "10y"].includes(range)) return dateStr.slice(0, 7); // YYYY-MM
    return dateStr.slice(5, 10); // MM-DD
  };

  const priceHistoryChart = useMemo(() => {
    if (!priceHistory?.length) return [];
    return priceHistory.map(d => ({
      label: formatHistLabel(d.date, historyRange),
      price: d.price,
      open: d.open, high: d.high, low: d.low, close: d.close,
    }));
  }, [priceHistory, historyRange]);

  const hasOHLC = priceHistoryChart.length > 0 && priceHistoryChart[0].open != null && priceHistoryChart[0].open !== priceHistoryChart[0].close;

  const priceHistoryChange = useMemo(() => {
    if (!priceHistory?.length || priceHistory.length < 2) return null;
    const first = priceHistory[0].price;
    const last = priceHistory[priceHistory.length - 1].price;
    return first > 0 ? ((last - first) / first) * 100 : null;
  }, [priceHistory]);

  return (
    <div style={{
      position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: T.z?.modal || 3000
    }} onClick={onClose}>
      <div {...dialogProps} style={{
        background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 24,
        padding: `${T.sp(40)}px`, width: "min(900px, 90vw)", maxHeight: "85vh",
        overflowY: "auto", position: "relative"
      }} onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 32 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: T.sp(12), marginBottom: 6 }}>
              <span className="font-syne" style={{ fontSize: 32, fontWeight: 800, color: T.text }}>{pos.nome}</span>
              <Badge color={catColor} filled>{pos.categoria}</Badge>
            </div>
            <div style={{ fontSize: 12, color: T.textMuted, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span>{pos.ticker} · {pos.moeda}</span>
              {pos.isin && <span>· ISIN {pos.isin}</span>}
              {pos.geografia && <span>· {pos.geografia}</span>}
              {pos.setor && <span>· {pos.setor}</span>}
              {pos.alvoPct != null && <span style={{ color: T.cyan, fontWeight: 700 }}>· Alvo {pos.alvoPct}%</span>}
            </div>
            {pos.tese && (
              <div style={{ marginTop: 8, fontSize: 12, color: T.textSub, background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", maxWidth: 520, lineHeight: 1.5 }}>
                <strong style={{ color: T.text }}>Tese:</strong> {pos.tese}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: T.sp(8), alignItems: "center" }}>
            <button onClick={() => { onClose(); setTimeout(() => onDCA && onDCA(pos), 50); }} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: `${withAlpha(T.cyan, 8)}`, color: T.cyan, border: `1px solid ${withAlpha(T.cyan, 27)}`, borderRadius: 8, cursor: "pointer" }}>DCA</button>
            <button onClick={() => { onClose(); setTimeout(() => onEdit(pos), 50); }} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer" }}>Editar</button>
            <button onClick={() => { onClose(); setTimeout(() => onTransacoes(pos), 50); }} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer" }}>Transações</button>
            <button onClick={() => { onClose(); setTimeout(() => onRemove(pos), 50); }} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: `${withAlpha(T.rose, 8)}`, color: T.rose, border: `1px solid ${withAlpha(T.rose, 27)}`, borderRadius: 8, cursor: "pointer" }}>Remover</button>
            <button onClick={onClose} style={{ background: T.bgInput, border: `1px solid ${T.border}`, color: T.text, borderRadius: 8, width: 36, height: 36, cursor: "pointer", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
          </div>
        </div>

        <VeltroTabs
          active={tab}
          onChange={setTab}
          style={{ marginBottom: 20 }}
          tabs={[
            { id: "geral", label: "Visão Geral" },
            { id: "historico", label: "Histórico" },
            { id: "cenarios", label: "Cenários" },
          ]}
        />
        {tab === "geral" && (<>
        {/* KPIs principais */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: T.sp(16), marginBottom: 32 }}>
          {[
            { label: "Preço Atual",     value: `€${pos.precoActual.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`, color: T.text, isMoney: true },
            { label: "Preço Médio",     value: `€${pos.precoMedio.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: T.textSub, isMoney: true },
            { label: "Variação 24h",    value: `${pos.change24 >= 0 ? "▲" : "▼"} ${fmtPctSafe(pos.change24)}`, color: change24Color },
            { label: "Quantidade",      value: Number(pos.quantidade || 0).toLocaleString("pt-PT", { maximumFractionDigits: Number(pos.quantidade || 0) < 1 ? 6 : 4 }), color: T.text },
          ].map((k, i) => (
            <div key={i} style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 12, padding: `${T.sp(16)}px ${T.sp(20)}px`, minWidth: 0 }}>
              <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>{k.label}</div>
              <div className="font-syne" style={{ fontSize: "clamp(13px, 1.5vw, 17px)", fontWeight: 800, color: k.color, whiteSpace: "nowrap" }}>{k.isMoney ? <span className="money-blur">{k.value}</span> : k.value}</div>
            </div>
          ))}
        </div>

        {/* P&L destaque */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.sp(16), marginBottom: 32 }}>
          <div style={{ background: `${withAlpha(plColor, 3)}`, border: `1px solid ${withAlpha(plColor, 19)}`, borderRadius: 16, padding: `${T.sp(24)}px ${T.sp(28)}px` }}>
            <div style={{ fontSize: 10, color: plColor, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12, fontWeight: 700 }}>P&L Total</div>
            <div className="font-syne" style={{ fontSize: 36, fontWeight: 800, color: plColor }}>{pl >= 0 ? "+" : ""}<span className="money-blur">{ff(pl)}</span></div>
            <div style={{ fontSize: 13, color: plColor, opacity: 0.7, marginTop: 4 }}>{plPct >= 0 ? "+" : ""}{plPct.toFixed(2)}%</div>
          </div>
          <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 16, padding: `${T.sp(24)}px ${T.sp(28)}px` }}>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>Posição</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, paddingBottom: 6, borderBottom: `1px solid ${T.border}` }}>
              <span style={{ fontSize: 11, color: T.text, fontWeight: 700 }}>Investimento Total</span>
              <span className="font-syne" style={{ fontSize: 15, color: T.cyan, fontWeight: 800 }}><span className="money-blur">{ff(pos.invested)}</span></span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 11, color: T.textMuted }}>P&L 24h</span>
              <span className="font-syne" style={{ fontSize: 13, fontWeight: 700, color: pos.change24 >= 0 ? T.green : T.rose }}>
                {pos.change24 >= 0 ? "+" : ""}{((pos.precoActual - (pos.precoAnterior || pos.precoActual)) * pos.quantidade).toFixed(2).replace(".", ",")}€
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 11, color: T.textMuted }}>Valor Atual</span>
              <span className="font-syne" style={{ fontSize: 13, color: T.text, fontWeight: 700 }}><span className="money-blur">{ff(pos.current)}</span></span>
            </div>
            <div style={{ height: 3, background: T.border, borderRadius: 2, marginTop: 16 }}>
              <div style={{ height: "100%", width: `${Math.min(Math.max((pos.current / (pos.invested * 2)) * 100, 2), 100)}%`, background: plColor, borderRadius: 2, boxShadow: `0 0 8px ${withAlpha(plColor, 38)}` }} />
            </div>
          </div>
        </div>

        {/* fim geral */}</>)}
        {tab === "historico" && (<>
        {/* Evolução de Preço — tipo CoinMarketCap */}
        <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 16, padding: `${T.sp(24)}px`, marginBottom: 32 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: T.sp(12) }}>
              <span style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>Evolução de Preço</span>
              {priceHistoryChange != null && (
                <span style={{ fontSize: 11, fontWeight: 800, color: priceHistoryChange >= 0 ? T.green : T.rose }}>
                  {priceHistoryChange >= 0 ? "▲" : "▼"} {Math.abs(priceHistoryChange).toFixed(2)}%
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
              <DarkDropdown
                value={historyRange}
                onChange={val => setHistoryRange(val)}
                menuWidth={110}
                options={[
                  { value: "4h", label: "4 Horas" },
                  { value: "1d", label: "1 Dia" },
                  { value: "1sem", label: "1 Semana" },
                  { value: "2sem", label: "2 Semanas" },
                  { value: "1mo", label: "1 Mês" },
                  { value: "3mo", label: "3 Meses" },
                  { value: "6mo", label: "6 Meses" },
                  { value: "1y", label: "1 Ano" },
                  { value: "2y", label: "2 Anos" },
                  { value: "5y", label: "5 Anos" },
                  { value: "10y", label: "10 Anos" },
                ]}
              />
              {[["linha","Linha"],["candela","VELAS"]].map(([v,l]) => (
                <button key={v} onClick={() => hasOHLC && setChartType(v)} disabled={!hasOHLC && v === "candela"} title={!hasOHLC && v === "candela" ? "OHLC indisponível para este ativo/período" : undefined} style={{
                  padding: `${T.sp(4)}px ${T.sp(10)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase",
                  background: chartType === v ? T.text : "transparent", color: chartType === v ? T.bg : (!hasOHLC && v === "candela" ? T.textFaint : T.textMuted),
                  border: `1px solid ${chartType === v ? T.text : T.textFaint}`, borderRadius: 6, cursor: (!hasOHLC && v === "candela") ? "not-allowed" : "pointer", opacity: (!hasOHLC && v === "candela") ? 0.4 : 1
                }}>{l}</button>
              ))}
            </div>
          </div>
          {!historyLoading && priceHistoryChart.length >= 2 && (() => {
            const posAnalytics = analyzePriceSeries(priceHistoryChart.map(d => ({ date: d.date || d.label, price: d.price ?? d.close })));
            const taxInfo = pos.categoria === "Crypto" ? calcCryptoTaxExemption(pos.transacoes || []) : null;
            const revTarget = pos.precoActual < pos.precoMedio ? (pos.precoMedio + pos.precoActual) / 2 : null;
            const revCalc = revTarget ? calcReverseAverageDown(pos.quantidade, pos.precoMedio, pos.precoActual, revTarget) : null;
            if (!posAnalytics) return null;
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{
                    fontSize: 10, fontWeight: 800, padding: "4px 9px", borderRadius: 999,
                    background: posAnalytics.score >= 58 ? `${withAlpha(T.green, 9)}` : posAnalytics.score <= 44 ? `${withAlpha(T.rose, 9)}` : `${withAlpha(T.amber, 9)}`,
                    color: posAnalytics.score >= 58 ? T.green : posAnalytics.score <= 44 ? T.rose : T.amber,
                    border: `1px solid ${withAlpha(posAnalytics.score >= 58 ? T.green : posAnalytics.score <= 44 ? T.rose : T.amber, 27)}`,
                  }}>
                    Score {posAnalytics.score}/100 · {posAnalytics.signal}
                  </span>
                  {posAnalytics.rsi14 != null && (
                    <span style={{ fontSize: 10, fontWeight: 700, padding: "4px 8px", borderRadius: 999, background: T.bgInput, border: `1px solid ${T.border}`, color: posAnalytics.rsi14 < 30 ? T.green : posAnalytics.rsi14 > 70 ? T.rose : T.textSub }}>
                      RSI(14): {posAnalytics.rsi14.toFixed(1)}
                    </span>
                  )}
                  <span style={{ fontSize: 10, color: T.textSub }}>
                    Sharpe: <strong style={{ color: T.text }}>{posAnalytics.sharpe.toFixed(2)}</strong> · Max DD: <strong style={{ color: T.rose }}>{posAnalytics.maxDd.toFixed(1)}%</strong> · Vol: <strong style={{ color: T.amber }}>{posAnalytics.volAnnualPct.toFixed(1)}%</strong>
                  </span>
                </div>
                {taxInfo && taxInfo.totalLots > 0 && (
                  <div style={{ background: `${withAlpha(T.green, 6)}`, border: `1px solid ${withAlpha(T.green, 21)}`, borderRadius: 8, padding: "6px 10px", fontSize: 10, color: T.text }}>
                    🇵🇹 <strong>IRS Crypto (365 dias):</strong> <strong style={{ color: T.green }}>{taxInfo.exemptLots}/{taxInfo.totalLots} lotes isentos (0% IRS)</strong>
                    {taxInfo.pendingLots > 0 && <> · Próximo lote isento em <strong>{taxInfo.nextExemptDays} dias</strong></>}
                  </div>
                )}
                {revCalc && !revCalc.impossible && (
                  <div style={{ background: `${withAlpha(T.cyan, 6)}`, border: `1px solid ${withAlpha(T.cyan, 21)}`, borderRadius: 8, padding: "6px 10px", fontSize: 10, color: T.text }}>
                    🎯 <strong>Baixar Preço Médio para €{revTarget.toFixed(2)}:</strong> investe <strong style={{ color: T.cyan }}>€{revCalc.extraEur.toFixed(0)}</strong> hoje ({revCalc.extraUnits.toFixed(4)} un.)
                  </div>
                )}
                <div style={{ background: T.bgInput, borderRadius: 8, padding: "6px 10px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: T.textSub, marginBottom: 4 }}>
                    <span>Mín: <strong style={{ color: T.text }}>€{posAnalytics.minP.toFixed(2)}</strong></span>
                    <span>Posição no intervalo: <strong style={{ color: T.cyan }}>{posAnalytics.rangePosPct.toFixed(0)}%</strong> ({posAnalytics.distFromHighPct.toFixed(1)}% do topo)</span>
                    <span>Máx: <strong style={{ color: T.text }}>€{posAnalytics.maxP.toFixed(2)}</strong></span>
                  </div>
                  <div style={{ position: "relative", height: 4, background: T.border, borderRadius: 999 }}>
                    <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${posAnalytics.rangePosPct}%`, background: `linear-gradient(90deg, ${T.rose}, ${T.amber}, ${T.green})`, borderRadius: 999 }} />
                  </div>
                </div>
              </div>
            );
          })()}

          {historyLoading ? (
            <div style={{ height: 160, display: "flex", alignItems: "center", justifyContent: "center", color: T.textFaint, fontSize: 11 }}>A carregar histórico...</div>
          ) : priceHistoryChart.length < 2 ? (
            <div style={{ height: 160, display: "flex", alignItems: "center", justifyContent: "center", color: T.textFaint, fontSize: 11, fontStyle: "italic" }}>Histórico de preço indisponível para este ativo.</div>
          ) : chartType === "candela" && hasOHLC ? (
            <ResponsiveContainer width="100%" height={200}>
              <ComposedChart data={priceHistoryChart}>
                <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} interval={Math.floor(priceHistoryChart.length/6)} />
                <YAxis domain={["auto","auto"]} tickFormatter={v => `€${v.toLocaleString("pt-PT", { maximumFractionDigits: v<10?4:0 })}`} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={54} />
                <Tooltip contentStyle={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text }} formatter={(v, n, props) => {
                  const d = props.payload;
                  return [`O:${d.open?.toFixed(4)} A:${d.high?.toFixed(4)} B:${d.low?.toFixed(4)} F:${d.close?.toFixed(4)}`, ""];
                }} />
                <Bar dataKey={(d) => [d.low, d.high]} isAnimationActive={false} shape={(props) => {
                  const { x, y, width, height, payload } = props;
                  const { open, close, high, low } = payload;
                  if ([open, close, high, low].some(v => v == null)) return null;
                  const isUp = close >= open;
                  const color = isUp ? T.green : T.rose;
                  const range = (high - low) || 1;
                  const scaleY = height / range;
                  const bodyTop = y + (high - Math.max(open, close)) * scaleY;
                  const bodyBottom = y + (high - Math.min(open, close)) * scaleY;
                  const bodyHeight = Math.max(bodyBottom - bodyTop, 1);
                  const cx = x + width / 2;
                  return (
                    <g>
                      <line x1={cx} x2={cx} y1={y} y2={y + height} stroke={color} strokeWidth={1} />
                      <rect x={x + width * 0.22} y={bodyTop} width={width * 0.56} height={bodyHeight} fill={color} />
                    </g>
                  );
                }} />
                {pos.precoMedio > 0 && (
                  <ReferenceLine y={pos.precoMedio} stroke={T.amber} strokeDasharray="4 4" label={{ value: "Teu preço médio", position: "insideTopRight", fill: T.amber, fontSize: 10 }} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={priceHistoryChart}>
                <defs>
                  <linearGradient id="gPriceHist" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={priceHistoryChange >= 0 ? T.green : T.rose} stopOpacity={0.2} />
                    <stop offset="100%" stopColor={priceHistoryChange >= 0 ? T.green : T.rose} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} interval={Math.floor(priceHistoryChart.length/6)} />
                <YAxis domain={["auto","auto"]} tickFormatter={v => `€${v.toLocaleString("pt-PT", { maximumFractionDigits: v<10?4:0 })}`} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={54} />
                <Tooltip contentStyle={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text }} formatter={(v) => [`€${v.toLocaleString("pt-PT", { maximumFractionDigits: 4 })}`, "Preço"]} />
                <Area type="monotone" dataKey="price" stroke={priceHistoryChange >= 0 ? T.green : T.rose} fill="url(#gPriceHist)" strokeWidth={2} dot={false} />
                {pos.precoMedio > 0 && (
                  <ReferenceLine y={pos.precoMedio} stroke={T.amber} strokeDasharray="4 4" label={{ value: "Teu preço médio", position: "insideTopRight", fill: T.amber, fontSize: 10 }} />
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Gráfico P&L por preço */}
        <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 16, padding: `${T.sp(24)}px`, marginBottom: 32 }}>
          <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 20 }}>Curva P&L por Preço de Saída</div>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={beData}>
              <defs>
                <linearGradient id="plGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={T.green} stopOpacity={0.2} />
                  <stop offset="100%" stopColor={T.green} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="pct" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} interval={2} />
              <YAxis tickFormatter={fmt} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={38} />
              <Tooltip
                contentStyle={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text }}
                formatter={(v) => [ff(v), "P&L"]}
              />
              <ReferenceLine y={0} stroke={T.textFaint} strokeDasharray="4 4" />
              <Area type="monotone" dataKey="pl" stroke={T.green} fill="url(#plGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* fim histórico */}</>)}
        {tab === "cenarios" && (<>
        {/* Cenários */}
        <div>
          <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 16 }}>Análise de Cenários</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: T.sp(8) }}>
            {cenarios.map((c, i) => {
              const isAtual = c.label === "Atual";
              const isPos = c.pl >= 0;
              const col = isAtual ? T.text : isPos ? T.green : T.rose;
              return (
                <div key={i} style={{
                  background: isAtual ? `${withAlpha(T.text, 3)}` : T.bgHover,
                  border: `1px solid ${isAtual ? `${withAlpha(T.text, 19)}` : T.border}`,
                  borderRadius: 10, padding: `${T.sp(14)}px ${T.sp(10)}px`, textAlign: "center"
                }}>
                  <div style={{ fontSize: 10, color: isAtual ? T.text : T.textMuted, textTransform: "uppercase", marginBottom: 8, fontWeight: 700 }}>{c.label}</div>
                  <div className="font-syne" style={{ fontSize: 12, fontWeight: 800, color: col }}><span className="money-blur">{ff(c.valor)}</span></div>
                  <div style={{ fontSize: 10, color: col, opacity: 0.7, marginTop: 4 }}>{c.pl >= 0 ? "+" : ""}<span className="money-blur">{ff(c.pl)}</span></div>
                </div>
              );
            })}
          </div>
        </div>
        </>)}

      </div>
    </div>
  );
}


export function DCAModal({ pos, onClose }) {
  const { dialogProps } = useModalA11y(true, onClose);
  const { T, portfolio_posicoes = [], portfolioMarketTotal = 0 } = useApp();
  const [extra, setExtra] = React.useState("");
  const [precoSimulado, setPrecoSimulado] = React.useState("");

  const precoEfetivo = Number(precoSimulado) > 0 ? Number(precoSimulado) : (pos.precoActual || 0);

  const result = React.useMemo(() => {
    const e = Number(extra);
    if (!e || e <= 0 || precoEfetivo <= 0) return null;
    const qtdExtra = e / precoEfetivo;
    const novaQtd  = pos.quantidade + qtdExtra;
    const novoMedio = (pos.quantidade * pos.precoMedio + e) / novaQtd;
    const novoInv   = novaQtd * novoMedio;
    const novoVal   = novaQtd * (pos.precoActual || precoEfetivo);
    const novoPL    = novoVal - novoInv;
    const novoPct   = novoInv > 0 ? (novoPL / novoInv) * 100 : 0;
    const deltaMedio = novoMedio - pos.precoMedio;

    // Simulação do impacto no peso na carteira total
    const totalAtual = portfolioMarketTotal > 0 ? portfolioMarketTotal : 1;
    const pesoAtual = ((pos.quantidade * (pos.precoActual || 0)) / totalAtual) * 100;
    const novoTotal = totalAtual + e;
    const novoPeso = (novoVal / novoTotal) * 100;

    return { qtdExtra, novaQtd, novoMedio, novoInv, novoVal, novoPL, novoPct, deltaMedio, pesoAtual, novoPeso };
  }, [extra, precoEfetivo, pos, portfolioMarketTotal]);

  const plColor = result ? (result.novoPL >= 0 ? T.green : T.rose) : T.textSub;

  return (
    <div style={{ position:"fixed", inset:0, background: T.backdrop || "var(--v-backdrop)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:3000 }} onClick={onClose}>
      <div {...dialogProps} style={{ background:T.bgCardAlt, border: `1px solid ${T.border}`, borderRadius:20, padding: `${T.sp(36)}px`, width:"min(520px,92vw)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:24 }}>
          <div>
            <div style={{ fontSize: 10, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.2em", marginBottom:6 }}>Simulador de Compra & Preço Médio</div>
            <div className="font-syne" style={{ fontSize:20, fontWeight:800, color:T.text }}>{pos.nome}</div>
          </div>
          <button onClick={onClose} style={{ background:"transparent", border: `1px solid ${T.border}`, color:T.textMuted, borderRadius:8, width:36, height:36, cursor:"pointer", fontSize:16 }}>✕</button>
        </div>
        <div style={{ background:T.bgHover, borderRadius:12, padding: `${T.sp(16)}px ${T.sp(20)}px`, marginBottom:20 }}>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap: T.sp(12) }}>
            {[["Qtd Atual", pos.quantidade, false],["P. Médio", `€${pos.precoMedio.toLocaleString("pt-PT",{maximumFractionDigits:4})}`, true],["P. Atual",`€${pos.precoActual.toLocaleString("pt-PT",{maximumFractionDigits:4})}`, true]].map(([l,v,isMoney])=>(
              <div key={l}>
                <div style={{ fontSize: 10, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>{l}</div>
                <div className="font-syne" style={{ fontSize:13, fontWeight:700, color:T.textSub }}>{isMoney ? <span className="money-blur">{v}</span> : v}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 14, marginBottom: 20 }}>
          <div>
            <label style={{ fontSize: 10, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.1em", fontWeight:700, display:"block", marginBottom:8 }}>Montante a Investir (€)</label>
            <input type="number" max={100000000} value={extra} placeholder="ex: 300" onChange={e => {
              const raw = e.target.value;
              if (raw === "") { setExtra(""); return; }
              const num = Number(raw);
              setExtra(num > 100000000 ? "100000000" : raw);
            }}
              style={{ width:"100%", background:T.bgInput, border: `1px solid ${T.border}`, borderRadius:8, padding: `${T.sp(12)}px ${T.sp(16)}px`, fontSize:16, color:T.text, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }}
              onFocus={e => e.target.style.borderColor=T.cyan} onBlur={e => e.target.style.borderColor=T.border} />
          </div>
          <div>
            <label style={{ fontSize: 10, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.1em", fontWeight:700, display:"block", marginBottom:8 }}>Preço de Compra (€)</label>
            <input type="number" value={precoSimulado} placeholder={pos.precoActual ? `Atual: ${pos.precoActual}` : "Preço"} onChange={e => setPrecoSimulado(e.target.value)}
              style={{ width:"100%", background:T.bgInput, border: `1px solid ${T.border}`, borderRadius:8, padding: `${T.sp(12)}px ${T.sp(16)}px`, fontSize:14, color:T.textSub, outline:"none", boxSizing:"border-box", fontFamily:"inherit" }}
              onFocus={e => e.target.style.borderColor=T.cyan} onBlur={e => e.target.style.borderColor=T.border} />
          </div>
        </div>

        {/* Atalhos Rápidos de Aporte */}
        <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
          {[50, 100, 200, 300, 500].map(val => (
            <button key={val} onClick={() => setExtra(String(val))}
              style={{
                flex: 1, padding: "5px 0", background: extra === String(val) ? "rgba(0,245,212,0.15)" : T.bgHover,
                border: `1px solid ${extra === String(val) ? T.cyan : T.border}`, color: extra === String(val) ? T.cyan : T.textSub,
                borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: "pointer"
              }}>
              +€{val}
            </button>
          ))}
        </div>

        {result && (
          <div style={{ display:"flex", flexDirection:"column", gap: T.sp(10) }}>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap: T.sp(10) }}>
              {[
                ["Novo Preço Médio", `€${result.novoMedio.toLocaleString("pt-PT",{maximumFractionDigits:4})}`, result.deltaMedio <= 0 ? T.green : T.amber, true, `${result.deltaMedio <= 0 ? "" : "+"}${result.deltaMedio.toLocaleString("pt-PT",{maximumFractionDigits:2})}€`],
                ["Nova Quantidade", result.novaQtd.toFixed(6), T.textSub, false, `+${result.qtdExtra.toFixed(6)}`],
                ["Capital Investido", `€${Math.round(result.novoInv).toLocaleString("pt-PT")}`, T.textSub, true, `+€${Number(extra)}`],
                ["Peso no Portfólio", `${result.novoPeso.toFixed(1)}%`, T.cyan, false, `era ${result.pesoAtual.toFixed(1)}%`]
              ].map(([l,v,c,isMoney, sub])=>(
                <div key={l} style={{ background:T.bgHover, border:`1px solid ${T.border}`, borderRadius:10, padding: `${T.sp(14)}px ${T.sp(16)}px`, minWidth: 0, overflow: "hidden" }}>
                  <div style={{ fontSize: 10, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:6 }}>{l}</div>
                  <div className="font-syne" style={{ fontSize:14, fontWeight:800, color:c, overflow: "hidden", textOverflow: "ellipsis", wordBreak: "break-word" }}>{isMoney ? <span className="money-blur">{v}</span> : v}</div>
                  {sub && <div style={{ fontSize: 10, color:c, opacity:0.8, marginTop:2, overflow: "hidden", textOverflow: "ellipsis", wordBreak: "break-word" }}>{sub}</div>}
                </div>
              ))}
            </div>
            <div style={{ background:`${withAlpha(plColor, 3)}`, border:`1px solid ${withAlpha(plColor, 15)}`, borderRadius:10, padding: `${T.sp(14)}px ${T.sp(16)}px`, display:"flex", justifyContent:"space-between", alignItems:"center", gap: 12, minWidth: 0, overflow: "hidden" }}>
              <span style={{ fontSize:10, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.08em", flexShrink: 0 }}>Novo P&L Estimado</span>
              <div style={{ textAlign:"right", minWidth: 0, overflow: "hidden" }}>
                <div className="font-syne" style={{ fontSize:16, fontWeight:800, color:plColor, overflow: "hidden", textOverflow: "ellipsis", wordBreak: "break-word" }}>{result.novoPL>=0?"+":""}<span className="money-blur">{Math.round(result.novoPL).toLocaleString("pt-PT")}€</span></div>
                <div style={{ fontSize:10, color:plColor, opacity:0.7 }}>{result.novoPct>=0?"+":""}{result.novoPct.toFixed(2)}%</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


export function MercadoDetalheModal({ ativo, precoInfo, onClose, onAdicionar, jaTenho, onVerPosicao, onTrocar, minhaPosicao, portfolio_posicoes = [], range, onRangeChange }) {
  const { dialogProps } = useModalA11y(true, onClose);
  const { T } = useApp();
  const [historico, setHistorico] = useState(null);
  const [loading, setLoading] = useState(false);
  const [escalaLog, setEscalaLog] = useState(false);
  const [showSma, setShowSma] = useState(true);
  const [showEma, setShowEma] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showSR, setShowSR] = useState(false);
  const [simAmount, setSimAmount] = useState(250);
  const analytics = useMemo(() => analyzePriceSeries(historico || []), [historico]);

  useEffect(() => {
    if (!window.electronAPI?.fetchPriceHistory) return;
    setLoading(true);
    setHistorico(null);
    window.electronAPI.fetchPriceHistory(ativo.ticker, range, ativo.nome)
      .then(d => setHistorico(d || []))
      .catch(() => setHistorico([]))
      .finally(() => setLoading(false));
  }, [ativo.ticker, range]);

  const unidade = ativo.tipo === "indice" ? "pts" : "€";
  const change = precoInfo?.change24 ?? precoInfo?.changePercent ?? null;
  const changeColor = change == null ? T.textSub : change >= 0 ? T.green : T.rose;

  return (
    <div style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000 }} onClick={onClose}>
      <div {...dialogProps} style={{ background: T.bgCardAlt, border: `1px solid ${T.border}`, borderRadius: 20, padding: "22px 26px", width: "min(760px, 94vw)", maxHeight: "90vh", overflowY: "auto", boxSizing: "border-box" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 6 }}>{ativo.categoria}</div>
            <div className="font-syne" style={{ fontSize: 24, fontWeight: 800, color: T.text }}>{ativo.nome}</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 2 }}>{ativo.ticker}</div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, width: 36, height: 36, cursor: "pointer", fontSize: 16, flexShrink: 0 }}>✕</button>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div>
            <div className="font-syne" style={{ fontSize: 28, fontWeight: 800, color: T.text }}>{formatarPreco(precoInfo?.price, unidade)}</div>
            {change != null && <div style={{ fontSize: 12, color: changeColor, marginTop: 4 }}>{change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(2)}% (24h)</div>}
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <DarkDropdown
              value={range}
              onChange={val => onRangeChange(val)}
              menuWidth={110}
              options={[
                { value: "1mo", label: "1 Mês" },
                { value: "3mo", label: "3 Meses" },
                { value: "6mo", label: "6 Meses" },
                { value: "1y", label: "1 Ano" },
                { value: "2y", label: "2 Anos" },
                { value: "5y", label: "5 Anos" },
              ]}
            />
            <button onClick={() => setEscalaLog(l => !l)} title="Escala logarítmica" style={{ padding: "8px 10px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: escalaLog ? T.text : T.bgInput, color: escalaLog ? T.bg : T.textSub, border: `1px solid ${escalaLog ? T.text : T.border}`, borderRadius: 10, cursor: "pointer" }}>LOG</button>
          </div>
        </div>

        {/* Métricas Analíticas Profissionais (8 Indicadores) */}
        {analytics && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
            {/* Linha 1: Veredito Técnico + RSI 14 + Toggles de Indicadores */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{
                  fontSize: 10, fontWeight: 800, padding: "4px 9px", borderRadius: 999,
                  background: analytics.score >= 58 ? `${withAlpha(T.green, 9)}` : analytics.score <= 44 ? `${withAlpha(T.rose, 9)}` : `${withAlpha(T.amber, 9)}`,
                  color: analytics.score >= 58 ? T.green : analytics.score <= 44 ? T.rose : T.amber,
                  border: `1px solid ${withAlpha(analytics.score >= 58 ? T.green : analytics.score <= 44 ? T.rose : T.amber, 27)}`,
                }}>
                  Score {analytics.score}/100 · {analytics.signal}
                </span>
                {analytics.rsi14 != null && (
                  <span style={{
                    fontSize: 10, fontWeight: 700, padding: "4px 8px", borderRadius: 999,
                    background: T.bgInput, border: `1px solid ${T.border}`,
                    color: analytics.rsi14 < 30 ? T.green : analytics.rsi14 > 70 ? T.rose : T.textSub,
                  }}>
                    RSI(14): {analytics.rsi14.toFixed(1)} {analytics.rsi14 < 30 ? "· Sobrevendido" : analytics.rsi14 > 70 ? "· Sobrecomprado" : ""}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {[
                  ["SMA 20", showSma, setShowSma, T.amber],
                  ["EMA 50", showEma, setShowEma, T.violet],
                  ["Bollinger", showBB, setShowBB, T.cyan],
                  ["Sup/Res", showSR, setShowSR, T.green],
                ].map(([lbl, active, setter, col]) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setter(v => !v)}
                    style={{
                      fontSize: 10, fontWeight: 700, padding: "4px 8px", borderRadius: 6, cursor: "pointer",
                      background: active ? `${withAlpha(col, 13)}` : T.bgInput,
                      color: active ? col : T.textSub,
                      border: `1px solid ${active ? `${withAlpha(col, 38)}` : T.border}`,
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Linha 2: 6 KPIs Quantitativos */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6 }}>
              {[
                ["Retorno", `${analytics.retPct >= 0 ? "+" : ""}${analytics.retPct.toFixed(1)}%`, analytics.retPct >= 0 ? T.green : T.rose],
                ["Sharpe", analytics.sharpe.toFixed(2), analytics.sharpe >= 1 ? T.green : analytics.sharpe >= 0 ? T.amber : T.rose],
                ["Max DD", `${analytics.maxDd.toFixed(1)}%`, T.rose],
                ["Volatil.", `${analytics.volAnnualPct.toFixed(1)}%`, T.amber],
                ["Suporte", formatarPreco(analytics.support, unidade), T.green],
                ["Resist.", formatarPreco(analytics.resistance, unidade), T.rose],
              ].map(([k, v, col]) => (
                <div key={k} style={{ background: T.bgInput, borderRadius: 8, padding: "7px 8px" }}>
                  <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase" }}>{k}</div>
                  <div className="font-syne" style={{ fontSize: 11, fontWeight: 800, color: col, marginTop: 2, whiteSpace: "nowrap" }}>{v}</div>
                </div>
              ))}
            </div>

            {/* Linha 3: Barra de Posição no Intervalo (Low–High) */}
            <div style={{ background: T.bgInput, borderRadius: 8, padding: "7px 10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: T.textSub, marginBottom: 5 }}>
                <span>Mín: <strong style={{ color: T.text }}>{formatarPreco(analytics.minP, unidade)}</strong></span>
                <span>Posição no intervalo: <strong style={{ color: T.cyan }}>{analytics.rangePosPct.toFixed(0)}%</strong> ({analytics.distFromHighPct.toFixed(1)}% do topo)</span>
                <span>Máx: <strong style={{ color: T.text }}>{formatarPreco(analytics.maxP, unidade)}</strong></span>
              </div>
              <div style={{ position: "relative", height: 5, background: T.border, borderRadius: 999 }}>
                <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${analytics.rangePosPct}%`, background: `linear-gradient(90deg, ${T.rose}, ${T.amber}, ${T.green})`, borderRadius: 999 }} />
                <div style={{ position: "absolute", left: `${analytics.rangePosPct}%`, top: -3, width: 11, height: 11, borderRadius: "50%", background: T.text, border: `2px solid ${T.cyan}`, transform: "translateX(-50%)" }} />
              </div>
            </div>
          </div>
        )}

        <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 12, padding: `${T.sp(16)}px`, marginBottom: 16 }}>
          {loading ? (
            <ChartSkeleton height={200} />
          ) : analytics && analytics.chartData.length > 1 ? (
            <ResponsiveContainer width="100%" height={200}>
              <ComposedChart data={analytics.chartData}>
                <defs>
                  <linearGradient id="gradMercadoDetalhe" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={changeColor} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={changeColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} dy={8} minTickGap={30} />
                <YAxis domain={["auto", "auto"]} scale={escalaLog ? "log" : "linear"} allowDataOverflow tickFormatter={v => formatarPreco(v, unidade)} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={64} />
                <Tooltip contentStyle={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 10, color: T.text }} labelStyle={{ color: T.cyan, fontWeight: 700 }} labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || ""} formatter={(v, name) => [formatarPreco(v, unidade), name === "price" ? "Preço" : name.toUpperCase()]} />
                <Area type="monotone" dataKey="price" stroke={changeColor} fill="url(#gradMercadoDetalhe)" strokeWidth={2} />
                {showSma && <Line type="monotone" dataKey="sma20" stroke={T.amber} strokeWidth={1.5} dot={false} />}
                {showEma && <Line type="monotone" dataKey="ema50" stroke={T.violet} strokeWidth={1.5} dot={false} />}
                {showBB && <Line type="monotone" dataKey="bbUpper" stroke={T.cyan} strokeWidth={1} strokeDasharray="3 3" dot={false} />}
                {showBB && <Line type="monotone" dataKey="bbLower" stroke={T.cyan} strokeWidth={1} strokeDasharray="3 3" dot={false} />}
                {showSR && <ReferenceLine y={analytics.support} stroke={T.green} strokeDasharray="3 3" label={{ value: "Suporte", position: "insideBottomLeft", fill: T.green, fontSize: 10 }} />}
                {showSR && <ReferenceLine y={analytics.resistance} stroke={T.rose} strokeDasharray="3 3" label={{ value: "Resistência", position: "insideTopLeft", fill: T.rose, fontSize: 10 }} />}
                {minhaPosicao?.precoMedio > 0 && (
                  <ReferenceLine y={minhaPosicao.precoMedio} stroke={T.amber} strokeDasharray="4 4" label={{ value: "Teu preço médio", position: "insideTopRight", fill: T.amber, fontSize: 10 }} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: 180, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: T.textFaint, fontStyle: "italic" }}>Sem histórico disponível.</div>
          )}
        </div>

        <div style={{ fontSize: 11, color: T.textSub, lineHeight: 1.5, marginBottom: 14 }}>{ativo.descricao}</div>

        {/* Calculadora Rápida do Utilizador: "Se eu investir X€ hoje" + Impacto Alocação + Backtest DCA + Sobreposição ETF */}
        {precoInfo?.price > 0 && (() => {
          const dcaBacktest = calcDCABacktest(historico || [], 100);
          const overlap = detectETFOverlap(ativo.ticker, portfolio_posicoes);
          const catMap = { acao: "Ação", etf: "ETF", crypto: "Crypto", commodity: "Commodity", indice: "ETF" };
          const allocImpact = calcPortfolioAllocationImpact(catMap[ativo.tipo] || "Ação", simAmount, portfolio_posicoes);
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
              {overlap && (
                <div style={{ background: `${withAlpha(T.amber, 8)}`, border: `1px solid ${withAlpha(T.amber, 27)}`, borderRadius: 10, padding: "8px 12px", fontSize: 11, color: T.amber }}>
                  ⚠ <strong>Sobreposição detetada:</strong> {ativo.nome} já representa ~{overlap.weightPct}% no teu <strong>{overlap.etfName}</strong>.
                </div>
              )}
              <div style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 12, padding: "10px 14px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 10, fontWeight: 700, color: T.textSub, textTransform: "uppercase" }}>Simular entrada:</span>
                  {[100, 250, 500, 1000].map(v => (
                    <button key={v} type="button" onClick={() => setSimAmount(v)} style={{ padding: "3px 8px", borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: "pointer", background: Number(simAmount) === v ? `${withAlpha(T.cyan, 13)}` : "transparent", color: Number(simAmount) === v ? T.cyan : T.textSub, border: `1px solid ${Number(simAmount) === v ? T.cyan : T.border}` }}>€{v}</button>
                  ))}
                  <input type="number" value={simAmount} onChange={e => setSimAmount(e.target.value)} style={{ width: 68, padding: "4px 8px", borderRadius: 6, background: T.bgCard, border: `1px solid ${T.border}`, color: T.text, fontSize: 11, fontWeight: 700 }} />
                </div>
                <div style={{ fontSize: 11, color: T.text, display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <span>Unidades: <strong style={{ color: T.cyan }}>{((Number(simAmount) || 0) / precoInfo.price).toFixed(4)}</strong></span>
                  {portfolio_posicoes.length > 0 && (
                    <span>Peso {catMap[ativo.tipo] || "Ação"}: <strong style={{ color: T.amber }}>{allocImpact.pctBefore.toFixed(1)}% → {allocImpact.pctAfter.toFixed(1)}%</strong></span>
                  )}
                  {analytics && analytics.maxP > precoInfo.price && (
                    <span>Ao máx.: <strong style={{ color: T.green }}>+€{(((Number(simAmount) || 0) / precoInfo.price) * (analytics.maxP - precoInfo.price)).toFixed(0)}</strong></span>
                  )}
                </div>
              </div>
              {dcaBacktest && dcaBacktest.months >= 2 && (
                <div style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 12px", fontSize: 11, color: T.textSub, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <span>📅 <strong>Backtest DCA (€100/mês · {dcaBacktest.months}m):</strong> Investido €{dcaBacktest.totalInvested.toFixed(0)}</span>
                  <span>Valeria hoje: <strong style={{ color: dcaBacktest.profit >= 0 ? T.green : T.rose }}>€{dcaBacktest.currentValue.toFixed(0)} ({dcaBacktest.profitPct >= 0 ? "+" : ""}{dcaBacktest.profitPct.toFixed(1)}%)</strong></span>
                </div>
              )}
            </div>
          );
        })()}

        {jaTenho ? (
          <button onClick={onVerPosicao} style={{ width: "100%", padding: `${T.sp(12)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}>Ver a Minha Posição</button>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: onTrocar ? "1fr 1fr" : "1fr", gap: 10 }}>
            <button onClick={onAdicionar} style={{ width: "100%", padding: `${T.sp(12)}px`, fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", background: T.text, color: T.bg, border: "none", borderRadius: 10, cursor: "pointer" }}>+ Adicionar ao Portfólio</button>
            {onTrocar && <button onClick={onTrocar} style={{ width: "100%", padding: `${T.sp(12)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: `${withAlpha(T.cyan, 8)}`, color: T.cyan, border: `1px solid ${withAlpha(T.cyan, 27)}`, borderRadius: 10, cursor: "pointer" }}>⇄ Trocar por Este</button>}
          </div>
        )}
      </div>
    </div>
  );
}


export function TrocaDiretaModal({ ativoDestino, precoDestinoAtual, minhasPosicoes, onConfirm, onClose }) {
  const { dialogProps } = useModalA11y(true, onClose);
  const { T } = useApp();
  const [origemId, setOrigemId] = useState(minhasPosicoes[0]?.id || "");
  const [quantidade, setQuantidade] = useState("");
  const [precoOrigem, setPrecoOrigem] = useState("");
  const [precoDestino, setPrecoDestino] = useState(precoDestinoAtual ? String(precoDestinoAtual) : "");
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);

  const origem = minhasPosicoes.find(p => String(p.id) === String(origemId));

  useEffect(() => {
    if (origem?.precoActual) setPrecoOrigem(String(origem.precoActual));
  }, [origemId, origem]);

  const qtdDestinoPreview = (() => {
    const q = Number(quantidade), po = Number(precoOrigem), pd = Number(precoDestino);
    if (!q || !po || !pd) return null;
    return (q * po) / pd;
  })();

  const inputStyle = {
    width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8,
    padding: `${T.sp(10)}px ${T.sp(12)}px`, fontSize: 12, color: T.text, outline: "none", boxSizing: "border-box",
    fontFamily: "inherit", height: 38,
  };
  const labelStyle = { fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 6, fontWeight: 700 };

  const handleConfirmar = () => {
    if (!origem) { setErro("Escolhe o ativo a vender"); return; }
    if (!quantidade || isNaN(Number(quantidade)) || Number(quantidade) <= 0) { setErro("Quantidade inválida"); return; }
    if (Number(quantidade) > origem.quantidade) { setErro(`Só tens ${origem.quantidade} ${origem.ticker}`); return; }
    if (!precoOrigem || isNaN(Number(precoOrigem)) || Number(precoOrigem) <= 0) { setErro("Preço de venda inválido"); return; }
    if (!precoDestino || isNaN(Number(precoDestino)) || Number(precoDestino) <= 0) { setErro("Preço do ativo destino inválido"); return; }
    setErro("");
    setSaving(true);
    const data = new Date().toISOString().slice(0, 10);
    onConfirm(origem.id, {
      quantidade: Number(quantidade), preco: Number(precoOrigem), data,
    }, {
      quantidade: qtdDestinoPreview, preco: Number(precoDestino), data,
    });
  };

  if (!minhasPosicoes.length) {
    return (
      <div style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3100 }} onClick={onClose}>
        <div {...dialogProps} style={{ background: T.bgCardAlt, border: `1px solid ${T.border}`, borderRadius: 20, padding: `${T.sp(32)}px`, width: "min(420px, 90vw)" }} onClick={e => e.stopPropagation()}>
          <div style={{ fontSize: 13, color: T.textSub, marginBottom: 20 }}>Ainda não tens nenhum ativo para trocar. Adiciona primeiro uma posição ao portfólio.</div>
          <button onClick={onClose} style={{ width: "100%", padding: `${T.sp(12)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: T.text, color: T.bg, border: "none", borderRadius: 10, cursor: "pointer" }}>Fechar</button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3100 }} onClick={onClose}>
      <div {...dialogProps} style={{ background: T.bgCardAlt, border: `1px solid ${T.border}`, borderRadius: 20, padding: `${T.sp(32)}px`, width: "min(520px, 92vw)", maxHeight: "88vh", overflowY: "auto", boxSizing: "border-box" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.2em", marginBottom: 6 }}>Trocar por</div>
            <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: T.text }}>{ativoDestino.nome}</div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, width: 36, height: 36, cursor: "pointer", fontSize: 16, flexShrink: 0 }}>✕</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: T.sp(12), marginBottom: 20 }}>
          <div>
            <label style={labelStyle}>Vender qual ativo teu</label>
            <DarkDropdown
              value={origemId}
              onChange={setOrigemId}
              T={T}
              options={minhasPosicoes.map(p => ({ value: p.id, label: `${p.nome} (${p.ticker}) — tens ${p.quantidade}` }))}
              style={{ width: "100%" }}
              buttonStyle={{ padding: "10px 14px", fontSize: 13 }}
            />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.sp(10) }}>
            <div>
              <label style={labelStyle}>Quantidade a vender</label>
              <input type="number" value={quantidade} onChange={e => setQuantidade(e.target.value)} placeholder="0.00" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Preço {origem?.ticker || "venda"} (€)</label>
              <input type="number" value={precoOrigem} onChange={e => setPrecoOrigem(e.target.value)} placeholder="0.00" style={inputStyle} />
            </div>
          </div>
          <div>
            <label style={labelStyle}>Preço {ativoDestino.ticker} (€)</label>
            <input type="number" value={precoDestino} onChange={e => setPrecoDestino(e.target.value)} placeholder="0.00" style={inputStyle} />
          </div>
          {qtdDestinoPreview != null && (
            <div style={{ fontSize: 11, color: T.cyan }}>≈ Vais receber {qtdDestinoPreview.toLocaleString("pt-PT", { maximumFractionDigits: 6 })} {ativoDestino.ticker}</div>
          )}
        </div>
        {erro && <div style={{ marginBottom: 16, padding: `${T.sp(10)}px ${T.sp(16)}px`, background: `${withAlpha(T.rose, 6)}`, border: `1px solid ${withAlpha(T.rose, 19)}`, borderRadius: 8, fontSize: 11, color: T.rose }}>{erro}</div>}

        <div style={{ display: "flex", gap: T.sp(10) }}>
          <button onClick={onClose} style={{ flex: 1, padding: `${T.sp(12)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: "transparent", color: T.textMuted, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}>Cancelar</button>
          <button onClick={handleConfirmar} disabled={saving} style={{ flex: 2, padding: `${T.sp(12)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: saving ? T.textFaint : T.text, color: saving ? T.textSub : T.bg, border: "none", borderRadius: 10, cursor: saving ? "default" : "pointer" }}>
            {saving ? "A trocar..." : "Confirmar Troca"}
          </button>
        </div>
      </div>
    </div>
  );
}


export function CompareModal({ compareTickers, onChangeTickers, onClose }) {
  const { dialogProps } = useModalA11y(true, onClose);
  const { T } = useApp();
  const [dados, setDados] = useState({});
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("3mo");
  const [busca, setBusca] = useState("");
  const cores = [T.cyan, T.amber, T.rose];

  const tickers = useMemo(() => compareTickers.map(t => WATCHLIST.find(w => w.ticker === t)).filter(Boolean), [compareTickers]);

  useEffect(() => {
    if (!tickers.length) return;
    setLoading(true);
    Promise.all(tickers.map(t =>
      window.electronAPI.fetchPriceHistory(t.ticker, range, t.nome)
        .then(d => ({ ticker: t.ticker, data: d || [] }))
        .catch(() => ({ ticker: t.ticker, data: [] }))
    )).then(resultados => {
      const novo = {};
      resultados.forEach(r => { novo[r.ticker] = r.data; });
      setDados(novo);
      setLoading(false);
    });
  }, [tickers, range]);

  const merged = useMemo(() => {
    const primeiro = tickers[0];
    const base = dados[primeiro?.ticker];
    if (!base || !base.length) return [];
    return base.map((pt, i) => {
      const row = { label: (pt.date || "").slice(5) };
      tickers.forEach(t => {
        const serie = dados[t.ticker];
        if (serie && serie[i]) {
          const inicio = serie[0].price;
          row[t.ticker] = inicio > 0 ? ((serie[i].price - inicio) / inicio) * 100 : 0;
        }
      });
      return row;
    });
  }, [dados, tickers]);

  const resumoFinal = useMemo(() => {
    if (!merged.length) return {};
    const ultima = merged[merged.length - 1];
    const r = {};
    tickers.forEach(t => { r[t.ticker] = ultima[t.ticker]; });
    return r;
  }, [merged, tickers]);

  const sugestoes = useMemo(() => {
    if (!busca.trim() || compareTickers.length >= 3) return [];
    const q = busca.trim().toLowerCase();
    return WATCHLIST.filter(a => !compareTickers.includes(a.ticker) && (a.nome.toLowerCase().includes(q) || a.ticker.toLowerCase().includes(q))).slice(0, 5);
  }, [busca, compareTickers]);

  const adicionar = (ticker) => {
    if (compareTickers.length >= 3 || compareTickers.includes(ticker)) return;
    onChangeTickers([...compareTickers, ticker]);
    setBusca("");
  };
  const remover = (ticker) => onChangeTickers(compareTickers.filter(t => t !== ticker));

  return (
    <div style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3200 }} onClick={onClose}>
      <div {...dialogProps} style={{ background: T.bgCardAlt, border: `1px solid ${T.border}`, borderRadius: 20, padding: `${T.sp(32)}px`, width: "min(640px, 92vw)", boxSizing: "border-box" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div className="font-syne" style={{ fontSize: 18, fontWeight: 800, color: T.text }}>Comparação</div>
          <div style={{ display: "flex", gap: T.sp(4), alignItems: "center" }}>
            {["1mo", "3mo", "1y"].map(r => (
              <button key={r} onClick={() => setRange(r)} style={{ padding: `${T.sp(6)}px ${T.sp(12)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: range === r ? T.text : "transparent", color: range === r ? T.bg : T.textMuted, border: `1px solid ${range === r ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>{r}</button>
            ))}
            <button onClick={onClose} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, width: 30, height: 30, cursor: "pointer", fontSize: 14, marginLeft: 6 }}>✕</button>
          </div>
        </div>

        <div style={{ display: "flex", gap: T.sp(10), marginBottom: 16, flexWrap: "wrap" }}>
          {tickers.map((t, i) => (
            <div key={t.ticker} style={{ display: "flex", alignItems: "center", gap: T.sp(8), background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 8, padding: `${T.sp(6)}px ${T.sp(10)}px` }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: cores[i] }} />
              <span style={{ fontSize: 10, color: T.textSub }}>{t.nome}</span>
              {resumoFinal[t.ticker] != null && (
                <span className="font-syne" style={{ fontSize: 11, fontWeight: 700, color: resumoFinal[t.ticker] >= 0 ? T.green : T.rose }}>{resumoFinal[t.ticker] >= 0 ? "+" : ""}{resumoFinal[t.ticker].toFixed(2)}%</span>
              )}
              <button onClick={() => remover(t.ticker)} style={{ background: "transparent", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 11 }}>✕</button>
            </div>
          ))}
          {compareTickers.length < 3 && (
            <div style={{ position: "relative" }}>
              <input type="text" value={busca} onChange={e => setBusca(e.target.value)} placeholder="+ Adicionar ativo..." style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: `${T.sp(8)}px ${T.sp(12)}px`, fontSize: 11, color: T.text, outline: "none", width: 160, boxSizing: "border-box" }} />
              {sugestoes.length > 0 && (
                <div style={{ position: "absolute", top: "110%", left: 0, background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 8, overflow: "hidden", zIndex: 10, width: 200 }}>
                  {sugestoes.map(s => (
                    <div key={s.ticker} onClick={() => adicionar(s.ticker)} style={{ padding: `${T.sp(8)}px ${T.sp(12)}px`, fontSize: 11, color: T.textSub, cursor: "pointer" }}>{s.nome}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 12, padding: `${T.sp(16)}px`, height: 220 }}>
          {loading ? (
            <ChartSkeleton height={220} />
          ) : merged.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={merged.map(m => {
                const iso = (m.label || "").slice(0, 10);
                const parts = iso.split("-");
                return { ...m, label: parts.length === 3 ? `${parts[2]}/${parts[1]}` : (parts.length === 2 ? `${parts[1].slice(0, 2)}/${parts[0]}` : iso) };
              })}>
                <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={30} />
                <YAxis tickFormatter={v => `${v.toFixed(0)}%`} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={44} />
                <Tooltip contentStyle={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 10, color: T.text }} labelStyle={{ color: T.cyan, fontWeight: 700 }} formatter={(v, name) => [`${v.toFixed(2)}%`, tickers.find(t => t.ticker === name)?.nome || name]} />
                <ReferenceLine y={0} stroke={T.textMuted} strokeDasharray="3 3" />
                {tickers.map((t, i) => (
                  <Area key={t.ticker} type="monotone" dataKey={t.ticker} stroke={cores[i]} fill="none" strokeWidth={2} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: T.textFaint, fontStyle: "italic" }}>Sem dados suficientes.</div>
          )}
        </div>
      </div>
    </div>
  );
}

