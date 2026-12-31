import React from "react";
import { withAlpha } from "../../theme";
import { ff } from "../../engine";
import { Badge } from "../../components/ui";
import { BenchmarkChart, PLDistribution, RiskPanel, EfficientFrontierChart } from "../PortfolioCharts";
import { CoreSatellite, FIREContributionTable } from "../PortfolioPaineis";

export default function PortfolioEstrategiaTab({
  T,
  cardSurfaceStyle,
  formatEur,
  storeV2,
  portfolioHealth,
  bandRebalance,
  editingStrategy,
  setEditingStrategy,
  strategyDraft,
  setStrategyDraft,
  handleSaveStrategy,
  aporteSmart,
  setAporteSmart,
  showQuantAdvanced,
  setShowQuantAdvanced,
  portfolio_historico,
  portfolio_posicoes,
  posicoes,
  totais,
  sp_ret,
  plan,
}) {
  return (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* NÍVEL 1: Diagnóstico Estrutural + Bandas de Rebalanceamento & Smart Aporte */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 16 }}>
            {/* Card 1A: Raio-X & Saúde Estrutural */}
            <div style={{ ...cardSurfaceStyle, padding: "22px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.cyan }}>
                    Raio-X &amp; Saúde Estrutural
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginTop: 4 }}>
                    Qualidade e Concentração da Carteira
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="v-num font-syne" style={{ fontSize: 28, fontWeight: 800, color: portfolioHealth.score >= 75 ? T.green : portfolioHealth.score >= 50 ? T.amber : T.rose }}>
                    {portfolioHealth.score}<span style={{ fontSize: 12, color: T.textMuted }}>/100</span>
                  </div>
                  <Badge color={portfolioHealth.score >= 75 ? T.green : portfolioHealth.score >= 50 ? T.amber : T.rose} filled>
                    {portfolioHealth.grade}
                  </Badge>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
                {[
                  { label: "Diversif. (1/HHI)", value: `${Number(portfolioHealth.effectivePositions || 0).toFixed(1)} ativos` },
                  { label: "Top-1 Ativo", value: `${Number(portfolioHealth.maxWeightPct || 0).toFixed(1)}%` },
                  { label: "Exposição USD", value: `${Number(portfolioHealth.usdExposurePct || 0).toFixed(1)}%` },
                ].map((m, i) => (
                  <div key={i} style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textMuted }}>{m.label}</div>
                    <div className="v-num" style={{ fontSize: 14, fontWeight: 800, color: T.text, marginTop: 4 }}>{m.value}</div>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(!portfolioHealth.actions || portfolioHealth.actions.length === 0) ? (
                  <div style={{ fontSize: 12, color: T.green, background: `${withAlpha(T.green, 7)}`, border: `1px solid ${withAlpha(T.green, 19)}`, borderRadius: 10, padding: "10px 14px" }}>
                    ✓ Sem alertas estruturais críticos — concentração, câmbio e drift sob controlo.
                  </div>
                ) : (
                  portfolioHealth.actions.map((act, idx) => (
                    <div key={idx} style={{ background: `${withAlpha(T.amber, 6)}`, border: `1px solid ${withAlpha(T.amber, 21)}`, borderRadius: 10, padding: "10px 14px", fontSize: 11, color: T.textSub, lineHeight: 1.45 }}>
                      • {act}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Card 1B: Bandas de Rebalanceamento & Smart Aporte sem IRS */}
            <div style={{ ...cardSurfaceStyle, padding: "22px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.purple }}>
                    Rebalanceamento por Bandas (±{storeV2.strategy.bandaToleranciaPct}%)
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginTop: 4 }}>
                    Smart Aporte sem Vender (Zero IRS)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!editingStrategy) {
                      setStrategyDraft(JSON.parse(JSON.stringify(storeV2.strategy)));
                      setEditingStrategy(true);
                    } else {
                      setEditingStrategy(false);
                    }
                  }}
                  style={{
                    padding: "6px 12px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
                    background: editingStrategy ? `${withAlpha(T.rose, 9)}` : T.bgElevated, color: editingStrategy ? T.rose : T.text,
                    border: `1px solid ${editingStrategy ? T.rose : T.border}`, borderRadius: 8, cursor: "pointer",
                  }}
                >
                  {editingStrategy ? "Cancelar" : "⚙ Configurar Bandas"}
                </button>
              </div>

              {editingStrategy && strategyDraft ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12, background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 12, padding: 14 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Banda ± (%)</label>
                      <input
                        type="number" min="1" max="25"
                        value={strategyDraft.bandaToleranciaPct}
                        onChange={e => setStrategyDraft(d => ({ ...d, bandaToleranciaPct: Number(e.target.value) || 5 }))}
                        style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Cap Ativo (%)</label>
                      <input
                        type="number" min="5" max="100"
                        value={strategyDraft.capAtivoPct}
                        onChange={e => setStrategyDraft(d => ({ ...d, capAtivoPct: Number(e.target.value) || 25 }))}
                        style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Cap Crypto (%)</label>
                      <input
                        type="number" min="0" max="100"
                        value={strategyDraft.capCryptoPct}
                        onChange={e => setStrategyDraft(d => ({ ...d, capCryptoPct: Number(e.target.value) || 20 }))}
                        style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                      />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8 }}>
                    {Object.entries(strategyDraft.alvosPorClasse || {}).map(([cls, val]) => (
                      <div key={cls}>
                        <label style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: T.textMuted }}>Alvo {cls} (%)</label>
                        <input
                          type="number" min="0" max="100"
                          value={val}
                          onChange={e => setStrategyDraft(d => ({
                            ...d,
                            alvosPorClasse: { ...d.alvosPorClasse, [cls]: Number(e.target.value) || 0 },
                          }))}
                          style={{ width: "100%", marginTop: 4, padding: "7px 10px", fontSize: 12, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 6, boxSizing: "border-box" }}
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveStrategy}
                    style={{
                      padding: "9px 14px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em",
                      background: T.text, color: T.bg, border: "none", borderRadius: 8, cursor: "pointer",
                    }}
                  >
                    Guardar Estratégia
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 11, color: T.textSub }}>Aporte mensal a distribuir (€):</span>
                    <input
                      type="number" min="0" step="50"
                      value={aporteSmart}
                      onChange={e => setAporteSmart(e.target.value)}
                      style={{
                        width: 110, padding: "6px 10px", fontSize: 12, fontWeight: 700,
                        background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8,
                      }}
                    />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {bandRebalance.rows.map(row => {
                      const cor = !row.foraBanda ? T.green : row.estado === "reduzir" ? T.rose : T.amber;
                      const label = !row.foraBanda ? "Na Banda" : row.estado === "reduzir" ? "Acima da Banda" : "Abaixo da Banda";
                      const smartVal = (bandRebalance.aportePlan || []).find(a => a.categoria === row.categoria)?.valor || 0;
                      return (
                        <div key={row.categoria} style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 14px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <span style={{ fontSize: 12, fontWeight: 800, color: T.text }}>{row.categoria}</span>
                              <Badge color={cor}>{label}</Badge>
                            </div>
                            <span className="v-num" style={{ fontSize: 12, color: T.textSub }}>
                              <strong style={{ color: T.text }}>{Number(row.pesoAtual || 0).toFixed(1)}%</strong> / {Number(row.alvoPct || 0).toFixed(1)}%
                              <span style={{ color: cor, marginLeft: 6 }}>({Number(row.desvioPp || 0) >= 0 ? "+" : ""}{Number(row.desvioPp || 0).toFixed(1)}%)</span>
                            </span>
                          </div>
                          {smartVal > 0 && (
                            <div style={{ fontSize: 11, color: T.cyan, marginTop: 6, fontWeight: 700 }}>
                              → Alocar <span className="v-num money-blur">{formatEur(smartVal)}</span> do próximo aporte aqui
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* NÍVEL 2: Core vs Satélite + Stress Test de Choques */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 16 }}>
            <CoreSatellite posicoes={posicoes} />

            <div style={{ ...cardSurfaceStyle, padding: "22px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.rose }}>
                  Stress Test de Cenários Extremos
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: T.text, marginTop: 4 }}>
                  Impacto Estimado na Tua Carteira Atual
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                {[
                  { nome: "Correção Global", desc: "Ações/ETF -20% · Crypto -30%", eq: -0.20, cr: -0.30 },
                  { nome: "Bear Market Severo", desc: "Ações/ETF -40% · Crypto -55%", eq: -0.40, cr: -0.55 },
                  { nome: "Inverno Crypto", desc: "Ações/ETF -5% · Crypto -65%", eq: -0.05, cr: -0.65 },
                  { nome: "Choque Cambial USD", desc: "Ativos USD -15% face ao EUR", usdOnly: -0.15 },
                ].map(sc => {
                  const perda = posicoes.reduce((s, p) => {
                    if (sc.usdOnly) {
                      const isUsd = (p.moeda || "").toUpperCase() === "USD" || p.geografia === "EUA";
                      return s + (isUsd ? p.current * sc.usdOnly : 0);
                    }
                    const isCr = (p.categoria || "").toLowerCase() === "crypto";
                    return s + p.current * (isCr ? sc.cr : sc.eq);
                  }, 0);
                  const posChoque = Math.max(0, totais.current + perda);
                  const pctImpact = totais.current > 0 ? (perda / totais.current) * 100 : 0;
                  return (
                    <div key={sc.nome} style={{ background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px" }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: T.text }}>{sc.nome}</div>
                      <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>{sc.desc}</div>
                      <div className="v-num money-blur" style={{ fontSize: 16, fontWeight: 800, color: T.rose, marginTop: 8 }}>
                        {ff(perda)} <span style={{ fontSize: 11 }}>({pctImpact.toFixed(1)}%)</span>
                      </div>
                      <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>
                        Saldo após choque: <strong className="v-num money-blur" style={{ color: T.text }}>{ff(posChoque)}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* NÍVEL 3: Progressive Disclosure — Análise Quantitativa Avançada */}
          <div style={{ ...cardSurfaceStyle, padding: "16px 22px" }}>
            <button
              type="button"
              onClick={() => setShowQuantAdvanced(v => !v)}
              style={{
                width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center",
                background: "transparent", border: "none", padding: 0, cursor: "pointer",
              }}
            >
              <div style={{ textAlign: "left" }}>
                <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                  Análise Quantitativa Avançada
                </div>
                <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                  Contribuição FIRE, Volatilidade/Sharpe, Fronteira Eficiente, Distribuição P&amp;L e Benchmark S&amp;P 500
                </div>
              </div>
              <Badge color={T.cyan}>{showQuantAdvanced ? "▲ Ocultar" : "▼ Expandir"}</Badge>
            </button>

            {showQuantAdvanced && (
              <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 18, paddingTop: 18, borderTop: `1px solid ${T.border}` }}>
                <FIREContributionTable portfolio_posicoes={posicoes} sp_ret={sp_ret} fire_n1={plan?.fire_n1 || 300000} />
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
                  <RiskPanel portfolio_posicoes={posicoes} portfolio_historico={portfolio_historico} totalCurrent={totais.current} />
                  <PLDistribution portfolio_posicoes={posicoes} />
                </div>
                <EfficientFrontierChart portfolio_posicoes={posicoes} portfolio_historico={portfolio_historico} sp_ret={sp_ret} />
                <BenchmarkChart portfolio_historico={portfolio_historico} />
              </div>
            )}
          </div>
        </div>
  );
}
