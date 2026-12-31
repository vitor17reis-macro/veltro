import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import {
  ff, mLabel, simularPensaoPortugal, calcCoastFire, calcMonteCarloFIRE,
} from "../engine";

const K_META = {
  fm:     { l: "Fundo Maneio", c: "#0b6e80" },
  sp:     { l: "S&P 500", c: "#6d28d9" },
  crypto: { l: "Cripto", c: "#c2410c" },
  car:    { l: "Veículo", c: "#92400e" },
  cas:    { l: "Imóvel", c: "#047857" },
};

export default function Relatorio() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    accumRealData, realKeys, plan, planRealista, fireMetrics, resilience,
    crossover, sal, desp, preferencias, cfg, portfolioMarketTotal, sp500MarketValue,
    nwAtual, cryptoEffectiveMarket, hasCryptoPositions, tradExtraMarketValue,
    sqliteLiquidBalance, livreAcumulado,
  } = useApp();
  const [exporting, setExporting] = useState(false);

  const handleBack = useCallback(() => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  }, [navigate]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleBack]);

  const handleDownloadPDF = async () => {
    if (!window.electronAPI?.exportPDF) {
      window.print();
      return;
    }
    setExporting(true);
    try {
      const res = await window.electronAPI.exportPDF();
      if (res?.cancelled || res?.canceled) return;
      if (res?.ok === false) {
        showToast(res.error || "Não foi possível gerar o PDF.", "error");
      } else {
        showToast("✓ Relatório PDF guardado com sucesso", "success");
      }
    } catch {
      showToast("Erro ao exportar o relatório PDF.", "error");
    } finally {
      setExporting(false);
    }
  };

  const lastKey = realKeys.length > 0 ? realKeys[realKeys.length - 1] : null;
  const prevKey = realKeys.length > 1 ? realKeys[realKeys.length - 2] : null;
  const last = lastKey != null ? accumRealData[lastKey] : null;
  const prev = prevKey != null ? accumRealData[prevKey] : null;

  const cryptoVal = hasCryptoPositions ? (cryptoEffectiveMarket ?? 0) : (last?.crypto ?? 0);
  const liqVal = sqliteLiquidBalance > 0 ? sqliteLiquidBalance : Math.max(0, livreAcumulado || 0);
  const acc = last
    ? {
        fm: last.fm ?? 0,
        sp: (last.sp ?? 0) + (tradExtraMarketValue || 0),
        crypto: cryptoVal,
        car: last.car ?? 0,
        cas: last.cas ?? 0,
      }
    : { fm: 0, sp: tradExtraMarketValue || 0, crypto: cryptoVal, car: 0, cas: 0 };
  const nw = Number.isFinite(Number(nwAtual)) ? Number(nwAtual) : (acc.fm + acc.sp + acc.crypto + acc.car + acc.cas + liqVal);

  const prevNw = prev ? (prev.fm ?? 0) + (prev.sp ?? 0) + (prev.crypto ?? 0) + (prev.car ?? 0) + (prev.cas ?? 0) : null;
  const mom = (prevNw != null && prevNw > 0) ? ((nw - prevNw) / prevNw) * 100 : null;

  const alocacao = ["fm", "sp", "crypto", "car", "cas"]
    .map(k => ({ key: k, ...K_META[k], v: acc[k] }))
    .filter(d => d.v > 0)
    .sort((a, b) => b.v - a.v);

  const activePlan = planRealista || plan;

  const reformaFireResumo = useMemo(() => {
    const pCfg = preferencias?.pensoesPT || {};
    const nowYear = new Date().getFullYear();
    const idadeDef = Math.max(18, Math.min(65, nowYear - (Number(preferencias?.birthYear) || (nowYear - 30))));
    const salBrutoDef = Math.round(((sal || 1500) / 0.76) / 50) * 50;
    const capCompl = pCfg.capitalAtual ?? (Number(portfolioMarketTotal) || Number(sp500MarketValue) || nw);

    const common = {
      idadeAtual: pCfg.idadeAtual ?? idadeDef,
      idadeInicioDescontos: pCfg.idadeInicio ?? Math.max(18, idadeDef - 4),
      idadeReforma: pCfg.idadeReforma ?? 67,
      salarioBrutoMensal: pCfg.salarioBruto ?? salBrutoDef,
      crescSalReal: (pCfg.crescSalReal ?? 2.0) / 100,
      inflacaoAnual: (pCfg.inflacaoAnual ?? 2.2) / 100,
      retornoRealCarteira: (pCfg.retornoReal ?? pCfg.retornoRealCarteira ?? 4.8) / 100,
      capitalAtualComplementar: capCompl,
      aporteMensalAtual: pCfg.aporteMensal ?? Math.round((sal || 1500) * 0.15),
      swrAnual: (pCfg.swrAnual ?? 3.8) / 100,
      taxaSubstituicaoAlvoLiquida: (pCfg.substituicaoAlvo ?? pCfg.taxaAlvoLiquida ?? 80) / 100,
      aplicarFatorSustentabilidade: pCfg.aplicarFS ?? true,
      anosNaReforma: pCfg.anosNaReforma ?? 22,
    };

    const sim = simularPensaoPortugal({ ...common, cenarioAgeingReport: pCfg.cenarioAgeing ?? true });
    const simBase = simularPensaoPortugal({ ...common, cenarioAgeingReport: false });

    let coast = null;
    try {
      if (activePlan) {
        coast = calcCoastFire(activePlan, accumRealData || {}, realKeys || [], Math.max(0.01, Number(cfg?.sp_ret) || 0.07));
      }
    } catch { coast = null; }

    let mc = null;
    try {
      if (activePlan) {
        mc = calcMonteCarloFIRE(activePlan, cfg || {}, accumRealData || {}, realKeys || [], {
          nSims: 600,
          volatilidadeAnual: 0.15,
          inflacaoAnual: (pCfg.inflacaoAnual ?? 2.2) / 100,
          seed: 202607,
        });
      }
    } catch { mc = null; }

    const prob = mc?.probabilidade != null ? Math.round(mc.probabilidade * 100) : null;
    let veredito = "Sem dados suficientes";
    let vereditoCor = "#475569";
    if (prob != null) {
      if (prob >= 85) { veredito = "Plano Robusto"; vereditoCor = "#047857"; }
      else if (prob >= 65) { veredito = "Viável com Margem Moderada"; vereditoCor = "#b45309"; }
      else { veredito = "Risco Elevado — Reforçar Aporte"; vereditoCor = "#be123c"; }
    }

    return { sim, simBase, coast, mc, prob, veredito, vereditoCor };
  }, [preferencias, sal, nw, portfolioMarketTotal, sp500MarketValue, activePlan, accumRealData, realKeys, cfg]);

  const hoje = new Date().toLocaleDateString("pt-PT", { day: "2-digit", month: "long", year: "numeric" });
  const nomeUtilizador = preferencias?.nomeUtilizador || "Utilizador Veltro";

  const page = {
    background: "#ffffff",
    color: "#0f172a",
    fontFamily: "var(--v-font-ui, 'Inter', -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif)",
    padding: "42px 46px",
    maxWidth: 840,
    margin: "28px auto 56px",
    borderRadius: 14,
    boxShadow: "0 16px 42px rgba(15,23,42,0.14)",
    border: "1px solid #e2e8f0",
    lineHeight: 1.5,
  };
  const h1 = { fontSize: 24, fontWeight: 900, marginBottom: 4, fontFamily: "var(--v-font-display, 'Syne', 'Inter', sans-serif)", letterSpacing: "-0.025em", color: "#0f172a" };
  const sub = { fontSize: 12, color: "#475569", marginBottom: 24 };
  const sectionTitle = { fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.09em", marginTop: 28, marginBottom: 12, borderBottom: "2px solid #0f172a", paddingBottom: 6, color: "#0f172a", breakAfter: "avoid", pageBreakAfter: "avoid" };
  const table = { width: "100%", borderCollapse: "collapse", fontSize: 11, fontVariantNumeric: "tabular-nums" };
  const th = { textAlign: "left", padding: "8px 10px", borderBottom: "1.5px solid #cbd5e1", background: "#f8fafc", color: "#334155", fontWeight: 800, textTransform: "uppercase", fontSize: 9.5, letterSpacing: "0.06em" };
  const thNum = { ...th, textAlign: "right" };
  const td = { padding: "8px 10px", borderBottom: "1px solid #e2e8f0", color: "#1e293b" };
  const tdNum = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };

  return (
    <div
      className="veltro-report-viewport"
      style={{
        position: "fixed",
        inset: 0,
        overflowY: "auto",
        background: "#e2e8f0",
        zIndex: 50,
      }}
    >
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          body, html { background: #ffffff !important; color: #0f172a !important; overflow: visible !important; height: auto !important; }
          .veltro-no-print { display: none !important; }
          .veltro-report-viewport { position: static !important; overflow: visible !important; background: #ffffff !important; }
          .veltro-print-report { padding: 0 !important; margin: 0 !important; max-width: none !important; box-shadow: none !important; border-radius: 0 !important; border: none !important; }
          .veltro-print-section { break-inside: avoid; page-break-inside: avoid; }
          .veltro-print-report tr { break-inside: avoid; page-break-inside: avoid; }
          .veltro-print-report thead { display: table-header-group; }
        }
      `}</style>

      {/* Barra de ações fixa no topo — paddingLeft: 88 evita sobreposição com os semáforos macOS */}
      <div
        className="veltro-no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 60,
          background: "#0b1120",
          color: "#f8fafc",
          borderBottom: "1px solid rgba(148,163,184,0.18)",
          padding: "10px 24px 10px 88px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          WebkitAppRegion: "drag",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, WebkitAppRegion: "no-drag" }}>
          <button
            type="button"
            onClick={handleBack}
            style={{
              padding: "7px 14px",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.08)",
              color: "#f8fafc",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ← Voltar
          </button>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#f1f5f9", lineHeight: 1.2 }}>
              Pré-visualização do Relatório Mensal (A4)
            </div>
            <div style={{ fontSize: 10, color: "#94a3b8" }}>
              Prima Esc para regressar · Layout otimizado para impressão e PDF
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, WebkitAppRegion: "no-drag" }}>
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.04)",
              color: "#e2e8f0",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            🖨 Imprimir
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPDF}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "none",
              background: "#06b6d4",
              color: "#04131c",
              fontSize: 12,
              fontWeight: 800,
              cursor: exporting ? "wait" : "pointer",
              opacity: exporting ? 0.7 : 1,
            }}
          >
            {exporting ? "A gerar PDF..." : "⬇ Descarregar PDF"}
          </button>
        </div>
      </div>

      <div className="veltro-print-report" style={page}>
        {/* Cabeçalho executivo */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "2px solid #0f172a", paddingBottom: 16, marginBottom: 22, gap: 16 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, color: "#0b6e80", textTransform: "uppercase", letterSpacing: "0.14em", marginBottom: 4 }}>
              Relatório Financeiro Executivo
            </div>
            <div style={h1}>Veltro Pro — Relatório Mensal</div>
            <div style={{ ...sub, marginBottom: 0 }}>Titular: <strong>{nomeUtilizador}</strong> · Gerado em {hoje}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Período Auditado
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#0f172a", marginTop: 2 }}>
              {realKeys.length > 0 ? `${mLabel(realKeys[0])} – ${mLabel(realKeys[realKeys.length - 1])}` : "Sem meses auditados"}
            </div>
            <div style={{ fontSize: 10, color: "#64748b" }}>{realKeys.length} {realKeys.length === 1 ? "mês" : "meses"} registados</div>
          </div>
        </div>

        {/* Cartões KPI Executivos */}
        <div className="veltro-print-section" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 22 }}>
          <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 9.5, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em" }}>Património Líquido</div>
            <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 900, color: "#0f172a", marginTop: 4 }}><span className="money-blur">{ff(nw)}</span></div>
            {mom != null && (
              <div style={{ fontSize: 10.5, color: mom >= 0 ? "#047857" : "#be123c", fontWeight: 700, marginTop: 2 }}>
                {mom >= 0 ? "▲" : "▼"} {Math.abs(mom).toFixed(1)}% MoM
              </div>
            )}
          </div>
          <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 9.5, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em" }}>Progresso FIRE</div>
            <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 900, color: "#0b6e80", marginTop: 4 }}>
              {fireMetrics?.fireProgress != null ? `${(fireMetrics.fireProgress * 100).toFixed(1)}%` : "—"}
            </div>
            <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
              Alvo: <span className="money-blur">{ff(activePlan?.fire_n1 ?? 0)}</span>
            </div>
          </div>
          <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 9.5, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em" }}>Taxa de Poupança</div>
            <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 900, color: "#047857", marginTop: 4 }}>
              {fireMetrics?.avgSavingsRate != null ? `${(fireMetrics.avgSavingsRate * 100).toFixed(1)}%` : "—"}
            </div>
            <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
              Base: <span className="money-blur">{ff(sal)}</span>/mês
            </div>
          </div>
          <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 9.5, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em" }}>Monte Carlo FIRE</div>
            <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 900, color: reformaFireResumo.vereditoCor, marginTop: 4 }}>
              {reformaFireResumo.prob != null ? `${reformaFireResumo.prob}%` : "—"}
            </div>
            <div style={{ fontSize: 10.5, color: reformaFireResumo.vereditoCor, fontWeight: 700, marginTop: 2 }}>
              {reformaFireResumo.veredito}
            </div>
          </div>
        </div>

        {/* Alocação */}
        <div className="veltro-print-section">
          <div style={sectionTitle}>Alocação por Categoria</div>
          <table style={table}>
            <thead>
              <tr>
                <th style={th}>Categoria</th>
                <th style={{ ...th, width: "34%" }}>Peso Visual</th>
                <th style={thNum}>Valor</th>
                <th style={thNum}>% do Total</th>
              </tr>
            </thead>
            <tbody>
              {alocacao.map((d, idx) => {
                const pct = nw > 0 ? (d.v / nw) * 100 : 0;
                return (
                  <tr key={d.key} style={{ background: idx % 2 === 1 ? "#f8fafc" : "#ffffff" }}>
                    <td style={{ ...td, fontWeight: 700 }}>
                      <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 999, background: d.c, marginRight: 8 }} />
                      {d.l}
                    </td>
                    <td style={td}>
                      <div style={{ height: 6, background: "#e2e8f0", borderRadius: 999, overflow: "hidden" }}>
                        <div style={{ width: `${Math.min(100, pct)}%`, height: "100%", background: d.c, borderRadius: 999 }} />
                      </div>
                    </td>
                    <td style={tdNum}><span className="money-blur">{ff(d.v)}</span></td>
                    <td style={{ ...tdNum, fontWeight: 700 }}>{pct.toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Histórico Mensal */}
        <div>
          <div style={sectionTitle}>Histórico Mensal</div>
          <table style={table}>
            <thead>
              <tr>
                <th style={th}>Mês</th><th style={thNum}>Fundo Maneio</th><th style={thNum}>S&amp;P 500</th>
                <th style={thNum}>Cripto</th><th style={thNum}>Veículo</th><th style={thNum}>Imóvel</th><th style={thNum}>Total</th>
              </tr>
            </thead>
            <tbody>
              {realKeys.map((k, idx) => {
                const r = accumRealData[k] || {};
                const total = (r.fm ?? 0) + (r.sp ?? 0) + (r.crypto ?? 0) + (r.car ?? 0) + (r.cas ?? 0);
                return (
                  <tr key={k} style={{ background: idx % 2 === 1 ? "#f8fafc" : "#ffffff" }}>
                    <td style={{ ...td, fontWeight: 600 }}>{mLabel ? mLabel(k) : `Mês ${k}`}</td>
                    <td style={tdNum}><span className="money-blur">{ff(r.fm ?? 0)}</span></td>
                    <td style={tdNum}><span className="money-blur">{ff(r.sp ?? 0)}</span></td>
                    <td style={tdNum}><span className="money-blur">{ff(r.crypto ?? 0)}</span></td>
                    <td style={tdNum}><span className="money-blur">{ff(r.car ?? 0)}</span></td>
                    <td style={tdNum}><span className="money-blur">{ff(r.cas ?? 0)}</span></td>
                    <td style={{ ...tdNum, fontWeight: 800, color: "#0f172a" }}><span className="money-blur">{ff(total)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Métricas FIRE & Resiliência */}
        <div className="veltro-print-section">
          <div style={sectionTitle}>Métricas FIRE &amp; Estrutura do Plano</div>
          <table style={table}>
            <tbody>
              {resilience && (
                <tr><td style={{ ...td, fontWeight: 700 }}>Resilience Index</td><td style={tdNum}>{resilience.score} — {resilience.grade?.label}</td></tr>
              )}
              {crossover?.crossoverAge != null && (
                <tr style={{ background: "#f8fafc" }}><td style={{ ...td, fontWeight: 700 }}>Crossover Point (idade)</td><td style={tdNum}>{crossover.crossoverAge} anos</td></tr>
              )}
              {activePlan?.ms?.fnc?.date && (
                <tr><td style={{ ...td, fontWeight: 700 }}>FIRE Number (s/ casa) — plano</td><td style={tdNum}><span className="money-blur">{ff(activePlan.fire_n1)}</span> ({activePlan.ms.fnc.date})</td></tr>
              )}
              {reformaFireResumo.coast && (
                <tr style={{ background: "#f8fafc" }}>
                  <td style={{ ...td, fontWeight: 700 }}>Coast FIRE (meta hoje)</td>
                  <td style={tdNum}>
                    <span className="money-blur">{ff(reformaFireResumo.coast.coastTargetNow ?? 0)}</span> · {reformaFireResumo.coast.isCoast ? "✓ Atingido" : <>Falta <span className="money-blur">{ff(Math.max(0, (reformaFireResumo.coast.coastTargetNow ?? 0) - nw))}</span></>}
                  </td>
                </tr>
              )}
              <tr><td style={{ ...td, fontWeight: 700 }}>Salário Base / Despesas Fixas</td><td style={tdNum}><span className="money-blur">{ff(sal)}</span> / <span className="money-blur">{ff(desp)}</span></td></tr>
            </tbody>
          </table>
        </div>

        {/* Reforma & FIRE (Portugal · DL n.º 187/2007 & Monte Carlo) */}
        <div className="veltro-print-section">
          <div style={sectionTitle}>Reforma &amp; FIRE (Portugal · DL n.º 187/2007 &amp; Monte Carlo)</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 12 }}>
            <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 8, padding: "10px 12px" }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: "#475569", textTransform: "uppercase" }}>Veredito Monte Carlo</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: reformaFireResumo.vereditoCor, marginTop: 3 }}>
                {reformaFireResumo.prob != null ? `${reformaFireResumo.prob}% · ` : ""}{reformaFireResumo.veredito}
              </div>
              {reformaFireResumo.mc && (
                <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>
                  P50: <span className="money-blur">{ff(reformaFireResumo.mc.patrimonioFinalReal?.p50 ?? 0)}</span> · P10: <span className="money-blur">{ff(reformaFireResumo.mc.patrimonioFinalReal?.p10 ?? 0)}</span>
                </div>
              )}
            </div>
            <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 8, padding: "10px 12px" }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: "#475569", textTransform: "uppercase" }}>Pensão PT (Ageing vs. Base)</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginTop: 3 }}>
                <span className="money-blur">{ff(reformaFireResumo.sim.pensaoEfetiva12)}</span>/mês
              </div>
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>
                Base legal: <span className="money-blur">{ff(reformaFireResumo.simBase.pensaoEfetiva12)}</span>/mês (equiv. 12m)
              </div>
            </div>
            <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 8, padding: "10px 12px" }}>
              <div style={{ fontSize: 9.5, fontWeight: 800, color: "#475569", textTransform: "uppercase" }}>Fosso &amp; Esforço ETF/PPR</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: reformaFireResumo.sim.fossoMensal12 > 0 ? "#be123c" : "#047857", marginTop: 3 }}>
                <span className="money-blur">{ff(reformaFireResumo.sim.fossoMensal12)}</span>/mês
              </div>
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>
                Esforço adicional: +<span className="money-blur">{ff(reformaFireResumo.sim.esforcoAdicionalMes)}</span>/mês
              </div>
            </div>
          </div>

          <table style={table}>
            <tbody>
              <tr>
                <td style={{ ...td, fontWeight: 700 }}>Pensão Pública Estimada (×14m)</td>
                <td style={tdNum}><span className="money-blur">{ff(reformaFireResumo.sim.pensaoEfetivaBruta14)}</span> (equiv. 12m: <span className="money-blur">{ff(reformaFireResumo.sim.pensaoEfetiva12)}</span>)</td>
              </tr>
              <tr style={{ background: "#f8fafc" }}>
                <td style={{ ...td, fontWeight: 700 }}>Taxa de Substituição</td>
                <td style={tdNum}>{(reformaFireResumo.sim.taxaSubstituicaoBruta * 100).toFixed(1)}% bruta · {(reformaFireResumo.sim.taxaSubstituicaoLiquida * 100).toFixed(1)}% líquida</td>
              </tr>
              <tr>
                <td style={{ ...td, fontWeight: 700 }}>TIR Real Implícita PAYG (34,75%)</td>
                <td style={tdNum}>{reformaFireResumo.sim.tirTotalPAYG != null ? `${(reformaFireResumo.sim.tirTotalPAYG * 100).toFixed(2)}%/ano` : "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: 36, paddingTop: 12, borderTop: "1px solid #e2e8f0", fontSize: 10, color: "#64748b", display: "flex", justifyContent: "space-between" }}>
          <span>Veltro Pro · Documento de apoio à decisão pessoal</span>
          <span>Gerado automaticamente em {hoje}</span>
        </div>
      </div>
    </div>
  );
}
