import React from "react";
import { withAlpha } from "../../theme";
import { Card } from "../../components/ui";
import DarkDropdown from "../../components/DarkDropdown";
import { ff, ff2, mLabel } from "../../engine";

export default function PlanningGridTab({
  T,
  accumRealData,
  cCyan,
  cOrange,
  cSub,
  cText,
  cViolet,
  cYellow,
  completedGoals,
  effectiveCarT,
  effectiveCasaPct,
  effectiveCasaV,
  effectiveFmT,
  filteredMonthlyRows,
  getRealSpAtMonthEnd,
  goalLabels,
  gridFilterYr,
  gridGranularity,
  plan,
  planRealista,
  planStartMonth,
  planStartYear,
  realData,
  setGridFilterYr,
  setGridGranularity,
  yearsList,
}) {
  return (
  <Card style={{ padding: 26 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
      <div>
        <div className="sec-title" style={{ marginBottom: 4 }}>📅 Calendário Completo do Plano ({planRealista.monthly.length} Meses · {planStartYear}–{planRealista.final?.yr || plan.final?.yr || planStartYear + 34})</div>
        <div style={{ fontSize: 11, color: cSub }}>Alterna entre vista mensal, trimestral ou anual, ou filtra por um ano específico ({filteredMonthlyRows.length} linhas visíveis)</div>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        {[
          { id: "anual", label: "Anual" },
          { id: "trimestral", label: "Trimestral" },
          { id: "mensal", label: "Mensal" },
        ].map(mode => (
          <button
            key={mode.id}
            type="button"
            className={`tab-btn cyan ${gridFilterYr === "all" && gridGranularity === mode.id ? "on" : ""}`}
            style={{ padding: "6px 11px", fontSize: 10 }}
            onClick={() => { setGridFilterYr("all"); setGridGranularity(mode.id); }}
          >{mode.label}</button>
        ))}
        <DarkDropdown
          value={gridFilterYr}
          onChange={v => setGridFilterYr(v)}
          T={T}
          options={[
            { value: "all", label: "Todos os Anos" },
            ...yearsList.map(yr => ({ value: yr, label: `Ano ${yr} (12 meses)` })),
          ]}
          buttonStyle={{ padding: "7px 12px", fontSize: 11, fontWeight: 700 }}
        />
      </div>
    </div>

    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", fontSize: 10, color: cSub, marginBottom: 10, padding: "7px 12px", borderRadius: 8, background: T.bgElevated, border: `1px solid ${T.border}` }}>
      <span><strong style={{ color: cCyan }}>● REAL</strong> mês auditado</span>
      <span><strong style={{ color: cViolet }}>F1*…F4*</strong> fase reconfigurada pós-conclusão</span>
      <span><strong style={{ color: cCyan }}>✓</strong> meta concluída</span>
      <span><strong style={{ color: cOrange }}>↺</strong> recuo de fase</span>
      <span><strong>—</strong> balde já concluído ou sem saldo</span>
    </div>

    <div className="table-scroll" style={{ maxHeight: "65vh", overflowY: "auto" }}>
      <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse", fontSize: 11 }}>
        <thead style={{ position: "sticky", top: 0, zIndex: 2, background: T.bgCard || "var(--v-bg-card)" }}>
          <tr style={{ borderBottom: `1px solid ${T.border}`, textAlign: "right", color: cSub, fontSize: 10, textTransform: "uppercase" }}>
            <th style={{ padding: "10px 8px", textAlign: "left" }}>Mês</th>
            <th style={{ padding: "10px 8px", textAlign: "left" }}>Data</th>
            <th style={{ padding: "10px 8px", textAlign: "center" }}>Fase</th>
            <th style={{ padding: "10px 8px" }}>Salário</th>
            <th style={{ padding: "10px 8px" }}>S&P 500 Acum.</th>
            <th style={{ padding: "10px 8px" }}>FM Acum.</th>
            <th style={{ padding: "10px 8px" }}>Carro Acum.</th>
            <th style={{ padding: "10px 8px" }}>Casa Acum.</th>
            <th style={{ padding: "10px 8px" }}>Riqueza Total</th>
          </tr>
        </thead>
        <tbody>
          {filteredMonthlyRows.map((r) => {
            const isReal = !!(realData?.[r.m] && Object.values(realData[r.m]).some(x => x != null));
            const prevM = planRealista?.monthly?.find(x => x.m === r.m - 1);
            const casTarget = effectiveCasaV * effectiveCasaPct;
            const fmDonePrev = prevM && effectiveFmT > 0 && prevM.fm >= effectiveFmT;
            const carDonePrev = prevM && effectiveCarT > 0 && prevM.car >= effectiveCarT;
            const casDonePrev = prevM && casTarget > 0 && prevM.cas >= casTarget;
            const spInvestedReal = isReal ? (accumRealData?.[r.m]?.sp ?? null) : null;
            const spMarketReal = isReal ? getRealSpAtMonthEnd(r.yr, r.mo, spInvestedReal) : null;
            const displaySp = isReal ? (spMarketReal ?? spInvestedReal ?? r.sp) : r.sp;
            const displayFm = isReal ? (accumRealData?.[r.m]?.fm ?? r.fm) : r.fm;
            const displayCar = isReal ? (accumRealData?.[r.m]?.car ?? r.car) : r.car;
            const displayCas = isReal ? (accumRealData?.[r.m]?.cas ?? r.cas) : r.cas;
            const displayRich = isReal ? (displaySp + displayFm + displayCar + displayCas) : r.rich;
            return (
              <tr key={r.m} style={{ borderBottom: `1px solid ${T.borderSubtle}`, textAlign: "right", background: isReal ? "rgba(0,245,212,0.04)" : "transparent" }}>
                <td style={{ padding: "9px 8px", textAlign: "left", fontWeight: 700, color: cSub }}>#{r.m}</td>
                <td style={{ padding: "9px 8px", textAlign: "left", fontWeight: 800, color: cText }}>
                  {mLabel(r.m, planStartYear, planStartMonth)}
                  {isReal && <span style={{ fontSize: 10, color: cCyan, marginLeft: 4 }}>● REAL</span>}
                  {Array.isArray(r.completedEvents) && r.completedEvents.map((ev, idx) => (
                    <span key={idx} style={{ fontSize: 10, color: cCyan, background: `${withAlpha(cCyan, 10)}`, border: `1px solid ${withAlpha(cCyan, 33)}`, borderRadius: 4, padding: "1px 4px", marginLeft: 5, fontWeight: 800 }}>
                      ✓ {(goalLabels[ev.key]?.nome || ev.key).toUpperCase()}
                    </span>
                  ))}
                  {r.faseDrop && (
                    <span style={{ fontSize: 10, color: cOrange, background: "rgba(255,159,67,0.14)", border: "1px solid rgba(255,159,67,0.35)", borderRadius: 4, padding: "1px 4px", marginLeft: 5, fontWeight: 800 }}>
                      ↺ F{r.faseDrop.from}→F{r.faseDrop.to}
                    </span>
                  )}
                </td>
                <td style={{ padding: "9px 8px", textAlign: "center", fontWeight: 800, color: cViolet }} title={(() => {
                  const rowYm = `${r.yr}-${String(r.mo).padStart(2, "0")}`;
                  const done = Object.entries(completedGoals || {}).filter(([, cg]) => cg?.ym && rowYm > cg.ym);
                  return done.length > 0
                    ? `Fase reconfigurada pós-conclusão de ${done.map(([k, cg]) => `${goalLabels[k]?.nome || k} (${cg.ym})`).join(", ")}`
                    : undefined;
                })()}>
                  {(() => {
                    const rowYm = `${r.yr}-${String(r.mo).padStart(2, "0")}`;
                    const isPost = Object.values(completedGoals || {}).some(cg => cg?.ym && rowYm > cg.ym);
                    return `F${r.fase}${isPost ? "*" : ""}`;
                  })()}
                </td>
                <td className="money-blur" style={{ padding: "9px 8px", color: T.green, fontWeight: 700 }}>{isReal ? ff2(realData?.[r.m]?.sal_real ?? r.sal) : ff(r.sal)}</td>
                <td className="money-blur" style={{ padding: "9px 8px", color: cCyan, fontWeight: 700 }} title={isReal && spMarketReal != null ? `Valor de mercado no fim do mês (investido: ${ff(spInvestedReal)})` : undefined}>{ff(displaySp)}</td>
                {(() => {
                  const rowYm = `${r.yr}-${String(r.mo).padStart(2, "0")}`;
                  const fmDoneEarly = !!(completedGoals?.fm?.ym && rowYm >= completedGoals.fm.ym);
                  const carDoneEarly = !!(completedGoals?.car?.ym && rowYm >= completedGoals.car.ym);
                  const casDoneEarly = !!(completedGoals?.cas?.ym && rowYm >= completedGoals.cas.ym);
                  const doneBadge = <span style={{ color: T.green, fontWeight: 700, fontSize: 10 }}>✓ Concluído</span>;
                  return (
                    <>
                      <td className="money-blur" style={{ padding: "9px 8px", color: fmDonePrev ? cSub : cViolet }}>{fmDoneEarly ? doneBadge : fmDonePrev ? "—" : ff(displayFm)}</td>
                      <td className="money-blur" style={{ padding: "9px 8px", color: carDonePrev ? cSub : cOrange }}>{carDoneEarly ? doneBadge : carDonePrev ? "—" : ff(displayCar)}</td>
                      <td className="money-blur" style={{ padding: "9px 8px", color: casDonePrev ? cSub : cYellow }}>{casDoneEarly ? doneBadge : casDonePrev ? "—" : ff(displayCas)}</td>
                    </>
                  );
                })()}
                <td className="v-num money-blur" style={{ padding: "9px 8px", color: cText, fontWeight: 800 }}>{ff(displayRich)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </Card>
  );
}
