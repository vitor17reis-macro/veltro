import { ff, fmt, pp } from "../../engine";
import { withAlpha } from "../../theme";
import { Slider } from "../../components/ui";
import { GOAL_TEMPLATES } from "./onboardingConstants";

export default function OnboardingStep2Goals({
  T,
  hasInactiveSlot,
  handleAddNextInactiveSlot,
  goalLabels,
  setGoalLabels,
  toggleGoal,
  applyTemplateToSlot,
  fm_t,
  setFmT,
  car_t,
  setCarT,
  casa_v,
  setCasaV,
  casa_obj_pct,
  setCasaObjPct,
  extraGoals,
  addExtraGoal,
  updateExtraGoal,
  removeExtraGoal,
  sal,
  fire_desp,
  setFireDesp,
  fire_desp2,
  setFireDesp2,
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ background: T.bgInput, borderRadius: 12, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.text }}>
            ✨ Personaliza os Teus Objetivos (Ou remove todos se quiseres apenas investir em S&P 500 / Cripto)
          </div>
          <div style={{ fontSize: 10, color: T.textSub }}>
            Podes mudar o nome para &quot;Viagem ao Japão&quot;, &quot;Casamento&quot;, &quot;Mestrado&quot; ou desativar qualquer objetivo com 1 clique.
          </div>
        </div>
        {hasInactiveSlot && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {GOAL_TEMPLATES.slice(2, 7).map((tpl, i) => (
              <button
                key={i}
                onClick={() => handleAddNextInactiveSlot(tpl)}
                style={{ background: `${withAlpha(T.cyan, 8)}`, border: `1px solid ${withAlpha(T.cyan, 31)}`, color: T.cyan, borderRadius: 8, padding: "5px 10px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
              >
                + {tpl.icon} {tpl.nome}
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
        {/* SLOT 1 (FM / Emergência ou Custom) */}
        <div style={{ background: T.bgInput, border: `1px solid ${goalLabels.fm.ativo ? T.cyan + "50" : T.border}`, borderRadius: 14, padding: 16, opacity: goalLabels.fm.ativo ? 1 : 0.6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase" }}>Objetivo #1 (Prioritário)</span>
            <button
              onClick={() => toggleGoal("fm", !goalLabels.fm.ativo)}
              style={{ background: "transparent", border: `1px solid ${goalLabels.fm.ativo ? T.rose : T.green}`, color: goalLabels.fm.ativo ? T.rose : T.green, borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
            >
              {goalLabels.fm.ativo ? "✕ Remover" : "+ Ativar"}
            </button>
          </div>
          {goalLabels.fm.ativo ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "46px 1fr", gap: 6, marginBottom: 10 }}>
                <input value={goalLabels.fm.icon} onChange={e => setGoalLabels(p => ({ ...p, fm: { ...p.fm, icon: e.target.value } }))} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, textAlign: "center", fontSize: 15, color: T.text }} />
                <input value={goalLabels.fm.nome} onChange={e => setGoalLabels(p => ({ ...p, fm: { ...p.fm, nome: e.target.value } }))} placeholder="Nome do objetivo" style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 700, color: T.text }} />
              </div>
              <Slider label="Valor Alvo (€)" value={fm_t} min={500} max={40000} step={500} onChange={setFmT} fmtFn={ff} color={T.cyan} />
            </>
          ) : (
            <div style={{ fontSize: 11, color: T.textMuted, padding: "20px 0", textAlign: "center" }}>Objetivo desativado. Clica em &quot;+ Ativar&quot; se quiseres criar uma reserva prioritária.</div>
          )}
        </div>

        {/* SLOT 2 (Carro / Viagem / Curso / Custom) */}
        <div style={{ background: T.bgInput, border: `1px solid ${goalLabels.car.ativo ? T.amber + "50" : T.border}`, borderRadius: 14, padding: 16, opacity: goalLabels.car.ativo ? 1 : 0.6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: T.amber, textTransform: "uppercase" }}>Objetivo #2 (Ex: Viagem / Carro)</span>
            <button
              onClick={() => toggleGoal("car", !goalLabels.car.ativo)}
              style={{ background: "transparent", border: `1px solid ${goalLabels.car.ativo ? T.rose : T.green}`, color: goalLabels.car.ativo ? T.rose : T.green, borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
            >
              {goalLabels.car.ativo ? "✕ Remover" : "+ Adicionar"}
            </button>
          </div>
          {goalLabels.car.ativo ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "46px 1fr", gap: 6, marginBottom: 8 }}>
                <input value={goalLabels.car.icon} onChange={e => setGoalLabels(p => ({ ...p, car: { ...p.car, icon: e.target.value } }))} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, textAlign: "center", fontSize: 15, color: T.text }} />
                <input value={goalLabels.car.nome} onChange={e => setGoalLabels(p => ({ ...p, car: { ...p.car, nome: e.target.value } }))} placeholder="Ex: Viagem ao Japão" style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 700, color: T.text }} />
              </div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 10 }}>
                {GOAL_TEMPLATES.slice(1, 5).map((tpl, i) => (
                  <button key={i} onClick={() => applyTemplateToSlot("car", tpl)} style={{ background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: 6, padding: "3px 7px", fontSize: 10, cursor: "pointer" }}>
                    {tpl.icon} {tpl.nome.split(" ")[0]}
                  </button>
                ))}
              </div>
              <Slider label="Valor Alvo (€)" value={car_t} min={500} max={40000} step={250} onChange={setCarT} fmtFn={ff} color={T.amber} />
            </>
          ) : (
            <div style={{ fontSize: 11, color: T.textMuted, padding: "20px 0", textAlign: "center" }}>Sem 2.º objetivo. Clica em &quot;+ Adicionar&quot; para criar uma Viagem, Carro ou Curso.</div>
          )}
        </div>

        {/* SLOT 3 (Imóvel / Casamento / Negócio / Custom) */}
        <div style={{ background: T.bgInput, border: `1px solid ${goalLabels.cas.ativo ? T.green + "50" : T.border}`, borderRadius: 14, padding: 16, opacity: goalLabels.cas.ativo ? 1 : 0.6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: T.green, textTransform: "uppercase" }}>Objetivo #3 (Ex: Casa / Outro)</span>
            <button
              onClick={() => toggleGoal("cas", !goalLabels.cas.ativo)}
              style={{ background: "transparent", border: `1px solid ${goalLabels.cas.ativo ? T.rose : T.green}`, color: goalLabels.cas.ativo ? T.rose : T.green, borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
            >
              {goalLabels.cas.ativo ? "✕ Remover" : "+ Adicionar"}
            </button>
          </div>
          {goalLabels.cas.ativo ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "46px 1fr", gap: 6, marginBottom: 8 }}>
                <input value={goalLabels.cas.icon} onChange={e => setGoalLabels(p => ({ ...p, cas: { ...p.cas, icon: e.target.value } }))} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, textAlign: "center", fontSize: 15, color: T.text }} />
                <input value={goalLabels.cas.nome} onChange={e => setGoalLabels(p => ({ ...p, cas: { ...p.cas, nome: e.target.value } }))} placeholder="Ex: Entrada Imóvel" style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 700, color: T.text }} />
              </div>
              <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                <button
                  onClick={() => { setGoalLabels(p => ({ ...p, cas: { ...p.cas, modoDireto: false } })); if (casa_v < 50000) { setCasaV(300000); setCasaObjPct(0.13); } }}
                  style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: !goalLabels.cas.modoDireto ? `${withAlpha(T.green, 13)}` : T.bgCard, border: `1px solid ${!goalLabels.cas.modoDireto ? T.green : T.border}`, color: !goalLabels.cas.modoDireto ? T.green : T.textSub }}
                >% de Imóvel</button>
                <button
                  onClick={() => { setGoalLabels(p => ({ ...p, cas: { ...p.cas, modoDireto: true } })); if (casa_v > 100000) setCasaV(15000); setCasaObjPct(1); }}
                  style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: goalLabels.cas.modoDireto ? `${withAlpha(T.green, 13)}` : T.bgCard, border: `1px solid ${goalLabels.cas.modoDireto ? T.green : T.border}`, color: goalLabels.cas.modoDireto ? T.green : T.textSub }}
                >Valor Direto (€)</button>
              </div>
              {goalLabels.cas.modoDireto ? (
                <Slider label="Valor Alvo Direto (€)" value={casa_v} min={500} max={100000} step={500} onChange={setCasaV} fmtFn={ff} color={T.green} />
              ) : (
                <>
                  <Slider label="Preço do Imóvel" value={casa_v} min={80000} max={800000} step={10000} onChange={setCasaV} fmtFn={v => `€${(v / 1000).toFixed(0)}k`} color={T.green} />
                  <Slider label={`% Entrada (${ff(casa_v * casa_obj_pct)})`} value={casa_obj_pct} min={0.05} max={0.35} step={0.01} onChange={setCasaObjPct} fmtFn={pp} color={T.green} />
                </>
              )}
            </>
          ) : (
            <div style={{ fontSize: 11, color: T.textMuted, padding: "20px 0", textAlign: "center" }}>Sem 3.º objetivo. Clica em &quot;+ Adicionar&quot; se quiseres poupar para Casa ou outro objetivo.</div>
          )}
        </div>
      </div>

      {/* OBJETIVOS EXTRA ILIMITADOS (4º, 5º, 6º...) */}
      <div style={{ background: T.bgInput, border: `1px dashed ${withAlpha(T.cyan, 31)}`, borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan }}>
              ➕ Objetivos Extra Personalizados ({extraGoals.length}) — Sem Limite
            </div>
            <div style={{ fontSize: 10, color: T.textSub }}>
              Precisas de uma 4.ª ou 5.ª meta (ex.: Viagem, Mestrado, Casamento, Saúde)? Adiciona quantos objetivos quiseres além dos 3 principais.
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              onClick={() => addExtraGoal()}
              style={{ background: T.cyan, border: "none", color: T.onAccent || "var(--v-on-accent)", borderRadius: 8, padding: "6px 12px", fontSize: 10, fontWeight: 900, cursor: "pointer" }}
            >
              + Adicionar Novo Objetivo
            </button>
            {GOAL_TEMPLATES.slice(2, 6).map((tpl, i) => (
              <button
                key={i}
                onClick={() => addExtraGoal(tpl)}
                style={{ background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: 8, padding: "5px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
              >
                + {tpl.icon} {tpl.nome}
              </button>
            ))}
          </div>
        </div>

        {extraGoals.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
            {extraGoals.map((g) => (
              <div key={g.id} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 12, padding: 12 }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                  <input
                    value={g.icon}
                    onChange={e => updateExtraGoal(g.id, { icon: e.target.value })}
                    style={{ width: 38, background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 6, textAlign: "center", fontSize: 14, color: T.text, padding: "4px 0" }}
                  />
                  <input
                    value={g.nome}
                    onChange={e => updateExtraGoal(g.id, { nome: e.target.value })}
                    placeholder="Nome do objetivo"
                    style={{ flex: 1, background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 6, padding: "5px 8px", fontSize: 11, fontWeight: 700, color: T.text }}
                  />
                  <button
                    onClick={() => removeExtraGoal(g.id)}
                    style={{ background: "transparent", border: `1px solid ${T.rose}`, color: T.rose, borderRadius: 6, padding: "4px 7px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
                  >✕</button>
                </div>
                <Slider label="Valor Alvo (€)" value={g.alvo} min={500} max={50000} step={250} onChange={v => updateExtraGoal(g.id, { alvo: v })} fmtFn={ff} color={T.cyan} />
                <Slider label={`Alocação Mensal (${ff(sal * g.pctMensal)}/mês)`} value={g.pctMensal} min={0.01} max={0.30} step={0.01} onChange={v => updateExtraGoal(g.id, { pctMensal: v })} fmtFn={pp} color={T.violet} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ background: T.bgInput, borderRadius: 12, padding: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Slider label="Despesa Mensal Desejada na Reforma FIRE (s/ Casa)" value={fire_desp} min={400} max={4000} step={50} onChange={setFireDesp} fmtFn={v => `${ff(v)} (Alvo: ${fmt(v * 300)})`} color={T.rose} />
        <Slider label="Despesa Mensal Desejada na Reforma FIRE (c/ Casa)" value={fire_desp2} min={300} max={3500} step={50} onChange={setFireDesp2} fmtFn={v => `${ff(v)} (Alvo: ${fmt(v * 300)})`} color={T.rose} />
      </div>
    </div>
  );
}
