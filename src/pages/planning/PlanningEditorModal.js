import React from "react";
import { Card, Slider, InfoTip } from "../../components/ui";
import VeltroTabs from "../../components/VeltroTabs";
import DarkDropdown from "../../components/DarkDropdown";
import useModalA11y from "../../hooks/useModalA11y";
import { T as THEME, withAlpha } from "../../theme";
import { ff, fmt, pp, MO, mLabel } from "../../engine";

export default function PlanningEditorModal({
  T,
  activePhaseEdit,
  cCyan,
  cOrange,
  cRose,
  cSub,
  cText,
  cViolet,
  cYellow,
  ca_f3,
  car_f1,
  car_f2,
  car_sub_hi,
  car_sub_lo,
  car_t,
  casa_f1,
  casa_f2,
  casa_obj_pct,
  casa_sub_f3,
  casa_sub_f4,
  casa_v,
  crypto_m,
  crypto_ret,
  crypto_until_m,
  cs_f3,
  cs_f4,
  desp,
  editorTab,
  effectiveCarT,
  effectiveCasaPct,
  effectiveCasaV,
  effectiveFmT,
  effectiveSalGrowthAnchorYm,
  extraGoals,
  f1_end_m,
  f2_end_m,
  f3_end_m,
  fire_desp,
  fire_desp2,
  fm_26,
  fm_f1,
  fm_f2,
  fm_f2_thresh,
  fm_sub,
  fm_t,
  goalLabels,
  grow,
  grow_f1,
  grow_f2,
  grow_f3,
  grow_f4,
  numFases,
  plan,
  planStartMonth,
  planStartYear,
  sal,
  salGrowthAnchorYm,
  sal_novo,
  sal_novo_inicio,
  savePlanWithLog,
  saveStatus,
  setActivePhaseEdit,
  setCaF3,
  setCarF1,
  setCarF2,
  setCarSubLo,
  setCarT,
  setCasaF1,
  setCasaF2,
  setCasaObjPct,
  setCasaSubF3,
  setCasaSubF4,
  setCasaV,
  setCryptoM,
  setCryptoRet,
  setCryptoUntilM,
  setCsF3,
  setCsF4,
  setDesp,
  setEditorTab,
  setExtraGoals,
  setF1EndM,
  setF2EndM,
  setF3EndM,
  setFireDesp,
  setFireDesp2,
  setFm26,
  setFmF1,
  setFmF2,
  setFmF2Thresh,
  setFmSub,
  setFmT,
  setGoalLabels,
  setGrow,
  setGrowF1,
  setGrowF2,
  setGrowF3,
  setGrowF4,
  setNumFases,
  setPlanStartMonth,
  setPlanStartYear,
  setSal,
  setSalNovo,
  setSalNovoInicio,
  setShowSliders,
  setSpPct,
  setSpRet,
  setSubMes1,
  setSubMes2,
  setSubVal,
  slidersDialogProps,
  sp_pct,
  sp_ret,
  sub_mes_1,
  sub_mes_2,
  sub_val,
  usarAno2026,
}) {
  const { dialogProps: localDialogProps } = useModalA11y(!slidersDialogProps, () => setShowSliders?.(false), { autoFocus: false });
  const modalDialogProps = slidersDialogProps || localDialogProps;
  return (
  <div className="veltro-modal-backdrop" style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", zIndex: 3000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={() => setShowSliders(false)}>
  <div {...modalDialogProps} aria-label="Editor do Plano e Regras" style={{ width: "min(1040px, 95vw)", maxHeight: "88vh", display: "flex", flexDirection: "column", outline: "none" }} onClick={e => e.stopPropagation()}>
  <Card style={{ padding: 24, border: `1px solid ${withAlpha(cCyan, 31)}`, width: "100%", maxHeight: "88vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 14, paddingBottom: 12, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
      <div>
        <div className="sec-title" style={{ color: cCyan, marginBottom: 4 }}>⚙️ Editor do Plano & Regras</div>
        <VeltroTabs
          size="sm"
          active={editorTab}
          onChange={setEditorTab}
          style={{ marginTop: 8 }}
          tabs={[
            { id: "rendimento", label: "1. Rendimento & Subsídios" },
            { id: "metas", label: "2. Metas & Objetivos" },
            { id: "investimentos", label: "3. S&P 500 & Cripto" },
            { id: "fases", label: "4. Fases & Regras" },
          ]}
        />
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button type="button" aria-label="Fechar editor do plano" className="tab-btn" onClick={() => setShowSliders(false)}>✕ Fechar</button>
      </div>
    </div>
    <div style={{ flex: 1, overflowY: "auto", paddingRight: 6 }}>
    {editorTab === "fases" && (<>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16, marginBottom: 20, paddingBottom: 16, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
      <div>
        <div style={{ fontSize: 11, color: cSub }}>
          Escolhe um perfil base ou ajusta os parâmetros nos separadores acima e clica em <strong style={{ color: cText }}>Guardar como Meu Plano Oficial</strong>.
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          className="tab-btn"
          onClick={() => {
            setFmT(10000); setCarT(8000); setCasaV(220000); setCasaObjPct(0.15);
            setSpPct(0.10); setCryptoM(0); setCryptoUntilM(0);
            setFm26(0.30); setFmF1(0.45); setCarF1(0.05); setCasaF1(0.05);
          }}
        >🛡️ Perfil Conservador (Sem Cripto)</button>
        <button
          className="tab-btn"
          onClick={() => {
            setSal(1250); setGrow(0.02); setDesp(500);
            setSpPct(0.10); setSpRet(0.10); setCryptoM(250); setCryptoUntilM(9); setCryptoRet(0);
            setFmT(15000); setCarT(10000); setCasaV(300000); setCasaObjPct(0.13);
            setFm26(0.20); setFmF1(0.40); setFmF2(0.20); setFmSub(0.80);
            setCaF3(0.15); setCsF3(0.20); setCsF4(0.35);
          }}
        >⚡ Perfil Equilibrado (Veltro Base)</button>
        <button
          className="tab-btn"
          onClick={() => {
            setSpPct(0.20); setCryptoM(150); setCryptoUntilM(36);
            setFmT(9000); setCarT(5000); setCasaObjPct(0.10);
            setCsF4(0.40);
          }}
        >🚀 Perfil FIRE Agressivo</button>
        <button
          className="tab-btn cyan on"
          disabled={saveStatus === "saving"}
          onClick={() => savePlanWithLog({
            numFases, usarAno2026, goalLabels,
            planStartYear: Number(planStartYear), planStartMonth: Number(planStartMonth),
            extraGoals, f1_end_m: Number(f1_end_m), f2_end_m: Number(f2_end_m), f3_end_m: Number(f3_end_m),
            sal, grow, grow_f1, grow_f2, grow_f3, grow_f4, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret,
            fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub,
            car_t: effectiveCarT, ca_f3,
            casa_v: effectiveCasaV, cs_f3, cs_f4,
            fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct,
            car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
            sal_novo, sal_novo_inicio, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2,
          })}
        >
          {saveStatus === "saving" ? "A guardar…" : saveStatus === "saved" ? "✓ Plano Oficial Guardado!" : "💾 Guardar como Meu Plano Oficial"}
        </button>
      </div>
    </div>

    {/* BARRA DE ESCOLHA DO NÚMERO DE FASES (1 A 4), DATA DE INÍCIO & OBJETIVOS */}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 0.75fr 1.25fr", gap: 16, marginBottom: 14 }}>
      <div style={{ background: "rgba(255,255,255,0.03)", padding: 14, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)" }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase", marginBottom: 8 }}>
          🔢 Quantas Fases queres no teu Plano?
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[
            { n: 1, l: "1 Fase (Linear Simples)" },
            { n: 2, l: "2 Fases" },
            { n: 3, l: "3 Fases" },
            { n: 4, l: "4 Fases (Progressivo)" },
          ].map(opt => (
            <button
              key={opt.n}
              className={`tab-btn cyan ${numFases === opt.n ? "on" : ""}`}
              style={{ padding: "6px 12px", fontSize: 10 }}
              onClick={() => setNumFases(opt.n)}
            >{opt.l}</button>
          ))}
        </div>
      </div>

      <div style={{ background: "rgba(255,255,255,0.03)", padding: 14, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)" }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: THEME.teal, textTransform: "uppercase", marginBottom: 8 }}>
          📅 Início do Plano (Mês #1 = {mLabel(1, planStartYear, planStartMonth)})
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <DarkDropdown
            value={planStartMonth}
            onChange={v => setPlanStartMonth(Number(v))}
            T={T}
            options={MO.map((mName, idx) => ({ value: idx + 1, label: `${idx + 1} — ${mName}` }))}
            buttonStyle={{ padding: "6px 8px", fontSize: 11, fontWeight: 700 }}
          />
          <input
            type="number" min={2020} max={2040} value={planStartYear}
            onChange={e => setPlanStartYear(Number(e.target.value))}
            style={{ background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.12)", color: cCyan, borderRadius: 8, padding: "6px 8px", fontSize: 12, fontWeight: 800 }}
          />
        </div>
      </div>

      <div style={{ background: "rgba(255,255,255,0.03)", padding: 14, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)" }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: cYellow, textTransform: "uppercase", marginBottom: 8 }}>
          🎯 Objetivos Principais (Ativar / Remover / Renomear)
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {[
            { k: "fm", c: cCyan },
            { k: "car", c: cOrange },
            { k: "cas", c: cYellow },
          ].map(({ k, c }) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 4, background: "rgba(0,0,0,0.35)", padding: "5px 8px", borderRadius: 8, border: `1px solid ${goalLabels[k].ativo ? c + "50" : "rgba(255,255,255,0.08)"}` }}>
              <input
                value={goalLabels[k].icon}
                onChange={e => setGoalLabels(p => ({ ...p, [k]: { ...p[k], icon: e.target.value } }))}
                style={{ width: 26, background: "transparent", border: "none", color: cText, fontSize: 13, textAlign: "center" }}
              />
              <input
                value={goalLabels[k].nome}
                disabled={!goalLabels[k].ativo}
                onChange={e => setGoalLabels(p => ({ ...p, [k]: { ...p[k], nome: e.target.value } }))}
                style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", color: goalLabels[k].ativo ? cText : cSub, fontSize: 11, fontWeight: 700 }}
              />
              <button
                onClick={() => setGoalLabels(p => ({ ...p, [k]: { ...p[k], ativo: !p[k].ativo } }))}
                title={goalLabels[k].ativo ? "Remover este objetivo" : "Ativar este objetivo"}
                style={{ background: "transparent", border: "none", color: goalLabels[k].ativo ? cRose : THEME.teal, fontSize: 10, fontWeight: 900, cursor: "pointer" }}
              >
                {goalLabels[k].ativo ? "✕" : "+"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
    </>)}

    {/* ALTERAÇÃO SALARIAL FUTURA & SUBSÍDIOS */}
    {editorTab === "rendimento" && (
    <div style={{ background: "rgba(255,255,255,0.02)", border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 14, marginBottom: 18 }}>
      <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase", marginBottom: 10 }}>
        📅 Alteração Salarial Futura & Subsídios (Opcional)
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <div>
          <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Novo Salário Líquido (€)</div>
          <input type="number" min={0} step={10} placeholder="ex: 1380" value={sal_novo || ""} onChange={e => setSalNovo(Number(e.target.value) || 0)} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
        </div>
        <div>
          <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Início (AAAA-MM)</div>
          <input type="text" placeholder="ex: 2027-01" value={sal_novo_inicio} onChange={e => setSalNovoInicio(e.target.value.trim())} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
        </div>
        <div>
          <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Valor Líquido Subsídio (€)</div>
          <input type="number" min={0} step={10} placeholder="0 = igual ao salário" value={sub_val || ""} onChange={e => setSubVal(Number(e.target.value) || 0)} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
        </div>
        <div>
          <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Mês Subsídio 1 (1–12)</div>
          <input type="number" min={1} max={12} value={sub_mes_1} onChange={e => setSubMes1(Math.min(12, Math.max(1, Number(e.target.value) || 7)))} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
        </div>
        <div>
          <div style={{ fontSize: 10, color: THEME.textMuted, marginBottom: 4 }}>Mês Subsídio 2 (1–12)</div>
          <input type="number" min={1} max={12} value={sub_mes_2} onChange={e => setSubMes2(Math.min(12, Math.max(1, Number(e.target.value) || 12)))} style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: `1px solid ${THEME.border}`, background: THEME.bgInput, color: THEME.text, fontSize: 12 }} />
        </div>
      </div>
    </div>
    )}

    {/* OBJETIVOS EXTRA ILIMITADOS NO CONSTRUTOR */}
    {editorTab === "metas" && (
    <div style={{ background: "rgba(255,255,255,0.02)", border: `1px dashed ${withAlpha(cCyan, 25)}`, borderRadius: 12, padding: 14, marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase" }}>
          ➕ Objetivos Extra Personalizados ({extraGoals.length}) — Além dos 3 Principais
        </div>
        <button
          className="tab-btn cyan on"
          style={{ padding: "6px 12px", fontSize: 10 }}
          onClick={() => setExtraGoals(prev => [...prev, { id: `extra_${Date.now()}`, icon: "🎯", nome: `Objetivo #${prev.length + 1}`, alvo: 3000, pctMensal: 0.05, pctF1: 0.05, pctF2: 0.05, pctF3: 0.05, pctF4: 0.05 }])}
        >
          + Adicionar Novo Objetivo
        </button>
      </div>
      {extraGoals.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginTop: 12 }}>
          {extraGoals.map(g => (
            <div key={g.id} style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: 12 }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                <input
                  value={g.icon}
                  onChange={e => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, icon: e.target.value } : x))}
                  style={{ width: 32, background: "rgba(255,255,255,0.05)", border: "none", borderRadius: 6, textAlign: "center", color: cText, fontSize: 14 }}
                />
                <input
                  value={g.nome}
                  onChange={e => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, nome: e.target.value } : x))}
                  style={{ flex: 1, minWidth: 0, background: "rgba(255,255,255,0.05)", border: "none", borderRadius: 6, padding: "4px 8px", color: cText, fontSize: 11, fontWeight: 700 }}
                />
                <button
                  type="button"
                  aria-label={`Remover objetivo extra ${g.nome || ""}`}
                  onClick={() => setExtraGoals(prev => prev.filter(x => x.id !== g.id))}
                  style={{ background: "transparent", border: `1px solid ${cRose}`, color: cRose, borderRadius: 6, padding: "2px 6px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
                >✕</button>
              </div>
              <Slider label="Valor Alvo (€)" value={g.alvo} min={500} max={50000} step={250} onChange={v => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, alvo: v } : x))} fmtFn={ff} color={cCyan} />
              <Slider label={`Alocação base (${ff(sal * g.pctMensal)}/mês)`} value={g.pctMensal} min={0.01} max={0.30} step={0.01} onChange={v => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, pctMensal: v, pctF1: v, pctF2: v, pctF3: v, pctF4: v } : x))} fmtFn={pp} color={THEME.teal} />
            </div>
          ))}
        </div>
      )}
    </div>
    )}

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18, marginBottom: 20 }}>
      {editorTab === "rendimento" && (
      <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: cCyan, textTransform: "uppercase", marginBottom: 12 }}>Rendimento & Despesa Base</div>
        <Slider label="Salário Base Líquido" value={sal} min={600} max={8000} step={25} onChange={setSal} fmtFn={ff} color={cCyan} />
        <Slider label="Crescimento Salarial/Ano (Global)" value={grow} min={0} max={0.12} step={0.005} onChange={setGrow} fmtFn={pp} color={cCyan} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginTop: 6 }}>
          <Slider label="Cresc. F1" value={grow_f1} min={0} max={0.12} step={0.005} onChange={setGrowF1} fmtFn={pp} color={cCyan} />
          <Slider label="Cresc. F2" value={grow_f2} min={0} max={0.12} step={0.005} onChange={setGrowF2} fmtFn={pp} color={cViolet} />
          <Slider label="Cresc. F3" value={grow_f3} min={0} max={0.12} step={0.005} onChange={setGrowF3} fmtFn={pp} color={cOrange} />
          <Slider label="Cresc. F4" value={grow_f4} min={0} max={0.12} step={0.005} onChange={setGrowF4} fmtFn={pp} color={cYellow} />
        </div>
        <Slider label="Despesas Operacionais Alvo" value={desp} min={250} max={4000} step={25} onChange={setDesp} fmtFn={ff} color={cRose} />
        <Slider label="Despesa Mensal no FIRE (s/ Casa)" value={fire_desp} min={400} max={4000} step={50} onChange={setFireDesp} fmtFn={ff} color={cRose} />
        <Slider label="Despesa Mensal no FIRE (c/ Casa)" value={fire_desp2} min={300} max={3500} step={50} onChange={setFireDesp2} fmtFn={ff} color={cRose} />
      </div>
      )}

      {editorTab === "investimentos" && (
      <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: cOrange, textTransform: "uppercase", marginBottom: 12 }}>S&P 500 & Horizonte Cripto</div>
        <Slider label="Aporte S&P 500 (% Salário)" value={sp_pct} min={0.00} max={0.50} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
        <Slider label="Retorno Anual S&P 500" value={sp_ret} min={0.03} max={0.15} step={0.005} onChange={setSpRet} fmtFn={pp} color={cOrange} />
        <Slider label="Aporte Mensal Cripto (€)" value={crypto_m} min={0} max={1000} step={25} onChange={setCryptoM} fmtFn={ff} color={cViolet} />
        <Slider
          label={`Investir em Cripto até Mês #${crypto_until_m} (${crypto_until_m === 0 ? "Nunca" : mLabel(crypto_until_m, planStartYear, planStartMonth)})`}
          value={crypto_until_m}
          min={0}
          max={120}
          step={1}
          onChange={setCryptoUntilM}
          fmtFn={v => v === 0 ? "0m (Off)" : `Mês ${v} (${mLabel(v, planStartYear, planStartMonth)})`}
          color={cViolet}
        />
        <Slider label="Crescimento Anual Cripto" value={crypto_ret} min={0} max={0.20} step={0.01} onChange={setCryptoRet} fmtFn={pp} color={cViolet} />
      </div>
      )}

      {editorTab === "metas" && (
      <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: cYellow, textTransform: "uppercase", marginBottom: 12 }}>Metas Patrimoniais (0 € = Desativar)</div>
        <Slider label="Meta Fundo de Maneio" value={fm_t} min={0} max={40000} step={500} onChange={setFmT} fmtFn={ff} color={cYellow} />
        <Slider label="Meta Poupança Veículo" value={car_t} min={0} max={40000} step={500} onChange={setCarT} fmtFn={ff} color={cYellow} />
        <Slider label="Valor Total do Imóvel" value={casa_v} min={0} max={800000} step={10000} onChange={setCasaV} fmtFn={v => `€${(v / 1000).toFixed(0)}k`} color={cYellow} />
        <Slider label={`Entrada + Impostos Casa (${ff(casa_v * casa_obj_pct)})`} value={casa_obj_pct} min={0.05} max={0.40} step={0.01} onChange={setCasaObjPct} fmtFn={pp} color={cYellow} />
      </div>
      )}

      {editorTab === "fases" && (
      <div style={{ background: "rgba(255,255,255,0.02)", padding: 16, borderRadius: 12, border: "1px solid rgba(255,255,255,0.05)" }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: cViolet, textTransform: "uppercase", marginBottom: 12 }}>Gatilhos de Fim de Fase & Subsídios</div>
        <Slider label="Passar da Fase 1 → 2 (% do FM)" value={fm_f2_thresh} min={0.20} max={0.95} step={0.01} onChange={setFmF2Thresh} fmtFn={pp} color={cViolet} />
        <Slider label="Subsídios Férias/Natal → FM %" value={fm_sub} min={0.00} max={1.00} step={0.05} onChange={setFmSub} fmtFn={pp} color={cCyan} />
        <Slider label="Alocação FM no Ano 2026 (%)" value={fm_26} min={0.00} max={0.60} step={0.05} onChange={setFm26} fmtFn={pp} color={cYellow} />
        {numFases >= 2 && (
          <Slider
            label={`Fim Fase 1 (${f1_end_m === 0 ? "Por Meta" : `Mês #${f1_end_m}`})`}
            value={f1_end_m} min={0} max={120} step={1} onChange={setF1EndM}
            fmtFn={v => v === 0 ? "Auto (Meta)" : mLabel(v, planStartYear, planStartMonth)}
            color={cCyan}
          />
        )}
        {numFases >= 3 && (
          <Slider
            label={`Fim Fase 2 (${f2_end_m === 0 ? "Por Meta" : `Mês #${f2_end_m}`})`}
            value={f2_end_m} min={0} max={180} step={1} onChange={setF2EndM}
            fmtFn={v => v === 0 ? "Auto (Meta)" : mLabel(v, planStartYear, planStartMonth)}
            color={THEME.teal}
          />
        )}
        {numFases === 4 && (
          <Slider
            label={`Fim Fase 3 (${f3_end_m === 0 ? "Por Meta" : `Mês #${f3_end_m}`})`}
            value={f3_end_m} min={0} max={240} step={1} onChange={setF3EndM}
            fmtFn={v => v === 0 ? "Auto (Meta)" : mLabel(v, planStartYear, planStartMonth)}
            color={cOrange}
          />
        )}
      </div>
      )}
    </div>

    {editorTab === "fases" && (() => {
      const saveCapPct = sal > 0 ? Math.max(0, (sal - desp) / sal) : 0;
      const extraSum = (fNum) => (extraGoals || []).reduce((s, g) => s + (Number(g[`pctF${fNum}`] ?? g.pctMensal ?? 0) || 0), 0);
      const s1 = fm_f1 + car_f1 + casa_f1 + extraSum(1) + sp_pct;
      const s2 = fm_f2 + car_f2 + casa_f2 + extraSum(2) + sp_pct;
      const s3 = ca_f3 + cs_f3 + extraSum(3) + sp_pct;
      const s4 = cs_f4 + extraSum(4) + sp_pct;
      const renderAlert = (total) => {
        if (total > 1.0001) {
          return (
            <div style={{ marginTop: 8, fontSize: 10, fontWeight: 700, color: cRose, background: `${withAlpha(cRose, 9)}`, border: `1px solid ${withAlpha(cRose, 31)}`, borderRadius: 7, padding: "6px 9px" }}>
              🚨 Alocação &gt; 100%: excede {pp(total - 1)} ({ff(sal * (total - 1))}/mês).
            </div>
          );
        }
        if (total > saveCapPct + 0.0001) {
          return (
            <div style={{ marginTop: 8, fontSize: 10, fontWeight: 700, color: cYellow, background: `${withAlpha(cYellow, 9)}`, border: `1px solid ${withAlpha(cYellow, 31)}`, borderRadius: 7, padding: "6px 9px" }}>
              ⚠️ Excede poupança disponível ({pp(saveCapPct)}) em {pp(total - saveCapPct)} ({ff(sal * (total - saveCapPct))}/mês).
            </div>
          );
        }
        return null;
      };
      const renderExtraInPhase = (fNum, fKey, color) => (extraGoals || []).map(g => (
        <Slider
          key={`${g.id}_${fKey}`}
          label={`${g.icon} ${g.nome} %`}
          value={Number(g[fKey] ?? g.pctMensal ?? 0)}
          min={0} max={0.30} step={0.01}
          onChange={v => setExtraGoals(prev => prev.map(x => x.id === g.id ? { ...x, [fKey]: v } : x))}
          fmtFn={pp} color={color}
        />
      ));
      const phaseInfo = {
        0: {
          title: "FASE 0 · Ano de Arranque (2026)",
          when: "Termina automaticamente em Dez 2026 (entra na Fase 1 em Jan 2027).",
          why: "Ano inicial de estabilização: combina o aporte em Cripto com construção gradual do Fundo de Maneio antes dos subsídios completos.",
        },
        1: {
          title: "FASE 1 · Construção Base",
          when: f1_end_m > 0 ? `Termina no Mês #${f1_end_m} (${mLabel(f1_end_m, planStartYear, planStartMonth)}).` : `Termina quando Fundo de Maneio atingir ${pp(fm_f2_thresh)} (${ff(effectiveFmT * fm_f2_thresh)}).`,
          why: "Prioridade máxima na reserva de emergência (FM) mantendo o aporte base no S&P 500. Ao atingir o gatilho, liberta esforço para acelerar Carro e Casa.",
        },
        2: {
          title: "FASE 2 · Transição de Objetivos",
          when: f2_end_m > 0 ? `Termina no Mês #${f2_end_m} (${mLabel(f2_end_m, planStartYear, planStartMonth)}).` : `Termina quando Fundo de Maneio atingir 100% (${ff(effectiveFmT)}) · Previsto: ${plan.ms?.fm?.date ?? "—"}.`,
          why: "Reduz o ritmo no FM e sobe os aportes para Poupança Veículo e Entrada Imóvel em simultâneo.",
        },
        3: {
          title: "FASE 3 · Foco Veículo & Imóvel",
          when: f3_end_m > 0 ? `Termina no Mês #${f3_end_m} (${mLabel(f3_end_m, planStartYear, planStartMonth)}).` : `Termina quando Poupança Veículo atingir 100% (${ff(effectiveCarT)}) · Previsto: ${plan.ms?.car?.date ?? "—"}.`,
          why: "Com o Fundo de Maneio completo, 100% do esforço disponível vai para concluir o Veículo e acelerar a Entrada do Imóvel.",
        },
        4: {
          title: "FASE 4 · Entrada Imóvel & FIRE",
          when: `Entrada Imóvel 100% (${ff(effectiveCasaV * effectiveCasaPct)}) · Previsto: ${plan.ms?.cas?.date ?? "—"}.`,
          why: "Após concluir o Imóvel, todo o excedente passa a alimentar a acumulação patrimonial pura (S&P 500 / FIRE).",
        },
      }[activePhaseEdit] || {};

      return (
        <div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
            {[
              { n: 0, l: "Fase 0 · Arranque (2026)" },
              { n: 1, l: "Fase 1 · Construção Base" },
              { n: 2, l: "Fase 2 · Transição FM" },
              { n: 3, l: "Fase 3 · Foco Carro & Casa" },
              { n: 4, l: "Fase 4 · Imóvel & FIRE" },
            ].map(p => (
              <button
                key={p.n}
                className={`tab-btn ${activePhaseEdit === p.n ? "cyan on" : ""}`}
                onClick={() => setActivePhaseEdit(p.n)}
                style={{ fontSize: 11, padding: "6px 12px" }}
              >
                {p.l}
              </button>
            ))}
          </div>

          <div style={{ background: "rgba(0,245,212,0.04)", border: `1px solid ${withAlpha(cCyan, 21)}`, borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: cCyan, marginBottom: 4 }}>{phaseInfo.title}</div>
            <div style={{ fontSize: 11, color: cText, marginBottom: 3 }}><strong>Quando termina:</strong> {phaseInfo.when}</div>
            <div style={{ fontSize: 11, color: cSub, lineHeight: 1.45 }}><strong>Porquê / Regra:</strong> {phaseInfo.why}</div>
          </div>

          {activePhaseEdit === 0 && (
            <div style={{ background: "rgba(255,255,255,0.02)", padding: 14, borderRadius: 10, border: `1px solid ${withAlpha(cYellow, 25)}` }}>
              <Slider label="Alocação FM no Ano 2026 (%)" value={fm_26} min={0.00} max={0.60} step={0.05} onChange={setFm26} fmtFn={pp} color={cYellow} />
              <Slider label="Subsídios Férias/Natal → FM % (a partir de 2027)" value={fm_sub} min={0.00} max={1.00} step={0.05} onChange={setFmSub} fmtFn={pp} color={cCyan} />
            </div>
          )}

          <div style={{ display: activePhaseEdit === 0 ? "none" : "grid", gridTemplateColumns: "1fr", gap: 16 }}>
          <div style={{ display: activePhaseEdit === 1 ? "block" : "none", background: "rgba(0,245,212,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${withAlpha(s1 > 1.0001 ? cRose : s1 > saveCapPct + 0.0001 ? cYellow : cCyan, 25)}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: cCyan }}>FASE 1 · Construção Base</span>
              <span style={{ fontSize: 10, fontWeight: 800, color: s1 > 1.0001 ? cRose : s1 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s1)}</span>
            </div>
            <Slider label="Fundo Maneio %" value={fm_f1} min={0.00} max={0.60} step={0.05} onChange={setFmF1} fmtFn={pp} color={cCyan} />
            <Slider label="Meta Carro %" value={car_f1} min={0.00} max={0.40} step={0.05} onChange={setCarF1} fmtFn={pp} color={cCyan} />
            <Slider label="Meta Casa %" value={casa_f1} min={0.00} max={0.40} step={0.05} onChange={setCasaF1} fmtFn={pp} color={cCyan} />
            {renderExtraInPhase(1, "pctF1", THEME.teal)}
            <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
            {renderAlert(s1)}
          </div>
          <div style={{ display: activePhaseEdit === 2 ? "block" : "none", background: "rgba(0,245,212,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${withAlpha(s2 > 1.0001 ? cRose : s2 > saveCapPct + 0.0001 ? cYellow : cCyan, 25)}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: cCyan }}>FASE 2 · Transição FM</span>
              <span style={{ fontSize: 10, fontWeight: 800, color: s2 > 1.0001 ? cRose : s2 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s2)}</span>
            </div>
            <Slider label="Fundo Maneio %" value={fm_f2} min={0.00} max={0.50} step={0.05} onChange={setFmF2} fmtFn={pp} color={cCyan} />
            <Slider label="Meta Carro %" value={car_f2} min={0.00} max={0.40} step={0.05} onChange={setCarF2} fmtFn={pp} color={cCyan} />
            <Slider label="Meta Casa %" value={casa_f2} min={0.00} max={0.40} step={0.05} onChange={setCasaF2} fmtFn={pp} color={cCyan} />
            {renderExtraInPhase(2, "pctF2", THEME.teal)}
            <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
            {renderAlert(s2)}
          </div>
          <div style={{ display: activePhaseEdit === 3 ? "block" : "none", background: "rgba(251,146,60,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${withAlpha(s3 > 1.0001 ? cRose : s3 > saveCapPct + 0.0001 ? cYellow : cOrange, 25)}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: cOrange }}>FASE 3 · Foco Carro & Casa</span>
              <span style={{ fontSize: 10, fontWeight: 800, color: s3 > 1.0001 ? cRose : s3 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s3)}</span>
            </div>
            <Slider label="Meta Carro %" value={ca_f3} min={0.00} max={0.50} step={0.05} onChange={setCaF3} fmtFn={pp} color={cOrange} />
            <Slider label="Meta Casa %" value={cs_f3} min={0.00} max={0.50} step={0.05} onChange={setCsF3} fmtFn={pp} color={cOrange} />
            {renderExtraInPhase(3, "pctF3", THEME.teal)}
            <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
            <Slider label="Subsídio → Carro %" value={car_sub_lo} min={0.00} max={1.00} step={0.05} onChange={setCarSubLo} fmtFn={pp} color={cOrange} />
            <Slider label="Subsídio → Casa %" value={casa_sub_f3} min={0.00} max={1.00} step={0.05} onChange={setCasaSubF3} fmtFn={pp} color={cOrange} />
            {renderAlert(s3)}
          </div>
          <div style={{ display: activePhaseEdit === 4 ? "block" : "none", background: "rgba(244,63,94,0.04)", padding: 14, borderRadius: 10, border: `1px solid ${withAlpha(s4 > 1.0001 ? cRose : s4 > saveCapPct + 0.0001 ? cYellow : cRose, 25)}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: cRose }}>FASE 4 · Entrada Imóvel</span>
              <span style={{ fontSize: 10, fontWeight: 800, color: s4 > 1.0001 ? cRose : s4 > saveCapPct + 0.0001 ? cYellow : cText }}>Soma: {pp(s4)}</span>
            </div>
            <Slider label="Meta Casa %" value={cs_f4} min={0.00} max={0.70} step={0.05} onChange={setCsF4} fmtFn={pp} color={cRose} />
            {renderExtraInPhase(4, "pctF4", THEME.teal)}
            <Slider label="📈 ETF S&P 500 %" value={sp_pct} min={0.00} max={0.60} step={0.01} onChange={setSpPct} fmtFn={pp} color={cOrange} />
            <Slider label="Subsídio → Casa %" value={casa_sub_f4} min={0.00} max={1.00} step={0.05} onChange={setCasaSubF4} fmtFn={pp} color={cRose} />
            {renderAlert(s4)}
          </div>
        </div>
        </div>
      );
    })()}
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, paddingTop: 12, marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", fontSize: 11, color: cSub }}>
      <div>
        Marcos previstos: <strong style={{ color: cText }}>FM 100%:</strong> {plan.ms?.fm?.date ?? "—"} · <strong style={{ color: cText }}>Veículo:</strong> {plan.ms?.car?.date ?? "—"} · <strong style={{ color: cText }}>Imóvel:</strong> {plan.ms?.cas?.date ?? "—"}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button
          className="tab-btn cyan on"
          disabled={saveStatus === "saving"}
          onClick={() => savePlanWithLog({
            numFases, usarAno2026, goalLabels,
            planStartYear: Number(planStartYear), planStartMonth: Number(planStartMonth),
            extraGoals, f1_end_m: Number(f1_end_m), f2_end_m: Number(f2_end_m), f3_end_m: Number(f3_end_m),
            sal, grow, grow_f1, grow_f2, grow_f3, grow_f4, desp, sp_pct, sp_ret, crypto_m, crypto_until_m, crypto_ret,
            fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub,
            car_t: effectiveCarT, ca_f3,
            casa_v: effectiveCasaV, cs_f3, cs_f4,
            fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct,
            car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
            sal_novo, sal_novo_inicio, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, sub_val, sub_mes_1, sub_mes_2,
          })}
        >
          {saveStatus === "saving" ? "A guardar…" : saveStatus === "saved" ? "✓ Guardado!" : "💾 Guardar Plano Oficial"}
        </button>
        <button className="tab-btn" onClick={() => setShowSliders(false)}>Fechar</button>
      </div>
    </div>
  </Card>
  </div>
  </div>
  );
}
