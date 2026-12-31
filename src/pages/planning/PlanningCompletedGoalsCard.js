import React from "react";
import { withAlpha } from "../../theme";
import { Card } from "../../components/ui";
import DarkDropdown from "../../components/DarkDropdown";
import VeltroMonthPicker from "../../components/VeltroMonthPicker";

export default function PlanningCompletedGoalsCard({
  T,
  cCyan,
  cRose,
  cSub,
  cText,
  cViolet,
  cgDraftKey,
  cgDraftSplitByPhase,
  cgDraftYm,
  completedGoals,
  concludableGoals,
  goalLabels,
  handleRemoveCompletedGoal,
  handleSaveCompletedGoal,
  hasSplitOverflow,
  numFases,
  setCgDraftKey,
  setCgDraftSplitByPhase,
  setCgDraftYm,
}) {
  return (
  <Card style={{ padding: 22 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
      <div style={{ minWidth: 220, flex: 1 }}>
        <div className="sec-title" style={{ marginBottom: 4 }}>🎯 Concluir Objetivo Antecipadamente & Realocar %</div>
        <div style={{ fontSize: 11, color: cSub, lineHeight: 1.5 }}>
          Marca um objetivo concluído numa data específica e escolhe para onde vai o % mensal libertado. Os saldos de sobra das contas são atualizados automaticamente pelos teus movimentos reais em Movimentos.
        </div>
      </div>
      <button
        type="button"
        className="tab-btn cyan on"
        disabled={hasSplitOverflow}
        style={{ padding: "9px 16px", fontSize: 11, fontWeight: 800, whiteSpace: "nowrap", opacity: hasSplitOverflow ? 0.45 : 1, cursor: hasSplitOverflow ? "not-allowed" : "pointer" }}
        onClick={handleSaveCompletedGoal}
      >
        Registar Conclusão
      </button>
    </div>

    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-end", marginBottom: 16 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 200 }}>
        <span style={{ fontSize: 10, fontWeight: 700, color: cSub, textTransform: "uppercase", letterSpacing: "0.06em" }}>Objetivo a Concluir</span>
        <DarkDropdown
          value={cgDraftKey}
          onChange={val => setCgDraftKey(val)}
          options={concludableGoals.map(g => ({ value: g.value, label: g.label }))}
          buttonStyle={{ padding: "8px 12px", fontSize: 12, minWidth: 200 }}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <span style={{ fontSize: 10, fontWeight: 700, color: cSub, textTransform: "uppercase", letterSpacing: "0.06em" }}>Mês de Conclusão</span>
        <VeltroMonthPicker
          value={cgDraftYm}
          onChange={val => setCgDraftYm(val)}
          ariaLabel="Mês de conclusão antecipada"
        />
      </div>
    </div>

    <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "14px 16px", borderRadius: 12, background: "rgba(255,255,255,0.025)", border: `1px solid ${T.border}`, marginBottom: Object.keys(completedGoals).length > 0 ? 14 : 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <span style={{ fontSize: 10, color: cSub, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Distribuir % libertado por fase (o restante fica como Livre)
        </span>
        <span style={{ fontSize: 10, color: T.textMuted }}>
          Fundo de Maneio é a Fase 1 do plano e pode receber realocação
        </span>
      </div>
      {Array.from({ length: numFases }, (_, i) => `F${i + 1}`).map((fk) => {
        const row = cgDraftSplitByPhase[fk] || { fm: 0, sp: 0, cas: 0, car: 0 };
        const destCols = [["fm", "FM"], ["sp", "S&P 500"], ["cas", "Casa"], ["car", "Carro"]].filter(([dk]) => dk !== cgDraftKey);
        const sum = destCols.reduce((acc, [dk]) => acc + (Number(row[dk]) || 0), 0);
        const livrePct = Math.max(0, 100 - sum);
        return (
          <div
            key={fk}
            style={{
              display: "grid",
              gridTemplateColumns: `42px repeat(${destCols.length}, minmax(110px, 1fr)) minmax(105px, auto)`,
              alignItems: "center",
              gap: 10,
              padding: "8px 10px",
              borderRadius: 8,
              background: "rgba(255,255,255,0.02)",
              border: `1px solid ${sum > 100 ? `${withAlpha(cRose, 31)}` : "rgba(255,255,255,0.05)"}`,
              fontSize: 11,
              color: cText,
            }}
          >
            <span style={{ fontWeight: 800, color: cViolet, fontSize: 12 }}>{fk}</span>
            {destCols.map(([dk, dlbl]) => (
              <label key={dk} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: 11, color: cSub, background: "rgba(255,255,255,0.03)", border: `1px solid ${T.border}`, borderRadius: 8, padding: "4px 8px" }}>
                <span style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{dlbl}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={row[dk] ?? 0}
                    onChange={e => {
                      const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      setCgDraftSplitByPhase(prev => ({
                        ...prev,
                        [fk]: { ...(prev[fk] || {}), [dk]: val },
                      }));
                    }}
                    style={{ width: 42, background: "transparent", color: cText, border: "none", outline: "none", fontSize: 11, fontWeight: 700, textAlign: "right" }}
                  />
                  <span style={{ fontSize: 10, color: T.textMuted }}>%</span>
                </span>
              </label>
            ))}
            <span
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: sum > 100 ? cRose : cCyan,
                textAlign: "right",
                whiteSpace: "nowrap",
                padding: "4px 8px",
                borderRadius: 6,
                background: sum > 100 ? `${withAlpha(cRose, 8)}` : `${withAlpha(cCyan, 7)}`,
              }}
            >
              {sum > 100 ? `Excede 100% (${sum}%)` : `Livre: ${livrePct}%`}
            </span>
          </div>
        );
      })}
    </div>

    {Object.entries(completedGoals).map(([k, cg]) => {
      const resolvedName = concludableGoals.find(g => g.value === k)?.label || goalLabels[k]?.nome || k;
      const phaseSummary = cg.reallocateSplitByPhase
        ? Array.from({ length: numFases }, (_, i) => `F${i + 1}`).map((fk) => {
            const row = cg.reallocateSplitByPhase[fk] || {};
            const parts = [["fm", "FM"], ["sp", "SP"], ["cas", "CAS"], ["car", "CAR"]]
              .filter(([dk]) => (Number(row[dk]) || 0) > 0)
              .map(([dk, lbl]) => `${lbl} ${Number(row[dk])}%`);
            const used = ["fm", "sp", "cas", "car"].reduce((s, dk) => s + (Number(row[dk]) || 0), 0);
            if (used < 100) parts.push(`Livre ${100 - used}%`);
            return `${fk}: ${parts.join(" + ")}`;
          }).join(" · ")
        : cg.reallocateByPhase
          ? Object.entries(cg.reallocateByPhase)
              .slice(0, numFases)
              .map(([fk, dest]) => `${fk}: ${dest === "none" ? "Livre" : dest.toUpperCase()}`)
              .join(" · ")
          : `→ ${(cg.reallocateTo || "none").toUpperCase()}`;
      return (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 14px", borderRadius: 10, background: "rgba(0,245,212,0.06)", border: "1px solid rgba(0,245,212,0.22)", marginTop: 8, fontSize: 11 }}>
          <div style={{ lineHeight: 1.5 }}>
            <strong style={{ color: cCyan }}>✓ {resolvedName}</strong>
            <span style={{ color: cSub }}> · em {cg.ym}{(cg.fundedBy || []).length > 0 ? ` · financiado por ${(cg.fundedBy || []).map(x => {
              const keep = Number(cg.residualByBucket?.[x]) || 0;
              return keep > 0 ? `${x.toUpperCase()} (manter €${keep})` : x.toUpperCase();
            }).join(" + ")}` : ""} · {phaseSummary}</span>
          </div>
          <button type="button" className="tab-btn" style={{ padding: "5px 10px", fontSize: 10 }} onClick={() => handleRemoveCompletedGoal(k)}>
            Remover
          </button>
        </div>
      );
    })}
  </Card>
  );
}
