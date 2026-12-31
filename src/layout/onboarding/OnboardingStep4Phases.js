import { ff, fmt, pp, mLabel } from "../../engine";
import { withAlpha } from "../../theme";
import { Slider } from "../../components/ui";

export default function OnboardingStep4Phases({
  T,
  numFases,
  setNumFases,
  goalLabels,
  extraGoals,
  extraPctFor,
  updateExtraGoal,
  effectiveFmT,
  effectiveCarT,
  effectiveEtfPct,
  setInvestEtf,
  setSpPct,
  sal,
  desp,
  planStartYear,
  planStartMonth,
  previewPlan,
  fm_f1,
  setFmF1,
  car_f1,
  setCarF1,
  casa_f1,
  setCasaF1,
  f1_end_m,
  setF1EndM,
  fm_f2_thresh,
  setFmF2Thresh,
  fm_f2,
  setFmF2,
  car_f2,
  setCarF2,
  ca_f3,
  setCaF3,
  cs_f3,
  setCsF3,
  cs_f4,
  setCsF4,
  casa_f2,
  setCasaF2,
  f2_end_m,
  setF2EndM,
  fm_sub,
  setFmSub,
  f3_end_m,
  setF3EndM,
  car_sub_hi,
  setCarSubHi,
  casa_sub_f4,
  setCasaSubF4,
}) {
  const totalF1 = (goalLabels.fm.ativo ? fm_f1 : 0) + (goalLabels.car.ativo ? car_f1 : 0) + (goalLabels.cas.ativo ? casa_f1 : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 1), 0) + effectiveEtfPct;
  const totalF2 = (numFases === 4 && goalLabels.fm.ativo ? fm_f2 : 0) + (goalLabels.car.ativo ? (numFases === 4 ? car_f2 : ca_f3) : 0) + (goalLabels.cas.ativo ? (numFases === 2 ? cs_f4 : numFases === 3 ? cs_f3 : casa_f2) : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 2), 0) + effectiveEtfPct;
  const totalF3 = (numFases === 4 && goalLabels.car.ativo ? ca_f3 : 0) + (goalLabels.cas.ativo ? (numFases === 3 ? cs_f4 : cs_f3) : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 3), 0) + effectiveEtfPct;
  const totalF4 = (goalLabels.cas.ativo ? cs_f4 : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 4), 0) + effectiveEtfPct;

  const saveCapPct = sal > 0 ? Math.max(0, (sal - desp) / sal) : 0;
  const renderPhaseAlert = (total) => {
    if (total > 1.0001) {
      return (
        <div style={{ fontSize: 10, fontWeight: 700, color: T.rose, background: `${withAlpha(T.rose, 9)}`, border: `1px solid ${withAlpha(T.rose, 33)}`, borderRadius: 6, padding: "5px 8px", lineHeight: 1.35 }}>
          🚨 Alocação acima de 100%: excede {pp(total - 1)} ({ff(sal * (total - 1))}/mês).
        </div>
      );
    }
    if (total > saveCapPct + 0.0001) {
      return (
        <div style={{ fontSize: 10, fontWeight: 700, color: T.amber, background: `${withAlpha(T.amber, 9)}`, border: `1px solid ${withAlpha(T.amber, 33)}`, borderRadius: 6, padding: "5px 8px", lineHeight: 1.35 }}>
          ⚠️ Excede a tua capacidade de poupança ({pp(saveCapPct)}) em {pp(total - saveCapPct)} ({ff(sal * (total - saveCapPct))}/mês).
        </div>
      );
    }
    return null;
  };

  const renderExtraSliders = (faseNum, faseKey) => extraGoals.map(g => (
    <Slider
      key={`${g.id}_${faseKey}`}
      label={`${g.icon} ${g.nome} %`}
      value={extraPctFor(g, faseNum)}
      min={0} max={0.30} step={0.01}
      onChange={v => updateExtraGoal(g.id, { [faseKey]: v })}
      fmtFn={pp}
      color={T.violet}
    />
  ));

  const renderEtfSlider = (accentColor) => (
    <Slider
      label="📈 ETF S&P 500 %"
      value={effectiveEtfPct}
      min={0} max={0.60} step={0.01}
      onChange={v => { setInvestEtf(v > 0); setSpPct(v); }}
      fmtFn={pp}
      color={accentColor}
    />
  );

  const forecastCards = [
    { label: `${goalLabels.fm.icon} ${goalLabels.fm.nome}`, value: !goalLabels.fm.ativo ? "Removido" : `${previewPlan.ms?.fm?.date ?? "—"} (${ff(effectiveFmT)})`, color: T.text },
    { label: `${goalLabels.car.icon} ${goalLabels.car.nome}`, value: !goalLabels.car.ativo ? "Removido" : `${previewPlan.ms?.car?.date ?? "—"} (${ff(effectiveCarT)})`, color: T.amber },
    { label: `${goalLabels.cas.icon} ${goalLabels.cas.nome}`, value: !goalLabels.cas.ativo ? "Removido" : `${previewPlan.ms?.cas?.date ?? "—"} (${ff(previewPlan.cs_obj)})`, color: T.green },
    ...(previewPlan.ms?.extraGoals || []).map(eg => ({
      label: `${eg.icon} ${eg.nome}`,
      value: `${eg.date} (${ff(eg.alvo)})`,
      color: T.violet,
    })),
    { label: "🔥 Liberdade FIRE", value: previewPlan.ms?.fnc?.date ?? "—", color: T.cyan },
    { label: `🏛️ Património ${previewPlan.final?.yr || planStartYear + 34}`, value: fmt(previewPlan.final?.rich || 0), color: T.violet },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ background: T.bgInput, borderRadius: 12, padding: 14, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.text }}>
            🔢 Quantas Fases queres no teu Plano?
          </div>
          <div style={{ fontSize: 10, color: T.textSub }}>
            Escolhe <strong style={{ color: T.cyan }}>1 Fase</strong> para uma regra mensal simples, ou <strong style={{ color: T.cyan }}>2 a 4 Fases</strong> para redirecionar o salário à medida que fechas cada objetivo.
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {[
            { n: 1, l: "1 Fase (Linear Simples)" },
            { n: 2, l: "2 Fases" },
            { n: 3, l: "3 Fases" },
            { n: 4, l: "4 Fases (Progressivo)" },
          ].map(opt => (
            <button
              key={opt.n}
              onClick={() => setNumFases(opt.n)}
              style={{
                padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 10, fontWeight: 800,
                background: numFases === opt.n ? T.cyan : T.bgCard,
                color: numFases === opt.n ? (T.onAccent || "var(--v-on-accent)") : T.textSub,
                border: `1px solid ${numFases === opt.n ? T.cyan : T.border}`,
              }}
            >
              {opt.l}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: `repeat(${numFases}, 1fr)`, gap: 12 }}>
        {/* FASE 1 (Sempre visível) */}
        <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${withAlpha(T.cyan, 21)}`, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, marginBottom: 4 }}>
            {numFases === 1 ? "Fase Única Contínua" : "Fase 1 · Arranque"} ({pp(totalF1)})
          </div>
          {goalLabels.fm.ativo && <Slider label={`${goalLabels.fm.icon} ${goalLabels.fm.nome} %`} value={fm_f1} min={0} max={0.60} step={0.05} onChange={setFmF1} fmtFn={pp} color={T.cyan} />}
          {goalLabels.car.ativo && <Slider label={`${goalLabels.car.icon} ${goalLabels.car.nome} %`} value={car_f1} min={0} max={0.40} step={0.05} onChange={setCarF1} fmtFn={pp} color={T.amber} />}
          {goalLabels.cas.ativo && <Slider label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`} value={casa_f1} min={0} max={0.40} step={0.05} onChange={setCasaF1} fmtFn={pp} color={T.green} />}
          {renderExtraSliders(1, "pctF1")}
          {renderEtfSlider(T.cyan)}

          <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
            <span>Soma da Fase 1:</span>
            <strong style={{ color: totalF1 > 1.0001 ? T.rose : totalF1 > saveCapPct + 0.0001 ? T.amber : T.cyan }}>{pp(totalF1)} ({ff(sal * totalF1)}/mês)</strong>
          </div>
          {renderPhaseAlert(totalF1)}

          {numFases >= 2 && (
            <div style={{ marginTop: "auto", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: 9 }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase", marginBottom: 5 }}>
                ⏱️ Quando termina a Fase 1?
              </div>
              <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                <button
                  onClick={() => setF1EndM(0)}
                  style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f1_end_m === 0 ? `${withAlpha(T.cyan, 15)}` : T.bgInput, color: f1_end_m === 0 ? T.cyan : T.textSub, border: `1px solid ${f1_end_m === 0 ? T.cyan : T.border}` }}
                >🎯 Por Meta</button>
                <button
                  onClick={() => setF1EndM(m => (m > 0 ? m : 12))}
                  style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f1_end_m > 0 ? `${withAlpha(T.cyan, 15)}` : T.bgInput, color: f1_end_m > 0 ? T.cyan : T.textSub, border: `1px solid ${f1_end_m > 0 ? T.cyan : T.border}` }}
                >📅 Por Mês</button>
              </div>
              {f1_end_m === 0 ? (
                numFases === 4 ? (
                  <Slider
                    label={`Termina ao atingir % de ${goalLabels.fm.nome} (${ff(effectiveFmT * fm_f2_thresh)})`}
                    value={fm_f2_thresh} min={0.25} max={0.95} step={0.05}
                    onChange={setFmF2Thresh} fmtFn={pp} color={T.cyan}
                  />
                ) : (
                  <div style={{ fontSize: 10, color: T.textSub, lineHeight: 1.4 }}>
                    Termina automaticamente quando <strong style={{ color: T.text }}>{goalLabels.fm.nome}</strong> atingir <strong style={{ color: T.cyan }}>100% ({ff(effectiveFmT)})</strong>.
                  </div>
                )
              ) : (
                <Slider
                  label={`Termina no fim do Mês #${f1_end_m}`}
                  value={f1_end_m} min={1} max={120} step={1}
                  onChange={v => setF1EndM(v)}
                  fmtFn={v => mLabel(v, planStartYear, planStartMonth)}
                  color={T.cyan}
                />
              )}
            </div>
          )}
        </div>

        {/* FASE 2 */}
        {numFases >= 2 && (
          <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${withAlpha(T.teal, 21)}`, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: T.teal, marginBottom: 4 }}>
              Fase 2 · {numFases === 2 ? "Reta Final" : "Transição"} ({pp(totalF2)})
            </div>
            {numFases === 4 && goalLabels.fm.ativo && (
              <Slider label={`${goalLabels.fm.icon} ${goalLabels.fm.nome} %`} value={fm_f2} min={0} max={0.50} step={0.05} onChange={setFmF2} fmtFn={pp} color={T.teal} />
            )}
            {goalLabels.car.ativo && (
              <Slider
                label={`${goalLabels.car.icon} ${goalLabels.car.nome} %`}
                value={numFases === 4 ? car_f2 : ca_f3}
                min={0} max={0.50} step={0.05}
                onChange={numFases === 4 ? setCarF2 : setCaF3}
                fmtFn={pp} color={T.amber}
              />
            )}
            {goalLabels.cas.ativo && (
              <Slider
                label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`}
                value={numFases === 2 ? cs_f4 : numFases === 3 ? cs_f3 : casa_f2}
                min={0} max={0.60} step={0.05}
                onChange={numFases === 2 ? setCsF4 : numFases === 3 ? setCsF3 : setCasaF2}
                fmtFn={pp} color={T.green}
              />
            )}
            {renderExtraSliders(2, "pctF2")}
            {renderEtfSlider(T.teal)}

            <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
              <span>Soma da Fase 2:</span>
              <strong style={{ color: totalF2 > 1.0001 ? T.rose : totalF2 > saveCapPct + 0.0001 ? T.amber : T.teal }}>{pp(totalF2)} ({ff(sal * totalF2)}/mês)</strong>
            </div>
            {renderPhaseAlert(totalF2)}

            {numFases >= 3 ? (
              <div style={{ marginTop: "auto", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: 9 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: T.teal, textTransform: "uppercase", marginBottom: 5 }}>
                  ⏱️ Quando termina a Fase 2?
                </div>
                <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                  <button
                    onClick={() => setF2EndM(0)}
                    style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f2_end_m === 0 ? `${withAlpha(T.teal, 15)}` : T.bgInput, color: f2_end_m === 0 ? T.teal : T.textSub, border: `1px solid ${f2_end_m === 0 ? T.teal : T.border}` }}
                  >🎯 Por Meta</button>
                  <button
                    onClick={() => setF2EndM(m => (m > 0 ? m : Math.max(24, f1_end_m + 12)))}
                    style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f2_end_m > 0 ? `${withAlpha(T.teal, 15)}` : T.bgInput, color: f2_end_m > 0 ? T.teal : T.textSub, border: `1px solid ${f2_end_m > 0 ? T.teal : T.border}` }}
                  >📅 Por Mês</button>
                </div>
                {f2_end_m === 0 ? (
                  <div style={{ fontSize: 10, color: T.textSub, lineHeight: 1.4 }}>
                    {numFases === 4 ? (
                      <>Termina automaticamente quando <strong style={{ color: T.text }}>{goalLabels.fm.nome}</strong> atingir <strong style={{ color: T.teal }}>100% ({ff(effectiveFmT)})</strong>.</>
                    ) : (
                      <>Termina quando <strong style={{ color: T.text }}>{goalLabels.fm.nome} + {goalLabels.car.nome}</strong> atingirem <strong style={{ color: T.teal }}>100%</strong>.</>
                    )}
                  </div>
                ) : (
                  <Slider
                    label={`Termina no fim do Mês #${f2_end_m}`}
                    value={f2_end_m} min={Math.max(2, f1_end_m + 1)} max={180} step={1}
                    onChange={v => setF2EndM(v)}
                    fmtFn={v => mLabel(v, planStartYear, planStartMonth)}
                    color={T.teal}
                  />
                )}
              </div>
            ) : (
              <div style={{ marginTop: "auto", background: T.bgCard, borderRadius: 8, padding: 8, fontSize: 10, color: T.textSub }}>
                🏁 Fase final até ao FIRE ({previewPlan.ms?.fnc?.date ?? "—"}).
              </div>
            )}
          </div>
        )}

        {/* FASE 3 */}
        {numFases >= 3 && (
          <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${withAlpha(T.amber, 21)}`, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: T.amber, marginBottom: 4 }}>
              Fase 3 · {numFases === 3 ? "Fase Final" : `Após ${goalLabels.fm.nome}`} ({pp(totalF3)})
            </div>
            {numFases === 4 && goalLabels.car.ativo && (
              <Slider label={`${goalLabels.car.icon} ${goalLabels.car.nome} %`} value={ca_f3} min={0} max={0.50} step={0.05} onChange={setCaF3} fmtFn={pp} color={T.amber} />
            )}
            {goalLabels.cas.ativo && (
              <Slider
                label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`}
                value={numFases === 3 ? cs_f4 : cs_f3}
                min={0} max={0.60} step={0.05}
                onChange={numFases === 3 ? setCsF4 : setCsF3}
                fmtFn={pp} color={T.green}
              />
            )}
            {renderExtraSliders(3, "pctF3")}
            {renderEtfSlider(T.amber)}
            <Slider label="Subsídios → Reserva %" value={fm_sub} min={0} max={1.00} step={0.05} onChange={setFmSub} fmtFn={pp} color={T.cyan} />

            <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
              <span>Soma da Fase 3:</span>
              <strong style={{ color: totalF3 > 1.0001 ? T.rose : totalF3 > saveCapPct + 0.0001 ? T.amber : T.amber }}>{pp(totalF3)} ({ff(sal * totalF3)}/mês)</strong>
            </div>
            {renderPhaseAlert(totalF3)}

            {numFases === 4 ? (
              <div style={{ marginTop: "auto", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: 9 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: T.amber, textTransform: "uppercase", marginBottom: 5 }}>
                  ⏱️ Quando termina a Fase 3?
                </div>
                <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                  <button
                    onClick={() => setF3EndM(0)}
                    style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f3_end_m === 0 ? `${withAlpha(T.amber, 15)}` : T.bgInput, color: f3_end_m === 0 ? T.amber : T.textSub, border: `1px solid ${f3_end_m === 0 ? T.amber : T.border}` }}
                  >🎯 Por Meta</button>
                  <button
                    onClick={() => setF3EndM(m => (m > 0 ? m : Math.max(48, f2_end_m + 12)))}
                    style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f3_end_m > 0 ? `${withAlpha(T.amber, 15)}` : T.bgInput, color: f3_end_m > 0 ? T.amber : T.textSub, border: `1px solid ${f3_end_m > 0 ? T.amber : T.border}` }}
                  >📅 Por Mês</button>
                </div>
                {f3_end_m === 0 ? (
                  <div style={{ fontSize: 10, color: T.textSub, lineHeight: 1.4 }}>
                    Termina automaticamente quando <strong style={{ color: T.text }}>{goalLabels.fm.nome} + {goalLabels.car.nome}</strong> atingirem <strong style={{ color: T.amber }}>100%</strong>.
                  </div>
                ) : (
                  <Slider
                    label={`Termina no fim do Mês #${f3_end_m}`}
                    value={f3_end_m} min={Math.max(3, f2_end_m + 1)} max={240} step={1}
                    onChange={v => setF3EndM(v)}
                    fmtFn={v => mLabel(v, planStartYear, planStartMonth)}
                    color={T.amber}
                  />
                )}
              </div>
            ) : (
              <div style={{ marginTop: "auto", background: T.bgCard, borderRadius: 8, padding: 8, fontSize: 10, color: T.textSub }}>
                🏁 Fase final até ao FIRE ({previewPlan.ms?.fnc?.date ?? "—"}).
              </div>
            )}
          </div>
        )}

        {/* FASE 4 */}
        {numFases === 4 && (
          <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${withAlpha(T.rose, 21)}`, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: T.rose, marginBottom: 4 }}>
              Fase 4 · Reta Final ({pp(totalF4)})
            </div>
            {goalLabels.cas.ativo && (
              <Slider label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`} value={cs_f4} min={0} max={0.70} step={0.05} onChange={setCsF4} fmtFn={pp} color={T.rose} />
            )}
            {renderExtraSliders(4, "pctF4")}
            {renderEtfSlider(T.rose)}
            <Slider label="Sub. Obj #2 %" value={car_sub_hi} min={0} max={1.00} step={0.05} onChange={setCarSubHi} fmtFn={pp} color={T.rose} />
            <Slider label="Sub. Obj #3 %" value={casa_sub_f4} min={0} max={1.00} step={0.05} onChange={setCasaSubF4} fmtFn={pp} color={T.rose} />

            <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
              <span>Soma da Fase 4:</span>
              <strong style={{ color: totalF4 > 1.0001 ? T.rose : totalF4 > saveCapPct + 0.0001 ? T.amber : T.rose }}>{pp(totalF4)} ({ff(sal * totalF4)}/mês)</strong>
            </div>
            {renderPhaseAlert(totalF4)}

            <div style={{ marginTop: "auto", background: T.bgCard, borderRadius: 8, padding: 8, fontSize: 10, color: T.textSub }}>
              🏁 Fase final até à Independência FIRE ({previewPlan.ms?.fnc?.date ?? "—"}).
            </div>
          </div>
        )}
      </div>

      {/* RESUMO DOS MARCOS GERADOS EM TEMPO REAL (INCLUINDO OBJETIVOS EXTRA) */}
      <div style={{ background: `${withAlpha(T.cyan, 5)}`, border: `1px solid ${withAlpha(T.cyan, 25)}`, borderRadius: 14, padding: 16 }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
          🏁 Previsão Automática do Teu Plano ({numFases} {numFases === 1 ? "Fase" : "Fases"} · Início {mLabel(1, planStartYear, planStartMonth)})
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(6, forecastCards.length)}, minmax(120px, 1fr))`, gap: 12, textAlign: "center" }}>
          {forecastCards.map((fc, idx) => (
            <div key={idx}>
              <div style={{ fontSize: 10, color: T.textSub }}>{fc.label}</div>
              <div className="font-syne" style={{ fontSize: 14, fontWeight: 900, color: fc.color, marginTop: 3 }}>
                {fc.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
