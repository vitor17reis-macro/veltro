import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import { ff, mLabel, simularPensaoPortugal } from "../engine";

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
  const { accumRealData, realKeys, plan, fireMetrics, resilience, crossover, sal, desp, preferencias } = useApp();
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

  const acc = last
    ? { fm: last.fm ?? 0, sp: last.sp ?? 0, crypto: last.crypto ?? 0, car: last.car ?? 0, cas: last.cas ?? 0 }
    : { fm: 0, sp: 0, crypto: 0, car: 0, cas: 0 };
  const nw = acc.fm + acc.sp + acc.crypto + acc.car + acc.cas;

  const prevNw = prev ? (prev.fm ?? 0) + (prev.sp ?? 0) + (prev.crypto ?? 0) + (prev.car ?? 0) + (prev.cas ?? 0) : null;
  const mom = (prevNw != null && prevNw > 0) ? ((nw - prevNw) / prevNw) * 100 : null;

  const alocacao = ["fm", "sp", "crypto", "car", "cas"]
    .map(k => ({ key: k, ...K_META[k], v: acc[k] }))
    .filter(d => d.v > 0)
    .sort((a, b) => b.v - a.v);

  const hoje = new Date().toLocaleDateString("pt-PT", { day: "2-digit", month: "long", year: "numeric" });

  const page = {
    background: "#ffffff",
    color: "#111827",
    fontFamily: "var(--v-font-ui, 'Inter', -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif)",
    padding: "40px 44px",
    maxWidth: 820,
    margin: "24px auto 48px",
    borderRadius: 12,
    boxShadow: "0 10px 30px rgba(0,0,0,0.12)",
    lineHeight: 1.45,
  };
  const h1 = { fontSize: 26, fontWeight: 800, marginBottom: 4, fontFamily: "var(--v-font-display, 'Syne', 'Inter', sans-serif)", letterSpacing: "-0.02em" };
  const sub = { fontSize: 12, color: "#4b5563", marginBottom: 28 };
  const sectionTitle = { fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 32, marginBottom: 12, borderBottom: "2px solid #111827", paddingBottom: 6, breakAfter: "avoid", pageBreakAfter: "avoid" };
  const table = { width: "100%", borderCollapse: "collapse", fontSize: 11, fontVariantNumeric: "tabular-nums" };
  const th = { textAlign: "left", padding: "7px 8px", borderBottom: "1px solid #cbd5e1", color: "#374151", fontWeight: 700, textTransform: "uppercase", fontSize: 10, letterSpacing: "0.05em" };
  const thNum = { ...th, textAlign: "right" };
  const td = { padding: "7px 8px", borderBottom: "1px solid #e5e7eb" };
  const tdNum = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };

  return (
    <div
      className="veltro-report-viewport"
      style={{
        position: "fixed",
        inset: 0,
        overflowY: "auto",
        background: "#e5e7eb",
        zIndex: 50,
      }}
    >
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          body, html { background: #ffffff !important; color: #111827 !important; overflow: visible !important; height: auto !important; }
          .veltro-no-print { display: none !important; }
          .veltro-report-viewport { position: static !important; overflow: visible !important; background: #ffffff !important; }
          .veltro-print-report { padding: 0 !important; margin: 0 !important; max-width: none !important; box-shadow: none !important; border-radius: 0 !important; }
          .veltro-print-section { break-inside: avoid; page-break-inside: avoid; }
          .veltro-print-report tr { break-inside: avoid; page-break-inside: avoid; }
          .veltro-print-report thead { display: table-header-group; }
        }
      `}</style>

      {/* Barra de ações fixa no topo (oculta ao exportar/imprimir PDF) */}
      <div
        className="veltro-no-print"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 60,
          background: "#0f172a",
          color: "#f8fafc",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          padding: "12px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            type="button"
            onClick={handleBack}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.18)",
              background: "rgba(255,255,255,0.08)",
              color: "#f8fafc",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ← Voltar
          </button>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#cbd5e1" }}>
            Pré-visualização do Relatório Mensal (A4)
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.18)",
              background: "transparent",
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
        <div style={h1}>Veltro Pro — Relatório Mensal</div>
        <div style={sub}>Gerado em {hoje}</div>

        {/* Património */}
        <div className="veltro-print-section">
          <div style={sectionTitle}>Património Líquido</div>
          <div className="tabular-nums" style={{ fontSize: 38, fontWeight: 800, marginBottom: 6 }}>{ff(nw)}</div>
          {mom != null && (
            <div style={{ fontSize: 13, color: mom >= 0 ? "#047857" : "#be123c", fontWeight: 700 }}>
              {mom >= 0 ? "▲" : "▼"} {Math.abs(mom).toFixed(1)}% face ao mês anterior
            </div>
          )}
        </div>

        {/* Alocação */}
        <div className="veltro-print-section">
          <div style={sectionTitle}>Alocação por Categoria</div>
          <table style={table}>
            <thead>
              <tr><th style={th}>Categoria</th><th style={thNum}>Valor</th><th style={thNum}>% do Total</th></tr>
            </thead>
            <tbody>
              {alocacao.map(d => (
                <tr key={d.key}>
                  <td style={{ ...td, fontWeight: 700 }}><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 999, background: d.c, marginRight: 8 }} />{d.l}</td>
                  <td style={tdNum}>{ff(d.v)}</td>
                  <td style={tdNum}>{nw > 0 ? ((d.v / nw) * 100).toFixed(1) : 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Histórico Mensal */}
        <div>
          <div style={sectionTitle}>Histórico Mensal</div>
          <table style={table}>
            <thead>
              <tr>
                <th style={th}>Mês</th><th style={thNum}>Fundo Maneio</th><th style={thNum}>S&P 500</th>
                <th style={thNum}>Cripto</th><th style={thNum}>Veículo</th><th style={thNum}>Imóvel</th><th style={thNum}>Total</th>
              </tr>
            </thead>
            <tbody>
              {realKeys.map(k => {
                const r = accumRealData[k] || {};
                const total = (r.fm ?? 0) + (r.sp ?? 0) + (r.crypto ?? 0) + (r.car ?? 0) + (r.cas ?? 0);
                return (
                  <tr key={k}>
                    <td style={td}>{mLabel ? mLabel(k) : `Mês ${k}`}</td>
                    <td style={tdNum}>{ff(r.fm ?? 0)}</td>
                    <td style={tdNum}>{ff(r.sp ?? 0)}</td>
                    <td style={tdNum}>{ff(r.crypto ?? 0)}</td>
                    <td style={tdNum}>{ff(r.car ?? 0)}</td>
                    <td style={tdNum}>{ff(r.cas ?? 0)}</td>
                    <td style={{ ...tdNum, fontWeight: 700 }}>{ff(total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Métricas FIRE */}
        <div className="veltro-print-section">
          <div style={sectionTitle}>Métricas FIRE</div>
          <table style={table}>
            <tbody>
              {resilience && (
                <tr><td style={{ ...td, fontWeight: 700 }}>Resilience Index</td><td style={tdNum}>{resilience.score} — {resilience.grade?.label}</td></tr>
              )}
              {fireMetrics?.fireProgress != null && (
                <tr><td style={{ ...td, fontWeight: 700 }}>Progresso FIRE (S&P)</td><td style={tdNum}>{(fireMetrics.fireProgress * 100).toFixed(1)}%</td></tr>
              )}
              {fireMetrics?.avgSavingsRate != null && (
                <tr><td style={{ ...td, fontWeight: 700 }}>Taxa de Poupança Média</td><td style={tdNum}>{(fireMetrics.avgSavingsRate * 100).toFixed(1)}%</td></tr>
              )}
              {crossover?.crossoverAge != null && (
                <tr><td style={{ ...td, fontWeight: 700 }}>Crossover Point (idade)</td><td style={tdNum}>{crossover.crossoverAge} anos</td></tr>
              )}
              {plan?.ms?.fnc?.date && (
                <tr><td style={{ ...td, fontWeight: 700 }}>FIRE Number (s/ casa) — plano</td><td style={tdNum}>{ff(plan.fire_n1)} ({plan.ms.fnc.date})</td></tr>
              )}
              <tr><td style={{ ...td, fontWeight: 700 }}>Salário Base</td><td style={tdNum}>{ff(sal)}</td></tr>
              <tr><td style={{ ...td, fontWeight: 700 }}>Despesas Fixas</td><td style={tdNum}>{ff(desp)}</td></tr>
            </tbody>
          </table>
        </div>

        {/* Pensões Portugal (DL 187/2007) */}
        {(() => {
          const pCfg = preferencias?.pensoesPT || {};
          const nowYear = new Date().getFullYear();
          const idadeDef = Math.max(18, Math.min(65, nowYear - (Number(preferencias?.birthYear) || (nowYear - 30))));
          const salBrutoDef = Math.round(((sal || 1500) / 0.76) / 50) * 50;
          const sim = simularPensaoPortugal({
            idadeAtual: pCfg.idadeAtual ?? idadeDef,
            idadeInicioDescontos: pCfg.idadeInicio ?? Math.max(18, idadeDef - 4),
            idadeReforma: pCfg.idadeReforma ?? 67,
            salarioBrutoMensal: pCfg.salarioBruto ?? salBrutoDef,
            crescSalReal: (pCfg.crescSalReal ?? 2.0) / 100,
            inflacaoAnual: (pCfg.inflacaoAnual ?? 2.2) / 100,
            retornoRealCarteira: (pCfg.retornoReal ?? pCfg.retornoRealCarteira ?? 4.8) / 100,
            capitalAtualComplementar: pCfg.capitalAtual ?? nw,
            aporteMensalAtual: pCfg.aporteMensal ?? Math.round((sal || 1500) * 0.15),
            swrAnual: (pCfg.swrAnual ?? 3.8) / 100,
            taxaSubstituicaoAlvoLiquida: (pCfg.substituicaoAlvo ?? pCfg.taxaAlvoLiquida ?? 80) / 100,
            aplicarFatorSustentabilidade: pCfg.aplicarFS ?? true,
            cenarioAgeingReport: pCfg.cenarioAgeing ?? true,
            anosNaReforma: pCfg.anosNaReforma ?? 22,
          });
          return (
            <div className="veltro-print-section">
              <div style={sectionTitle}>Pensões Portugal (DL n.º 187/2007)</div>
              <table style={table}>
                <tbody>
                  <tr><td style={{ ...td, fontWeight: 700 }}>Pensão Pública Estimada (×14m)</td><td style={tdNum}>{ff(sim.pensaoEfetivaBruta14)} (equiv. 12m: {ff(sim.pensaoEfetiva12)})</td></tr>
                  <tr><td style={{ ...td, fontWeight: 700 }}>Taxa de Substituição</td><td style={tdNum}>{(sim.taxaSubstituicaoBruta * 100).toFixed(1)}% bruta · {(sim.taxaSubstituicaoLiquida * 100).toFixed(1)}% líquida</td></tr>
                  <tr><td style={{ ...td, fontWeight: 700 }}>Fosso Mensal / Esforço ETF·PPR</td><td style={tdNum}>{ff(sim.fossoMensal12)}/mês · +{ff(sim.esforcoAdicionalMes)}/mês</td></tr>
                  <tr><td style={{ ...td, fontWeight: 700 }}>TIR Real Implícita PAYG (34,75%)</td><td style={tdNum}>{sim.tirTotalPAYG != null ? `${(sim.tirTotalPAYG * 100).toFixed(2)}%/ano` : "—"}</td></tr>
                </tbody>
              </table>
            </div>
          );
        })()}

        <div style={{ marginTop: 40, fontSize: 10, color: "#555555", textAlign: "center" }}>Relatório gerado automaticamente pelo Veltro Pro.</div>
      </div>
    </div>
  );
}
