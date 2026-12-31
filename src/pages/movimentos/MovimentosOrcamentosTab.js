import React from "react";
import { Card, Badge, ProgressBar } from "../../components/ui";
import { ff2 as ff } from "../../engine";

function MovimentosOrcamentosTab({
  T,
  activeYm,
  expenseCategoriesWithSpent,
  localBudgets,
  setLocalBudgets,
  loadCashboard,
  showToast,
}) {
  return (
        <Card style={{ padding: T.sp(24) }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.amber }}>
                Orçamentos Mensais por Categoria ({activeYm})
              </div>
              <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                Define limites mensais em € · alertas visuais aos 80% (PRÓXIMO) e 100% (ACIMA)
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
            {expenseCategoriesWithSpent.map(cat => {
              const isOver = cat.limit > 0 && cat.spent > cat.limit;
              const isNear = !isOver && cat.limit > 0 && cat.pct >= 80;
              const statusCol = isOver ? T.rose : isNear ? T.amber : T.green;
              const val = localBudgets[cat.id] !== undefined ? localBudgets[cat.id] : (cat.limit > 0 ? String(cat.limit) : "");

              return (
                <div key={cat.id} style={{ background: T.bgInput, border: `1px solid ${isOver ? T.rose + "60" : isNear ? T.amber + "60" : T.border}`, borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{cat.name}</span>
                        {isOver && <Badge color={T.rose}>ACIMA ({cat.pct.toFixed(0)}%)</Badge>}
                        {isNear && <Badge color={T.amber}>PRÓXIMO ({cat.pct.toFixed(0)}%)</Badge>}
                      </div>
                      <div className="money-blur" style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
                        Gasto: <strong style={{ color: statusCol }}>{ff(cat.spent)}</strong>
                        {cat.limit > 0 ? ` / Limite: ${ff(cat.limit)}` : " · Sem limite definido"}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 11, color: T.textSub }}>€</span>
                      <input
                        type="number"
                        placeholder="Limite"
                        value={val}
                        onChange={e => setLocalBudgets(b => ({ ...b, [cat.id]: e.target.value }))}
                        onBlur={async (e) => {
                          const num = Math.max(0, Number(e.target.value) || 0);
                          try {
                            const res = await window.electronAPI?.cashboardUpdateBudget({ id: cat.id, budget: num });
                            if (res?.ok === false) {
                              showToast("Erro ao guardar orçamento: " + (res?.error || ""), "danger");
                              return;
                            }
                            showToast(`✓ Orçamento de ${cat.name} guardado`, "success");
                            loadCashboard();
                          } catch (err) {
                            showToast("Erro ao guardar orçamento: " + (err?.message || ""), "danger");
                          }
                        }}
                        onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                        style={{ width: 96, background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", color: T.text, fontSize: 12, fontWeight: 700, textAlign: "right" }}
                      />
                    </div>
                  </div>
                  {cat.limit > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <ProgressBar pct={Math.min(1, cat.pct / 100)} color={statusCol} height={4} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
  );
}

export default React.memo(MovimentosOrcamentosTab);
