import React from "react";
import { withAlpha } from "../../theme";
import { Card } from "../../components/ui";
import { ff, pp } from "../../engine";

function PlanningPhasesCard({
  cSub,
  cText,
  phasesTimeline,
  showSliders,
  setShowSliders,
}) {
  return (
  <Card style={{ padding: 26 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
      <div>
        <div className="sec-title" style={{ marginBottom: 4 }}>
          📐 Como Funciona o Teu Plano — Alocação Automática por Fase da Vida
        </div>
        <div style={{ fontSize: 11, color: cSub }}>
          À medida que cada meta atinge 100%, o plano redireciona automaticamente a percentagem do teu salário para o objetivo seguinte.
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          aria-label="Abrir assistente passo-a-passo de idade e plano"
          className="tab-btn purple on"
          onClick={() => window.dispatchEvent(new CustomEvent("show-onboarding"))}
        >
          🧙 Assistente Passo-a-Passo (Idade & Plano)
        </button>
        <button
          type="button"
          aria-label={showSliders ? "Fechar editor de parâmetros do plano" : "Abrir editor de parâmetros do plano"}
          className={`tab-btn cyan ${showSliders ? "on" : ""}`}
          onClick={() => setShowSliders(s => !s)}
        >
          {showSliders ? "✕ Fechar Editor" : "⚙️ Editar Plano"}
        </button>
      </div>
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
      {phasesTimeline.map((ph, idx) => {
        const totalPct = ph.splits.reduce((s, x) => s + x.pct, 0);
        return (
          <div
            key={ph.id}
            style={{
              background: "rgba(255,255,255,0.02)",
              border: `1px solid ${withAlpha(ph.color, 21)}`,
              borderRadius: 14,
              padding: 16,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              position: "relative",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: 10, fontWeight: 800, color: ph.color, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  {ph.badge}
                </span>
                <span style={{ fontSize: 10, fontWeight: 900, color: cSub }}>#{idx + 1}</span>
              </div>

              <div className="v-num" style={{ fontSize: 13, fontWeight: 800, color: cText, lineHeight: 1.35, marginBottom: 6 }}>
                {ph.title}
              </div>
              <div style={{ fontSize: 10, color: cSub, marginBottom: 12 }}>
                ⏱️ {ph.trigger}
              </div>

              {/* Barra empilhada da alocação salarial */}
              <div style={{ height: 8, background: "rgba(255,255,255,0.06)", borderRadius: 4, overflow: "hidden", display: "flex", marginBottom: 12 }}>
                {ph.splits.filter(s => s.pct > 0).map((s, si) => (
                  <div key={si} style={{ width: `${Math.min(100, s.pct * 100)}%`, background: s.c, height: "100%" }} title={`${s.l}: ${pp(s.pct)}`} />
                ))}
              </div>

              {/* Lista de baldes */}
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {ph.splits.map((s, si) => (
                  <div key={si} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11 }}>
                    <span style={{ color: s.pct > 0 ? cText : cSub, display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.c }} />
                      {s.l}
                    </span>
                    <span className="v-num" style={{ fontWeight: 800, color: s.pct > 0 ? s.c : cSub }}>
                      {pp(s.pct)} <span style={{ fontSize: 10, fontWeight: 600, color: cSub }}>({ff(s.eur)})</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 14, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 4 }}>
                <span style={{ color: cSub, fontWeight: 700 }}>Taxa Alocada:</span>
                <span className="v-num" style={{ fontWeight: 900, color: ph.color }}>{pp(totalPct)} do salário</span>
              </div>
              <div style={{ fontSize: 10, color: cSub, lineHeight: 1.4 }}>{ph.note}</div>
              <div style={{ fontSize: 10, fontWeight: 800, color: ph.color, marginTop: 6 }}>🏁 {ph.endMilestone}</div>
            </div>
          </div>
        );
      })}
    </div>
  </Card>
  );
}

export default React.memo(PlanningPhasesCard);
