import { useApp } from "../context/AppContext";
import { ff, mLabel, simularPensaoPortugal } from "../engine";

const K_META = {
  fm:     { l: "Fundo Maneio", c: "#0ea5b5" },
  sp:     { l: "S&P 500", c: "#7c3aed" },
  crypto: { l: "Cripto", c: "#ea580c" },
  car:    { l: "Veículo", c: "#c2740a" },
  cas:    { l: "Imóvel", c: "#0a8f5a" },
};

export default function Relatorio() {
  const { accumRealData, realKeys, plan, fireMetrics, resilience, crossover, sal, desp, preferencias } = useApp();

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

  const page = { background: "#ffffff", color: "#111111", fontFamily: "'Syne', Helvetica, Arial, sans-serif", padding: "48px", maxWidth: 800, margin: "0 auto" };
  const h1 = { fontSize: 26, fontWeight: 800, marginBottom: 4 };
  const sub = { fontSize: 12, color: "#666", marginBottom: 32 };
  const sectionTitle = { fontSize: 14, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 36, marginBottom: 14, borderBottom: "2px solid #111", paddingBottom: 6 };
  const table = { width: "100%", borderCollapse: "collapse", fontSize: 11 };
  const th = { textAlign: "left", padding: "6px 8px", borderBottom: "1px solid #ccc", color: "#555", fontWeight: 700, textTransform: "uppercase", fontSize: 9, letterSpacing: "0.05em" };
  const td = { padding: "6px 8px", borderBottom: "1px solid #eee" };

  return (
    <div style={page}>
      <div style={h1}>Veltro Pro — Relatório Mensal</div>
      <div style={sub}>Gerado em {hoje}</div>

      {/* Património */}
      <div style={sectionTitle}>Património Líquido</div>
      <div style={{ fontSize: 40, fontWeight: 800, marginBottom: 8 }}>{ff(nw)}</div>
      {mom != null && (
        <div style={{ fontSize: 13, color: mom >= 0 ? "#0a8f5a" : "#c2455a", fontWeight: 700 }}>
          {mom >= 0 ? "▲" : "▼"} {Math.abs(mom).toFixed(1)}% face ao mês anterior
        </div>
      )}

      {/* Alocação */}
      <div style={sectionTitle}>Alocação por Categoria</div>
      <table style={table}>
        <thead>
          <tr><th style={th}>Categoria</th><th style={th}>Valor</th><th style={th}>% do Total</th></tr>
        </thead>
        <tbody>
          {alocacao.map(d => (
            <tr key={d.key}>
              <td style={{ ...td, fontWeight: 700 }}><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 999, background: d.c, marginRight: 8 }} />{d.l}</td>
              <td style={td}>{ff(d.v)}</td>
              <td style={td}>{nw > 0 ? ((d.v / nw) * 100).toFixed(1) : 0}%</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Histórico Mensal */}
      <div style={sectionTitle}>Histórico Mensal</div>
      <table style={table}>
        <thead>
          <tr>
            <th style={th}>Mês</th><th style={th}>Fundo Maneio</th><th style={th}>S&P 500</th>
            <th style={th}>Cripto</th><th style={th}>Veículo</th><th style={th}>Imóvel</th><th style={th}>Total</th>
          </tr>
        </thead>
        <tbody>
          {realKeys.map(k => {
            const r = accumRealData[k] || {};
            const total = (r.fm ?? 0) + (r.sp ?? 0) + (r.crypto ?? 0) + (r.car ?? 0) + (r.cas ?? 0);
            return (
              <tr key={k}>
                <td style={td}>{mLabel ? mLabel(k) : `Mês ${k}`}</td>
                <td style={td}>{ff(r.fm ?? 0)}</td>
                <td style={td}>{ff(r.sp ?? 0)}</td>
                <td style={td}>{ff(r.crypto ?? 0)}</td>
                <td style={td}>{ff(r.car ?? 0)}</td>
                <td style={td}>{ff(r.cas ?? 0)}</td>
                <td style={{ ...td, fontWeight: 700 }}>{ff(total)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Métricas FIRE */}
      <div style={sectionTitle}>Métricas FIRE</div>
      <table style={table}>
        <tbody>
          {resilience && (
            <tr><td style={{ ...td, fontWeight: 700 }}>Resilience Index</td><td style={td}>{resilience.score} — {resilience.grade?.label}</td></tr>
          )}
          {fireMetrics?.fireProgress != null && (
            <tr><td style={{ ...td, fontWeight: 700 }}>Progresso FIRE (S&P)</td><td style={td}>{(fireMetrics.fireProgress * 100).toFixed(1)}%</td></tr>
          )}
          {fireMetrics?.avgSavingsRate != null && (
            <tr><td style={{ ...td, fontWeight: 700 }}>Taxa de Poupança Média</td><td style={td}>{(fireMetrics.avgSavingsRate * 100).toFixed(1)}%</td></tr>
          )}
          {crossover?.crossoverAge != null && (
            <tr><td style={{ ...td, fontWeight: 700 }}>Crossover Point (idade)</td><td style={td}>{crossover.crossoverAge} anos</td></tr>
          )}
          {plan?.ms?.fnc?.date && (
            <tr><td style={{ ...td, fontWeight: 700 }}>FIRE Number (s/ casa) — plano</td><td style={td}>{plan.ms.fnc.date}</td></tr>
          )}
          <tr><td style={{ ...td, fontWeight: 700 }}>Salário Base</td><td style={td}>{ff(sal)}</td></tr>
          <tr><td style={{ ...td, fontWeight: 700 }}>Despesas Fixas</td><td style={td}>{ff(desp)}</td></tr>
        </tbody>
      </table>

      {/* Pensões Portugal (DL 187/2007) */}
      {(() => {
        const pCfg = preferencias?.pensoesPT || {};
        const sim = simularPensaoPortugal({
          idadeAtual: pCfg.idadeAtual ?? 26,
          idadeInicioDescontos: pCfg.idadeInicio ?? 22,
          idadeReforma: pCfg.idadeReforma ?? 67,
          salarioBrutoMensal: pCfg.salarioBruto ?? (sal || 1500),
          crescSalReal: (pCfg.crescSalReal ?? 1.5) / 100,
          inflacaoAnual: (pCfg.inflacaoAnual ?? 2.2) / 100,
          retornoRealCarteira: (pCfg.retornoRealCarteira ?? 5.5) / 100,
          capitalAtualComplementar: pCfg.capitalAtual ?? 5000,
          aporteMensalAtual: pCfg.aporteMensal ?? 250,
          swrAnual: (pCfg.swrAnual ?? 4.0) / 100,
          taxaSubstituicaoAlvoLiquida: (pCfg.taxaAlvoLiquida ?? 85) / 100,
          aplicarFatorSustentabilidade: pCfg.aplicarFS ?? true,
          cenarioAgeingReport: pCfg.cenarioAgeing ?? false,
          anosNaReforma: pCfg.anosNaReforma ?? 20,
        });
        return (
          <>
            <div style={sectionTitle}>Pensões Portugal (DL n.º 187/2007)</div>
            <table style={table}>
              <tbody>
                <tr><td style={{ ...td, fontWeight: 700 }}>Pensão Pública Estimada (×14m)</td><td style={td}>{ff(sim.pensaoEfetivaBruta14)} (equiv. 12m: {ff(sim.pensaoEfetiva12)})</td></tr>
                <tr><td style={{ ...td, fontWeight: 700 }}>Taxa de Substituição</td><td style={td}>{(sim.taxaSubstituicaoBruta * 100).toFixed(1)}% bruta · {(sim.taxaSubstituicaoLiquida * 100).toFixed(1)}% líquida</td></tr>
                <tr><td style={{ ...td, fontWeight: 700 }}>Fosso Mensal / Esforço ETF·PPR</td><td style={td}>{ff(sim.fossoMensal12)}/mês · +{ff(sim.esforcoAdicionalMes)}/mês</td></tr>
                <tr><td style={{ ...td, fontWeight: 700 }}>TIR Real Implícita PAYG (34,75%)</td><td style={td}>{sim.tirTotalPAYG != null ? `${(sim.tirTotalPAYG * 100).toFixed(2)}%/ano` : "—"}</td></tr>
              </tbody>
            </table>
          </>
        );
      })()}

      <div style={{ marginTop: 48, fontSize: 9, color: "#999", textAlign: "center" }}>Relatório gerado automaticamente pelo Veltro Pro.</div>
    </div>
  );
}
