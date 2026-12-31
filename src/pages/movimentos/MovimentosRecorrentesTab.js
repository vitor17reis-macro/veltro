import React from "react";
import DarkDropdown from "../../components/DarkDropdown";
import { Card, Badge } from "../../components/ui";
import { ff2 as ff, fData } from "../../engine";

function MovimentosRecorrentesTab({
  T,
  activeYm,
  dbState,
  catMap,
  calendarDays,
  recurringDetected,
  ruleKeyword,
  setRuleKeyword,
  ruleCategoryId,
  setRuleCategoryId,
  setPendingDelete,
  loadCashboard,
  showToast,
}) {
  return (
        <div className="bento-grid">
          {/* Sazonalidade Anual de Despesas & Buffer de Liquidez */}
          <Card style={{ gridColumn: "span 12", padding: T.sp(24), overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan }}>
                  📅 Sazonalidade & Planeamento Anual de Cash-Flow
                </div>
                <div style={{ fontSize: 11, color: T.textSub }}>
                  Média mensal por ano histórico para prever meses de pico (IUC, IMI, Seguros, Férias) e proteger os aportes.
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {(() => {
                  const expTxs = (dbState.transactions || []).filter(t => t.type === "expense");
                  const mesesUnicos = Math.max(1, new Set(expTxs.map(t => (t.date || "").slice(0, 7)).filter(Boolean)).size);
                  const mediaGlobal = expTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0) / mesesUnicos;
                  return <Badge color={T.amber} filled>Média: {ff(mediaGlobal)}/mês</Badge>;
                })()}
                <Badge color={T.cyan} filled>Média Anual</Badge>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 6 }}>
              {["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"].map((mNome, idx) => {
                const mesStr = String(idx + 1).padStart(2, "0");
                const txsMes = (dbState.transactions || []).filter(t => t.type === "expense" && (t.date || "").slice(5, 7) === mesStr);
                const anosDistintos = Math.max(1, new Set(txsMes.map(t => (t.date || "").slice(0, 4)).filter(Boolean)).size);
                const totalGasto = txsMes.reduce((s, t) => s + (Number(t.amount) || 0), 0);
                const mediaGasto = totalGasto / anosDistintos;
                const isPico = mediaGasto > 800;
                return (
                  <div key={mNome} style={{ background: T.bgInput, border: `1px solid ${isPico ? T.amber : T.border}`, borderRadius: 10, padding: "8px 4px", textAlign: "center", minWidth: 0 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: isPico ? T.amber : T.textSub, textTransform: "uppercase" }}>{mNome}</div>
                    <div className="v-num money-blur" style={{ fontSize: 11, fontWeight: 800, color: mediaGasto > 0 ? T.text : T.textMuted, margin: "6px 0 2px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {mediaGasto > 0 ? ff(mediaGasto) : "—"}
                    </div>
                    <div style={{ fontSize: 10, color: isPico ? T.amber : T.textMuted }}>
                      {isPico ? "⚠️ Pico" : `${txsMes.length} mov.`}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Subscrições & Despesas Recorrentes Detetadas */}
          <Card style={{ gridColumn: "span 6", padding: T.sp(24) }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.amber }}>
                  Despesas Recorrentes & Subscrições ({recurringDetected.length})
                </div>
                <div style={{ fontSize: 11, color: T.textSub }}>
                  Total anual estimado: <strong className="money-blur" style={{ color: T.text }}>{ff(recurringDetected.reduce((s, r) => s + r.annualEst, 0))}/ano</strong>
                </div>
              </div>
            </div>
            <div style={{ maxHeight: 340, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
              {recurringDetected.map(r => (
                <div key={r.key} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{r.desc}</div>
                    <div style={{ fontSize: 10, color: T.textSub }}>{r.catName} · {r.count} ocorrências · últ: {fData(r.lastDate)}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="money-blur v-num" style={{ fontSize: 14, fontWeight: 800, color: T.rose }}>{ff(r.avgAmount)}/mês</div>
                    <div className="money-blur" style={{ fontSize: 10, color: T.textMuted }}>≈ {ff(r.annualEst)}/ano</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Calendário Mensal + Regras de Automação */}
          <Card style={{ gridColumn: "span 6", padding: T.sp(24), display: "flex", flexDirection: "column", gap: 18 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan, marginBottom: 10 }}>
                Calendário de Fluxos ({activeYm})
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
                {calendarDays.map(d => (
                  <div
                    key={d.day}
                    style={{
                      background: d.count > 0 ? T.bgInput : "transparent",
                      border: `1px solid ${d.exp > 0 ? T.rose + "50" : d.inc > 0 ? T.green + "50" : T.border}`,
                      borderRadius: 8, padding: "6px 6px", minHeight: 46,
                    }}
                  >
                    <div style={{ fontSize: 10, fontWeight: 700, color: T.textSub }}>{d.day}</div>
                    {d.inc > 0 && <div className="money-blur" style={{ fontSize: 10, color: T.green, fontWeight: 700 }}>+{d.inc.toFixed(2)}€</div>}
                    {d.exp > 0 && <div className="money-blur" style={{ fontSize: 10, color: T.rose, fontWeight: 700 }}>-{d.exp.toFixed(2)}€</div>}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: T.violet, marginBottom: 8 }}>
                ⚡ Regras de Auto-Categorização ({dbState.rules?.length || 0})
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, marginBottom: 10 }}>
                <input type="text" placeholder="Se descrição contém (ex: Continente)" value={ruleKeyword} onChange={e => setRuleKeyword(e.target.value)} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 10px", color: T.text, fontSize: 11 }} />
                <DarkDropdown
                  value={ruleCategoryId}
                  onChange={val => setRuleCategoryId(val)}
                  T={T}
                  style={{ width: "100%" }}
                  buttonStyle={{ background: T.bgInput, padding: "8px 10px", fontSize: 11 }}
                  options={[
                    { value: "", label: "Atribuir categoria..." },
                    ...(dbState.categories || []).map(c => ({ value: c.id, label: `${c.name} (${c.type})` })),
                  ]}
                />
                <button
                  onClick={async () => {
                    if (!ruleKeyword || !ruleCategoryId) return;
                    const res = await window.electronAPI?.cashboardSaveRule({ name: `Auto: ${ruleKeyword}`, keyword: ruleKeyword, categoryId: ruleCategoryId });
                    if (!res?.ok) {
                      showToast("Erro ao criar regra: " + (res?.error || "sem resposta"), "danger");
                      return;
                    }
                    setRuleKeyword("");
                    showToast("✓ Regra criada", "success");
                    loadCashboard();
                  }}
                  style={{ padding: "8px 14px", borderRadius: 8, background: T.violet, color: T.isDark ? T.text : T.bgCard, fontWeight: 800, fontSize: 11, border: "none", cursor: "pointer" }}
                >
                  + Regra
                </button>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(dbState.rules || []).map(r => (
                  <div key={r.id} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "4px 10px", fontSize: 11, display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ color: T.text }}>"{r.condition_value}" → <strong>{catMap.get(r.action_value)?.name || "Categoria"}</strong></span>
                    <button
                      type="button"
                      title="Apagar regra"
                      aria-label={`Apagar regra ${r.condition_value}`}
                      onClick={() => setPendingDelete({
                        title: "Apagar regra de auto-categorização",
                        message: `Tens a certeza de que queres apagar a regra "${r.condition_value}"?`,
                        confirmLabel: "Apagar regra",
                        onConfirm: async () => {
                          const res = await window.electronAPI?.cashboardDeleteRule(r.id);
                          if (res?.ok === false) {
                            showToast("Erro ao apagar regra: " + (res?.error || ""), "danger");
                            return;
                          }
                          showToast("✓ Regra apagada", "info");
                          loadCashboard();
                        },
                      })}
                      style={{ background: "transparent", border: "none", color: T.rose, cursor: "pointer" }}
                    >✕</button>
                  </div>
                ))}
              </div>
            </div>
          </Card>

        </div>
  );
}

export default React.memo(MovimentosRecorrentesTab);
