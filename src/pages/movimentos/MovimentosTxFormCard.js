import VeltroDatePicker from "../../components/VeltroDatePicker";
import { withAlpha } from "../../theme";
import VeltroCheckbox from "../../components/VeltroCheckbox";
import DarkDropdown from "../../components/DarkDropdown";
import { Card } from "../../components/ui";
import { ff2 as ff } from "../../engine";
import { TYPE_META, QUICK_AMOUNTS, UNIT_OPTIONS } from "./movimentosHelpers";

export default function MovimentosTxFormCard({
  T,
  cfg,
  dbState,
  availableCategories,
  editingTxId,
  resetTxForm,
  handleSubmitTx,
  txType,
  setTxType,
  amount,
  setAmount,
  description,
  handleDescriptionChange,
  categoryId,
  setCategoryId,
  date,
  setDate,
  setAmortizationStart,
  accountId,
  setAccountId,
  toAccountId,
  setToAccountId,
  isAmortized,
  setIsAmortized,
  unitType,
  setUnitType,
  totalUnits,
  setTotalUnits,
  amortPreview,
  showExtras,
  setShowExtras,
  notes,
  setNotes,
  tags,
  setTags,
  isRecurring,
  setIsRecurring,
  opportunityCost,
  isSubmittingTx,
}) {
  return (
  <Card style={{ gridColumn: "span 4", padding: T.sp(24) }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: editingTxId ? T.amber : T.green }}>
        {editingTxId ? "✎ Editar Movimento" : "+ Registar Movimento"}
      </div>
      {editingTxId && (
        <button onClick={resetTxForm} style={{ background: "transparent", border: "none", color: T.textSub, fontSize: 11, cursor: "pointer" }}>
          Cancelar edição
        </button>
      )}
    </div>

    <form onSubmit={handleSubmitTx} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
        {Object.entries(TYPE_META).map(([k, m]) => (
          <button
            key={k}
            type="button"
            onClick={() => { setTxType(k); setCategoryId(""); }}
            style={{
              padding: "8px 4px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 700,
              border: `1px solid ${txType === k ? T[m.colorKey] : T.border}`,
              background: txType === k ? `${withAlpha(T[m.colorKey], 9)}` : T.bgInput,
              color: txType === k ? T[m.colorKey] : T.textSub,
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div>
        <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Valor (€)</div>
        <input
          type="number" step="0.01" placeholder="0.00" value={amount}
          onChange={e => setAmount(e.target.value)}
          style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.text, fontSize: 18, fontWeight: 800, outline: "none" }}
        />

        {/* Time-to-Earn (Horas de Trabalho Reais) */}
        {(() => {
          const val = Number(amount);
          if (!val || val <= 0 || txType !== "expense") return null;
          const salLiquido = cfg?.sal || 1250;
          // 160 horas mensais (40h/semana x 4 semanas)
          const taxaHoraLiquida = Math.max(1, salLiquido / 160);
          const horasTrabalho = val / taxaHoraLiquida;
          const diasTrabalho = horasTrabalho / 8;
          return (
            <div style={{ marginTop: 6, padding: "6px 10px", borderRadius: 8, background: "rgba(255,255,255,0.03)", border: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>⏳ Custo em Trabalho</span>
              <span style={{ fontSize: 10, fontWeight: 700, color: T.amber }}>
                {horasTrabalho >= 8 ? `${diasTrabalho.toFixed(1)} dias (${horasTrabalho.toFixed(1)}h)` : `${horasTrabalho.toFixed(1)} horas de vida`}
              </span>
            </div>
          );
        })()}

        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 6 }}>
          {QUICK_AMOUNTS.map(q => (
            <button
              key={q} type="button" onClick={() => setAmount(String(q))}
              style={{ padding: "4px 8px", borderRadius: 6, background: T.bgHover, border: `1px solid ${T.border}`, color: T.textSub, fontSize: 10, fontWeight: 700, cursor: "pointer" }}
            >
              {q}€
            </button>
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Descrição (Auto-classifica por Regras)</div>
        <input
          type="text" placeholder="ex: Seguro Automóvel Fidelidade" value={description}
          onChange={e => handleDescriptionChange(e.target.value)}
          style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.text, fontSize: 12, outline: "none" }}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Categoria</div>
          <DarkDropdown
            value={categoryId}
            onChange={val => setCategoryId(val)}
            T={T}
            style={{ width: "100%" }}
            buttonStyle={{ background: T.bgInput, padding: "10px 10px", fontSize: 12 }}
            options={[
              { value: "", label: "Selecionar..." },
              ...availableCategories.map(c => ({ value: c.id, label: c.name })),
            ]}
          />
        </div>
        <div>
          <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Data</div>
          <VeltroDatePicker
            value={date}
            onChange={e => { setDate(e.target.value); if (!editingTxId) setAmortizationStart(e.target.value); }}
          />
        </div>
      </div>

      <div>
        <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Conta de Origem</div>
        <DarkDropdown
          value={accountId}
          onChange={val => setAccountId(val)}
          T={T}
          style={{ width: "100%" }}
          buttonStyle={{ background: T.bgInput, padding: "10px 10px", fontSize: 12 }}
          options={[
            { value: "", label: "Selecionar conta..." },
            ...(dbState.accounts || []).map(a => ({ value: a.id, label: `${a.name} (${ff(a.balance)})` })),
          ]}
        />
      </div>

      {(txType === "savings" || txType === "investment") && (
        <div>
          <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Conta de Destino (opcional)</div>
          <DarkDropdown
            value={toAccountId}
            onChange={val => setToAccountId(val)}
            T={T}
            style={{ width: "100%" }}
            buttonStyle={{ background: T.bgInput, padding: "10px 10px", fontSize: 12 }}
            options={[
              { value: "", label: "Nenhuma (só registar)" },
              ...(dbState.accounts || []).filter(a => a.id !== accountId).map(a => ({ value: a.id, label: a.name })),
            ]}
          />
        </div>
      )}

      {/* Distribuição no Tempo (Amortização) */}
      <div style={{ background: isAmortized ? `${withAlpha(T.violet, 7)}` : T.bgInput, border: `1px solid ${isAmortized ? T.violet : T.border}`, borderRadius: 10, padding: "10px 12px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }} onClick={() => setIsAmortized(v => !v)}>
          <span style={{ fontSize: 11, fontWeight: 700, color: isAmortized ? T.violet : T.textSub }}>
            ⚡ Distribuição no Tempo (Amortização)
          </span>
          <span style={{ fontSize: 11, fontWeight: 800, color: isAmortized ? T.violet : T.textMuted }}>
            {isAmortized ? "ATIVO" : "OFF"}
          </span>
        </div>
        {isAmortized && (
          <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div>
              <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 3 }}>Unidade</div>
              <DarkDropdown
                value={unitType}
                onChange={val => setUnitType(val)}
                T={T}
                style={{ width: "100%" }}
                buttonStyle={{ background: T.bgCard, padding: 6, fontSize: 11, borderRadius: 6 }}
                options={UNIT_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
              />
            </div>
            <div>
              <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 3 }}>Nº Unidades</div>
              <input type="number" step="0.5" min="0.5" value={totalUnits} onChange={e => setTotalUnits(e.target.value)} style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 6, padding: 6, color: T.text, fontSize: 11 }} />
            </div>
            {amortPreview && (
              <div style={{ gridColumn: "span 2", fontSize: 11, color: T.violet, fontWeight: 700, marginTop: 2 }}>
                ≈ {ff(amortPreview.monthly)} / mês durante {amortPreview.durMonths} meses
              </div>
            )}
          </div>
        )}
      </div>

      {/* Extras: Notas, Etiquetas e Recorrência */}
      <div>
        <button type="button" onClick={() => setShowExtras(v => !v)} style={{ background: "transparent", border: "none", color: T.textSub, fontSize: 11, cursor: "pointer", padding: 0 }}>
          {showExtras ? "▲ Ocultar notas, etiquetas e recorrência" : "▼ Notas, etiquetas e recorrência"}
        </button>
        {showExtras && (
          <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8, background: T.bgInput, padding: 10, borderRadius: 8, border: `1px solid ${T.border}` }}>
            <input type="text" placeholder="Nota opcional..." value={notes} onChange={e => setNotes(e.target.value)} style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 6, padding: "7px 10px", color: T.text, fontSize: 11 }} />
            <input type="text" placeholder="Etiquetas (separadas por vírgula)..." value={tags} onChange={e => setTags(e.target.value)} style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 6, padding: "7px 10px", color: T.text, fontSize: 11 }} />
            <VeltroCheckbox
              checked={isRecurring}
              onChange={setIsRecurring}
              label="Movimento Recorrente Mensal"
            />
          </div>
        )}
      </div>

      {/* Custo de Oportunidade a 7%/ano */}
      {opportunityCost && (
        <div style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px" }}>
          <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>
            📈 Custo de Oportunidade (Se investido a 7%/ano)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, textAlign: "center" }}>
            <div>
              <div style={{ fontSize: 10, color: T.textMuted }}>10 anos</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.amber }}>{ff(opportunityCost.y10)}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: T.textMuted }}>20 anos</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.amber }}>{ff(opportunityCost.y20)}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: T.textMuted }}>30 anos</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: T.amber }}>{ff(opportunityCost.y30)}</div>
            </div>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmittingTx}
        style={{
          marginTop: 4, padding: "12px 16px", borderRadius: 10,
          cursor: isSubmittingTx ? "wait" : "pointer",
          opacity: isSubmittingTx ? 0.65 : 1,
          background: editingTxId ? T.amber : T.green,
          color: T.onAccent || "var(--v-on-accent)",
          fontWeight: 800, fontSize: 12, border: "none",
        }}
      >
        {isSubmittingTx ? "A guardar..." : editingTxId ? "Guardar Alterações" : "Adicionar Movimento"}
      </button>
    </form>
  </Card>
  );
}
