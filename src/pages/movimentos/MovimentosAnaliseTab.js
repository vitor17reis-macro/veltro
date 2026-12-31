import React from "react";
import { withAlpha } from "../../theme";
import AmortizationEvolutionCard from "../../components/AmortizationEvolutionCard";
import { Card } from "../../components/ui";
import { ff2 as ff } from "../../engine";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
} from "recharts";

function MovimentosAnaliseTab({
  T,
  activeYm,
  dbState,
  monthStats,
  expenseCategoriesWithSpent,
  isAmortizedMode,
  stressTest,
  setStressTest,
  getAmortizedSliceForYm,
  unitsToMonths,
}) {
  return (
        <div className="bento-grid">
          <Card style={{ gridColumn: "span 5", padding: T.sp(24) }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.violet }}>
                  Stress Test Calibrado ({activeYm})
                </div>
                <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
                  Simula choque simultâneo de −20% nas Receitas e +10% nas Despesas
                </div>
              </div>
              <button
                onClick={() => setStressTest(v => !v)}
                style={{
                  padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800,
                  border: `1px solid ${stressTest ? T.rose : T.border}`,
                  background: stressTest ? `${withAlpha(T.rose, 13)}` : T.bgInput,
                  color: stressTest ? T.rose : T.textSub,
                }}
              >
                {stressTest ? "● STRESS ATIVO" : "○ Ativar Stress Test"}
              </button>
            </div>

            {(() => {
              const incVal = stressTest ? monthStats.inc * 0.8 : monthStats.inc;
              const expVal = stressTest ? monthStats.exp * 1.1 : monthStats.exp;
              const netVal = incVal - expVal - monthStats.sav - monthStats.inv;
              const survives = netVal >= 0;
              return (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ background: survives ? `${withAlpha(T.green, 7)}` : `${withAlpha(T.rose, 7)}`, border: `1px solid ${survives ? T.green : T.rose}`, borderRadius: 12, padding: 16, textAlign: "center" }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: survives ? T.green : T.rose }}>
                      {stressTest
                        ? (survives ? "✓ SOBREVIVES AO CHOQUE" : "⚠ DÉFICE EM CENÁRIO DE CHOQUE")
                        : (survives ? "✓ FLUXO NORMAL POSITIVO" : "⚠ DÉFICE NO PERÍODO NORMAL")}
                    </div>
                    <div className="money-blur" style={{ fontSize: 13, color: T.text, marginTop: 4 }}>
                      {stressTest
                        ? <>Saldo após choque: <strong>{ff(netVal)}</strong> (Normal: {ff(monthStats.net)})</>
                        : <>Saldo atual: <strong>{ff(netVal)}</strong> (Ativa o Stress Test para simular −20% / +10%)</>}
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div style={{ background: T.bgInput, padding: 12, borderRadius: 10 }}>
                      <div style={{ fontSize: 10, color: T.textSub }}>{stressTest ? "Receita (−20%)" : "Receita (Normal)"}</div>
                      <div className="money-blur" style={{ fontSize: 15, fontWeight: 800, color: T.green, marginTop: 2 }}>{ff(incVal)}</div>
                    </div>
                    <div style={{ background: T.bgInput, padding: 12, borderRadius: 10 }}>
                      <div style={{ fontSize: 10, color: T.textSub }}>{stressTest ? "Despesa (+10%)" : "Despesa (Normal)"}</div>
                      <div className="money-blur" style={{ fontSize: 15, fontWeight: 800, color: T.rose, marginTop: 2 }}>{ff(expVal)}</div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </Card>

          <Card style={{ gridColumn: "span 7", padding: T.sp(24) }}>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.cyan, marginBottom: 14 }}>
              Onde Gastas por Categoria ({activeYm} {isAmortizedMode ? "· Amortizado" : "· Bruto"})
            </div>
            <div style={{ height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={expenseCategoriesWithSpent.filter(c => c.spent > 0).slice(0, 8)} layout="vertical" margin={{ left: 20, right: 20 }}>
                  <CartesianGrid stroke={T.gridStroke} horizontal={false} />
                  <XAxis type="number" stroke={T.textMuted} tick={{ fontSize: 11 }} tickFormatter={v => `€${v}`} />
                  <YAxis type="category" dataKey="name" stroke={T.textSub} tick={{ fontSize: 11 }} width={120} />
                  <Tooltip
                    formatter={v => ff(v)}
                    contentStyle={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 10, color: T.text }}
                    itemStyle={{ color: T.text, fontWeight: 700 }}
                    labelStyle={{ color: T.cyan, fontWeight: 800, marginBottom: 2 }}
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  />
                  <Bar dataKey="spent" name="Gasto" radius={[0, 6, 6, 0]}>
                    {expenseCategoriesWithSpent.filter(c => c.spent > 0).slice(0, 8).map((entry, idx) => (
                      <Cell key={idx} fill={entry.color || T.cyan} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <AmortizationEvolutionCard
            T={T}
            transactions={dbState.transactions}
            activeYm={activeYm}
            monthStats={monthStats}
            getAmortizedSliceForYm={getAmortizedSliceForYm}
            unitsToMonths={unitsToMonths}
          />

        </div>
  );
}

export default React.memo(MovimentosAnaliseTab);
