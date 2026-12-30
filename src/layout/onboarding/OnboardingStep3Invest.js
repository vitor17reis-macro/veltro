import { ff, pp, mLabel } from "../../engine";
import { Slider } from "../../components/ui";

export default function OnboardingStep3Invest({
  T,
  sal,
  planStartYear,
  planStartMonth,
  investEtf,
  setInvestEtf,
  sp_pct,
  setSpPct,
  sp_ret,
  setSpRet,
  investCrypto,
  setInvestCrypto,
  crypto_m,
  setCryptoM,
  crypto_until_m,
  setCryptoUntilM,
  crypto_ret,
  setCryptoRet,
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
      {/* CARTÃO ETF */}
      <div style={{ background: T.bgInput, border: `1px solid ${investEtf ? `${T.cyan}60` : T.border}`, borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase" }}>
          📈 ETF S&P 500 / Mundial
        </div>
        <div style={{ background: T.bgCard, borderRadius: 10, padding: 12, border: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>
            Queres investir em ETFs (S&P 500 / Mundial)?
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => { setInvestEtf(true); if (sp_pct <= 0) setSpPct(0.10); }}
              style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: investEtf ? T.cyan : T.bgInput, color: investEtf ? "#000" : T.textSub, border: `1px solid ${investEtf ? T.cyan : T.border}` }}
            >✓ Sim, quero ETF</button>
            <button
              onClick={() => { setInvestEtf(false); setSpPct(0); }}
              style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: !investEtf ? T.rose : T.bgInput, color: !investEtf ? "#fff" : T.textSub, border: `1px solid ${!investEtf ? T.rose : T.border}` }}
            >✕ Não</button>
          </div>
        </div>
        {investEtf ? (
          <>
            <Slider label="Aporte Mensal S&P 500 (% do Salário)" value={sp_pct} min={0.01} max={0.60} step={0.01} onChange={setSpPct} fmtFn={v => `${pp(v)} (${ff(sal * v)}/mês)`} color={T.cyan} />
            <Slider label="Taxa de Retorno Anual Esperada" value={sp_ret} min={0.04} max={0.14} step={0.005} onChange={setSpRet} fmtFn={pp} color={T.cyan} />
          </>
        ) : (
          <div style={{ fontSize: 11, color: T.textMuted, padding: "18px 12px", textAlign: "center", background: T.bgCard, borderRadius: 10 }}>
            Não vais alocar nada mensalmente a ETF (0%/mês). Clica em &quot;Sim&quot; acima se quiseres ativar e configurar.
          </div>
        )}
      </div>

      {/* CARTÃO CRIPTO */}
      <div style={{ background: T.bgInput, border: `1px solid ${investCrypto ? "#ff550060" : T.border}`, borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: "#ff5500", textTransform: "uppercase" }}>
          ₿ Criptoativos
        </div>
        <div style={{ background: T.bgCard, borderRadius: 10, padding: 12, border: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>
            Queres investir em Criptoativos?
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => { setInvestCrypto(true); if (crypto_m <= 0) setCryptoM(250); if (crypto_until_m <= 0) setCryptoUntilM(12); }}
              style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: investCrypto ? "#ff5500" : T.bgInput, color: investCrypto ? "#fff" : T.textSub, border: `1px solid ${investCrypto ? "#ff5500" : T.border}` }}
            >✓ Sim, quero Cripto</button>
            <button
              onClick={() => { setInvestCrypto(false); setCryptoM(0); setCryptoUntilM(0); }}
              style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: !investCrypto ? T.rose : T.bgInput, color: !investCrypto ? "#fff" : T.textSub, border: `1px solid ${!investCrypto ? T.rose : T.border}` }}
            >✕ Não</button>
          </div>
        </div>
        {investCrypto ? (
          <>
            <Slider label="Aporte Mensal Fixo em Cripto (€)" value={crypto_m} min={25} max={1000} step={25} onChange={setCryptoM} fmtFn={ff} color="#ff5500" />
            <Slider
              label="Até quando queres aportar em Cripto?"
              value={crypto_until_m}
              min={1}
              max={120}
              step={1}
              onChange={setCryptoUntilM}
              fmtFn={v => `Até Mês #${v} (${mLabel(v, planStartYear, planStartMonth)})`}
              color="#ff5500"
            />
            <Slider label="Crescimento Anual Esperado Cripto" value={crypto_ret} min={0} max={0.20} step={0.01} onChange={setCryptoRet} fmtFn={pp} color="#ff5500" />
          </>
        ) : (
          <div style={{ fontSize: 11, color: T.textMuted, padding: "18px 12px", textAlign: "center", background: T.bgCard, borderRadius: 10 }}>
            Sem investimento em Cripto (€0/mês). Clica em &quot;Sim&quot; acima se quiseres ativar e definir os aportes.
          </div>
        )}
      </div>
    </div>
  );
}
