import { ff, pp, mLabel, MO } from "../../engine";
import { withAlpha } from "../../theme";
import { Slider } from "../../components/ui";
import DarkDropdown from "../../components/DarkDropdown";

export default function OnboardingStep1Profile({
  T,
  applyPreset,
  nome,
  setNome,
  birthYear,
  setBirthYear,
  birthMonth,
  setBirthMonth,
  idadeAtualCalc,
  previewPlan,
  planStartYear,
  setPlanStartYear,
  planStartMonth,
  setPlanStartMonth,
  idadeInicioSS,
  setIdadeInicioSS,
  sal,
  setSal,
  grow,
  setGrow,
  desp,
  setDesp,
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Templates de Arranque Rápido */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
        <button onClick={() => applyPreset("simples1fase")} style={{ padding: 12, borderRadius: 12, background: T.bgInput, border: `1px solid ${T.border}`, color: T.text, cursor: "pointer", textAlign: "left" }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan }}>✨ Modelo 1 Fase Simples (Ex: Viagem + ETF)</div>
          <div style={{ fontSize: 10, color: T.textSub, marginTop: 3 }}>Sem fases complexas: poupas todos os meses para os teus objetivos e S&P 500</div>
        </button>
        <button onClick={() => applyPreset("fire_puro")} style={{ padding: 12, borderRadius: 12, background: T.bgInput, border: `1px solid ${T.border}`, color: T.text, cursor: "pointer", textAlign: "left" }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.violet }}>🔥 Modelo Minimalista (Só Emergência + FIRE)</div>
          <div style={{ fontSize: 10, color: T.textSub, marginTop: 3 }}>1 Fase · Sem meta de carro nem casa · Foco total em liberdade financeira</div>
        </button>
        <button onClick={() => applyPreset("veltro")} style={{ padding: 12, borderRadius: 12, background: T.bgInput, border: `1px solid ${withAlpha(T.green, 38)}`, color: T.text, cursor: "pointer", textAlign: "left" }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.green }}>📐 Modelo Progressivo 4 Fases (Veltro)</div>
          <div style={{ fontSize: 10, color: T.textSub, marginTop: 3 }}>Fundo Maneio → Veículo → Entrada Imóvel → Acumulação S&P 500</div>
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <div style={{ background: T.bgInput, borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase" }}>
            👤 Dados Pessoais & Idade
          </div>
          <div>
            <div style={{ fontSize: 10, color: T.textSub, marginBottom: 4 }}>Nome (Opcional)</div>
            <input
              type="text"
              value={nome}
              onChange={e => setNome(e.target.value)}
              placeholder="Ex.: Ana Ferreira"
              style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.text, fontSize: 12 }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <div style={{ fontSize: 10, color: T.textSub, marginBottom: 4 }}>Ano de Nascimento</div>
              <input
                type="number" min={1950} max={2015} value={birthYear}
                onChange={e => setBirthYear(Number(e.target.value))}
                style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.cyan, fontSize: 14, fontWeight: 800 }}
              />
            </div>
            <div>
              <div style={{ fontSize: 10, color: T.textSub, marginBottom: 4 }}>Mês de Nascimento</div>
              <DarkDropdown
                value={birthMonth}
                onChange={v => setBirthMonth(Number(v))}
                options={MO.map((mName, idx) => ({ value: idx + 1, label: `${idx + 1} — ${mName}` }))}
                style={{ width: "100%" }}
                buttonStyle={{ padding: "8px 12px", fontSize: 12, fontWeight: 700 }}
              />
            </div>
          </div>

          <div style={{ background: `${withAlpha(T.cyan, 6)}`, border: `1px solid ${withAlpha(T.cyan, 19)}`, borderRadius: 10, padding: "8px 12px", fontSize: 11, color: T.text }}>
            🎂 Idade atual: <strong style={{ color: T.cyan }}>{idadeAtualCalc} anos</strong> · Projeção até <strong>{previewPlan.final?.yr || planStartYear + 34}</strong> (aos <strong>{idadeAtualCalc + 34} anos</strong>).
          </div>

          <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 10 }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: T.textSub, textTransform: "uppercase", marginBottom: 6 }}>
              📅 Mês de Início do Plano (Mês #1 = {mLabel(1, planStartYear, planStartMonth)})
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <DarkDropdown
                value={planStartMonth}
                onChange={v => setPlanStartMonth(Number(v))}
                options={MO.map((mName, idx) => ({ value: idx + 1, label: `${idx + 1} — ${mName}` }))}
                style={{ width: "100%" }}
                buttonStyle={{ padding: "7px 10px", fontSize: 12, fontWeight: 700 }}
              />
              <input
                type="number" min={2020} max={2040} value={planStartYear}
                onChange={e => setPlanStartYear(Number(e.target.value))}
                style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", color: T.cyan, fontSize: 13, fontWeight: 800 }}
              />
            </div>
          </div>

          <Slider
            label="Idade de Início de Descontos (Segurança Social)"
            value={idadeInicioSS}
            min={16}
            max={Math.max(18, idadeAtualCalc)}
            step={1}
            onChange={setIdadeInicioSS}
            fmtFn={v => `${v} anos`}
            color={T.violet}
          />
        </div>

        <div style={{ background: T.bgInput, borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: T.green, textTransform: "uppercase" }}>
            💰 Rendimento Mensal & Custos Fixos
          </div>
          <Slider label="Salário Líquido Base Mensal" value={sal} min={600} max={8000} step={25} onChange={setSal} fmtFn={ff} color={T.green} />
          <Slider label="Crescimento Salarial Esperado / Ano" value={grow} min={0} max={0.10} step={0.005} onChange={setGrow} fmtFn={pp} color={T.cyan} />
          <Slider label="Despesas Operacionais Mensais (Orçamento)" value={desp} min={250} max={4000} step={25} onChange={setDesp} fmtFn={ff} color={T.rose} />

          <div style={{ background: T.bgCard, borderRadius: 10, padding: 12, fontSize: 11, color: T.textSub }}>
            Capacidade de Poupança Mensal:{" "}
            <strong style={{ color: sal - desp > 0 ? T.green : T.rose }}>
              {ff(Math.max(0, sal - desp))}/mês ({sal > 0 ? Math.round(((sal - desp) / sal) * 100) : 0}% do salário)
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}
