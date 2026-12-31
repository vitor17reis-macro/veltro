import React, { Fragment } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Card } from "../../components/ui";
import { T as THEME, withAlpha } from "../../theme";
import { ff, pp, f3 } from "../../engine";
import { fM, STATUS_COLOR, STATUS_LABEL, Tip } from "./planningHelpers";

export default function PlanningCompareTab({
  T,
  cCyan,
  cOrange,
  cSub,
  cText,
  cViolet,
  cYellow,
  cashflowVolatility,
  categoryHeatmap,
  compareData,
  compareXAxis,
  fmProjectedRunway,
  latestComparison,
  plan,
  planAccuracy,
}) {
  return (
  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
    {compareData.length === 0 ? (
      <Card style={{ padding: 60, textAlign: "center" }}>
        <div style={{ fontSize: 42, marginBottom: 14 }}>📊</div>
        <div className="v-num" style={{ fontSize: 18, fontWeight: 800, color: cText }}>Sem meses registados para comparar</div>
        <div style={{ fontSize: 12, color: cSub, marginTop: 6 }}>Sincroniza os teus meses na aba Auditoria Mensal para veres se estás adiantado ou atrasado face ao plano.</div>
      </Card>
    ) : (
      <>
        {/* Cartões de Estado Atual (Acumulado Real vs. Acumulado Planeado no último mês) */}
        {latestComparison && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            {[
              { l: "Património Acumulado", real: latestComparison["Riqueza Real"], plan: latestComparison["Riqueza Plano"], c: cViolet },
              { l: "S&P 500 Acumulado", real: latestComparison["SP500 Real"], plan: latestComparison["SP500 Plano"], c: cCyan },
              { l: "Fundo de Maneio", real: latestComparison["FM Real"], plan: latestComparison["FM Plano"], c: THEME.teal },
              { l: "Poupança Veículo", real: latestComparison["Carro Real"], plan: latestComparison["Carro Plano"], c: cOrange },
              { l: "Poupança Imóvel", real: latestComparison["Casa Real"], plan: latestComparison["Casa Plano"], c: cYellow },
            ].map((item, idx) => {
              const diff = (item.real ?? 0) - (item.plan ?? 0);
              const isAhead = diff >= 0;
              return (
                <Card key={idx} style={{ padding: 18, border: `1px solid ${withAlpha(isAhead ? THEME.teal : THEME.rose, 21)}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 10, color: cSub, fontWeight: 800, textTransform: "uppercase" }}>{item.l}</span>
                    <span style={{ fontSize: 10, fontWeight: 800, color: isAhead ? THEME.teal : THEME.rose }}>
                      {isAhead ? "▲ ADIANTADO" : "▼ ATRASADO"}
                    </span>
                  </div>
                  <div className="v-num" style={{ fontSize: 20, fontWeight: 900, color: cText, marginTop: 6 }}>
                    <span className="money-blur">{ff(item.real ?? 0)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginTop: 4 }}>
                    <span style={{ color: cSub }}>Plano ({latestComparison.label}): <span className="money-blur">{ff(item.plan ?? 0)}</span></span>
                    <span style={{ fontWeight: 800, color: isAhead ? THEME.teal : THEME.rose }}>
                      {diff >= 0 ? "+" : ""}{ff(diff)}
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Gráficos Real vs Plano */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          <Card style={{ padding: 24 }}>
            <div className="sec-title" style={{ marginBottom: 16 }}>📈 S&P 500 Acumulado · Real vs. Planeado</div>
            <ResponsiveContainer width="100%" height={230}>
              <LineChart data={compareData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                <XAxis dataKey="label" ticks={compareXAxis.ticks} tickFormatter={compareXAxis.formatter} interval={0} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} padding={{ left: 6, right: 6 }} />
                <YAxis tickFormatter={fM} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} width={45} />
                <Tooltip content={<Tip T={T} />} />
                <Line type="monotone" dataKey="SP500 Plano" stroke="rgba(0,245,212,0.4)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                <Line type="monotone" dataKey="SP500 Real" stroke={cCyan} strokeWidth={3} dot={compareData.length <= 24 ? { fill: cCyan, r: 4 } : false} activeDot={{ r: 5, fill: cCyan }} />
              </LineChart>
            </ResponsiveContainer>
          </Card>

          <Card style={{ padding: 24 }}>
            <div className="sec-title" style={{ marginBottom: 16 }}>🏛️ Património Total Acumulado · Real vs. Planeado</div>
            <ResponsiveContainer width="100%" height={230}>
              <LineChart data={compareData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                <XAxis dataKey="label" ticks={compareXAxis.ticks} tickFormatter={compareXAxis.formatter} interval={0} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} padding={{ left: 6, right: 6 }} />
                <YAxis tickFormatter={fM} tick={{ fill: cSub, fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} width={45} />
                <Tooltip content={<Tip T={T} />} />
                <Line type="monotone" dataKey="Riqueza Plano" stroke="rgba(155,93,229,0.4)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                <Line type="monotone" dataKey="Riqueza Real" stroke={cViolet} strokeWidth={3} dot={compareData.length <= 24 ? { fill: cViolet, r: 4 } : false} activeDot={{ r: 5, fill: cViolet }} />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* Tabela de Desvios Acumulados por Sub-Conta */}
        <Card style={{ padding: 26 }}>
          <div className="sec-title" style={{ marginBottom: 16 }}>🔍 Desvio Acumulado Mês a Mês Face ao Plano</div>
          <div style={{ display: "grid", gridTemplateColumns: "120px repeat(5, 1fr)", gap: 16, marginBottom: 10, paddingBottom: 8, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
            {["Período", "S&P 500", "Fundo Maneio", "Meta Carro", "Fundo Casa", "Cashflow Livre"].map(h => (
              <div key={h} style={{ fontSize: 10, color: cSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em" }}>{h}</div>
            ))}
          </div>
          {compareData.map((d, i) => {
            const diffs = [
              d["SP500 Real"] != null ? d["SP500 Real"] - d["SP500 Plano"] : null,
              d["FM Real"] != null ? d["FM Real"] - d["FM Plano"] : null,
              d["Carro Real"] != null ? d["Carro Real"] - d["Carro Plano"] : null,
              d["Casa Real"] != null ? d["Casa Real"] - d["Casa Plano"] : null,
              d["Livre Real"] != null ? d["Livre Real"] - d["Livre Plano"] : null,
            ];
            return (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "120px repeat(5, 1fr)", gap: 16, padding: "10px 0", borderBottom: i === compareData.length - 1 ? "none" : "1px solid rgba(255,255,255,0.04)", alignItems: "center" }}>
                <span className="v-num" style={{ fontSize: 11, color: cText, fontWeight: 800 }}>{d.label}</span>
                {diffs.map((diff, j) => {
                  const color = diff === null ? "rgba(255,255,255,0.15)" : diff > 0 ? THEME.teal : diff < 0 ? THEME.rose : cText;
                  const status = diff === null ? null : diff > 0 ? "on-track" : diff < 0 ? "lagging" : "watch";
                  return (
                    <div key={j} style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <span className="v-num" style={{ fontSize: 13, fontWeight: 800, color }}>
                        {diff !== null ? `${diff >= 0 ? "+" : ""}${f3(diff)}` : "—"}
                      </span>
                      {status && (
                        <span style={{ fontSize: 10, fontWeight: 800, color: STATUS_COLOR[status] }}>
                          {STATUS_LABEL[status]}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </Card>

        {/* Heatmap + Métricas de Ritmo e Rigor do Plano */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 18 }}>
          {fmProjectedRunway && (
            <Card style={{ padding: 22 }}>
              <div className="sec-title" style={{ marginBottom: 4, fontSize: 11 }}>🏁 Ritmo Real para Fechar o FM</div>
              <div style={{ fontSize: 10, color: cSub, marginBottom: 12 }}>Ao teu ritmo real de poupança</div>
              {fmProjectedRunway.alreadyReached ? (
                <div className="v-num" style={{ fontSize: 18, fontWeight: 900, color: THEME.teal }}>✓ Meta atingida</div>
              ) : fmProjectedRunway.stalled ? (
                <div className="v-num" style={{ fontSize: 15, fontWeight: 900, color: THEME.rose }}>Aportes estagnados</div>
              ) : (
                <>
                  <div className="v-num" style={{ fontSize: 20, fontWeight: 900, color: cCyan }}>~{fmProjectedRunway.monthsToTarget} meses</div>
                  <div style={{ fontSize: 10, color: cSub, marginTop: 4 }}>Média real: <span className="money-blur">{ff(fmProjectedRunway.avgMonthlyGrowth)}</span>/mês</div>
                </>
              )}
            </Card>
          )}

          {planAccuracy && (
            <Card style={{ padding: 22 }}>
              <div className="sec-title" style={{ marginBottom: 4, fontSize: 11 }}>🎯 Taxa de Rigor face ao Plano</div>
              <div style={{ fontSize: 10, color: cSub, marginBottom: 10 }}>Meses com ≥ 95% do previsto</div>
              <div className="v-num" style={{ fontSize: 22, fontWeight: 900, color: planAccuracy.overallAccuracy >= 0.6 ? THEME.teal : THEME.amber, marginBottom: 8 }}>
                {(planAccuracy.overallAccuracy * 100).toFixed(0)}%
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                {planAccuracy.rows.map((r, i) => (
                  <div key={i} title={`${r.within5} de ${r.total} meses cumpriram ≥ 95% do valor previsto`} style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
                    <span style={{ color: cSub }}>{r.l}</span>
                    <span className="tabular-nums" style={{ color: cText, fontWeight: 700 }}>{r.within5}/{r.total}m</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {cashflowVolatility && (
            <Card style={{ padding: 22 }}>
              <div className="sec-title" style={{ marginBottom: 4, fontSize: 11 }}>📉 Previsibilidade Mensal</div>
              <div style={{ fontSize: 10, color: cSub, marginBottom: 10 }}>Estabilidade do saldo livre</div>
              <div className="v-num" style={{ fontSize: 20, fontWeight: 900, color: cashflowVolatility.grade === "stable" ? THEME.teal : THEME.amber }}>
                {cashflowVolatility.grade === "stable" ? "Estável" : cashflowVolatility.grade === "moderate" ? "Moderada" : "Volátil"}
              </div>
              <div style={{ fontSize: 10, color: cSub, marginTop: 4 }}>
                Desvio: <span className="money-blur">{ff(cashflowVolatility.stdDev)}</span> · Média: <span className="money-blur">{ff(cashflowVolatility.avg)}</span>
              </div>
            </Card>
          )}
        </div>

        {categoryHeatmap && categoryHeatmap.months.length > 0 && (
          <Card style={{ padding: 26, overflowX: "auto" }}>
            <div className="sec-title" style={{ marginBottom: 6 }}>🔥 Heatmap de Cumprimento por Categoria × Mês</div>
            <div style={{ fontSize: 11, color: cSub, marginBottom: 16 }}>Verde = acumulado igual ou acima do planeado · Rosa = abaixo do planeado</div>
            <div style={{ display: "grid", gridTemplateColumns: `120px repeat(${categoryHeatmap.months.length}, 70px)`, gap: 4 }}>
              <div />
              {categoryHeatmap.months.map((mo, i) => (
                <div key={i} style={{ fontSize: 10, color: cSub, textAlign: "center", fontWeight: 700, textTransform: "uppercase" }}>{mo.label.split(" ")[0]}</div>
              ))}
              {categoryHeatmap.rows.map((row, ri) => (
                <Fragment key={ri}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: cText, display: "flex", alignItems: "center" }}>{row.l}</div>
                  {row.cells.map((cell, ci) => {
                    const pct = cell.pct;
                    const color = pct == null ? "rgba(255,255,255,0.03)" : pct >= 0 ? `rgba(0,245,212,${Math.min(Math.abs(pct) * 3, 0.5) + 0.1})` : `rgba(244,63,94,${Math.min(Math.abs(pct) * 3, 0.5) + 0.1})`;
                    const textColor = pct == null ? cSub : pct >= 0 ? THEME.teal : THEME.rose;
                    return (
                      <div key={ci} style={{ background: color, borderRadius: 6, height: 30, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, color: textColor }}>
                        {pct != null ? `${pct >= 0 ? "+" : ""}${(pct * 100).toFixed(0)}%` : "—"}
                      </div>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </Card>
        )}
      </>
    )}
  </div>
  );
}
