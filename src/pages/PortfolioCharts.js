import React, { useMemo, useState, useEffect } from "react";
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, PieChart, Pie, Cell, ReferenceLine, CartesianGrid } from "recharts";
import { ff, fmt, calcVaR, calcRecoveryTime, calcCorrelationMatrix, calcFIREContribution, calcCoreVsSatellite, calcBreakevenTimeline, calcPLDistribution, calcEfficientFrontier } from "../engine";
import { Card, InfoTip, Badge, ChartSkeleton, Slicer } from "../components/ui";
import VeltroChartTooltip from "../components/VeltroChartTooltip";
import {
  getChartGridProps,
  getXAxisProps,
  getYAxisProps,
  getActiveDot,
  getCursorProps,
  renderAreaGradients,
  fmtChartPct,
} from "../components/charts/chartTheme";
import { useApp } from "../context/AppContext";
import { squarify } from "./portfolioHelpers";

export function BenchmarkChart({ portfolio_historico }) {
  const { T } = useApp();
  const [benchData, setBenchData] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [bench, setBench] = React.useState("SPY");

  React.useEffect(() => {
    if (!portfolio_historico.length || !window.electronAPI?.fetchPriceHistory) return;
    setLoading(true);
    const ticker = bench === "BTC" ? "BTC-EUR" : "SXR8.DE";
    window.electronAPI.fetchPriceHistory(ticker, "1y")
      .then(res => {
        const pts = Array.isArray(res) ? res : (res?.history || res?.points || []);
        const raw = pts
          .map(p => ({
            data: p.date || p.data || (p.time ? new Date(Number(p.time) * 1000).toISOString().slice(0, 10) : null),
            close: p.close ?? p.price,
          }))
          .filter(d => d.data && d.close != null);
        setBenchData(raw);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [bench, portfolio_historico]);

  const merged = React.useMemo(() => {
    if (!portfolio_historico.length) return [];
    const portMap = Object.fromEntries(portfolio_historico.map(h => [h.data, h]));
    const portDates = portfolio_historico.map(h => h.data).sort();
    const firstDate = portDates[0];
    const firstPortVal = portMap[firstDate]?.valor;
    const benchMap = Object.fromEntries(benchData.map(d => [d.data, d.close]));
    const firstBenchEntry = benchData.find(d => d.data >= firstDate);
    const firstBenchVal = firstBenchEntry?.close;

    return portDates.map(data => {
      const entry = portMap[data];
      const portVal = entry?.valor ?? 0;
      const inv = entry?.investido ?? entry?.invested ?? entry?.custo;
      const portPct = inv > 0
        ? ((portVal - inv) / inv) * 100
        : (firstPortVal > 0 ? ((portVal - firstPortVal) / firstPortVal) * 100 : 0);
      const bc = benchMap[data] ?? benchData.filter(d => d.data <= data).slice(-1)[0]?.close ?? null;
      const benchPct = bc != null && firstBenchVal > 0 ? ((bc - firstBenchVal) / firstBenchVal) * 100 : null;
      return { label: data.slice(5), portPct: +portPct.toFixed(2), benchPct: benchPct != null ? +benchPct.toFixed(2) : null };
    }).filter(d => d.benchPct != null);
  }, [portfolio_historico, benchData]);

  if (!portfolio_historico.length) return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radiusCard || T.radius, padding: `${T.sp(24)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>Benchmark</div>
      <div style={{ fontSize: 11, color: T.textFaint, fontStyle: "italic" }}>Sem histórico ainda — clique "Atualizar Preços" para começar a registar.</div>
    </div>
  );

  const portColor  = T.cyan;
  const benchColor = bench === "BTC" ? T.orange : T.violet;

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        <div>
          <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>Portfólio vs Benchmark</div>
          <div style={{ display: "flex", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: portColor, boxShadow: `0 0 8px ${portColor}70` }} />
              <span style={{ fontSize: 10, color: T.textSub, fontWeight: 600 }}>PORTFÓLIO</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 14, height: 2, borderTop: `2px dashed ${benchColor}`, opacity: 0.85 }} />
              <span style={{ fontSize: 10, color: T.textSub, fontWeight: 600 }}>{bench}</span>
            </div>
          </div>
        </div>
        <Slicer
          size="sm"
          value={bench}
          onChange={setBench}
          options={[{ value: "SPY", label: "S&P 500" }, { value: "BTC", label: "BTC" }]}
        />
      </div>
      {loading ? (
        <ChartSkeleton height={180} />
      ) : merged.length < 2 ? (
        <div style={{ height: 180, display: "flex", alignItems: "center", justifyContent: "center", color: T.textFaint, fontSize: 11, fontStyle: "italic" }}>Poucos dados — atualiza os preços diariamente para construir o histórico.</div>
      ) : (
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={merged} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <defs>{renderAreaGradients([{ id: "gPortBench", color: portColor, topOpacity: 0.34, bottomOpacity: 0.03 }])}</defs>
            <CartesianGrid {...getChartGridProps(T)} />
            <XAxis dataKey="label" {...getXAxisProps(T, { interval: Math.max(0, Math.floor(merged.length / 6)) })} />
            <YAxis {...getYAxisProps(T, fmtChartPct, { width: 48 })} />
            <Tooltip
              cursor={getCursorProps(T)}
              content={
                <VeltroChartTooltip
                  valueFormatter={(v) => fmtChartPct(v)}
                />
              }
            />
            <ReferenceLine y={0} stroke={T.textFaint} strokeDasharray="4 4" strokeOpacity={0.6} />
            <Area type="monotone" dataKey="portPct" name="Portfólio" stroke={portColor} fill="url(#gPortBench)" strokeWidth={2.2} dot={false} activeDot={getActiveDot(portColor, T)} />
            <Area type="monotone" dataKey="benchPct" name={bench} stroke={benchColor} fill="none" strokeWidth={1.6} strokeDasharray="5 4" dot={false} activeDot={getActiveDot(benchColor, T)} opacity={0.8} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}


export function Heatmap({ posicoes }) {
  const { T } = useApp();
  if (!posicoes.length) return null;

  const getColor = (pct) => {
    if (pct >= 50)  return { bg: `${T.green}24`, border: `${T.green}66`, text: T.green };
    if (pct >= 20)  return { bg: `${T.green}18`, border: `${T.green}4d`, text: T.green };
    if (pct >= 5)   return { bg: `${T.green}10`, border: `${T.green}35`, text: T.green };
    if (pct >= 0)   return { bg: `${T.green}08`, border: `${T.green}24`, text: T.green };
    if (pct >= -10) return { bg: `${T.rose}10`, border: `${T.rose}35`, text: T.rose };
    if (pct >= -30) return { bg: `${T.rose}1a`, border: `${T.rose}50`, text: T.rose };
    return          { bg: `${T.rose}26`, border: `${T.rose}66`, text: T.rose };
  };

  const sorted = [...posicoes].sort((a, b) => b.current - a.current).filter(p => p.current > 0);
  const totalCurrent = sorted.reduce((s, p) => s + (p.current || 0), 0);
  const items = sorted.map(p => ({
    ...p,
    peso: totalCurrent > 0 ? (p.current / totalCurrent) * 100 : 0,
  }));

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radiusCard || T.radius, padding: `${T.sp(24)}px` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>
          Mapa de Performance
        </div>
        <div style={{ display: "flex", gap: T.sp(16), alignItems: "center" }}>
          {[["≥+50%",T.green],["0%",T.teal || T.green],["<0%",T.rose]].map(([l,c]) => (
            <div key={l} style={{ display: "flex", alignItems: "center", gap: T.sp(5) }}>
              <div style={{ width: 8, height: 8, borderRadius: 2, background: c, opacity: 0.6 }} />
              <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.05em" }}>{l}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 10 }}>
        {items.map((r, i) => {
          const col = getColor(r.pct);
          return (
            <div
              key={r.id || i}
              style={{
                background: col.bg,
                border: `1px solid ${col.border}`,
                borderRadius: 12,
                padding: "12px 14px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 10,
                cursor: "pointer",
                transition: "filter 0.15s, transform 0.15s",
                minHeight: 88,
              }}
              onMouseEnter={e => { e.currentTarget.style.filter = "brightness(1.22)"; }}
              onMouseLeave={e => { e.currentTarget.style.filter = "brightness(1)"; }}
              title={`${r.nome} (${r.ticker || "—"}): ${r.pct >= 0 ? "+" : ""}${r.pct.toFixed(1)}%`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {r.nome}
                  </div>
                  <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>{r.ticker || "—"}</div>
                </div>
                <span className="tabular-nums" style={{ fontSize: 10, fontWeight: 600, color: T.textMuted, flexShrink: 0 }}>
                  {r.peso ? `${r.peso.toFixed(1)}%` : ""}
                </span>
              </div>
              <div className="tabular-nums" style={{ fontSize: 16, fontWeight: 800, color: col.text }}>
                {r.pct >= 0 ? "+" : ""}{r.pct.toFixed(1)}%
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


export function PLPeriodo({ pos, portfolio_historico }) {
  const { T } = useApp();
  const periodos = React.useMemo(() => {
    if (!portfolio_historico.length) return null;
    const hoje = new Date();
    const snap = (dias) => {
      const alvo = new Date(hoje); alvo.setDate(alvo.getDate() - dias);
      const alvoStr = alvo.toISOString().slice(0,10);
      const entry = [...portfolio_historico].reverse().find(h => h.data <= alvoStr);
      return entry?.valor || null;
    };
    const cur = pos.precoActual * pos.quantidade;
    const calc = (dias) => {
      const old = snap(dias);
      if (!old) return null;
      const ratio = cur / (old * (pos.current / portfolio_historico[portfolio_historico.length-1]?.valor || 1));
      return null;
    };
    // Usar precoAnterior para 24h
    const val24h = pos.precoAnterior > 0 ? pos.precoAnterior * pos.quantidade : null;
    const cur_val = pos.precoActual * pos.quantidade;
    return [
      { label:"24h",  pl: val24h ? cur_val - val24h : null },
    ].filter(p => p.pl !== null);
  }, [pos, portfolio_historico]);

  if (!periodos?.length) return null;
  return (
    <div style={{ display:"flex", gap: T.sp(8), flexWrap:"wrap" }}>
      {periodos.map(({label, pl}) => {
        const c = pl >= 0 ? T.green : T.rose;
        return (
          <div key={label} style={{ background:`${c}08`, border:`1px solid ${c}20`, borderRadius:8, padding: `${T.sp(8)}px ${T.sp(14)}px` }}>
            <div style={{ fontSize:10, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>{label}</div>
            <div className="v-num" style={{ fontSize:13, fontWeight:800, color:c }}>{pl>=0?"+":""}<span className="money-blur">{Math.round(pl).toLocaleString("pt-PT")}€</span></div>
          </div>
        );
      })}
    </div>
  );
}


export function PLDistribution({ portfolio_posicoes }) {
  const { T } = useApp();
  const data = React.useMemo(() => calcPLDistribution(portfolio_posicoes), [portfolio_posicoes]);
  if (!data) return null;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radiusCard || T.radius, padding: `${T.sp(24)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>📊 Distribuição de P&L</div>
      <div style={{ fontSize: 10, color: T.textMuted, marginBottom: 20 }}>{data.nWinners} ativos no verde · {data.nLosers} no vermelho</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.sp(16), marginBottom: 20 }}>
        <div style={{ background: `${T.green}08`, border: `1px solid ${T.green}38`, borderRadius: 14, padding: `${T.sp(16)}px ${T.sp(20)}px` }}>
          <div style={{ fontSize: 10, color: T.green, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Total Ganho</div>
          <div className="v-num" style={{ fontSize: 20, fontWeight: 800, color: T.green }}>+<span className="money-blur">{ff(data.totalWinnersPL)}</span></div>
        </div>
        <div style={{ background: `${T.rose}08`, border: `1px solid ${T.rose}38`, borderRadius: 14, padding: `${T.sp(16)}px ${T.sp(20)}px` }}>
          <div style={{ fontSize: 10, color: T.rose, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Total Perdido</div>
          <div className="v-num" style={{ fontSize: 20, fontWeight: 800, color: T.rose }}><span className="money-blur">{ff(data.totalLosersPL)}</span></div>
        </div>
      </div>

      {data.worstOutweighsBest && data.worstLoser && (
        <div style={{ background: `${T.rose}08`, border: `1px solid ${T.rose}38`, borderRadius: 10, padding: `${T.sp(14)}px ${T.sp(18)}px`, fontSize: 11, color: T.orange, lineHeight: 1.6, marginBottom: 16 }}>
          ⚠️ A maior posição perdedora (<strong>{data.worstLoser.nome}</strong>, <span className="money-blur">{ff(data.worstLoser.pl)}</span>) pesa mais que os 3 maiores ganhadores juntos.
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.sp(16) }}>
        <div>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Top Ganhadores</div>
          {data.topWinners.map((w,i)=>(
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 11 }}>
              <span style={{ color: T.textSub }}>{w.nome}</span>
              <span style={{ color: T.green, fontWeight: 700 }}>+<span className="money-blur">{ff(w.pl)}</span></span>
            </div>
          ))}
        </div>
        <div>
          <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Top Perdedores</div>
          {data.topLosers.map((l,i)=>(
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 11 }}>
              <span style={{ color: T.textSub }}>{l.nome}</span>
              <span style={{ color: T.rose, fontWeight: 700 }}><span className="money-blur">{ff(l.pl)}</span></span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


export function RiskPanel({ portfolio_historico, portfolio_posicoes, totalCurrent }) {
  const { T } = useApp();
  const effectiveTotal = React.useMemo(() => {
    if (Number.isFinite(totalCurrent) && totalCurrent > 0) return totalCurrent;
    return (portfolio_posicoes || []).reduce((sum, p) => sum + (Number(p.precoActual || 0) * Number(p.quantidade || 0)), 0);
  }, [totalCurrent, portfolio_posicoes]);

  const varData = React.useMemo(() => calcVaR(portfolio_historico, effectiveTotal), [portfolio_historico, effectiveTotal]);
  const recovery = React.useMemo(() => calcRecoveryTime(portfolio_historico), [portfolio_historico]);
  const corr = React.useMemo(() => calcCorrelationMatrix(portfolio_posicoes), [portfolio_posicoes]);
  const histCount = Array.isArray(portfolio_historico) ? portfolio_historico.length : 0;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radiusCard || T.radius, padding: `${T.sp(24)}px` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>🛡️ Painel de Risco</div>
        <span style={{ fontSize: 10, color: T.textMuted }}>{histCount} registos diários</span>
      </div>

      {!varData && !recovery && !corr ? (
        <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 12, padding: "14px 16px", fontSize: 12, color: T.textSub, lineHeight: 1.55 }}>
          Ainda não existem registos históricos suficientes (mínimo de 5 dias de cotações) para calcular o VaR 95% e o tempo de recuperação. Atualiza as cotações regularmente para preencher este painel automaticamente.
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: T.sp(14), marginBottom: corr ? 20 : 0 }}>
            {varData && Number.isFinite(varData.var30dEur) ? (
              <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 14, padding: `${T.sp(18)}px ${T.sp(20)}px` }}>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>VaR {varData.confidence}% · 30 dias</div>
                <div className="v-num" style={{ fontSize: 20, fontWeight: 800, color: T.orange, marginBottom: 4 }}>-<span className="money-blur">{ff(Math.abs(varData.var30dEur))}</span></div>
                <div style={{ fontSize: 10, color: T.textMuted }}>-{Math.abs(varData.var30dPct).toFixed(1)}% · vol. diária {Number(varData.dailyVol).toFixed(2)}%</div>
              </div>
            ) : (
              <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 14, padding: `${T.sp(18)}px ${T.sp(20)}px` }}>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>VaR 95% · 30 dias</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: T.textSub, marginBottom: 4 }}>A recolher histórico</div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Necessita de ≥5 dias de histórico ({histCount}/5).</div>
              </div>
            )}

            {recovery ? (
              <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 14, padding: `${T.sp(18)}px ${T.sp(20)}px` }}>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Recuperação do Maior Drawdown</div>
                {recovery.stillRecovering ? (
                  <>
                    <div className="v-num" style={{ fontSize: 20, fontWeight: 800, color: T.amber, marginBottom: 4 }}>{recovery.daysSinceTrough}d</div>
                    <div style={{ fontSize: 10, color: T.textMuted }}>ainda em recuperação ({recovery.maxDDPct}%)</div>
                  </>
                ) : (
                  <>
                    <div className="v-num" style={{ fontSize: 20, fontWeight: 800, color: T.green, marginBottom: 4 }}>{recovery.daysToRecover}d</div>
                    <div style={{ fontSize: 10, color: T.textMuted }}>até recuperar ({recovery.maxDDPct}%)</div>
                  </>
                )}
              </div>
            ) : (
              <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 14, padding: `${T.sp(18)}px ${T.sp(20)}px` }}>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Recuperação de Drawdown</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: T.green, marginBottom: 4 }}>Sem quedas relevantes</div>
                <div style={{ fontSize: 10, color: T.textMuted }}>Carteira próxima de máximos ou sem queda &gt;1% no histórico.</div>
              </div>
            )}
          </div>

          {corr && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em" }}>Correlação Crypto-a-Crypto</span>
                <span className="v-num" style={{ fontSize: 14, fontWeight: 800, color: corr.diversificationIllusion ? T.orange : T.green }}>{corr.avgCorrelation}</span>
              </div>
              {corr.diversificationIllusion && (
                <div style={{ background: `${T.rose}08`, border: `1px solid ${T.rose}38`, borderRadius: 10, padding: `${T.sp(12)}px ${T.sp(16)}px`, fontSize: 11, color: T.orange, lineHeight: 1.6 }}>
                  ⚠️ Correlação média alta — os teus criptoativos tendem a mover-se juntos. Tens menos diversificação do que o número de posições sugere.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}


export function EfficientFrontierChart({ portfolio_posicoes, portfolio_historico, sp_ret }) {
  const { T } = useApp();
  const data = React.useMemo(() => calcEfficientFrontier(portfolio_posicoes, portfolio_historico, sp_ret), [portfolio_posicoes, portfolio_historico, sp_ret]);
  if (!data) return null;

  const maxRisk = Math.max(...data.points.map(p => Number.isFinite(p.risk) ? p.risk : 0), 0.1) * 1.12;
  const minReturn = Math.min(0, ...data.points.map(p => Number.isFinite(p.return) ? p.return : 0));
  const maxReturn = Math.max(...data.points.map(p => Number.isFinite(p.return) ? p.return : 0), 0.1) * 1.15;
  const returnSpan = Math.max(0.05, maxReturn - minReturn);
  const W = 520, H = 220, PAD_L = 44, PAD_R = 26, PAD_T = 22, PAD_B = 34;

  const plotted = data.points.map((p) => {
    const safeRisk = Number.isFinite(p.risk) ? Math.max(0, p.risk) : 0;
    const safeRet = Number.isFinite(p.return) ? p.return : 0;
    const x = PAD_L + (safeRisk / maxRisk) * (W - PAD_L - PAD_R);
    const y = (H - PAD_B) - ((safeRet - minReturn) / returnSpan) * (H - PAD_T - PAD_B);
    return { ...p, x, y };
  });

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radiusCard || T.radius, padding: `${T.sp(24)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>📈 Risco vs Retorno</div>
      <div style={{ fontSize: 10, color: T.textMuted, marginBottom: 16 }}>Onde estás vs alocações alternativas (aproximação)</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={220} role="img" aria-label="Gráfico de risco versus retorno esperado" style={{ display: "block", overflow: "visible" }}>
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const gy = (H - PAD_B) - f * (H - PAD_T - PAD_B);
          return <line key={f} x1={PAD_L} y1={gy} x2={W - PAD_R} y2={gy} stroke={T.gridStroke} strokeDasharray="3 3" />;
        })}
        <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={T.borderHover} strokeWidth="1" />
        <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={T.borderHover} strokeWidth="1" />
        <text x={(PAD_L + W - PAD_R) / 2} y={H - 8} fill={T.textMuted} fontSize="11" textAnchor="middle">Risco (volatilidade anualizada) →</text>
        <text x={14} y={(PAD_T + H - PAD_B) / 2} fill={T.textMuted} fontSize="11" textAnchor="middle" transform={`rotate(-90 14 ${(PAD_T + H - PAD_B) / 2})`}>Retorno esperado →</text>
        {plotted.map((p, i) => {
          const hasCloseSibling = plotted.some((o, j) => j !== i && Math.abs(o.x - p.x) < 48 && Math.abs(o.y - p.y) < 18);
          const labelY = hasCloseSibling && p.isCurrent ? Math.min(H - PAD_B - 4, p.y + 18) : Math.max(PAD_T + 8, p.y - 11);
          const anchor = p.x > W - PAD_R - 45 ? "end" : p.x < PAD_L + 45 ? "start" : "middle";
          return (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r={p.isCurrent ? 7 : 5} fill={p.color} opacity={p.isCurrent ? 1 : 0.78} stroke={p.isCurrent ? T.bgCard : "none"} strokeWidth={p.isCurrent ? 2 : 0} />
              <text x={p.x} y={labelY} fill={p.isCurrent ? T.text : T.textSub} fontSize="11" textAnchor={anchor} fontWeight={p.isCurrent ? 800 : 600}>{p.label}</text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 11, color: T.textMuted }}>
        <span>Exposição atual: Crypto {data.cryptoPct.toFixed(0)}% · ETF {data.etfPct.toFixed(0)}%</span>
      </div>
    </div>
  );
}


export function Sparkline({ pontos, cor, height = 32 }) {
  if (!pontos || pontos.length < 2) return null;
  const w = 104, h = height, pad = 3;
  const vals = pontos.map(p => p.price);
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const coords = vals.map((v, i) => [
    pad + (i / (vals.length - 1)) * (w - pad * 2),
    pad + (1 - (v - min) / range) * (h - pad * 2),
  ]);
  const linePts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaPts = `${coords[0][0].toFixed(1)},${h} ${linePts} ${coords[coords.length - 1][0].toFixed(1)},${h}`;
  const [lx, ly] = coords[coords.length - 1];
  const gradId = `spk_${String(cor || "c").replace(/[^a-zA-Z0-9]/g, "")}_${vals.length}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={cor} stopOpacity="0.26" />
          <stop offset="100%" stopColor={cor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPts} fill={`url(#${gradId})`} />
      <polyline points={linePts} fill="none" stroke={cor} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2.6" fill={cor} />
    </svg>
  );
}


export function CardSkeleton() {
  const { T } = useApp();
  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radiusCard || T.radius, padding: `${T.sp(20)}px`, display: "flex", flexDirection: "column", gap: T.sp(10) }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <div style={{ width: 100, height: 14, background: T.border, borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
        <div style={{ width: 60, height: 14, background: T.border, borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
      </div>
      <div style={{ width: "100%", height: 10, background: T.bgElevated, borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
      <div style={{ width: "70%", height: 10, background: T.bgElevated, borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
      <div style={{ width: "100%", height: 32, background: T.bgHover, borderRadius: 8, animation: "pulse 1.4s ease-in-out infinite" }} />
    </div>
  );
}

