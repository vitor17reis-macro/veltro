import React from "react";
import { Badge, TableHeader, TableRow } from "../../components/ui";
import DarkDropdown from "../../components/DarkDropdown";

function PortfolioFiscalidadeTab({
  T,
  cardSurfaceStyle,
  formatEur,
  anoFiscal,
  setAnoFiscal,
  portfolio_posicoes,
  storeV2,
  taxOpps,
  showLegalGuide,
  setShowLegalGuide,
  handleExportTaxCsv,
}) {
        const anos = [...new Set(portfolio_posicoes.flatMap(p => (p.transacoes || []).map(t => Number((t.data || "").slice(0, 4))).filter(Boolean)))].sort((a, b) => b - a);
        if (!anos.includes(new Date().getFullYear())) anos.unshift(new Date().getFullYear());
        const disposalsAno = (storeV2.realizedDisposals || []).filter(d => d.anoFiscal === anoFiscal && !d.deferred);
        const linhasAnexoG = disposalsAno.filter(d => d.anexo === "G");
        const linhasAnexoG1 = disposalsAno.filter(d => d.anexo === "G1");
        const saldoRealizadoG = linhasAnexoG.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizadoG1 = linhasAnexoG1.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizado = saldoRealizadoG;
        const impostoLatenteTotal = storeV2.taxLots.reduce((s, l) => s + (l.impostoEstimado || 0), 0);
        const lotesIsentosCrypto = storeV2.taxLots.filter(l => l.isento365d);
        const ganhoIsentoCrypto = lotesIsentosCrypto.reduce((s, l) => s + Math.max(0, l.maisValiaLatente), 0);

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Barra Superior Fiscal */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div style={{ fontSize: 12, color: T.textSub, maxWidth: 640, lineHeight: 1.5 }}>
                Motor fiscal português baseado em <strong style={{ color: T.text }}>lotes FIFO (Art. 43.º CIRS)</strong>, isenção de criptoativos ≥ 365 dias (Art. 10.º n.º 22) e reduções de longo prazo da <strong style={{ color: T.text }}>Lei n.º 31/2024</strong>.
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <DarkDropdown
                  value={anoFiscal}
                  onChange={v => setAnoFiscal(Number(v))}
                  options={anos.map(a => ({ value: a, label: `Ano fiscal ${a}` }))}
                  buttonStyle={{ padding: "8px 12px", fontSize: 12, minWidth: 145 }}
                />
                <button
                  type="button"
                  onClick={handleExportTaxCsv}
                  style={{
                    padding: "8px 14px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em",
                    background: T.bgCard, color: T.cyan, border: `1px solid ${T.cyan}45`, borderRadius: 8, cursor: "pointer",
                  }}
                >
                  ⬇ Exportar Dossier FIFO (CSV)
                </button>
              </div>
            </div>

            {/* Executive 4-KPI Tax Strip */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
              {[
                { label: `Saldo Tributável Anexo G (${anoFiscal})`, value: `${saldoRealizado >= 0 ? "+" : ""}${formatEur(saldoRealizado)}`, color: saldoRealizado >= 0 ? T.green : T.rose, sub: `${linhasAnexoG.length} Anexo G · ${linhasAnexoG1.length} Anexo G1 (isento)` },
                { label: "Imposto Latente (FIFO)", value: formatEur(impostoLatenteTotal), color: T.amber, sub: `${storeV2.taxLots.length} lotes abertos avaliados` },
                { label: "Crypto Isento (0% ≥365d)", value: formatEur(ganhoIsentoCrypto), color: T.green, sub: `${lotesIsentosCrypto.length} lotes elegíveis` },
                { label: "Poupança Tax-Loss Harvesting", value: formatEur(taxOpps.totalPotentialTaxOffset || 0), color: T.cyan, sub: `${taxOpps.harvesting.length} posições em menos-valia` },
              ].map((k, idx) => (
                <div key={idx} style={{ ...cardSurfaceStyle, padding: "16px 20px" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textMuted, marginBottom: 6 }}>{k.label}</div>
                  <div className="v-num font-syne money-blur" style={{ fontSize: 22, fontWeight: 800, color: k.color }}>{k.value}</div>
                  <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>{k.sub}</div>
                </div>
              ))}
            </div>

            {/* 2-Column Actionable Tax Opportunities */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
              <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.cyan, marginBottom: 10 }}>
                  Tax-Loss Harvesting (Compensação IRS)
                </div>
                {taxOpps.harvesting.length === 0 ? (
                  <div style={{ fontSize: 12, color: T.textSub }}>Sem posições em menos-valia elegíveis para compensação fiscal neste momento.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {taxOpps.harvesting.map(h => (
                      <div key={h.ticker} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10 }}>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{h.nome} <span style={{ color: T.textMuted }}>({h.ticker})</span></div>
                          <div style={{ fontSize: 10, color: T.textSub }}>Menos-valia: <span className="v-num money-blur" style={{ color: T.rose }}>{formatEur(h.perdaLatente)}</span></div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 800, color: T.green }}>+{formatEur((h.poupancaIrs28 || 0))}</div>
                          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>
                            {h.bolsaFiscal} · {h.poupancaIrs28 > 0 ? "Abate imediato" : "Reporte 5a (englob.)"}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {taxOpps.avisoEnglobamento && (
                  <div style={{ fontSize: 10, color: T.textMuted, marginTop: 10, lineHeight: 1.45 }}>
                    {taxOpps.avisoEnglobamento}
                  </div>
                )}
              </div>

              <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: T.green, marginBottom: 10 }}>
                  Próximas Janelas Fiscais (≤ 180 dias)
                </div>
                {(taxOpps.upcomingWindows || []).length === 0 ? (
                  <div style={{ fontSize: 12, color: T.textSub }}>Nenhum lote entra numa nova faixa de redução fiscal nos próximos 180 dias.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {(taxOpps.upcomingWindows || []).map((j, idx) => (
                      <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10 }}>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{j.nome}</div>
                          <div style={{ fontSize: 10, color: T.textSub }}>{j.categoria} → <strong style={{ color: T.green }}>{j.marco}</strong></div>
                        </div>
                        <Badge color={T.cyan} filled>em {j.diasRestantes}d</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Tabela de Lotes Fiscais FIFO */}
            <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                    Lotes Fiscais Abertos (FIFO · Art. 43.º CIRS)
                  </div>
                  <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                    Cada compra gera um lote independente abatido por ordem cronológica nas vendas.
                  </div>
                </div>
                <Badge color={T.purple}>{storeV2.taxLots.length} lotes</Badge>
              </div>
              {storeV2.taxLots.length === 0 ? (
                <div style={{ padding: "24px 12px", textAlign: "center", fontSize: 12, color: T.textSub }}>
                  Sem lotes abertos. Adiciona uma posição ou regista transações de compra.
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <TableHeader
                    gridTemplateColumns="minmax(140px, 1.5fr) 92px 80px 92px 96px 104px minmax(135px, 1.4fr) 92px"
                    columns={["Ativo", "Aquisição", "Qtd", "Custo Unit.", "Valor Atual", "P&L Latente", "Regime PT", "IRS Est."]}
                  />
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                    {storeV2.taxLots.map(lot => (
                      <TableRow
                        key={lot.lotId}
                        gridTemplateColumns="minmax(140px, 1.5fr) 92px 80px 92px 96px 104px minmax(135px, 1.4fr) 92px"
                      >
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{lot.nome}</div>
                          <div style={{ fontSize: 10, color: T.textMuted }}>{lot.ticker} · {lot.diasDetencao}d</div>
                        </div>
                        <div className="v-num" style={{ fontSize: 11, color: T.textSub }}>{lot.dataCompra}</div>
                        <div className="v-num" style={{ fontSize: 11, color: T.text }}>{Number(lot.quantidadeRemanescente).toLocaleString("pt-PT", { maximumFractionDigits: 4 })}</div>
                        <div className="v-num money-blur" style={{ fontSize: 11, color: T.textSub }}>{formatEur(lot.precoUnitario)}</div>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{formatEur(lot.valorAtual)}</div>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: lot.maisValiaLatente >= 0 ? T.green : T.rose }}>
                          {lot.maisValiaLatente >= 0 ? "+" : ""}{formatEur(lot.maisValiaLatente)}
                        </div>
                        <div>
                          <Badge color={lot.taxaIrsAplicavel === 0 ? T.green : lot.taxaIrsAplicavel < 0.28 ? T.cyan : T.amber}>
                            {lot.regimeLabel}
                          </Badge>
                        </div>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 700, color: lot.impostoEstimado > 0 ? T.amber : T.green }}>
                          {formatEur(lot.impostoEstimado)}
                        </div>
                      </TableRow>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Vendas Realizadas no Ano — Anexo G (Tributável FIFO) */}
            <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text, marginBottom: 12 }}>
                Alienações Tributáveis em {anoFiscal} — Anexo G (FIFO · Art. 43.º CIRS)
              </div>
              {linhasAnexoG.length === 0 ? (
                <div style={{ fontSize: 12, color: T.textSub }}>Sem alienações tributáveis (Anexo G) no ano fiscal {anoFiscal}.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {linhasAnexoG.map((l) => (
                    <div key={l.disposalId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{l.nome}</span>
                        <span style={{ fontSize: 11, color: T.textMuted, marginLeft: 8 }}>
                          Compra {l.dataCompra} → Venda {l.dataVenda} · Qtd {Number(l.quantidade).toLocaleString("pt-PT", { maximumFractionDigits: 6 })} · {l.regimeLabel}
                        </span>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 800, color: l.ganho >= 0 ? T.green : T.rose }}>
                          {l.ganho >= 0 ? "+" : ""}{formatEur(l.ganho)}
                        </div>
                        {l.impostoEstimado > 0 && (
                          <div className="v-num money-blur" style={{ fontSize: 10, color: T.amber }}>
                            IRS est.: {formatEur(l.impostoEstimado)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Vendas Realizadas no Ano — Anexo G1 (Cripto ≥ 365d Isento) */}
            {linhasAnexoG1.length > 0 && (
              <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green }}>
                    Alienações Isentas em {anoFiscal} — Anexo G1 (Cripto ≥ 365d · Art. 10.º n.º 22 CIRS)
                  </div>
                  <Badge color={T.green} filled>Total: {saldoRealizadoG1 >= 0 ? "+" : ""}{formatEur(saldoRealizadoG1)}</Badge>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {linhasAnexoG1.map((l) => (
                    <div key={l.disposalId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{l.nome}</span>
                        <span style={{ fontSize: 11, color: T.textMuted, marginLeft: 8 }}>
                          Compra {l.dataCompra} → Venda {l.dataVenda} ({l.diasDetencao}d) · Qtd {Number(l.quantidade).toLocaleString("pt-PT", { maximumFractionDigits: 6 })}
                        </span>
                      </div>
                      <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 800, color: T.green }}>
                        {l.ganho >= 0 ? "+" : ""}{formatEur(l.ganho)} · 0% IRS
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guia Legal Colapsável */}
            <div style={{ ...cardSurfaceStyle, padding: "14px 20px" }}>
              <button
                type="button"
                onClick={() => setShowLegalGuide(v => !v)}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "transparent", border: "none", padding: 0, cursor: "pointer" }}
              >
                <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                  ⚖️ Guia Legal de Critérios IRS Categoria G (Portugal)
                </span>
                <Badge color={T.textSub}>{showLegalGuide ? "▲ Ocultar" : "▼ Consultar"}</Badge>
              </button>
              {showLegalGuide && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16, fontSize: 11, color: T.textSub, lineHeight: 1.6, marginTop: 14, paddingTop: 14, borderTop: `1px solid ${T.border}` }}>
                  <div>
                    <strong style={{ color: T.text }}>1. Criptoativos (Art. 10.º n.º 22 CIRS)</strong>
                    <ul style={{ paddingLeft: 16, margin: "6px 0 0" }}>
                      <li><strong style={{ color: T.green }}>Isenção ≥ 365 dias</strong>: Mais-valias de cripto detido há 1 ano ou mais pagam 0% de IRS.</li>
                      <li><strong style={{ color: T.cyan }}>Permutas Crypto-to-Crypto</strong>: Não tributam imediatamente; transportam o custo e a antiguidade.</li>
                      <li><strong>Menos de 365 dias</strong>: Taxa autónoma de 28% na alienação para fiat.</li>
                    </ul>
                  </div>
                  <div>
                    <strong style={{ color: T.text }}>2. Ações &amp; ETFs (Lei n.º 31/2024 · Art. 43.º n.º 5 CIRS)</strong>
                    <ul style={{ paddingLeft: 16, margin: "6px 0 0" }}>
                      <li><strong>&lt; 2 anos</strong>: 28,0% · <strong>2–5 anos</strong>: 25,2% (10% isento) · <strong>5–8 anos</strong>: 22,4% (20% isento) · <strong style={{ color: T.green }}>≥ 8 anos</strong>: 19,6% (30% isento).</li>
                      <li><em>FIFO obrigatório</em> por intermediário financeiro (Art. 43.º, n.º 8, al. d) CIRS).</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
}

export default React.memo(PortfolioFiscalidadeTab);
