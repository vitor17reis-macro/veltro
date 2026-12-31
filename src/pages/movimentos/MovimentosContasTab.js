import React from "react";
import { withAlpha } from "../../theme";
import DarkDropdown from "../../components/DarkDropdown";
import { Card, ProgressBar } from "../../components/ui";
import { ff2 as ff } from "../../engine";

function MovimentosContasTab({
  T,
  dbState,
  accForm,
  setAccForm,
  goalForm,
  setGoalForm,
  transferFromId,
  setTransferFromId,
  transferToId,
  setTransferToId,
  transferAmount,
  setTransferAmount,
  isSubmittingTransfer,
  setIsSubmittingTransfer,
  setPendingDelete,
  loadCashboard,
  showToast,
  unitsToMonths,
}) {
  return (
        <div className="bento-grid">
          <Card style={{ gridColumn: "span 7", padding: T.sp(24) }}>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan, marginBottom: 16 }}>
              Contas Ativas ({dbState.accounts?.length || 0})
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, marginBottom: 20 }}>
              {(dbState.accounts || []).map(acc => (
                <div
                  key={acc.id}
                  onClick={() => setAccForm({ id: acc.id, name: acc.name, type: acc.type, balance: String(acc.balance), color: acc.color || T.cyan })}
                  style={{
                    background: T.bgInput, border: `1px solid ${accForm.id === acc.id ? T.cyan : T.border}`,
                    borderRadius: 14, padding: "16px 18px", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: T.text }}>{acc.name}</div>
                    <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginTop: 3 }}>{acc.type} · clicar para editar</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div className="money-blur v-num" style={{ fontSize: 18, fontWeight: 800, color: acc.color || T.green }}>
                      {ff(acc.balance || 0)}
                    </div>
                    <button
                      type="button"
                      title="Apagar conta"
                      aria-label={`Apagar conta ${acc.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingDelete({
                          title: "Apagar conta",
                          message: `Tens a certeza de que queres apagar a conta "${acc.name}"?`,
                          detail: "Esta ação é irreversível.",
                          confirmLabel: "Apagar conta",
                          onConfirm: async () => {
                            const res = await window.electronAPI?.cashboardDeleteAccount?.(acc.id);
                            if (!res?.ok) {
                              showToast("Erro ao apagar conta: " + (res?.error || "sem resposta"), "danger");
                              return;
                            }
                            if (accForm.id === acc.id) setAccForm({ id: null, name: "", type: "checking", balance: "", color: T.cyan });
                            showToast("✓ Conta apagada", "info");
                            loadCashboard();
                          },
                        });
                      }}
                      style={{ background: "transparent", border: `1px solid ${withAlpha(T.rose, 25)}`, color: T.rose, borderRadius: 6, width: 24, height: 24, fontSize: 11, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                    >✕</button>
                  </div>
                </div>
              ))}
            </div>

            {/* Form Criar / Editar Conta */}
            <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: T.textSub, textTransform: "uppercase", marginBottom: 10 }}>
                {accForm.id ? `Editar Conta: ${accForm.name}` : "+ Nova Conta"}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) auto", gap: 10 }}>
                <input type="text" placeholder="Nome da conta" value={accForm.name} onChange={e => setAccForm(f => ({ ...f, name: e.target.value }))} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 12px", color: T.text, fontSize: 12 }} />
                <DarkDropdown
                  value={accForm.type}
                  onChange={val => setAccForm(f => ({ ...f, type: val }))}
                  T={T}
                  style={{ width: "100%" }}
                  buttonStyle={{ background: T.bgInput, padding: "9px 10px", fontSize: 12 }}
                  options={[
                    { value: "checking", label: "Conta à Ordem" },
                    { value: "savings", label: "Poupança" },
                    { value: "investment", label: "Investimento" },
                    { value: "cash", label: "Numerário" },
                  ]}
                />
                <input type="number" step="0.01" placeholder="Saldo (€)" value={accForm.balance} onChange={e => setAccForm(f => ({ ...f, balance: e.target.value }))} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 12px", color: T.text, fontSize: 12 }} />
                <button
                  onClick={async () => {
                    if (!accForm.name) return;
                    const res = await window.electronAPI?.cashboardSaveAccount(accForm);
                    if (!res?.ok) {
                      showToast("Erro ao guardar conta: " + (res?.error || "sem resposta"), "danger");
                      return;
                    }
                    setAccForm({ id: null, name: "", type: "checking", balance: "", color: T.cyan });
                    showToast("✓ Conta guardada", "success");
                    loadCashboard();
                  }}
                  style={{ padding: "9px 16px", borderRadius: 8, background: T.cyan, color: T.onAccent || "var(--v-on-accent)", fontWeight: 800, fontSize: 12, border: "none", cursor: "pointer" }}
                >
                  {accForm.id ? "Atualizar" : "Criar"}
                </button>
              </div>
            </div>

            {/* Transferência Entre Contas */}
            {(dbState.accounts || []).length >= 2 && (
              <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 16, marginTop: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.violet, textTransform: "uppercase", marginBottom: 10 }}>
                  ⇄ Transferência Entre Contas
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const formEl = e.currentTarget;
                    const fd = new FormData(formEl);
                    const fromId = String(fd.get("fromId") || "");
                    if (isSubmittingTransfer) return;
                    const toId = String(fd.get("toId") || "");
                    const amt = Number(String(transferAmount || fd.get("amount") || "").trim().replace(",", "."));
                    if (!fromId || !toId || fromId === toId || !(amt > 0)) {
                      showToast("Escolhe contas diferentes e um valor válido", "error");
                      return;
                    }
                    const fromAcc = dbState.accounts.find(a => String(a.id) === fromId);
                    const toAcc = dbState.accounts.find(a => String(a.id) === toId);
                    if (!fromAcc || !toAcc) {
                      showToast("Conta não encontrada", "error");
                      return;
                    }
                    setIsSubmittingTransfer(true);
                    try {
                      const txRes = await window.electronAPI?.cashboardAddTx({
                        type: "transfer",
                        amount: amt,
                        description: `Transferência: ${fromAcc.name} → ${toAcc.name}`,
                        category: "Transfer",
                        account_id: fromAcc.id,
                        to_account_id: toAcc.id,
                        date: new Date().toISOString().slice(0, 10),
                      });
                      if (!txRes?.ok) {
                        showToast("Erro ao transferir entre contas: " + (txRes?.error || ""), "error");
                        return;
                      }
                      setTransferAmount("");
                      showToast(`✓ Transferido ${ff(amt)} de ${fromAcc.name} para ${toAcc.name}`, "success");
                      loadCashboard();
                    } finally {
                      setIsSubmittingTransfer(false);
                    }
                  }}
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                    <div>
                      <input type="hidden" name="fromId" value={transferFromId || dbState.accounts[0]?.id || ""} />
                      <DarkDropdown
                        value={transferFromId || dbState.accounts[0]?.id || ""}
                        onChange={val => setTransferFromId(val)}
                        T={T}
                        style={{ width: "100%", minWidth: 0 }}
                        buttonStyle={{ background: T.bgInput, padding: "9px 10px", fontSize: 12 }}
                        options={dbState.accounts.map(a => ({ value: a.id, label: `De: ${a.name} (${ff(a.balance || 0)})` }))}
                      />
                    </div>
                    <div>
                      <input type="hidden" name="toId" value={transferToId || dbState.accounts[1]?.id || ""} />
                      <DarkDropdown
                        value={transferToId || dbState.accounts[1]?.id || ""}
                        onChange={val => setTransferToId(val)}
                        T={T}
                        style={{ width: "100%", minWidth: 0 }}
                        buttonStyle={{ background: T.bgInput, padding: "9px 10px", fontSize: 12 }}
                        options={dbState.accounts.map(a => ({ value: a.id, label: `Para: ${a.name} (${ff(a.balance || 0)})` }))}
                      />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 10 }}>
                    <input name="amount" type="text" inputMode="decimal" value={transferAmount} onChange={e => setTransferAmount(e.target.value)} placeholder="Valor a transferir (€)" style={{ width: "100%", minWidth: 0, background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 12px", color: T.text, fontSize: 12 }} />
                    <button type="submit" disabled={isSubmittingTransfer} style={{ padding: "9px 20px", borderRadius: 8, background: T.violet, color: T.isDark ? T.text : T.bgCard, fontWeight: 800, fontSize: 12, border: "none", cursor: isSubmittingTransfer ? "wait" : "pointer", opacity: isSubmittingTransfer ? 0.65 : 1, whiteSpace: "nowrap" }}>
                      {isSubmittingTransfer ? "A transferir…" : "⇄ Transferir"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </Card>

          <Card style={{ gridColumn: "span 5", padding: T.sp(24) }}>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.green, marginBottom: 16 }}>
              Metas Financeiras ({dbState.goals?.length || 0})
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
              {(dbState.goals || []).map(g => {
                const cur = Number(g.current_amount) || 0;
                const tar = Number(g.target_amount) || 1;
                const pct = Math.min(1, cur / tar);
                return (
                  <div
                    key={g.id}
                    onClick={() => setGoalForm({ id: g.id, name: g.name, target_amount: String(g.target_amount), current_amount: String(g.current_amount), deadline: g.deadline || "", color: g.color || T.green })}
                    style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 12, padding: 14, cursor: "pointer" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>{g.name}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="money-blur" style={{ fontSize: 12, fontWeight: 800, color: T.green }}>
                          {ff(cur)} / {ff(tar)} ({(pct * 100).toFixed(0)}%)
                        </span>
                        <button
                          type="button"
                          title="Apagar meta"
                          aria-label={`Apagar meta ${g.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDelete({
                              title: "Apagar meta financeira",
                              message: `Tens a certeza de que queres apagar a meta "${g.name}"?`,
                              confirmLabel: "Apagar meta",
                              onConfirm: async () => {
                                const res = await window.electronAPI?.cashboardDeleteGoal?.(g.id);
                                if (!res?.ok) {
                                  showToast("Erro ao apagar meta: " + (res?.error || "sem resposta"), "danger");
                                  return;
                                }
                                if (goalForm.id === g.id) setGoalForm({ id: null, name: "", target_amount: "", current_amount: "", deadline: "", color: T.green });
                                showToast("✓ Meta apagada", "info");
                                loadCashboard();
                              },
                            });
                          }}
                          style={{ background: "transparent", border: `1px solid ${withAlpha(T.rose, 25)}`, color: T.rose, borderRadius: 6, width: 22, height: 22, fontSize: 10, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                        >✕</button>
                      </div>
                    </div>
                    <ProgressBar pct={pct} color={g.color || T.green} height={4} />
                  </div>
                );
              })}
            </div>

            <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: T.textSub, textTransform: "uppercase" }}>
                {goalForm.id ? `Editar Meta: ${goalForm.name}` : "+ Nova Meta"}
              </div>
              <input type="text" placeholder="Nome da Meta" value={goalForm.name} onChange={e => setGoalForm(f => ({ ...f, name: e.target.value }))} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.text, fontSize: 12 }} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                <input type="number" placeholder="Atual (€)" value={goalForm.current_amount} onChange={e => setGoalForm(f => ({ ...f, current_amount: e.target.value }))} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.text, fontSize: 12 }} />
                <input type="number" placeholder="Alvo (€)" value={goalForm.target_amount} onChange={e => setGoalForm(f => ({ ...f, target_amount: e.target.value }))} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.text, fontSize: 12 }} />
              </div>
              <button
                onClick={async () => {
                  if (!goalForm.name || !goalForm.target_amount) return;
                  const res = await window.electronAPI?.cashboardSaveGoal(goalForm);
                  if (!res?.ok) {
                    showToast("Erro ao guardar meta: " + (res?.error || "sem resposta"), "danger");
                    return;
                  }
                  setGoalForm({ id: null, name: "", target_amount: "", current_amount: "", deadline: "", color: T.green });
                  showToast("✓ Meta guardada", "success");
                  loadCashboard();
                }}
                style={{ padding: "10px 14px", borderRadius: 8, background: T.green, color: T.onAccent || "var(--v-on-accent)", fontWeight: 800, fontSize: 12, border: "none", cursor: "pointer" }}
              >
                {goalForm.id ? "Atualizar Meta" : "Criar Meta"}
              </button>
            </div>

            {/* Despesas a Amortizar */}
            {(() => {
              const amortList = (dbState.transactions || []).filter(t => t.type === "expense" && t.is_amortized && Number(t.total_units) > 0);
              return (
                <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 16, marginTop: 18 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.amber, marginBottom: 12 }}>
                    📉 Despesas a Amortizar ({amortList.length})
                  </div>
                  {amortList.length === 0 ? (
                    <div style={{ fontSize: 11, color: T.textMuted, fontStyle: "italic" }}>Sem despesas parceladas/amortizadas ativas.</div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 220, overflowY: "auto" }}>
                      {amortList.map(tx => {
                        const total = Number(tx.amount) || 0;
                        const meses = Math.max(1, Math.round(unitsToMonths(tx.total_units, tx.unit_type || "months")));
                        const mensal = total / meses;
                        const inicio = (tx.amortization_start || tx.date || "").slice(0, 7);
                        let fim = "—";
                        if (inicio && /^\d{4}-\d{2}$/.test(inicio)) {
                          const [y, m] = inicio.split("-").map(Number);
                          const dFim = new Date(y, (m - 1) + Math.max(0, meses - 1), 1);
                          fim = `${dFim.getFullYear()}-${String(dFim.getMonth() + 1).padStart(2, "0")}`;
                        }
                        return (
                          <div key={tx.id} style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 12, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {tx.description || tx.category || "Despesa Amortizada"}
                              </div>
                              <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>
                                Total: {ff(total)} · {meses}x · Início {inicio || "—"} · Fim {fim}
                              </div>
                            </div>
                            <div className="v-num money-blur" style={{ fontSize: 13, fontWeight: 800, color: T.amber, whiteSpace: "nowrap" }}>
                              {ff(mensal)}/mês
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </Card>

        </div>
  );
}

export default React.memo(MovimentosContasTab);
