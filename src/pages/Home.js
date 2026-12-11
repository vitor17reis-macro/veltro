import { useMemo, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip,
  PieChart, Pie, Cell, ReferenceLine,
} from "recharts";
import { useApp } from "../context/AppContext";
import { ff, ff2, fmt, pp, mLabel, idadeNoMes } from "../engine";
import { calcNetWorthMonthlyHistory } from "../engine/netWorthHistory";
import { PageHeader, Ring, Card, Badge, useCountUp } from "../components/ui";
import SalaryFunnelSVG from "../components/charts/SalaryFunnelSVG";
import { useToast } from "../context/ToastContext";

const getKMeta = (T) => ({
  fm:     { l: "Fundo Maneio",  c: T.cyan },
  sp:     { l: "S&P 500 (ETF)", c: T.violet },
  crypto: { l: "Criptoativos",  c: "#ff5500" },
  car:    { l: "Poupança Carro",c: T.amber },
  cas:    { l: "Poupança Casa", c: T.green },
  liq:    { l: "Liquidez Ordem",c: T.teal },
});

const getStatusColor = (T) => ({
  "on-track": T.teal,
  "watch": T.amber,
  "lagging": T.rose,
  "stable": T.textSub,
  "accelerating": T.teal,
  "decelerating": T.rose,
  "neutral": T.textSub,
});

function HeroSparkline({ pontos, cor, width = 140, height = 38 }) {
  if (!pontos || pontos.length < 2) return null;
  const vals = pontos;
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * width},${height - ((v - min) / range) * height}`).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "block" }}>
      <polyline points={pts} fill="none" stroke={cor} strokeWidth="2.2" opacity="0.9" style={{ filter: `drop-shadow(0 0 4px ${cor}80)` }} />
    </svg>
  );
}

export default function Home() {
  const {
    T, plan, planRealista, healthScore, accumRealData, realData, realKeys,
    fm_t, car_t, sal, desp,
    fireVelocity, crossover, resilience, eventos,
    sqliteTotalBalance, sqliteLiquidBalance, livreAcumulado,
    cryptoMarketValue, cryptoInvestedValue, cryptoEffectiveMarket,
    sp500MarketValue, sp500InvestedValue,
    rebalanceAlerts, goalLabels,
    refreshCashboardSummary, cashboardSummary, portfolio_historico, portfolio_posicoes,
    valoresEscondidos,
  } = useApp();
  const { showToast } = useToast();
  const nav = useNavigate();

  // Garante sincronização imediata dos saldos SQLite ao navegar para o Dashboard
  useEffect(() => {
    refreshCashboardSummary?.();
  }, [refreshCashboardSummary]);

  const K_META = getKMeta(T);
  const STATUS_COLOR = getStatusColor(T);

  const lastKey = realKeys.length > 0 ? realKeys[realKeys.length - 1] : null;
  const rvLatest = lastKey ? accumRealData[lastKey] : null;
  const prevKey = realKeys.length > 1 ? realKeys[realKeys.length - 2] : null;
  const rvPrev = prevKey ? accumRealData[prevKey] : null;

  const acc = useMemo(() => {
    const fm = rvLatest?.fm ?? 0;
    const sp = rvLatest?.sp ?? 0;
    const cryptoCashBoard = rvLatest?.crypto ?? 0;
    const crypto = Math.max(cryptoEffectiveMarket || 0, cryptoCashBoard);
    const cryptoInv = cryptoInvestedValue > 0 ? cryptoInvestedValue : cryptoCashBoard;
    const car = rvLatest?.car ?? 0;
    const cas = rvLatest?.cas ?? 0;
    const nwMetas = fm + sp + crypto + car + cas;
    const nwMetasCashBoard = fm + sp + cryptoCashBoard + car + cas;
    const liq = sqliteLiquidBalance > 0 ? sqliteLiquidBalance : Math.max(0, livreAcumulado || 0);
    const nwTotal = nwMetas + liq;
    const nwCashBoardConsolidated = nwMetasCashBoard + liq;
    const nwSQLite = sqliteTotalBalance > 0 ? sqliteTotalBalance : nwCashBoardConsolidated;
    return {
      fm, sp, crypto, cryptoInv, cryptoCashBoard, car, cas, liq,
      nwMetas,
      nwTotal,
      nwSQLite,
      diffReconciliacao: nwCashBoardConsolidated - nwSQLite,
      totalMonths: realKeys.length,
    };
  }, [rvLatest, cryptoEffectiveMarket, cryptoInvestedValue, sqliteLiquidBalance, sqliteTotalBalance, livreAcumulado, realKeys.length]);

  const nwAnimado = useCountUp(acc.nwTotal);

  const mom = useMemo(() => {
    if (!rvPrev) return null;
    const prevNW = (rvPrev.fm ?? 0) + (rvPrev.sp ?? 0) + (rvPrev.crypto ?? 0) + (rvPrev.car ?? 0) + (rvPrev.cas ?? 0);
    if (prevNW <= 0) return null;
    const currCashBoard = acc.fm + acc.sp + acc.cryptoCashBoard + acc.car + acc.cas;
    return ((currCashBoard - prevNW) / prevNW) * 100;
  }, [rvPrev, acc.fm, acc.sp, acc.cryptoCashBoard, acc.car, acc.cas]);

  const kpis = {
    fm:  { val: acc.fm,  t: fm_t,         p: Math.min(acc.fm / (fm_t || 1), 1) },
    sp:  { val: acc.sp,  t: plan.fire_n1, p: Math.min(acc.sp / (plan.fire_n1 || 1), 1) },
    car: { val: acc.car, t: car_t,        p: Math.min(acc.car / (car_t || 1), 1) },
    cas: { val: acc.cas, t: plan.cs_obj,  p: Math.min(acc.cas / (plan.cs_obj || 1), 1) },
  };

  const yearlyDataRealista = useMemo(() => {
    if (!planRealista?.monthly) return [];
    const out = [];
    for (let yr = 1; yr <= 34; yr++) {
      const row = planRealista.monthly[Math.min(yr * 12, 417) - 1];
      if (row) out.push(row);
    }
    return out;
  }, [planRealista]);

  const wData = useMemo(
    () => yearlyDataRealista.filter((_, i) => i % 2 === 0).map(y => ({ label: `${idadeNoMes(y.m)}a`, Riqueza: y.rich, SP500: y.sp })),
    [yearlyDataRealista]
  );

  const eventMarkers = useMemo(() => {
    if (!eventos || !Array.isArray(eventos) || wData.length === 0) return [];
    const wLabels = wData.map(d => d.label);
    return eventos.map(ev => {
      const age = idadeNoMes(ev.mes);
      let closest = wLabels[0];
      let minDiff = Infinity;
      wLabels.forEach(l => {
        const diff = Math.abs(parseInt(l) - age);
        if (diff < minDiff) { minDiff = diff; closest = l; }
      });
      return { label: closest, texto: ev.texto };
    }).filter((e, i, arr) => e.label !== wLabels[0] && arr.findIndex(x => x.label === e.label) === i);
  }, [eventos, wData]);

  const [nwRange, setNwRange] = useState("YTD");
  // Cotações históricas de 1 ano por ticker (para valorizar Tradicional & Crypto no último dia de cada mês)
  const [priceHistMap, setPriceHistMap] = useState(() => {
    try {
      const raw = sessionStorage.getItem("veltro_nw_hist_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.ts && Date.now() - parsed.ts < 30 * 60 * 1000 && parsed.data) {
          return parsed.data;
        }
      }
    } catch {}
    return {};
  });
  const [loadingHist, setLoadingHist] = useState(false);

  const portfolioTickersKey = useMemo(
    () => (portfolio_posicoes || []).map(p => `${p.ticker}:${p.nome || ""}`).sort().join("|"),
    [portfolio_posicoes]
  );

  useEffect(() => {
    if (!window.electronAPI?.fetchPriceHistory || !portfolio_posicoes?.length) return;
    let cancelled = false;
    const missing = portfolio_posicoes.filter(p => p.ticker && !priceHistMap[p.ticker]);
    if (!missing.length) return;

    setLoadingHist(true);
    Promise.all(
      missing.map(p =>
        window.electronAPI.fetchPriceHistory(p.ticker, "1y", p.nome)
          .then(res => [p.ticker, Array.isArray(res) ? res : (Array.isArray(res?.points) ? res.points : [])])
          .catch(() => [p.ticker, []])
      )
    ).then(entries => {
      if (cancelled) return;
      setPriceHistMap(prev => {
        const next = { ...prev };
        for (const [tk, pts] of entries) {
          if (pts && pts.length) next[tk] = pts;
        }
        try {
          sessionStorage.setItem("veltro_nw_hist_v1", JSON.stringify({ ts: Date.now(), data: next }));
        } catch {}
        return next;
      });
      setLoadingHist(false);
    });
    return () => { cancelled = true; };
  }, [portfolioTickersKey]);

  // Fluxo & Evolução de Património Líquido desde o início do ano (Motor Puro Testado)
  const netWorthFlowData = useMemo(() => {
    const now = new Date();
    const realByYm = {};
    if (plan?.monthly && accumRealData) {
      for (const row of plan.monthly) {
        const ym = `${row.yr}-${String(row.mo).padStart(2, "0")}`;
        if (accumRealData[row.m]) realByYm[ym] = accumRealData[row.m];
      }
    }
    const computed = calcNetWorthMonthlyHistory({
      year: now.getFullYear(),
      currentMonth: now.getMonth() + 1,
      accounts: cashboardSummary?.accounts || [],
      transactions: cashboardSummary?.transactions || [],
      byYearMonth: cashboardSummary?.byYearMonth || {},
      realByYm,
      accFallback: acc,
      portfolioPosicoes: portfolio_posicoes || [],
      priceHistoryByTicker: priceHistMap,
    });
    const savedMap = new Map((cashboardSummary?.netWorthHistory || []).map((r) => [r.ym, r]));
    if (savedMap.size === 0) return computed;
    const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const currentYearSeries = computed.map((pt) => {
      if (pt.ym >= currentYm) return pt;
      const s = savedMap.get(pt.ym);
      if (!s) return pt;
      return {
        ...pt,
        Ordem: Math.round(Number(s.ordem) || 0),
        FM: Math.round(Number(s.fm) || 0),
        Carro: Math.round(Number(s.carro) || 0),
        Casa: Math.round(Number(s.casa) || 0),
        Tradicional: Math.round(Number(s.tradicional) || 0),
        Crypto: Math.round(Number(s.crypto) || 0),
        Total: Math.round(Number(s.total) || 0),
      };
    });

    if (nwRange === "YTD") return currentYearSeries;

    // Combina todos os meses históricos gravados no SQLite com o ano corrente
    const byYm = new Map();
    for (const s of (cashboardSummary?.netWorthHistory || [])) {
      if (!s?.ym) continue;
      byYm.set(s.ym, {
        label: s.label || s.ym,
        ym: s.ym,
        Ordem: Math.round(Number(s.ordem) || 0),
        FM: Math.round(Number(s.fm) || 0),
        Carro: Math.round(Number(s.carro) || 0),
        Casa: Math.round(Number(s.casa) || 0),
        Tradicional: Math.round(Number(s.tradicional) || 0),
        Crypto: Math.round(Number(s.crypto) || 0),
        Total: Math.round(Number(s.total) || 0),
      });
    }
    for (const pt of currentYearSeries) {
      byYm.set(pt.ym, pt);
    }
    let all = Array.from(byYm.values()).sort((a, b) => a.ym.localeCompare(b.ym));
    if (nwRange === "1A") all = all.slice(-12);
    else if (nwRange === "5A") all = all.slice(-60);

    if (all.length <= 24) return all;
    if (all.length <= 60) {
      // Agregação trimestral (Mar, Jun, Set, Dez + último mês)
      return all.filter((pt, idx) => idx === all.length - 1 || /-(03|06|09|12)$/.test(pt.ym))
        .map(pt => ({ ...pt, label: `${pt.label} '${pt.ym.slice(2, 4)}` }));
    }
    // Agregação anual (fecho de Dezembro + último mês) para 10-20 anos
    return all.filter((pt, idx) => idx === all.length - 1 || /-12$/.test(pt.ym))
      .map(pt => ({ ...pt, label: pt.ym.slice(0, 4) }));
  }, [plan, accumRealData, cashboardSummary, acc, portfolio_posicoes, priceHistMap, nwRange]);

  const aData = useMemo(() => [
    { n: "Fundo Maneio", v: acc.fm, c: K_META.fm.c },
    { n: "S&P 500", v: acc.sp, c: K_META.sp.c },
    { n: "Liquidez Ordem", v: acc.liq, c: K_META.liq.c },
    { n: "Poupança Carro", v: acc.car, c: K_META.car.c },
    { n: "Poupança Casa", v: acc.cas, c: K_META.cas.c },
    { n: "Criptoativos", v: acc.crypto, c: K_META.crypto.c },
  ].filter(d => d.v > 0).sort((a, b) => b.v - a.v), [acc, K_META]);

  const fireVelColor = STATUS_COLOR[fireVelocity?.trend] || T.textSub;
  const resilColor = resilience?.grade?.color || T.textSub;
  const isReconciled = Math.abs(acc.diffReconciliacao) < 50;

  return (
    <div style={{ height: "100vh", overflowY: "auto", background: T.bg, padding: `${T.sp(28)}px ${T.sp(36)}px` }}>
      <div style={{ maxWidth: 1480, margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 }}>

        {/* ── 1. HEADER EXECUTIVO ───────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
          <PageHeader eyebrow="Cockpit Executivo · Património Unificado" title="VISÃO GERAL" size={48} />
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("show-onboarding"))}
              style={{ padding: "9px 14px", borderRadius: 8, background: T.bgCard, border: `1px solid ${T.border}`, color: T.violet, fontSize: 11, fontWeight: 700, cursor: "pointer" }}
            >🧙 Configurar Plano / Idade</button>
            <button
              onClick={() => nav("/movimentos")}
              style={{ padding: "9px 14px", borderRadius: 8, background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, fontSize: 11, fontWeight: 700, cursor: "pointer" }}
            >⇄ Registar Operação</button>
            <button
              onClick={() => nav("/tracker")}
              style={{ padding: "9px 14px", borderRadius: 8, background: `${T.cyan}14`, border: `1px solid ${T.cyan}60`, color: T.cyan, fontSize: 11, fontWeight: 800, cursor: "pointer" }}
            >⌖ Fechar Mês ({mLabel(lastKey || 1)})</button>
          </div>
        </div>

        {/* ── 1.5 ALERTA INTELIGENTE DE REBALANCEAMENTO DE PORTFÓLIO (>5% DESVIO) ── */}
        {rebalanceAlerts && rebalanceAlerts.length > 0 && (
          <div style={{
            background: `${T.amber}0c`,
            border: `1px solid ${T.amber}40`,
            borderRadius: 14,
            padding: "12px 18px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, fontWeight: 900, color: T.amber, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                ⚖️ Alerta Inteligente de Rebalanceamento (&gt;5% desvio)
              </span>
              {rebalanceAlerts.map((item) => {
                const needsBuy = item.delta > 0;
                return (
                  <span key={item.categoria} style={{ fontSize: 11, color: T.textSub, background: T.bgCard, padding: "4px 10px", borderRadius: 8, border: `1px solid ${T.border}` }}>
                    <strong style={{ color: T.text }}>{item.categoria}</strong>: {item.atualPct}% vs Alvo {item.alvoPct}%{" "}
                    <span className="money-blur" style={{ color: needsBuy ? T.cyan : T.rose, fontWeight: 800 }}>
                      ({needsBuy ? `Reforçar +${ff2(item.delta)}` : `Acima do alvo ${ff2(Math.abs(item.delta))}`})
                    </span>
                  </span>
                );
              })}
            </div>
            <button
              onClick={() => nav("/portfolio", { state: { vista: "alocacao" } })}
              style={{
                background: `${T.amber}18`, border: `1px solid ${T.amber}60`, color: T.amber,
                padding: "6px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, cursor: "pointer", textTransform: "uppercase",
              }}
            >
              Ver Rebalanceamento →
            </button>
          </div>
        )}

        {/* ── 2. HERO UNIFICADO: PATRIMÓNIO LÍQUIDO TOTAL + RECONCILIAÇÃO SQLITE ── */}
        <div style={{ display: "grid", gridTemplateColumns: "1.65fr 1fr", gap: 20 }}>
          <Card style={{ padding: 28, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 11, color: T.textSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.14em" }}>
                    Património Líquido Consolidado ({acc.totalMonths} Meses)
                  </span>
                  <span
                    onClick={!isReconciled ? () => nav("/tracker") : undefined}
                    title={!isReconciled ? "Clica para abrir a Auditoria Mensal e reconciliar" : "Saldos reconciliados com SQLite"}
                    style={{ cursor: !isReconciled ? "pointer" : "default" }}
                  >
                    <Badge color={isReconciled ? T.green : T.amber} filled>
                      {isReconciled ? "✓ RECONCILIADO COM SQLITE" : `Δ ${ff2(acc.diffReconciliacao)} vs SQLite · Rever →`}
                    </Badge>
                  </span>
                </div>

                <div
                  className="font-syne"
                  onClick={() => { navigator.clipboard.writeText(ff2(acc.nwTotal)); showToast(`✓ Copiado: ${ff2(acc.nwTotal)}`, "success"); }}
                  title="Clicar para copiar"
                  style={{
                    fontSize: 64, fontWeight: 900, lineHeight: 1, letterSpacing: "-0.03em", marginTop: 14, cursor: "pointer",
                    color: T.text,
                  }}
                >
                  <span className="money-blur">{ff2(nwAnimado)}</span>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
                {mom !== null && (
                  <div style={{ fontSize: 11, fontWeight: 800, color: mom >= 0 ? T.green : T.rose, padding: "5px 10px", border: `1px solid ${mom >= 0 ? T.green : T.rose}40`, borderRadius: 8 }}>
                    {mom >= 0 ? "▲" : "▼"} {Math.abs(mom).toFixed(1)}% vs mês ant.
                  </div>
                )}
                {realKeys.length > 1 && (
                  <HeroSparkline
                    pontos={realKeys.map(k => (accumRealData[k]?.fm ?? 0) + (accumRealData[k]?.sp ?? 0) + (accumRealData[k]?.crypto ?? 0) + (accumRealData[k]?.car ?? 0) + (accumRealData[k]?.cas ?? 0))}
                    cor={mom !== null && mom < 0 ? T.rose : T.green}
                  />
                )}
              </div>
            </div>

            {/* DECOMPOSIÇÃO TRANSPARENTE: RESERVAS + CARTEIRA CRIPTO/ETF + LIQUIDEZ À ORDEM + CONTAS SQLITE */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 12,
              paddingTop: 18,
              borderTop: `1px solid ${T.border}`,
            }}>
              <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>1. Reservas + ETF S&P 500</div>
                <div className="font-syne" style={{ fontSize: 16, fontWeight: 800, color: T.cyan, marginTop: 3 }}>
                  <span className="money-blur">{ff2(acc.fm + acc.sp + acc.car + acc.cas)}</span>
                </div>
                <div style={{ fontSize: 9, color: T.textSub, marginTop: 2 }}>FM + S&P 500 + Carro + Casa</div>
              </div>

              <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>2. Carteira Cripto (Mercado)</div>
                <div className="font-syne" style={{ fontSize: 16, fontWeight: 800, color: "#ff5500", marginTop: 3 }}>
                  <span className="money-blur">{ff2(acc.crypto)}</span>
                </div>
                <div style={{ fontSize: 9, color: T.textSub, marginTop: 2 }}>
                  Investido histórico: <span className="money-blur" style={{ color: T.text, fontWeight: 700 }}>{ff2(acc.cryptoInv)}</span>
                </div>
              </div>

              <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>3. Liquidez à Ordem (Livre)</div>
                <div className="font-syne" style={{ fontSize: 16, fontWeight: 800, color: T.teal, marginTop: 3 }}>
                  <span className="money-blur">+{ff2(acc.liq)}</span>
                </div>
                <div style={{ fontSize: 9, color: T.textSub, marginTop: 2 }}>
                  Contas SQLite: <span className="money-blur">{ff2(acc.nwSQLite)}</span>
                </div>
              </div>

              <div style={{ background: T.bgInput, borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>4. Capital Total Investido (Custo)</div>
                <div className="font-syne" style={{ fontSize: 16, fontWeight: 800, color: T.text, marginTop: 3 }}>
                  <span className="money-blur">{ff2(acc.fm + (sp500InvestedValue || acc.sp) + acc.cryptoInv + acc.car + acc.cas + acc.liq)}</span>
                </div>
                <div style={{ fontSize: 9, color: K_META.sp.c, fontWeight: 700, marginTop: 2 }}>
                  Alvo FIRE: {fmt(plan.final.rich)} ({(kpis.sp.p * 100).toFixed(1)}%)
                </div>
              </div>
            </div>
          </Card>

          {/* COLUNA DIREITA DO HERO: SAÚDE FINANCEIRA, VELOCIDADE FIRE & RESILIÊNCIA */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <Card style={{ padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 10, color: T.textSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>Score de Disciplina</div>
                <div className="font-syne" style={{ fontSize: 44, fontWeight: 900, color: healthScore?.fireGrade?.color || T.amber, marginTop: 6 }}>
                  {healthScore?.score ?? 0}<span style={{ fontSize: 14, color: T.textMuted }}>/100</span>
                </div>
              </div>
              <div>
                {healthScore?.fireGrade && (
                  <Badge color={healthScore.fireGrade.color} filled>{healthScore.fireGrade.label}</Badge>
                )}
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 8 }}>
                  Baseado na consistência de aportes e controlo de despesas
                </div>
              </div>
            </Card>

            <Card style={{ padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 10, color: T.textSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>Índice de Resiliência</div>
                <div className="font-syne" style={{ fontSize: 44, fontWeight: 900, color: resilColor, marginTop: 6 }}>
                  {resilience?.score ?? 0}<span style={{ fontSize: 14, color: T.textMuted }}>/100</span>
                </div>
              </div>
              <div>
                <Badge color={resilColor} filled>{resilience?.grade?.label || "Estável"}</Badge>
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 8 }}>
                  Runway Real Líquido: <strong style={{ color: T.text }}>{(() => {
                    const despMensalMedia = Math.max(1, desp || 500);
                    const liqTotal = (acc.fm || 0) + (acc.liq || 0);
                    const mesesCobertos = (liqTotal / despMensalMedia).toFixed(1);
                    return `${mesesCobertos} meses sem salário`;
                  })()}</strong>
                </div>
              </div>
            </Card>

            <Card style={{ gridColumn: "span 2", padding: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: 10, color: T.textSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  ⚡ Velocidade FIRE & Crossover Point
                </div>
                <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>
                  Passivo atual (4%): <strong style={{ color: T.teal }}>{ff2(crossover?.currentPassive || 0)}/mês</strong> · Crossover previsto em <strong style={{ color: T.text }}>{crossover?.crossoverDate ?? "—"}</strong>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="font-syne" style={{ fontSize: 22, fontWeight: 900, color: fireVelColor }}>
                  {fireVelocity ? `${fireVelocity.currentVelocity >= 0 ? "+" : ""}${fireVelocity.currentVelocity.toFixed(3)}%/mês` : "—"}
                </div>
                <div style={{ fontSize: 10, color: T.textSub }}>ganho mensal do alvo FIRE</div>
              </div>
            </Card>
          </div>
        </div>

        {/* ── 3. EVOLUÇÃO REAL DO PATRIMÓNIO (ANO ATUAL) + COMPOSIÇÃO ATUAL ── */}
        <div style={{ display: "grid", gridTemplateColumns: "1.75fr 1fr", gap: 20 }}>
          {netWorthFlowData.length > 0 && (() => {
            const firstPt = netWorthFlowData[0];
            const lastPt = netWorthFlowData[netWorthFlowData.length - 1];
            const ytdDiff = (lastPt?.Total || 0) - (firstPt?.Total || 0);
            const ytdPct = firstPt?.Total > 0 ? (ytdDiff / firstPt.Total) * 100 : null;
            return (
              <Card style={{ padding: 24 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                        Evolução do Património Líquido ({nwRange === "YTD" ? new Date().getFullYear() : nwRange})
                      </span>
                      <div style={{ display: "flex", gap: 4, background: T.surfaceAlt || "rgba(255,255,255,0.04)", padding: 2, borderRadius: 6 }}>
                        {["YTD", "1A", "5A", "TUDO"].map(r => (
                          <button
                            key={r}
                            onClick={() => setNwRange(r)}
                            style={{
                              border: "none",
                              cursor: "pointer",
                              fontSize: 9,
                              fontWeight: 700,
                              padding: "2px 7px",
                              borderRadius: 4,
                              background: nwRange === r ? T.cyan : "transparent",
                              color: nwRange === r ? "#000" : T.textMuted,
                            }}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                      {ytdPct != null && (
                        <span style={{
                          fontSize: 10, fontWeight: 800, padding: "2px 8px", borderRadius: 999,
                          background: ytdDiff >= 0 ? `${T.green}18` : `${T.rose}18`,
                          color: ytdDiff >= 0 ? T.green : T.rose,
                          border: `1px solid ${ytdDiff >= 0 ? T.green : T.rose}40`,
                        }}>
                          {ytdDiff >= 0 ? "+" : ""}{ff(ytdDiff)} ({ytdDiff >= 0 ? "+" : ""}{ytdPct.toFixed(1)}% YTD)
                        </span>
                      )}
                      {loadingHist && <span style={{ fontSize: 9, color: T.textMuted }}>↻ a atualizar cotações históricas...</span>}
                    </div>
                    <div style={{ fontSize: 10, color: T.textMuted, marginTop: 3 }}>
                      Fecho do último dia de cada mês · Contas SQLite (Ordem inclui SA) + Portfólio a preços históricos
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 10, color: T.textSub, flexWrap: "wrap" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 4, color: T.text, fontWeight: 700 }}><span style={{ width: 10, height: 2, background: T.text }} /> Total</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "#38bdf8" }} /> Ordem+SA</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.green }} /> FM</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.amber }} /> Carro</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: "#f472b6" }} /> Casa</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.violet }} /> Trad.</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.orange }} /> Crypto</span>
                  </div>
                </div>
                {!cashboardSummary ? (
                  <div style={{ height: 240, display: "flex", alignItems: "center", justifyContent: "center", color: T.textMuted, fontSize: 12, background: "rgba(255,255,255,0.02)", borderRadius: 10 }}>
                    A carregar histórico patrimonial...
                  </div>
                ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={netWorthFlowData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} dy={6} />
                    <YAxis tickFormatter={v => (valoresEscondidos ? "•••" : fmt(v))} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={50} />
                    <Tooltip
                      contentStyle={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 10, color: T.text }}
                      labelStyle={{ color: T.cyan, fontWeight: 800, marginBottom: 4 }}
                      labelFormatter={(label, payload) => {
                        const pt = payload?.[0]?.payload;
                        const idx = netWorthFlowData.indexOf(pt);
                        const prev = idx > 0 ? netWorthFlowData[idx - 1] : null;
                        if (!pt || !prev || valoresEscondidos) return label;
                        const diff = (pt.Total || 0) - (prev.Total || 0);
                        const pct = prev.Total > 0 ? (diff / prev.Total) * 100 : null;
                        const sign = diff >= 0 ? "+" : "";
                        return `${label} · ${sign}${ff(diff)}${pct != null ? ` (${sign}${pct.toFixed(1)}%)` : ""}`;
                      }}
                      formatter={(v, name) => {
                        const labels = { Total: "Património Total", Ordem: "Conta à Ordem (+ SA)", FM: "Fundo de Maneio", Carro: "Poupança Carro", Casa: "Poupança Casa", Tradicional: "Inv. Tradicional", Crypto: "Inv. Crypto" };
                        return [valoresEscondidos ? "••••" : ff(v), labels[name] || name];
                      }}
                    />
                    <Area type="monotone" dataKey="Ordem" stackId="nw" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.25} strokeWidth={1.5} />
                    <Area type="monotone" dataKey="FM" stackId="nw" stroke={T.green} fill={T.green} fillOpacity={0.25} strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Carro" stackId="nw" stroke={T.amber} fill={T.amber} fillOpacity={0.25} strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Casa" stackId="nw" stroke="#f472b6" fill="#f472b6" fillOpacity={0.25} strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Tradicional" stackId="nw" stroke={T.violet} fill={T.violet} fillOpacity={0.28} strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Crypto" stackId="nw" stroke={T.orange} fill={T.orange} fillOpacity={0.28} strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Total" stroke={T.text} fill="none" strokeWidth={2.5} dot={{ r: 3, fill: T.text }} />
                  </AreaChart>
                </ResponsiveContainer>
                )}
              </Card>
            );
          })()}

          <Card style={{ padding: 24, display: "flex", flexDirection: "column", justifyContent: "center", gap: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Composição do Património Atual ({valoresEscondidos ? "••••" : ff2(acc.nwTotal)})
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", alignItems: "center", gap: 16, flex: 1 }}>
              <ResponsiveContainer width={130} height={130}>
                <PieChart>
                  <Pie data={aData} dataKey="v" nameKey="n" innerRadius={40} outerRadius={58} stroke="none" paddingAngle={3}>
                    {aData.map((e, i) => <Cell key={i} fill={e.c} />)}
                  </Pie>
                  <Tooltip
                    formatter={(v, name) => [valoresEscondidos ? "••••" : ff2(v), name]}
                    contentStyle={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 11, color: T.text }}
                    itemStyle={{ color: T.text, fontWeight: 700 }}
                    labelStyle={{ color: T.textSub }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {aData.map(d => (
                  <div key={d.n} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, color: T.textSub }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: d.c }} />
                      {d.n}
                    </span>
                    <span className="font-syne" style={{ fontWeight: 800, color: T.text }}>
                      <span className="money-blur">{ff2(d.v)}</span> <span style={{ color: T.textMuted, fontSize: 10 }}>({acc.nwTotal > 0 ? ((d.v / acc.nwTotal) * 100).toFixed(0) : 0}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>

        {/* ── 4. PROGRESSO DAS 4 GRANDES METAS DO PLANO ─────────────────── */}
        <Card style={{ padding: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Progresso das Metas do Plano
            </div>
            <button onClick={() => nav("/plano")} style={{ background: "transparent", border: "none", color: T.cyan, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
              Ver Fases do Plano →
            </button>
          </div>
          {(() => {
            const activeMetaRings = [
              goalLabels?.fm?.ativo !== false && { k: "fm", label: `${goalLabels?.fm?.icon || "🛡️"} ${goalLabels?.fm?.nome || K_META.fm.l}`, sub: `Concluído previsto: ${plan.ms?.fm?.date ?? "—"}` },
              { k: "sp", label: "📈 S&P 500 (FIRE)", sub: `Alvo FIRE s/ Casa (${fmt(plan.fire_n1)})` },
              goalLabels?.car?.ativo !== false && { k: "car", label: `${goalLabels?.car?.icon || "🚗"} ${goalLabels?.car?.nome || K_META.car.l}`, sub: `Concluído previsto: ${plan.ms?.car?.date ?? "—"}` },
              goalLabels?.cas?.ativo !== false && { k: "cas", label: `${goalLabels?.cas?.icon || "🏡"} ${goalLabels?.cas?.nome || K_META.cas.l}`, sub: `Alvo (${fmt(plan.cs_obj)}) · ${plan.ms?.cas?.date ?? "—"}` },
            ].filter(Boolean);
            return (
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${activeMetaRings.length}, 1fr)`, gap: 16 }}>
                {activeMetaRings.map(({ k, label, sub }) => {
                  const item = kpis[k];
                  const col = item.p >= 1 ? T.green : K_META[k].c;
                  return (
                    <div key={k} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 14, padding: 16, display: "flex", alignItems: "center", gap: 16 }}>
                      <Ring pct={item.p} color={col} size={68} stroke={5} />
                      <div>
                        <div style={{ fontSize: 10, color: T.textSub, fontWeight: 800, textTransform: "uppercase" }}>{label}</div>
                        <div className="font-syne" style={{ fontSize: 17, fontWeight: 800, color: T.text, marginTop: 3 }}>
                          <span className="money-blur">{ff(item.val)}</span>
                        </div>
                        <div style={{ fontSize: 9, color: T.textMuted, marginTop: 2 }}>
                          Alvo: <span className="money-blur">{ff(item.t)}</span>
                        </div>
                        <div style={{ fontSize: 9, color: col, marginTop: 2, fontWeight: 700 }}>{sub}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </Card>

        {/* ── 5. FUNIL DO ÚLTIMO MÊS AUDITADO + TRAJETÓRIA DE LONGO PRAZO ── */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.35fr", gap: 20 }}>
          <Card style={{ padding: 24, display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                💸 Fluxo do Último Mês Auditado ({mLabel(lastKey || 1)})
              </div>
            </div>
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
            {(() => {
              const lastReal = lastKey != null ? realData[lastKey] : null;
              if (!lastReal) return (
                <div style={{ textAlign: "center", padding: "20px 12px" }}>
                  <div style={{ color: T.textMuted, fontSize: 12, marginBottom: 10 }}>Ainda sem mês auditado para mostrar o fluxo.</div>
                  <button className="tab-btn cyan on" onClick={() => nav("/tracker")} style={{ fontSize: 11 }}>Ir para Auditoria Mensal →</button>
                </div>
              );
              const despReal = ["d_renda", "d_alimentacao", "d_transporte", "d_saude", "d_lazer", "d_outros"]
                .reduce((a, k) => a + (Number(lastReal[k]) || 0), 0);
              return (
                <SalaryFunnelSVG
                  sal={lastReal.sal_real ?? sal}
                  desp={despReal}
                  livre={lastReal.livre}
                  contribs={{ fm: lastReal.fm, sp: lastReal.sp, crypto: lastReal.crypto, car: lastReal.car, cas: lastReal.cas }}
                  T={T}
                  hidden={valoresEscondidos}
                />
              );
            })()}
            </div>
          </Card>

          <Card style={{ padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  Trajetória de Longo Prazo (Riqueza Total vs. S&P 500)
                </div>
                <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>Projeção realista combinando os meses auditados com o plano futuro</div>
              </div>
              <div style={{ display: "flex", gap: 14, alignItems: "center", fontSize: 10, color: T.textSub }}>
                <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: T.text }} /> Riqueza Total</span>
                <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: K_META.sp.c }} /> S&P 500</span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={225}>
              <AreaChart data={wData} margin={{ top: 18, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradRiqueza" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={T.text} stopOpacity={0.14} />
                    <stop offset="100%" stopColor={T.text} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradSP500" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={K_META.sp.c} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={K_META.sp.c} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} dy={6} />
                <YAxis tickFormatter={v => (valoresEscondidos ? "•••" : fmt(v))} stroke={T.textFaint} tick={{ fill: T.textMuted, fontSize: 10 }} tickLine={false} axisLine={false} width={48} />
                <Tooltip contentStyle={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 10, color: T.text }} labelStyle={{ color: T.cyan, fontWeight: 700 }} formatter={(v) => (valoresEscondidos ? "••••" : ff(v))} />
                <Area type="monotone" dataKey="Riqueza" stroke={T.text} fill="url(#gradRiqueza)" strokeWidth={2.4} />
                <Area type="monotone" dataKey="SP500" stroke={K_META.sp.c} fill="url(#gradSP500)" strokeWidth={2.2} />
                {eventMarkers.map((ev, i) => (
                  <ReferenceLine key={i} x={ev.label} stroke={T.amber} strokeDasharray="4 4" strokeOpacity={0.65}
                    label={{ value: ev.texto, position: "insideTopRight", fill: T.amber, fontSize: 9, fontWeight: 700 }} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        </div>

      </div>
    </div>
  );
}
