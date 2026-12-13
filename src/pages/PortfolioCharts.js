import React, { useMemo, useState, useEffect } from "react";
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, PieChart, Pie, Cell, ReferenceLine } from "recharts";
import { ff, fmt, calcVaR, calcRecoveryTime, calcCorrelationMatrix, calcFIREContribution, calcCoreVsSatellite, calcBreakevenTimeline, calcPLDistribution, calcEfficientFrontier } from "../engine";
import { InfoTip, Badge, ChartSkeleton } from "../components/ui";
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
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>Benchmark</div>
      <div style={{ fontSize: 11, color: T.textFaint, fontStyle: "italic" }}>Sem histórico ainda — clique "Atualizar Preços" para começar a registar.</div>
    </div>
  );

  const { AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer, CartesianGrid } = require("recharts");
  const portColor  = T.cyan;
  const benchColor = bench === "BTC" ? T.orange : T.violet;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>Portfólio vs Benchmark</div>
          <div style={{ display: "flex", gap: T.sp(16) }}>
            <div style={{ display: "flex", alignItems: "center", gap: T.sp(6) }}>
              <div style={{ width: 20, height: 2, background: portColor }} />
              <span style={{ fontSize: 9, color: T.textMuted }}>PORTFÓLIO</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: T.sp(6) }}>
              <div style={{ width: 20, height: 2, background: benchColor, opacity: 0.7 }} />
              <span style={{ fontSize: 9, color: T.textMuted }}>{bench}</span>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: T.sp(4) }}>
          {["SPY","BTC"].map(b => (
            <button key={b} onClick={() => setBench(b)} style={{
              padding: `${T.sp(4)}px ${T.sp(12)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase",
              background: bench === b ? T.text : "transparent", color: bench === b ? T.bg : T.textMuted,
              border: `1px solid ${bench === b ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer"
            }}>{b}</button>
          ))}
        </div>
      </div>
      {loading ? (
        <ChartSkeleton height={160} />
      ) : merged.length < 2 ? (
        <div style={{ height: 160, display: "flex", alignItems: "center", justifyContent: "center", color: T.textFaint, fontSize: 11, fontStyle: "italic" }}>Poucos dados — atualiza os preços diariamente para construir o histórico.</div>
      ) : (
        <ResponsiveContainer width="100%" height={160}>
          <AreaChart data={merged}>
            <defs>
              <linearGradient id="gPort" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={portColor} stopOpacity={0.15} />
                <stop offset="100%" stopColor={portColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
            <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill:T.textMuted, fontSize:9 }} tickLine={false} axisLine={false} interval={Math.floor(merged.length/6)} />
            <YAxis tickFormatter={v => `${v>0?"+":""}${v.toFixed(0)}%`} stroke={T.textFaint} tick={{ fill:T.textMuted, fontSize:9 }} tickLine={false} axisLine={false} width={42} />
            <Tooltip contentStyle={{ background:T.bgHover, border:"1px solid #333", borderRadius:8, color:T.text, fontSize: 11 }}
              labelFormatter={(label, payload) => {
                const pt = payload?.[0]?.payload;
                if (!pt || pt.benchPct == null) return label;
                const diff = pt.portPct - pt.benchPct;
                return `${label} · Spread: ${diff >= 0 ? "+" : ""}${diff.toFixed(2)} p.p.`;
              }}
              formatter={(v,n) => [`${v>0?"+":""}${v.toFixed(2)}%`, n === "portPct" ? "Portfólio" : bench]} />
            <ReferenceLine y={0} stroke={T.textFaint} strokeDasharray="4 4" />
            <Area type="monotone" dataKey="portPct" stroke={portColor} fill="url(#gPort)" strokeWidth={2} dot={false} />
            <Area type="monotone" dataKey="benchPct" stroke={benchColor} fill="none" strokeWidth={1.5} strokeDasharray="6 3" dot={false} opacity={0.7} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}


export function Heatmap({ posicoes }) {
  const { T } = useApp();
  if (!posicoes.length) return null;

  const getColor = (pct) => {
    if (pct >= 50)  return { bg: `${T.green}20`, border: `${T.green}60`, text: T.green };
    if (pct >= 20)  return { bg: `${T.green}12`, border: `${T.green}40`, text: "#00dd55" };
    if (pct >= 5)   return { bg: `${T.green}08`, border: `${T.green}25`, text: "#00bb44" };
    if (pct >= 0)   return { bg: `${T.green}04`, border: `${T.green}15`, text: "#009933" };
    if (pct >= -10) return { bg: `${T.rose}08`, border: `${T.rose}25`, text: "#cc0033" };
    if (pct >= -30) return { bg: `${T.rose}14`, border: `${T.rose}40`, text: "#ff0044" };
    return          { bg: `${T.rose}22`, border: `${T.rose}60`, text: T.rose };
  };

  const sorted = [...posicoes].sort((a, b) => b.current - a.current).filter(p => p.current > 0);

  // Espaço lógico fixo (proporções, não pixels reais) — renderizado depois em % para ser responsivo
  const LW = 1200, LH = 420;
  const rects = squarify(sorted.map(p => ({ ...p, value: p.current })), 0, 0, LW, LH);

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>
          Mapa de Performance
        </div>
        <div style={{ display: "flex", gap: T.sp(16), alignItems: "center" }}>
          {[["≥+50%",T.green],["0%","#009933"],["<0%",T.rose]].map(([l,c]) => (
            <div key={l} style={{ display: "flex", alignItems: "center", gap: T.sp(5) }}>
              <div style={{ width: 8, height: 8, borderRadius: 2, background: c, opacity: 0.6 }} />
              <span style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.05em" }}>{l}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: "relative", width: "100%", height: 420 }}>
        {rects.map((r, i) => {
          const col = getColor(r.pct);
          const pad = 4;
          const showText = r.w > 95 && r.h > 60;
          const pctFontSize = r.w < 120 ? 12 : 15;
          return (
            <div
              key={r.id || i}
              style={{
                position: "absolute",
                left: `${(r.x / LW) * 100}%`, top: `${(r.y / LH) * 100}%`,
                width: `${(r.w / LW) * 100}%`, height: `${(r.h / LH) * 100}%`,
                padding: pad,
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  width: "100%", height: "100%",
                  background: col.bg, border: `1px solid ${col.border}`,
                  borderRadius: 10, padding: `${T.sp(10)}px ${T.sp(12)}px`,
                  display: "flex", flexDirection: "column", justifyContent: "space-between",
                  cursor: "pointer", transition: "filter 0.15s", overflow: "hidden",
                  boxSizing: "border-box",
                }}
                onMouseEnter={e => { e.currentTarget.style.filter = "brightness(1.25)"; }}
                onMouseLeave={e => { e.currentTarget.style.filter = "brightness(1)"; }}
                title={`${r.nome}: ${r.pct >= 0 ? "+" : ""}${r.pct.toFixed(1)}%`}
              >
                {showText ? (
                  <>
                    <div>
                      <div className="font-syne" style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.nome}</div>
                      <div style={{ fontSize: 9, color: T.textMuted }}>{r.ticker}</div>
                    </div>
                    <div>
                      <div className="tabular-nums" style={{ fontSize: pctFontSize, fontWeight: 800, color: col.text, whiteSpace: "nowrap" }}>
                        {r.pct >= 0 ? "+" : ""}{r.pct.toFixed(1)}%
                      </div>
                    </div>
                  </>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: "100%", gap: 2 }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: T.textSub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {r.ticker || r.nome}
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 11, fontWeight: 800, color: col.text, whiteSpace: "nowrap" }}>
                      {r.pct >= 0 ? "+" : ""}{r.pct.toFixed(0)}%
                    </div>
                  </div>
                )}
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
            <div style={{ fontSize:9, color:T.textMuted, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>{label}</div>
            <div className="font-syne" style={{ fontSize:13, fontWeight:800, color:c }}>{pl>=0?"+":""}<span className="money-blur">{Math.round(pl).toLocaleString("pt-PT")}€</span></div>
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
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>📊 Distribuição de P&L</div>
      <div style={{ fontSize: 10, color: T.textMuted, marginBottom: 20 }}>{data.nWinners} ativos no verde · {data.nLosers} no vermelho</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.sp(16), marginBottom: 20 }}>
        <div style={{ background: `${T.green}08`, border: "1px solid #00ff6625", borderRadius: 14, padding: `${T.sp(16)}px ${T.sp(20)}px` }}>
          <div style={{ fontSize: 9, color: T.green, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Total Ganho</div>
          <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: T.green }}>+<span className="money-blur">{ff(data.totalWinnersPL)}</span></div>
        </div>
        <div style={{ background: `${T.rose}08`, border: "1px solid #ff005525", borderRadius: 14, padding: `${T.sp(16)}px ${T.sp(20)}px` }}>
          <div style={{ fontSize: 9, color: T.rose, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Total Perdido</div>
          <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: T.rose }}><span className="money-blur">{ff(data.totalLosersPL)}</span></div>
        </div>
      </div>

      {data.worstOutweighsBest && data.worstLoser && (
        <div style={{ background: `${T.rose}08`, border: "1px solid #ff005525", borderRadius: 10, padding: `${T.sp(14)}px ${T.sp(18)}px`, fontSize: 11, color: T.orange, lineHeight: 1.6, marginBottom: 16 }}>
          ⚠️ A maior posição perdedora (<strong>{data.worstLoser.nome}</strong>, <span className="money-blur">{ff(data.worstLoser.pl)}</span>) pesa mais que os 3 maiores ganhadores juntos.
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.sp(16) }}>
        <div>
          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Top Ganhadores</div>
          {data.topWinners.map((w,i)=>(
            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 11 }}>
              <span style={{ color: T.textSub }}>{w.nome}</span>
              <span style={{ color: T.green, fontWeight: 700 }}>+<span className="money-blur">{ff(w.pl)}</span></span>
            </div>
          ))}
        </div>
        <div>
          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Top Perdedores</div>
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
  const varData = React.useMemo(() => calcVaR(portfolio_historico, totalCurrent), [portfolio_historico, totalCurrent]);
  const recovery = React.useMemo(() => calcRecoveryTime(portfolio_historico), [portfolio_historico]);
  const corr = React.useMemo(() => calcCorrelationMatrix(portfolio_posicoes), [portfolio_posicoes]);

  if (!varData && !recovery && !corr) return null;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 20 }}>🛡️ Painel de Risco</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: T.sp(16), marginBottom: 20 }}>
        {varData && (
          <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 14, padding: `${T.sp(18)}px ${T.sp(20)}px` }}>
            <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>VaR {varData.confidence}% · 30 dias</div>
            <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: T.orange, marginBottom: 4 }}>-<span className="money-blur">{ff(varData.var30dEur)}</span></div>
            <div style={{ fontSize: 10, color: "#666" }}>{varData.var30dPct}% · vol. diária {varData.dailyVol}%</div>
          </div>
        )}
        {recovery && (
          <div style={{ background: T.bgHover, border: `1px solid ${T.border}`, borderRadius: 14, padding: `${T.sp(18)}px ${T.sp(20)}px` }}>
            <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Recuperação do Maior Drawdown</div>
            {recovery.stillRecovering ? (
              <>
                <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: T.amber, marginBottom: 4 }}>{recovery.daysSinceTrough}d</div>
                <div style={{ fontSize: 10, color: "#666" }}>ainda em recuperação ({recovery.maxDDPct}%)</div>
              </>
            ) : (
              <>
                <div className="font-syne" style={{ fontSize: 20, fontWeight: 800, color: T.green, marginBottom: 4 }}>{recovery.daysToRecover}d</div>
                <div style={{ fontSize: 10, color: "#666" }}>até recuperar ({recovery.maxDDPct}%)</div>
              </>
            )}
          </div>
        )}
      </div>

      {corr && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em" }}>Correlação Crypto-a-Crypto</span>
            <span className="font-syne" style={{ fontSize: 14, fontWeight: 800, color: corr.diversificationIllusion ? T.orange : T.green }}>{corr.avgCorrelation}</span>
          </div>
          {corr.diversificationIllusion && (
            <div style={{ background: `${T.rose}08`, border: "1px solid #ff005525", borderRadius: 10, padding: `${T.sp(12)}px ${T.sp(16)}px`, fontSize: 11, color: T.orange, lineHeight: 1.6 }}>
              ⚠️ Correlação média alta — os teus criptoativos tendem a mover-se juntos. Tens menos diversificação do que o número de posições sugere.
            </div>
          )}
        </div>
      )}
    </div>
  );
}


export function EfficientFrontierChart({ portfolio_posicoes, portfolio_historico, sp_ret }) {
  const { T } = useApp();
  const data = React.useMemo(() => calcEfficientFrontier(portfolio_posicoes, portfolio_historico, sp_ret), [portfolio_posicoes, portfolio_historico, sp_ret]);
  if (!data) return null;

  const maxRisk = Math.max(...data.points.map(p=>p.risk), 0.1);
  const maxReturn = Math.max(...data.points.map(p=>p.return), 0.1);
  const W = 100, H = 100, PAD = 12;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>📈 Risco vs Retorno</div>
      <div style={{ fontSize: 10, color: T.textMuted, marginBottom: 24 }}>Onde estás vs alocações alternativas (aproximação)</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={220} style={{ overflow: "visible" }}>
        <line x1={PAD} y1={H-PAD} x2={W-PAD} y2={H-PAD} stroke={T.textFaint} strokeWidth="0.5" />
        <line x1={PAD} y1={PAD} x2={PAD} y2={H-PAD} stroke={T.textFaint} strokeWidth="0.5" />
        <text x={W/2} y={H-2} fill={T.textMuted} fontSize="3" textAnchor="middle">Risco (volatilidade anualizada) →</text>
        <text x={3} y={H/2} fill={T.textMuted} fontSize="3" textAnchor="middle" transform={`rotate(-90 3 ${H/2})`}>Retorno esperado →</text>
        {data.points.map((p,i) => {
          const x = PAD + (p.risk/maxRisk) * (W-2*PAD);
          const y = (H-PAD) - (p.return/maxReturn) * (H-2*PAD);
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={p.isCurrent?3:2} fill={p.color} opacity={p.isCurrent?1:0.7} style={{ filter: `drop-shadow(0 0 3px ${p.color})` }} />
              <text x={x} y={y-4} fill={p.color} fontSize="3" textAnchor="middle" fontWeight={p.isCurrent?700:400}>{p.label}</text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 10, color: "#666" }}>
        <span>Exposição atual: Crypto {data.cryptoPct.toFixed(0)}% · ETF {data.etfPct.toFixed(0)}%</span>
      </div>
    </div>
  );
}


export function Sparkline({ pontos, cor, height = 32 }) {
  if (!pontos || pontos.length < 2) return null;
  const w = 100, h = height;
  const vals = pontos.map(p => p.price);
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${h - ((v - min) / range) * h}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
      <polyline points={pts} fill="none" stroke={cor} strokeWidth="1.5" opacity="0.8" />
    </svg>
  );
}


export function CardSkeleton() {
  const { T } = useApp();
  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, padding: `${T.sp(20)}px`, display: "flex", flexDirection: "column", gap: T.sp(10) }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <div style={{ width: 100, height: 14, background: T.border, borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
        <div style={{ width: 60, height: 14, background: T.border, borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
      </div>
      <div style={{ width: "100%", height: 10, background: "#131313", borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
      <div style={{ width: "70%", height: 10, background: "#131313", borderRadius: 4, animation: "pulse 1.4s ease-in-out infinite" }} />
      <div style={{ width: "100%", height: 32, background: T.bgHover, borderRadius: 8, animation: "pulse 1.4s ease-in-out infinite" }} />
    </div>
  );
}

