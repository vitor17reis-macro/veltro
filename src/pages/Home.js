import { useMemo, useEffect, useState } from "react";
import { withAlpha } from "../theme";
import { useNavigate } from "react-router-dom";
import {
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip,
  PieChart, Pie, Cell, ReferenceLine, CartesianGrid,
} from "recharts";
import { useApp } from "../context/AppContext";
import { ff, ff2, fmt, pp, mLabel, idadeNoMes } from "../engine";
import { calcNetWorthMonthlyHistory } from "../engine/netWorthHistory";
import { PageHeader, PageShell, Ring, Card, HeroCard, MetricTile, Badge, Slicer, useCountUp } from "../components/ui";
import VeltroChartTooltip from "../components/VeltroChartTooltip";
import {
  getChartGridProps,
  getXAxisProps,
  getYAxisProps,
  getActiveDot,
  getCursorProps,
  renderAreaGradients,
} from "../components/charts/chartTheme";
import SalaryFunnelSVG from "../components/charts/SalaryFunnelSVG";
import { useToast } from "../context/ToastContext";

const getKMeta = (T) => ({
  fm:     { l: "Fundo Maneio",  c: T.cyan },
  sp:     { l: "S&P 500 (ETF)", c: T.violet },
  crypto: { l: "Criptoativos",  c: T.orange },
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

function HeroSparkline({ pontos, cor, width = 152, height = 44 }) {
  if (!pontos || pontos.length < 2) return null;
  const vals = pontos;
  const pad = 4;
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const coords = vals.map((v, i) => [
    pad + (i / (vals.length - 1)) * (width - pad * 2),
    pad + (1 - (v - min) / range) * (height - pad * 2),
  ]);
  const linePts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaPts = `${coords[0][0].toFixed(1)},${height} ${linePts} ${coords[coords.length - 1][0].toFixed(1)},${height}`;
  const [lx, ly] = coords[coords.length - 1];
  const gid = `heroSpk_${String(cor || "g").replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={cor} stopOpacity="0.30" />
          <stop offset="100%" stopColor={cor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPts} fill={`url(#${gid})`} />
      <polyline points={linePts} fill="none" stroke={cor} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="6" fill={cor} opacity="0.22" />
      <circle cx={lx} cy={ly} r="3" fill={cor} />
    </svg>
  );
}

export default function Home() {
  const {
    T, plan, planRealista, healthScore, accumRealData, realData, realKeys,
    fm_t, car_t, sal, desp,
    fireVelocity, crossover, resilience, eventos,
    sqliteTotalBalance, sqliteLiquidBalance, livreAcumulado,
    hasCryptoPositions, cryptoMarketValue, cryptoInvestedValue, cryptoEffectiveMarket,
    tradExtraMarketValue, tradExtraInvestedValue,
    sp500MarketValue, sp500InvestedValue,
    rebalanceAlerts, goalLabels,
    refreshCashboardSummary, cashboardSummary, portfolio_historico, portfolio_posicoes,
    valoresEscondidos,
  } = useApp();
  const { showToast } = useToast();
  const nav = useNavigate();
  const [chartHorizonAge, setChartHorizonAge] = useState(75);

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
    const crypto = hasCryptoPositions ? (cryptoEffectiveMarket ?? 0) : cryptoCashBoard;
    const cryptoInv = hasCryptoPositions ? (cryptoInvestedValue || 0) : cryptoCashBoard;
    const tradExtra = tradExtraMarketValue || 0;
    const tradExtraInv = tradExtraInvestedValue || 0;
    const car = rvLatest?.car ?? 0;
    const cas = rvLatest?.cas ?? 0;
    const nwMetas = fm + sp + tradExtra + crypto + car + cas;
    const nwMetasCashBoard = fm + sp + cryptoCashBoard + car + cas;
    const liq = sqliteLiquidBalance > 0 ? sqliteLiquidBalance : Math.max(0, livreAcumulado || 0);
    const nwTotal = nwMetas + liq;
    const nwCashBoardConsolidated = nwMetasCashBoard + liq;
    const nwSQLite = sqliteTotalBalance > 0 ? sqliteTotalBalance : nwCashBoardConsolidated;
    return {
      fm, sp, tradExtra, tradExtraInv, crypto, cryptoInv, cryptoCashBoard, car, cas, liq,
      nwMetas,
      nwTotal,
      nwSQLite,
      diffReconciliacao: nwCashBoardConsolidated - nwSQLite,
      totalMonths: realKeys.length,
    };
  }, [rvLatest, hasCryptoPositions, cryptoEffectiveMarket, cryptoInvestedValue, tradExtraMarketValue, tradExtraInvestedValue, sqliteLiquidBalance, sqliteTotalBalance, livreAcumulado, realKeys.length]);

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
    const monthly = planRealista?.monthly;
    if (!Array.isArray(monthly) || monthly.length === 0) return [];
    const maxAgeTarget = Math.max(40, Math.min(95, Number(chartHorizonAge) || 75));
    const totalYears = Math.ceil(monthly.length / 12);
    const out = [];
    for (let yr = 1; yr <= totalYears; yr++) {
      const row = monthly[Math.min(yr * 12, monthly.length) - 1];
      if (!row) continue;
      const age = Number(idadeNoMes(row.m));
      if (!Number.isFinite(age)) continue;
      if (out.length > 0 && age > maxAgeTarget) break;
      if (out.length === 0 || out[out.length - 1].m !== row.m) {
        out.push({ ...row, _age: age });
      }
    }
    return out;
  }, [planRealista, chartHorizonAge]);

  const wData = useMemo(() => {
    const n = yearlyDataRealista.length;
    if (n === 0) return [];
    const step = n > 42 ? 3 : n > 18 ? 2 : 1;
    const pts = [];
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1 || i % step === 0) {
        const y = yearlyDataRealista[i];
        pts.push({
          label: `${y._age}a`,
          age: y._age,
          Riqueza: Math.round(Number(y.rich) || 0),
          SP500: Math.round(Number(y.sp) || 0),
        });
      }
    }
    return pts;
  }, [yearlyDataRealista]);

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
    <PageShell gap={20}>

        {/* ── 1. HEADER EXECUTIVO ───────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16 }}>
          <PageHeader eyebrow="Cockpit Executivo · Património Unificado" title="VISÃO GERAL" />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => nav("/relatorio")}
              style={{ padding: "9px 14px", borderRadius: T.radiusSm || 8, background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, fontSize: 11, fontWeight: 700, cursor: "pointer" }}
            >Relatório PDF</button>
            <button
              type="button"
              onClick={() => nav("/movimentos")}
              style={{ padding: "9px 14px", borderRadius: T.radiusSm || 8, background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, fontSize: 11, fontWeight: 700, cursor: "pointer" }}
            >⇄ Registar Movimento</button>
            <button
              type="button"
              onClick={() => nav("/tracker")}
              style={{ padding: "9px 14px", borderRadius: T.radiusSm || 8, background: `${withAlpha(T.cyan, 8)}`, border: `1px solid ${withAlpha(T.cyan, 38)}`, color: T.cyan, fontSize: 11, fontWeight: 800, cursor: "pointer" }}
            >⌖ Fechar Mês ({mLabel(lastKey || 1)})</button>
          </div>
        </div>

        {/* ── 1.5 ALERTA INTELIGENTE DE REBALANCEAMENTO DE PORTFÓLIO (>5% DESVIO) ── */}
        {rebalanceAlerts && rebalanceAlerts.length > 0 && (
          <div style={{
            background: `${withAlpha(T.amber, 5)}`,
            border: `1px solid ${withAlpha(T.amber, 25)}`,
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
            <button type="button"
              onClick={() => nav("/portfolio", { state: { vista: "alocacao" } })}
              style={{
                background: `${withAlpha(T.amber, 9)}`, border: `1px solid ${withAlpha(T.amber, 38)}`, color: T.amber,
                padding: "6px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, cursor: "pointer", textTransform: "uppercase",
              }}
            >
              Ver Rebalanceamento →
            </button>
          </div>
        )}

        {/* ── 2. HERO UNIFICADO: PATRIMÓNIO LÍQUIDO TOTAL + RECONCILIAÇÃO SQLITE ── */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.65fr) minmax(0, 1fr)", gap: 20 }}>
          <HeroCard
            eyebrow={`Património Líquido Consolidado (${acc.totalMonths} Meses)`}
            accentColor={mom !== null && mom < 0 ? T.rose : T.accent}
            badge={
              <span
                onClick={!isReconciled ? () => nav("/tracker") : undefined}
                title={!isReconciled ? "Clica para abrir a Auditoria Mensal e reconciliar" : "Saldos reconciliados com SQLite"}
                style={{ cursor: !isReconciled ? "pointer" : "default" }}
              >
                <Badge color={isReconciled ? T.green : T.amber} filled>
                  {isReconciled ? "✓ RECONCILIADO COM SQLITE" : `Δ ${ff2(acc.diffReconciliacao)} vs SQLite · Rever →`}
                </Badge>
              </span>
            }
            value={
              <span
                onClick={() => { navigator.clipboard.writeText(ff2(acc.nwTotal)); showToast(`✓ Copiado: ${ff2(acc.nwTotal)}`, "success"); }}
                title="Clicar para copiar"
                style={{ cursor: "pointer" }}
              >
                {ff2(nwAnimado)}
              </span>
            }
            rightTop={
              mom !== null && (
                <div
                  className="v-num"
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: mom >= 0 ? T.green : T.rose,
                    background: `${withAlpha(mom >= 0 ? T.green : T.rose, 8)}`,
                    padding: "5px 11px",
                    border: `1px solid ${withAlpha(mom >= 0 ? T.green : T.rose, 22)}`,
                    borderRadius: 999,
                  }}
                >
                  {mom >= 0 ? "▲" : "▼"} {Math.abs(mom).toFixed(1)}% vs mês ant.
                </div>
              )
            }
            rightContent={
              realKeys.length > 1 && (
                <HeroSparkline
                  pontos={realKeys.map(k => (accumRealData[k]?.fm ?? 0) + (accumRealData[k]?.sp ?? 0) + (accumRealData[k]?.crypto ?? 0) + (accumRealData[k]?.car ?? 0) + (accumRealData[k]?.cas ?? 0))}
                  cor={mom !== null && mom < 0 ? T.rose : T.green}
                />
              )
            }
          >
            {/* DECOMPOSIÇÃO TRANSPARENTE COM GEOMETRIA CONCÊNTRICA E BASELINE ESTRITA */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
              <MetricTile
                label={acc.tradExtra > 0 ? "1. Reservas + ETF & Ações" : "1. Reservas + ETF S&P 500"}
                value={ff2(acc.fm + acc.sp + acc.tradExtra + acc.car + acc.cas)}
                sub={acc.tradExtra > 0 ? "FM + ETF/Ações/Obrig. + Carro + Casa" : "FM + S&P 500 + Carro + Casa"}
                color={T.cyan}
                accentDot
              />
              <MetricTile
                label="2. Carteira Cripto (Mercado)"
                value={ff2(acc.crypto)}
                sub={<span>Investido: <span className="v-num money-blur" style={{ color: T.textSub, fontWeight: 600 }}>{ff2(acc.cryptoInv)}</span></span>}
                color={T.orange}
                accentDot
              />
              <MetricTile
                label="3. Liquidez à Ordem (Livre)"
                value={`+${ff2(acc.liq)}`}
                sub={<span>Contas SQLite: <span className="v-num money-blur">{ff2(acc.nwSQLite)}</span></span>}
                color={T.teal}
                accentDot
              />
              <MetricTile
                label="4. Capital Investido (Custo)"
                value={ff2(acc.fm + (sp500InvestedValue || acc.sp) + acc.tradExtraInv + acc.cryptoInv + acc.car + acc.cas + acc.liq)}
                sub={<span style={{ color: K_META.sp.c, fontWeight: 600 }}>Alvo FIRE: <span className="v-num money-blur">{fmt(plan.fire_n1)}</span> ({(plan.fire_n1 > 0 ? Math.min(999, ((acc.sp + acc.tradExtra) / plan.fire_n1) * 100) : 0).toFixed(1)}%)</span>}
                color={T.text}
                accentDot
              />
            </div>
          </HeroCard>

          {/* COLUNA DIREITA DO HERO: SAÚDE FINANCEIRA, VELOCIDADE FIRE & RESILIÊNCIA */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
            <Card style={{ padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 10, color: T.textSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>Score de Disciplina</div>
                <div className="v-num" style={{ fontSize: 44, fontWeight: 900, color: healthScore?.fireGrade?.color || T.amber, marginTop: 6 }}>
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
                <div className="v-num" style={{ fontSize: 44, fontWeight: 900, color: resilColor, marginTop: 6 }}>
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
                <div className="v-num" style={{ fontSize: 22, fontWeight: 900, color: fireVelColor }}>
                  {fireVelocity ? `${fireVelocity.currentVelocity >= 0 ? "+" : ""}${fireVelocity.currentVelocity.toFixed(3)}%/mês` : "—"}
                </div>
                <div style={{ fontSize: 10, color: T.textSub }}>ganho mensal do alvo FIRE</div>
              </div>
            </Card>
          </div>
        </div>

        {/* ── 3. EVOLUÇÃO REAL DO PATRIMÓNIO (ANO ATUAL) + COMPOSIÇÃO ATUAL ── */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.75fr) minmax(0, 1fr)", gap: 20 }}>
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
                      <Slicer
                        size="sm"
                        value={nwRange}
                        onChange={setNwRange}
                        options={[
                          { value: "YTD", label: "YTD" },
                          { value: "1A", label: "1A" },
                          { value: "5A", label: "5A" },
                          { value: "TUDO", label: "Tudo" },
                        ]}
                      />
                      {ytdPct != null && (
                        <span style={{
                          fontSize: 10, fontWeight: 800, padding: "2px 8px", borderRadius: 999,
                          background: ytdDiff >= 0 ? `${withAlpha(T.green, 9)}` : `${withAlpha(T.rose, 9)}`,
                          color: ytdDiff >= 0 ? T.green : T.rose,
                          border: `1px solid ${withAlpha(ytdDiff >= 0 ? T.green : T.rose, 25)}`,
                        }}>
                          <span className="money-blur">{ytdDiff >= 0 ? "+" : ""}{ff(ytdDiff)}</span> ({ytdDiff >= 0 ? "+" : ""}{ytdPct.toFixed(1)}% YTD)
                        </span>
                      )}
                      {loadingHist && <span style={{ fontSize: 10, color: T.textMuted }}>↻ a atualizar cotações históricas...</span>}
                    </div>
                    <div style={{ fontSize: 10, color: T.textMuted, marginTop: 3 }}>
                      Fecho do último dia de cada mês · Contas SQLite (Ordem inclui SA) + Portfólio a preços históricos
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 10, color: T.textSub, flexWrap: "wrap" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 4, color: T.text, fontWeight: 700 }}><span style={{ width: 10, height: 2, background: T.text }} /> Total</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.cyan }} /> Ordem+SA</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.green }} /> FM</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.amber }} /> Carro</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: "50%", background: T.rose }} /> Casa</span>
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
                  <AreaChart data={netWorthFlowData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      {renderAreaGradients([
                        { id: "nwOrdem",  color: T.cyan,    topOpacity: 0.44, bottomOpacity: 0.08 },
                        { id: "nwFM",     color: T.green,   topOpacity: 0.42, bottomOpacity: 0.08 },
                        { id: "nwCarro",  color: T.amber,   topOpacity: 0.42, bottomOpacity: 0.08 },
                        { id: "nwCasa",   color: T.rose,    topOpacity: 0.42, bottomOpacity: 0.08 },
                        { id: "nwTrad",   color: T.violet,  topOpacity: 0.48, bottomOpacity: 0.10 },
                        { id: "nwCrypto", color: T.orange,  topOpacity: 0.48, bottomOpacity: 0.10 },
                      ])}
                    </defs>
                    <CartesianGrid {...getChartGridProps(T)} />
                    <XAxis dataKey="label" {...getXAxisProps(T, { minTickGap: 18 })} />
                    <YAxis {...getYAxisProps(T, v => (valoresEscondidos ? "•••" : fmt(v)), { width: 52, domain: [0, "auto"] })} />
                    <ReferenceLine y={0} stroke={T.textFaint} strokeOpacity={0.35} />
                    <Tooltip
                      cursor={getCursorProps(T)}
                      content={
                        <VeltroChartTooltip
                          valueFormatter={(v) => (valoresEscondidos ? "••••" : ff(v))}
                        />
                      }
                    />
                    <Area type="monotone" dataKey="Ordem" name="Conta à Ordem (+ SA)" stackId="nw" stroke={T.cyan} fill="url(#nwOrdem)" strokeWidth={1.5} />
                    <Area type="monotone" dataKey="FM" name="Fundo de Maneio" stackId="nw" stroke={T.green} fill="url(#nwFM)" strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Carro" name="Poupança Carro" stackId="nw" stroke={T.amber} fill="url(#nwCarro)" strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Casa" name="Poupança Casa" stackId="nw" stroke={T.rose} fill="url(#nwCasa)" strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Tradicional" name="Inv. Tradicional" stackId="nw" stroke={T.violet} fill="url(#nwTrad)" strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Crypto" name="Inv. Crypto" stackId="nw" stroke={T.orange} fill="url(#nwCrypto)" strokeWidth={1.5} />
                    <Area type="monotone" dataKey="Total" name="Património Total" stroke={T.text} fill="none" strokeWidth={2.5} dot={{ r: 2.5, fill: T.bgCard, stroke: T.text, strokeWidth: 1.8 }} activeDot={getActiveDot(T.text, T)} />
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
                    content={<VeltroChartTooltip valueFormatter={(v) => (valoresEscondidos ? "••••" : ff2(v))} />}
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
                    <span className="v-num" style={{ fontWeight: 800, color: T.text }}>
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
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${activeMetaRings.length}, minmax(0, 1fr))`, gap: 16 }}>
                {activeMetaRings.map(({ k, label, sub }) => {
                  const item = kpis[k];
                  const col = item.p >= 1 ? T.green : K_META[k].c;
                  return (
                    <div key={k} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 14, padding: 16, display: "flex", alignItems: "center", gap: 16 }}>
                      <Ring pct={item.p} color={col} size={68} stroke={5} />
                      <div>
                        <div style={{ fontSize: 10, color: T.textSub, fontWeight: 800, textTransform: "uppercase" }}>{label}</div>
                        <div className="v-num" style={{ fontSize: 17, fontWeight: 800, color: T.text, marginTop: 3 }}>
                          <span className="money-blur">{ff(item.val)}</span>
                        </div>
                        <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>
                          Alvo: <span className="money-blur">{ff(item.t)}</span>
                        </div>
                        <div style={{ fontSize: 10, color: col, marginTop: 2, fontWeight: 700 }}>{sub}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </Card>

        {/* ── 5. FUNIL DO ÚLTIMO MÊS AUDITADO + TRAJETÓRIA DE LONGO PRAZO ── */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.35fr)", gap: 20 }}>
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
              <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <div style={{ display: "flex", gap: 4, alignItems: "center" }} aria-label="Horizonte de idade">
                  {[55, 67, 75, 85].map(ageOpt => {
                    const active = chartHorizonAge === ageOpt;
                    return (
                      <button
                        key={ageOpt}
                        type="button"
                        onClick={() => setChartHorizonAge(ageOpt)}
                        style={{
                          padding: "3px 8px",
                          borderRadius: 6,
                          border: `1px solid ${active ? T.cyan : T.border}`,
                          background: active ? `${withAlpha(T.cyan, 11)}` : "transparent",
                          color: active ? T.cyan : T.textMuted,
                          fontSize: 10,
                          fontWeight: active ? 800 : 600,
                          cursor: "pointer",
                        }}
                      >{ageOpt}a</button>
                    );
                  })}
                </div>
                <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 10, color: T.textSub }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: T.text }} /> Riqueza Total</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: K_META.sp.c }} /> S&P 500</span>
                </div>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={225}>
              <AreaChart data={wData} margin={{ top: 18, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  {renderAreaGradients([
                    { id: "gradRiqueza", color: T.text, topOpacity: 0.20, bottomOpacity: 0.02 },
                    { id: "gradSP500", color: K_META.sp.c, topOpacity: 0.34, bottomOpacity: 0.04 },
                  ])}
                </defs>
                <CartesianGrid {...getChartGridProps(T)} />
                <XAxis dataKey="label" {...getXAxisProps(T)} />
                <YAxis {...getYAxisProps(T, v => (valoresEscondidos ? "•••" : fmt(v)), { width: 54 })} />
                <Tooltip
                  cursor={getCursorProps(T)}
                  content={<VeltroChartTooltip valueFormatter={(v) => (valoresEscondidos ? "••••" : ff(v))} />}
                />
                <Area type="monotone" dataKey="Riqueza" name="Riqueza Total" stroke={T.text} fill="url(#gradRiqueza)" strokeWidth={2.4} dot={false} activeDot={getActiveDot(T.text, T)} />
                <Area type="monotone" dataKey="SP500" name="S&P 500" stroke={K_META.sp.c} fill="url(#gradSP500)" strokeWidth={2.2} dot={false} activeDot={getActiveDot(K_META.sp.c, T)} />
                {eventMarkers.map((ev, i) => (
                  <ReferenceLine key={i} x={ev.label} stroke={T.amber} strokeDasharray="4 4" strokeOpacity={0.65}
                    label={{ value: ev.texto, position: "insideTopRight", fill: T.amber, fontSize: 10, fontWeight: 700 }} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        </div>
    </PageShell>
  );
}
