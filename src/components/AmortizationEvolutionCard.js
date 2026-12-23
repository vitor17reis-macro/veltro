import React from "react";
import { Card } from "./ui";
import { ff2 as ff } from "../engine";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";

export default function AmortizationEvolutionCard({
  T,
  transactions,
  activeYm,
  monthStats,
  getAmortizedSliceForYm,
  unitsToMonths,
}) {
  const amortTxs = (transactions || []).filter(t => t.type === "expense" && t.is_amortized && Number(t.total_units) > 0);
  const activeInYm = amortTxs
    .map(tx => ({ tx, slice: getAmortizedSliceForYm(tx, activeYm) }))
    .filter(item => item.slice > 0);
  const totalMensalDiluido = activeInYm.reduce((s, item) => s + item.slice, 0);
  const diffBrutoAmort = monthStats.expRaw - monthStats.expAmort;

  const [ay, am] = (activeYm || new Date().toISOString().slice(0, 7)).split("-").map(Number);
  const startYms = amortTxs
    .map(tx => (tx.amortization_start || tx.date || "").slice(0, 7))
    .filter(s => /^\d{4}-\d{2}$/.test(s))
    .sort();
  const firstYm = startYms[0] && startYms[0] < activeYm ? startYms[0] : activeYm;
  const [fy, fm] = firstYm.split("-").map(Number);
  const endTotalMonths = (ay || 2026) * 12 + ((am || 1) - 1) + 24;
  const startTotalMonths = (fy || 2026) * 12 + ((fm || 1) - 1);
  const spanMonths = Math.max(1, endTotalMonths - startTotalMonths + 1);

  const amortTimeline = Array.from({ length: spanMonths }, (_, idx) => {
    const d = new Date(fy || 2026, (fm ? fm - 1 : 0) + idx, 1);
    const ymStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    let aPagar = 0;
    let entradas = 0;
    const activeItems = [];
    const entryItems = [];
    amortTxs.forEach(tx => {
      const sl = getAmortizedSliceForYm(tx, ymStr);
      const label = tx.description || tx.category || "Despesa";
      if (sl > 0) {
        aPagar += sl;
        activeItems.push({ label, slice: sl });
      }
      const txStart = (tx.amortization_start || tx.date || "").slice(0, 7);
      if (txStart === ymStr) {
        entradas += sl;
        const mCount = Math.max(1, Math.round(unitsToMonths(tx.total_units, tx.unit_type)));
        entryItems.push({ label, slice: sl, total: Number(tx.amount) || 0, months: mCount });
      }
    });
    activeItems.sort((a, b) => b.slice - a.slice);
    entryItems.sort((a, b) => b.slice - a.slice);
    return {
      ym: ymStr,
      aPagar: Math.round(aPagar * 100) / 100,
      entradas: Math.round(entradas * 100) / 100,
      activeItems,
      entryItems,
    };
  });

  return (
    <Card style={{ gridColumn: "span 12", padding: T.sp(24) }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: T.amber }}>
            📉 Evolução das Despesas a Amortizar ({activeYm})
          </div>
          <div style={{ fontSize: 11, color: T.textSub, marginTop: 2 }}>
            Despesas parceladas/diluídas no tempo vs. impacto real no cashflow mensal
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <div style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 14px" }}>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Ativas em {activeYm}</div>
            <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: T.amber }}>{activeInYm.length} / {amortTxs.length}</div>
          </div>
          <div style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 14px" }}>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Fatia Mensal Diluída</div>
            <div className="font-syne money-blur" style={{ fontSize: 15, fontWeight: 800, color: T.violet }}>{ff(totalMensalDiluido)}/mês</div>
          </div>
          <div style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 14px" }}>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Bruto vs. Amortizado</div>
            <div className="font-syne money-blur" style={{ fontSize: 13, fontWeight: 800, color: diffBrutoAmort >= 0 ? T.green : T.cyan }}>
              {ff(monthStats.expRaw)} vs {ff(monthStats.expAmort)} ({diffBrutoAmort >= 0 ? `−${ff(diffBrutoAmort)}` : `+${ff(Math.abs(diffBrutoAmort))}`})
            </div>
          </div>
        </div>
      </div>

      {amortTxs.length === 0 ? (
        <div style={{ fontSize: 11, color: T.textMuted, fontStyle: "italic" }}>
          Sem despesas amortizadas registadas. Ativa "Distribuição no Tempo (Amortização)" ao criar uma despesa.
        </div>
      ) : (
        <>
          <div style={{ height: 210, marginBottom: 16 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={amortTimeline} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={T.gridStroke} vertical={false} />
                <XAxis dataKey="ym" stroke={T.textMuted} tick={{ fontSize: 10 }} minTickGap={18} />
                <YAxis stroke={T.textMuted} tick={{ fontSize: 10 }} tickFormatter={v => `€${v}`} width={54} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0]?.payload;
                    if (!row) return null;
                    const topActive = (row.activeItems || []).slice(0, 5);
                    const restActive = (row.activeItems || []).slice(5);
                    const restSum = restActive.reduce((s, x) => s + x.slice, 0);
                    return (
                      <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 12, padding: "10px 12px", color: T.text, minWidth: 230, maxWidth: 310, boxShadow: "0 12px 30px rgba(0,0,0,0.5)" }}>
                        <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 6 }}>{row.ym}</div>
                        <div style={{ fontSize: 11, fontWeight: 800, color: T.violet, marginBottom: 4 }}>
                          A Pagar no Mês: {ff(row.aPagar)}
                        </div>
                        {topActive.map((it, i) => (
                          <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 10, color: T.textSub }}>
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>• {it.label}</span>
                            <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{ff(it.slice)}</span>
                          </div>
                        ))}
                        {restActive.length > 0 && (
                          <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>
                            +{restActive.length} outra(s) ({ff(restSum)})
                          </div>
                        )}
                        <div style={{ fontSize: 11, fontWeight: 800, color: T.amber, marginTop: 8, marginBottom: 4 }}>
                          Entradas no Mês: {ff(row.entradas)}
                        </div>
                        {(row.entryItems || []).length === 0 ? (
                          <div style={{ fontSize: 10, color: T.textMuted }}>Sem novas entradas</div>
                        ) : (
                          row.entryItems.map((it, i) => (
                            <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 10, color: T.textSub }}>
                              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>+ {it.label}</span>
                              <span style={{ fontWeight: 700, color: T.amber, whiteSpace: "nowrap" }}>
                                +{ff(it.slice)}/mês · {ff(it.total)}/{it.months}x
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    );
                  }}
                />
                <Area type="monotone" dataKey="aPagar" name="A Pagar no Mês" stroke={T.violet} fill={T.violet} fillOpacity={0.22} strokeWidth={2} />
                <Area type="monotone" dataKey="entradas" name="Entradas no Mês" stroke={T.amber} fill={T.amber} fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 10 }}>
            {amortTxs.map(tx => {
              const total = Number(tx.amount) || 0;
              const meses = Math.max(1, Math.round(unitsToMonths(tx.total_units, tx.unit_type || "months")));
              const mensal = total / meses;
              const sliceYm = getAmortizedSliceForYm(tx, activeYm);
              const inicio = (tx.amortization_start || tx.date || "").slice(0, 7);
              let fim = "—";
              if (inicio && /^\d{4}-\d{2}$/.test(inicio)) {
                const [y, m] = inicio.split("-").map(Number);
                const dFim = new Date(y, (m - 1) + Math.max(0, meses - 1), 1);
                fim = `${dFim.getFullYear()}-${String(dFim.getMonth() + 1).padStart(2, "0")}`;
              }
              return (
                <div key={tx.id} style={{ background: T.bgInput, border: `1px solid ${sliceYm > 0 ? T.violet + "60" : T.border}`, borderRadius: 10, padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {tx.description || tx.category || "Despesa Amortizada"}
                    </div>
                    <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>
                      Total: {ff(total)} · {meses}x · {inicio || "—"} → {fim}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <div className="font-syne money-blur" style={{ fontSize: 13, fontWeight: 800, color: sliceYm > 0 ? T.violet : T.textMuted }}>
                      {ff(mensal)}/mês
                    </div>
                    <div style={{ fontSize: 10, color: sliceYm > 0 ? T.green : T.textMuted, fontWeight: 700 }}>
                      {sliceYm > 0 ? `Ativa em ${activeYm}` : "Inativa neste mês"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}
