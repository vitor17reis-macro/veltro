import React, { useMemo, useRef, useState } from "react";
import { withAlpha } from "../../theme";
import { Badge, TableHeader, TableRow } from "../../components/ui";
import DarkDropdown from "../../components/DarkDropdown";
import { calcAnexoJResumo } from "../../engine/marketAnalytics";
import { parseBrokerStatement } from "../../utils/brokerStatementParser";
import { buildAnexoJCsv, buildMaisValiasCsv, mergeBrokerTransactionsIntoPositions } from "../../utils/irsExportUtils";
import ConfirmModal from "../../components/ConfirmModal";
import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";

const BROKER_LABELS = {
  degiro: "DEGIRO",
  trading212: "Trading 212",
  ibkr: "Interactive Brokers",
  unknown: "Desconhecida",
};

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
        const csvInputRef = useRef(null);
        const [csvPreview, setCsvPreview] = useState(null);
        const [csvError, setCsvError] = useState("");
        const [confirmImportOpen, setConfirmImportOpen] = useState(false);
        const [importingBroker, setImportingBroker] = useState(false);
        const { onPortfolioUpdate } = useApp();
        const { showToast } = useToast();

        const triggerLocalCsvDownload = (csvContent, filename) => {
          const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        };

        const anos = [...new Set(portfolio_posicoes.flatMap(p => (p.transacoes || []).map(t => Number((t.data || "").slice(0, 4))).filter(Boolean)))].sort((a, b) => b - a);
        if (!anos.includes(new Date().getFullYear())) anos.unshift(new Date().getFullYear());
        const disposalsAno = (storeV2.realizedDisposals || []).filter(d => d.anoFiscal === anoFiscal && !d.deferred);
        const linhasAnexoG = disposalsAno.filter(d => d.anexo === "G");
        const linhasAnexoG1 = disposalsAno.filter(d => d.anexo === "G1");
        const linhasAnexoGCrypto = linhasAnexoG.filter(d => d.classe === "Crypto");
        const linhasAnexoGMob = linhasAnexoG.filter(d => d.classe !== "Crypto");
        const saldoRealizadoGCrypto = linhasAnexoGCrypto.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizadoGMob = linhasAnexoGMob.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizadoG = linhasAnexoG.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizadoG1 = linhasAnexoG1.reduce((s, l) => s + l.ganho, 0);
        const saldoRealizado = saldoRealizadoG;
        const impostoLatenteTotal = storeV2.taxLots.reduce((s, l) => s + (l.impostoEstimado || 0), 0);
        const lotesIsentosCrypto = storeV2.taxLots.filter(l => l.isento365d);
        const ganhoIsentoCrypto = lotesIsentosCrypto.reduce((s, l) => s + Math.max(0, l.maisValiaLatente), 0);

        const anexoJResumo = useMemo(() => {
          const dividendInputs = (portfolio_posicoes || []).flatMap(p =>
            (p.transacoes || []).map(tx => ({
              ...tx,
              ticker: tx.ticker || p.ticker,
              isin: tx.isin || p.isin,
              nome: tx.nome || p.nome,
            }))
          );
          return calcAnexoJResumo(dividendInputs, anoFiscal);
        }, [portfolio_posicoes, anoFiscal]);

        const csvAnexoJResumo = useMemo(() => {
          if (!csvPreview || !csvPreview.result?.transacoes?.length) return null;
          return calcAnexoJResumo(csvPreview.result.transacoes, anoFiscal);
        }, [csvPreview, anoFiscal]);

        const handleBrokerCsvChange = async (e) => {
          const file = e.target.files && e.target.files[0];
          e.target.value = "";
          if (!file) return;
          setCsvError("");
          try {
            const text = await file.text();
            const result = parseBrokerStatement(text);
            const compras = result.transacoes.filter(t => t.tipo === "compra").length;
            const vendas = result.transacoes.filter(t => t.tipo === "venda").length;
            const dividendos = result.transacoes.filter(t => t.tipo === "dividendo");
            const totalDivBrutoEur = dividendos.reduce((s, t) => s + (Number(t.valorBrutoEur) || 0), 0);
            const totalRetencaoEur = dividendos.reduce((s, t) => s + (Number(t.retencaoFonteEur) || 0), 0);
            setCsvPreview({
              fileName: file.name,
              result,
              compras,
              vendas,
              numDividendos: dividendos.length,
              totalDivBrutoEur,
              totalRetencaoEur,
            });
          } catch (err) {
            setCsvPreview(null);
            setCsvError(err?.message || "Não foi possível ler o ficheiro CSV selecionado.");
          }
        };

        const importPreviewStats = useMemo(() => {
          if (!csvPreview?.result?.transacoes?.length) return null;
          return mergeBrokerTransactionsIntoPositions(portfolio_posicoes || [], csvPreview.result.transacoes);
        }, [csvPreview, portfolio_posicoes]);

        const handleConfirmBrokerImport = async () => {
          if (!importPreviewStats) return;
          setImportingBroker(true);
          try {
            const { nextPositions, addedCount, skippedDuplicates } = importPreviewStats;
            if (addedCount === 0) {
              setConfirmImportOpen(false);
              showToast(`Nenhum movimento novo (${skippedDuplicates} duplicado(s) já existentes).`, "info");
              return;
            }
            if (window.electronAPI?.loadData && window.electronAPI?.saveData) {
              const current = (await window.electronAPI.loadData()) || {};
              const saveRes = await window.electronAPI.saveData({ ...current, portfolio_posicoes: nextPositions });
              if (saveRes && saveRes.ok === false) {
                throw new Error(saveRes.error || "Não foi possível gravar os movimentos importados.");
              }
            }
            onPortfolioUpdate?.(nextPositions);
            setConfirmImportOpen(false);
            setCsvPreview(null);
            showToast(`✓ ${addedCount} movimento(s) importado(s) (${skippedDuplicates} duplicado(s) ignorados)`, "success");
          } catch (err) {
            showToast(err?.message || "Erro ao importar movimentos da corretora", "error");
          } finally {
            setImportingBroker(false);
          }
        };

        const handleExportAnexoJCsv = () => {
          const csv = buildAnexoJCsv(anexoJResumo);
          triggerLocalCsvDownload(csv, `AnexoJ_E11_${anoFiscal}.csv`);
          showToast(`✓ CSV Anexo J (${anoFiscal}) exportado`, "success");
        };

        const handleExportMaisValiasCsv = () => {
          const csv = buildMaisValiasCsv(disposalsAno, anoFiscal);
          triggerLocalCsvDownload(csv, `MaisValias_G_G1_${anoFiscal}.csv`);
          showToast(`✓ CSV Mais-Valias G/G1 (${anoFiscal}) exportado`, "success");
        };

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
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleBrokerCsvChange}
                  style={{ display: "none" }}
                  aria-label="Selecionar ficheiro CSV de corretora (DEGIRO, Trading 212 ou IBKR)"
                />
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  aria-label="Pré-visualizar CSV de corretora (DEGIRO, Trading 212 ou IBKR)"
                  style={{
                    padding: "8px 14px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em",
                    background: T.bgCard, color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer",
                  }}
                >
                  📄 Pré-visualizar CSV Corretora
                </button>
                <button
                  type="button"
                  onClick={handleExportTaxCsv}
                  style={{
                    padding: "8px 14px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em",
                    background: T.bgCard, color: T.cyan, border: `1px solid ${withAlpha(T.cyan, 27)}`, borderRadius: 8, cursor: "pointer",
                  }}
                >
                  ⬇ Exportar Dossier FIFO (CSV)
                </button>
              </div>
            </div>

            {csvError && (
              <div style={{ ...cardSurfaceStyle, padding: "12px 16px", border: `1px solid ${T.rose}`, color: T.rose, fontSize: 12 }}>
                {csvError}
              </div>
            )}

            {/* Pré-visualização Só-Leitura CSV Corretora (DEGIRO / T212 / IBKR) */}
            {csvPreview && (
              <div style={{ ...cardSurfaceStyle, padding: "18px 22px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan }}>
                      Pré-visualização CSV Corretora (Só Leitura) · {BROKER_LABELS[csvPreview.result.broker] || csvPreview.result.broker}
                    </div>
                    <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                      {csvPreview.fileName} — {csvPreview.result.transacoes.length} movimentos válidos ({csvPreview.compras} compras · {csvPreview.vendas} vendas · {csvPreview.numDividendos} dividendos · {csvPreview.result.duplicadasIgnoradas} duplicados ignorados)
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    {csvPreview.result.transacoes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setConfirmImportOpen(true)}
                        aria-label="Importar movimentos do CSV de corretora para o portfólio"
                        style={{
                          padding: "6px 12px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em",
                          background: T.cyan, color: T.onAccent || T.bg, border: "none", borderRadius: 6, cursor: "pointer",
                        }}
                      >
                        ＋ Importar para o Portfólio ({importPreviewStats?.addedCount ?? 0})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCsvPreview(null)}
                      aria-label="Limpar pré-visualização CSV de corretora"
                      style={{
                        padding: "6px 10px", fontSize: 10, fontWeight: 700, textTransform: "uppercase",
                        background: T.bgElevated, color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 6, cursor: "pointer",
                      }}
                    >
                      ✕ Fechar
                    </button>
                  </div>
                </div>

                {csvPreview.numDividendos > 0 && (
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: T.textSub, marginBottom: 12 }}>
                    <span>Dividendos brutos: <strong className="v-num money-blur" style={{ color: T.green }}>{formatEur(csvPreview.totalDivBrutoEur)}</strong></span>
                    <span>Retenção na fonte: <strong className="v-num money-blur" style={{ color: T.amber }}>{formatEur(csvPreview.totalRetencaoEur)}</strong></span>
                    {csvAnexoJResumo && csvAnexoJResumo.totalPagamentos > 0 && (
                      <span>Anexo J ({anoFiscal}): <strong className="v-num money-blur" style={{ color: T.cyan }}>{csvAnexoJResumo.porPais.length} país(es) · {formatEur(csvAnexoJResumo.totalBrutoEur)}</strong></span>
                    )}
                  </div>
                )}

                {csvPreview.result.transacoes.length === 0 ? (
                  <div style={{ fontSize: 12, color: T.textSub }}>
                    Nenhum movimento reconhecido (formatos suportados: DEGIRO, Trading 212 e Interactive Brokers).
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {csvPreview.result.transacoes.slice(0, 8).map((tx) => (
                      <div key={tx.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 8, flexWrap: "wrap", gap: 8 }}>
                        <div style={{ fontSize: 11, color: T.text }}>
                          <Badge color={tx.tipo === "dividendo" ? T.green : tx.tipo === "venda" ? T.amber : T.cyan}>{tx.tipo.toUpperCase()}</Badge>
                          <strong style={{ marginLeft: 8 }}>{tx.ticker}</strong>
                          <span style={{ color: T.textMuted, marginLeft: 8 }}>{tx.data}{tx.isin ? ` · ${tx.isin}` : ""}{tx.paisOrigem ? ` (${tx.paisOrigem})` : ""}</span>
                        </div>
                        <div className="v-num money-blur" style={{ fontSize: 11, fontWeight: 700, color: T.text }}>
                          {formatEur(tx.valorBrutoEur)}
                          {tx.retencaoFonteEur > 0 && (
                            <span style={{ color: T.amber, marginLeft: 8 }}>ret. {formatEur(tx.retencaoFonteEur)}</span>
                          )}
                        </div>
                      </div>
                    ))}
                    {csvPreview.result.transacoes.length > 8 && (
                      <div style={{ fontSize: 10, color: T.textMuted }}>
                        A mostrar os primeiros 8 de {csvPreview.result.transacoes.length} movimentos (pré-visualização sem alterar o portfólio).
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Executive 4-KPI Tax Strip */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
              {[
                {
                  label: `Saldo Tributável Anexo G (${anoFiscal})`,
                  value: `${saldoRealizado >= 0 ? "+" : ""}${formatEur(saldoRealizado)}`,
                  color: saldoRealizado >= 0 ? T.green : T.rose,
                  sub: `Mobiliário: ${saldoRealizadoGMob >= 0 ? "+" : ""}${formatEur(saldoRealizadoGMob)} · Crypto <365d: ${saldoRealizadoGCrypto >= 0 ? "+" : ""}${formatEur(saldoRealizadoGCrypto)} · ${linhasAnexoG1.length} G1`,
                },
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

            {/* Anexo J — Dividendos Estrangeiros (Quadro 8 · Código E11) */}
            <div style={{ ...cardSurfaceStyle, padding: "20px 24px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                    Anexo J — Dividendos Estrangeiros ({anoFiscal} · Quadro 8 · Código {anexoJResumo.codigoRendimentoAT})
                  </div>
                  <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                    Agregação por país da fonte (código AT) e retenção média na fonte para declaração IRS PT.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {anexoJResumo.totalPagamentos > 0 && (
                    <Badge color={T.cyan} filled>
                      Retenção média: {anexoJResumo.taxaRetencaoMediaPct.toFixed(1)}%
                    </Badge>
                  )}
                  <button
                    type="button"
                    onClick={handleExportAnexoJCsv}
                    disabled={anexoJResumo.totalPagamentos === 0}
                    aria-label="Exportar CSV Anexo J (E11)"
                    style={{
                      padding: "6px 12px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em",
                      background: T.bgElevated, color: anexoJResumo.totalPagamentos > 0 ? T.cyan : T.textMuted,
                      border: `1px solid ${anexoJResumo.totalPagamentos > 0 ? withAlpha(T.cyan, 33) : T.border}`,
                      borderRadius: 8, cursor: anexoJResumo.totalPagamentos > 0 ? "pointer" : "not-allowed",
                      opacity: anexoJResumo.totalPagamentos > 0 ? 1 : 0.6,
                    }}
                  >
                    ⬇ Exportar CSV Anexo J (E11)
                  </button>
                </div>
              </div>

              {anexoJResumo.totalPagamentos === 0 ? (
                <div style={{ fontSize: 12, color: T.textSub }}>
                  Sem dividendos estrangeiros registados em {anoFiscal}. Regista dividendos nas posições ou usa <strong>Pré-visualizar CSV Corretora</strong> (DEGIRO / T212 / IBKR).
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12, color: T.textSub }}>
                    <span>Bruto: <strong className="v-num money-blur" style={{ color: T.green }}>{formatEur(anexoJResumo.totalBrutoEur)}</strong></span>
                    <span>Imposto retido: <strong className="v-num money-blur" style={{ color: T.amber }}>{formatEur(anexoJResumo.totalRetidoEur)}</strong></span>
                    <span>Líquido: <strong className="v-num money-blur" style={{ color: T.text }}>{formatEur(anexoJResumo.totalLiquidoEur)}</strong></span>
                    <span>{anexoJResumo.totalPagamentos} pagamento(s)</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {anexoJResumo.porPais.map((p) => (
                      <div key={p.paisCodigo} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: T.bgElevated, border: `1px solid ${T.border}`, borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                        <div>
                          <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{p.paisNome} ({p.paisCodigo})</span>
                          <span style={{ fontSize: 11, color: T.textMuted, marginLeft: 8 }}>
                            Código AT {p.codigoPaisAT} · {p.codigoRendimentoAT} · {p.numPagamentos} pag. · Ret. {p.taxaRetencaoEfetivaPct.toFixed(1)}%
                          </span>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div className="v-num money-blur" style={{ fontSize: 12, fontWeight: 800, color: T.green }}>
                            {formatEur(p.rendimentoBrutoEur)}
                          </div>
                          {p.impostoRetidoEur > 0 && (
                            <div className="v-num money-blur" style={{ fontSize: 10, color: T.amber }}>
                              Retido: {formatEur(p.impostoRetidoEur)}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.text }}>
                    Alienações Tributáveis em {anoFiscal} — Anexo G (FIFO · Art. 43.º CIRS)
                  </div>
                  {linhasAnexoG.length > 0 && (
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 11, color: T.textSub, marginTop: 4 }}>
                      <span>
                        Mobiliário ({linhasAnexoGMob.length}):{" "}
                        <strong className="v-num money-blur" style={{ color: saldoRealizadoGMob >= 0 ? T.green : T.rose }}>
                          {saldoRealizadoGMob >= 0 ? "+" : ""}{formatEur(saldoRealizadoGMob)}
                        </strong>
                      </span>
                      <span>
                        Crypto &lt;365d ({linhasAnexoGCrypto.length}):{" "}
                        <strong className="v-num money-blur" style={{ color: saldoRealizadoGCrypto >= 0 ? T.green : T.rose }}>
                          {saldoRealizadoGCrypto >= 0 ? "+" : ""}{formatEur(saldoRealizadoGCrypto)}
                        </strong>
                      </span>
                      <span style={{ color: T.textMuted }}>Bolsas separadas (Art. 55.º n.º 1 al. d) CIRS)</span>
                    </div>
                  )}
                </div>
                {disposalsAno.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportMaisValiasCsv}
                    aria-label="Exportar CSV Mais-Valias (G/G1)"
                    style={{
                      padding: "6px 12px", fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em",
                      background: T.bgElevated, color: T.cyan, border: `1px solid ${withAlpha(T.cyan, 33)}`, borderRadius: 8, cursor: "pointer",
                    }}
                  >
                    ⬇ Exportar CSV Mais-Valias (G/G1)
                  </button>
                )}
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
            <ConfirmModal
              open={confirmImportOpen}
              title="Importar Movimentos da Corretora?"
              message={importPreviewStats
                ? `Vais adicionar ${importPreviewStats.addedCount} movimento(s) novo(s) (${importPreviewStats.newPositionsCount} nova(s) posição(ões)) e ignorar ${importPreviewStats.skippedDuplicates} duplicado(s) já existentes no portfólio.`
                : ""}
              confirmLabel={importingBroker ? "A importar..." : "Confirmar Importação"}
              onConfirm={handleConfirmBrokerImport}
              onCancel={() => !importingBroker && setConfirmImportOpen(false)}
            />
          </div>
        );
}

export default React.memo(PortfolioFiscalidadeTab);
