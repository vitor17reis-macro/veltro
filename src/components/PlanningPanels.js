import { useState } from "react";
import { Card } from "./ui";
import { T as THEME, withAlpha } from "../theme";
import { ff, pp, mLabel } from "../engine";

export function RegimeHistoryPanel({ paramHistory, currentParams, saveNewRegime, saveStatus, T }) {
  const [open, setOpen] = useState(false);
  const [monthInput, setMonthInput] = useState("");
  const [labelInput, setLabelInput] = useState("");

  const cCyan = T?.cyan || THEME.teal;
  const cSub = T?.textSub || "rgba(255,255,255,0.4)";
  const cText = T?.text || "var(--v-text)";
  const cViolet = T?.violet || THEME.violet;

  const sorted = [...(paramHistory || [])].sort((a, b) => (a.planMonthFrom || 1) - (b.planMonthFrom || 1));

  const handleSave = async () => {
    const fromMonth = Number(monthInput);
    if (!fromMonth || fromMonth < 1) return;
    await saveNewRegime(fromMonth, currentParams, labelInput || undefined);
    setMonthInput("");
    setLabelInput("");
    setOpen(false);
  };

  return (
    <Card style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: open ? 20 : 0 }}>
        <div>
          <div className="sec-title" style={{ marginBottom: open ? 6 : 0, color: cViolet }}>📜 Regimes & Evolução Salarial ao Longo do Plano</div>
          {open && <div style={{ fontSize: 11, color: cSub }}>Grava os parâmetros atuais como um novo regime a partir de um mês futuro (ex.: subida salarial em 2027).</div>}
        </div>
        <button className="tab-btn" onClick={() => setOpen(o => !o)}>{open ? "Fechar" : `${sorted.length} regime${sorted.length !== 1 ? "s" : ""} gravado${sorted.length !== 1 ? "s" : ""}`}</button>
      </div>

      {open && (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
            {sorted.map((r, i) => (
              <div key={r.id || i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: T?.bgElevated || "rgba(255,255,255,0.03)", border: `1px solid ${withAlpha(cViolet, 13)}`, borderRadius: 10, padding: "10px 14px" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: cText, textTransform: "uppercase" }}>{r.label || `Regime #${i + 1}`}</div>
                  <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>Desde {mLabel(r.planMonthFrom || 1)} · gravado a {r.dateFrom}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: cCyan, fontFamily: "var(--v-font-display, 'Syne', sans-serif)" }}><span className="money-blur">{ff(r.params?.sal)}</span>/mês</div>
                  <div style={{ fontSize: 10, color: cSub }}>Poupança S&P {pp(r.params?.sp_pct || 0)}</div>
                </div>
              </div>
            ))}
            {Number(currentParams?.sal_novo || 0) > 0 && currentParams?.sal_novo_inicio && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: `${withAlpha(cCyan, 3)}`, border: `1px solid ${withAlpha(cCyan, 21)}`, borderRadius: 10, padding: "10px 14px" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: cCyan, textTransform: "uppercase" }}>📈 Alteração Salarial Agendada</div>
                  <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>
                    Desde {currentParams.sal_novo_inicio}
                    {Number(currentParams?.sub_val || 0) > 0 && (<> · Subsídios <span className="money-blur">{ff(currentParams.sub_val)}</span></>)} · Crescimento anual ancorado
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: cCyan, fontFamily: "var(--v-font-display, 'Syne', sans-serif)" }}><span className="money-blur">{ff(currentParams.sal_novo)}</span>/mês</div>
                  <div style={{ fontSize: 10, color: cSub }}>Ativo automaticamente no plano</div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 14, alignItems: "end", paddingTop: 16, borderTop: `1px solid ${T?.borderSubtle || "rgba(255,255,255,0.06)"}` }}>
            <div>
              <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 6 }}>Nome do regime</div>
              <input value={labelInput} onChange={e => setLabelInput(e.target.value)} placeholder="ex: Aumento salarial 2027"
                style={{ width: "100%", background: T?.bgInput || "rgba(0,0,0,0.4)", border: `1px solid ${withAlpha(cViolet, 25)}`, borderRadius: 8, color: cText, fontSize: 12, padding: "9px 12px", outline: "none" }} />
            </div>
            <div>
              <div style={{ fontSize: 10, color: cSub, textTransform: "uppercase", marginBottom: 6 }}>A partir do mês (nº do plano)</div>
              <input type="number" value={monthInput} onChange={e => setMonthInput(e.target.value)} placeholder="ex: 13 = Abr 2027"
                style={{ width: "100%", background: T?.bgInput || "rgba(0,0,0,0.4)", border: `1px solid ${withAlpha(cViolet, 25)}`, borderRadius: 8, color: cText, fontSize: 12, padding: "9px 12px", outline: "none" }} />
            </div>
            <button onClick={handleSave} disabled={!monthInput || saveStatus === "saving"} className="tab-btn cyan" style={{ padding: "10px 18px" }}>
              {saveStatus === "saving" ? "A guardar..." : "💾 Gravar Regime"}
            </button>
          </div>
        </>
      )}
    </Card>
  );
}

export function DecisionJournalCard({ decisionLog, savePlanConfig, currentParams, T }) {
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [freeNoteOpen, setFreeNoteOpen] = useState(false);
  const [freeNoteText, setFreeNoteText] = useState("");

  const cCyan = T?.cyan || THEME.teal;
  const cRose = T?.rose || THEME.rose;
  const cText = T?.text || "var(--v-text)";
  const cSub  = T?.textSub || "rgba(255,255,255,0.4)";

  const handleSaveEntryNote = (id) => {
    const nextLog = decisionLog.map((item) => item.id === id ? { ...item, note: editingNoteText.trim() } : item);
    if (savePlanConfig) savePlanConfig({ decisionLog: nextLog });
    setEditingNoteId(null);
    setEditingNoteText("");
  };

  const handleDeleteDecision = (id) => {
    const nextLog = decisionLog.filter((item) => item.id !== id);
    if (savePlanConfig) savePlanConfig({ decisionLog: nextLog });
  };

  const handleSaveFreeNote = () => {
    const text = freeNoteText.trim();
    if (!text) return;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: new Date().toISOString().slice(0, 10),
      title: "Nota Livre",
      note: text,
      snapshot: null,
    };
    if (savePlanConfig) savePlanConfig({ decisionLog: [entry, ...decisionLog] });
    setFreeNoteText("");
    setFreeNoteOpen(false);
  };

  return (
    <Card style={{ marginTop: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 800, color: cText }}>Diário de Decisões & Parâmetros</div>
          <div style={{ fontSize: 11, color: cSub }}>Histórico automático de alterações ao plano — consulta o que mudou e adiciona notas sobre o porquê.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            onClick={() => setFreeNoteOpen(o => !o)}
            style={{ background: T?.bgInput || "rgba(255,255,255,0.05)", border: `1px solid ${T?.border || "rgba(255,255,255,0.12)"}`, color: cCyan, borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer", padding: "5px 10px" }}
          >
            {freeNoteOpen ? "✕ Fechar" : "+ Nota Livre"}
          </button>
          <span style={{ fontSize: 11, color: cCyan, fontWeight: 700 }}>{decisionLog.length} registo(s)</span>
        </div>
      </div>

      {freeNoteOpen && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            value={freeNoteText}
            onChange={(e) => setFreeNoteText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSaveFreeNote(); }}
            placeholder="Regista uma reflexão ou decisão sem alterar parâmetros..."
            style={{ flex: 1, background: T?.bgInput || "rgba(255,255,255,0.05)", border: `1px solid ${T?.border || "rgba(255,255,255,0.15)"}`, borderRadius: 8, padding: "7px 10px", color: cText, fontSize: 12 }}
          />
          <button type="button" disabled={!freeNoteText.trim()} onClick={handleSaveFreeNote} style={{ background: cCyan, color: T?.onAccent || "var(--v-on-accent)", border: "none", borderRadius: 8, padding: "0 14px", fontWeight: 800, fontSize: 11, cursor: freeNoteText.trim() ? "pointer" : "not-allowed", opacity: freeNoteText.trim() ? 1 : 0.45 }}>Guardar</button>
          <button type="button" onClick={() => { setFreeNoteOpen(false); setFreeNoteText(""); }} style={{ background: "transparent", color: cSub, border: `1px solid ${T?.border || "rgba(255,255,255,0.1)"}`, borderRadius: 8, padding: "0 10px", fontSize: 11, cursor: "pointer" }}>Cancelar</button>
        </div>
      )}

      {decisionLog.length === 0 ? (
        <div style={{ fontSize: 11, color: cSub, fontStyle: "italic" }}>Ainda sem alterações registadas. Sempre que guardares alterações ao plano, o registo aparece aqui automaticamente.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {decisionLog.map((item, idx) => {
            const prevSnap = item.prevSnapshot || decisionLog[idx + 1]?.snapshot;
            const currSnap = item.snapshot;
            const fields = [
              { k: "sal", label: "Salário" },
              { k: "sal_novo", label: "Novo Salário" },
              { k: "sub_val", label: "Subsídios" },
              { k: "desp", label: "Despesas" },
              { k: "fm_t", label: "Meta FM" },
              { k: "car_t", label: "Meta Carro" },
              { k: "cas_t", label: "Meta Casa" },
            ];
            const isEditing = editingNoteId === item.id;
            return (
              <div key={item.id} style={{ background: T?.bgElevated || "rgba(255,255,255,0.03)", border: `1px solid ${T?.border || "rgba(255,255,255,0.08)"}`, borderRadius: 12, padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: cCyan }}>{item.date} — <span style={{ color: cText }}>{item.title}</span></div>
                  {currSnap && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                      {fields.map(({ k, label }) => {
                        const vCurr = Number(currSnap[k] || 0);
                        const vPrev = prevSnap ? Number(prevSnap[k] || 0) : null;
                        const changed = vPrev !== null && vPrev !== vCurr;
                        if (vCurr === 0 && !changed) return null;
                        return (
                          <span
                            key={k}
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: changed ? `${withAlpha(cCyan, 9)}` : (T?.bgInput || "rgba(255,255,255,0.04)"),
                              border: `1px solid ${changed ? `${withAlpha(cCyan, 40)}` : (T?.border || "rgba(255,255,255,0.08)")}`,
                              color: changed ? cCyan : cSub,
                            }}
                          >
                            {changed ? `${label}: ${vPrev}€ → ${vCurr}€` : `${label}: ${vCurr}€ (inalterado)`}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {isEditing ? (
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <input
                        type="text"
                        value={editingNoteText}
                        onChange={(e) => setEditingNoteText(e.target.value)}
                        placeholder="Escreve o motivo desta alteração..."
                        style={{ flex: 1, background: T?.bgInput || "rgba(255,255,255,0.05)", border: `1px solid ${T?.border || "rgba(255,255,255,0.15)"}`, borderRadius: 8, padding: "6px 10px", color: cText, fontSize: 12 }}
                      />
                      <button type="button" disabled={!editingNoteText.trim()} onClick={() => handleSaveEntryNote(item.id)} style={{ background: cCyan, color: T?.onAccent || "var(--v-on-accent)", border: "none", borderRadius: 8, padding: "0 12px", fontWeight: 800, fontSize: 11, cursor: editingNoteText.trim() ? "pointer" : "not-allowed", opacity: editingNoteText.trim() ? 1 : 0.45 }}>Guardar</button>
                      <button type="button" onClick={() => setEditingNoteId(null)} style={{ background: "transparent", color: cSub, border: `1px solid ${T?.border || "rgba(255,255,255,0.1)"}`, borderRadius: 8, padding: "0 10px", fontSize: 11, cursor: "pointer" }}>Cancelar</button>
                    </div>
                  ) : (
                    item.note && <div style={{ fontSize: 12, color: cSub, marginTop: 6, whiteSpace: "pre-wrap" }}>📝 {item.note}</div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  {item.prevSnapshot && savePlanConfig && (
                    <button
                      type="button"
                      title="Restaurar os parâmetros anteriores a esta alteração"
                  aria-label="Restaurar os parâmetros anteriores a esta alteração"
                      onClick={() => {
                        const prev = item.prevSnapshot;
                        const currSnap = currentParams ? {
                          sal: Number(currentParams.sal ?? 0),
                          sal_novo: Number(currentParams.sal_novo || 0),
                          sal_novo_inicio: currentParams.sal_novo_inicio || "",
                          sub_val: Number(currentParams.sub_val || 0),
                          desp: Number(currentParams.desp ?? 0),
                          fm_t: Number(currentParams.fm_t ?? 0),
                          car_t: Number(currentParams.car_t ?? 0),
                          cas_t: Number(currentParams.cas_t ?? 0),
                        } : null;
                        const restoreEntry = {
                          id: `dec_${Date.now()}`,
                          date: new Date().toISOString().slice(0, 10),
                          title: `Restauro de parâmetros (${item.date})`,
                          note: `Versão restaurada a partir do histórico anterior a "${item.title}".`,
                          snapshot: prev,
                          prevSnapshot: currSnap,
                        };
                        savePlanConfig({
                          sal: prev.sal,
                          sal_novo: prev.sal_novo ?? 0,
                          sal_novo_inicio: prev.sal_novo_inicio ?? "",
                          sub_val: prev.sub_val ?? 0,
                          desp: prev.desp,
                          fm_t: prev.fm_t,
                          car_t: prev.car_t,
                          ...(prev.cas_t ? { casa_v: prev.cas_t } : {}),
                          decisionLog: [restoreEntry, ...decisionLog].slice(0, 50),
                        });
                      }}
                      style={{ background: `${withAlpha(cCyan, 8)}`, border: `1px solid ${withAlpha(cCyan, 27)}`, color: cCyan, borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: "pointer", padding: "3px 8px" }}
                    >
                      ↺ Restaurar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setEditingNoteId(item.id); setEditingNoteText(item.note || ""); }}
                    style={{ background: T?.bgInput || "rgba(255,255,255,0.05)", border: `1px solid ${T?.border || "rgba(255,255,255,0.1)"}`, color: cCyan, borderRadius: 6, fontSize: 10, fontWeight: 700, cursor: "pointer", padding: "3px 8px" }}
                  >
                    {item.note ? "Editar nota" : "+ Nota"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDecision(item.id)}
                    style={{ background: "transparent", border: "none", color: cRose, fontSize: 12, cursor: "pointer", padding: "2px 6px" }}
                    title="Remover registo"
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
