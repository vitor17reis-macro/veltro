import { useState, useEffect, useRef } from "react";

const COLORS = {
  bg: "var(--v-bg, #0a0b0d)",
  card: "var(--v-bg-card, #131417)",
  border: "var(--v-border, #26282e)",
  text: "var(--v-text, #ffffff)",
  textSub: "var(--v-text-sub, #a1a8b3)",
  textMuted: "var(--v-text-muted, #868d99)",
  accent: "var(--v-accent, #22d3ee)",
  danger: "var(--v-rose, #fb7185)",
};

export default function LockScreen({ onUnlock, canTouchID }) {
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [tentandoTouchID, setTentandoTouchID] = useState(false);
  const inputRef = useRef(null);

  const tentarTouchID = async () => {
    setErro("");
    setTentandoTouchID(true);
    try {
      const res = await window.electronAPI?.securityTouchID?.("Desbloquear a Veltro PRO");
      if (res?.ok) onUnlock();
      else setErro("Touch ID falhou — usa o PIN.");
    } catch {
      setErro("Touch ID indisponível — usa o PIN.");
    }
    setTentandoTouchID(false);
  };

  useEffect(() => {
    if (canTouchID) tentarTouchID();
    else inputRef.current?.focus();
  }, []); // eslint-disable-line

  const handleVerificar = async () => {
    if (!pin) return;
    const res = await window.electronAPI?.securityVerifyPin?.(pin);
    if (res?.ok) {
      onUnlock();
    } else {
      setErro("PIN incorreto.");
      setPin("");
      inputRef.current?.focus();
    }
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: COLORS.bg,
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 9999, flexDirection: "column", gap: 24,
    }}>
      <div aria-hidden="true" style={{ fontSize: 48 }}>🔒</div>
      <div style={{ color: COLORS.text, fontSize: 20, fontWeight: 800, fontFamily: "var(--v-font-display, 'Syne', sans-serif)" }}>Veltro PRO Bloqueado</div>

      {canTouchID && (
        <button type="button" onClick={tentarTouchID} disabled={tentandoTouchID} style={{
          padding: "12px 28px", fontSize: 12, fontWeight: 700, textTransform: "uppercase",
          background: COLORS.accent, color: "var(--v-on-accent, #001014)", border: "none", borderRadius: 10,
          cursor: tentandoTouchID ? "default" : "pointer", opacity: tentandoTouchID ? 0.6 : 1,
        }}>{tentandoTouchID ? "A verificar..." : "Desbloquear com Touch ID"}</button>
      )}

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        <input
          ref={inputRef}
          type="password"
          inputMode="numeric"
          aria-label="Introduza o PIN de desbloqueio"
          value={pin}
          onChange={e => setPin(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleVerificar()}
          placeholder="PIN"
          style={{
            width: 160, textAlign: "center", fontSize: 18, letterSpacing: "0.3em",
            padding: "10px 14px", background: COLORS.card, border: `1px solid ${COLORS.border}`,
            borderRadius: 10, color: COLORS.text, outline: "none",
          }}
        />
        <button type="button" onClick={handleVerificar} style={{
          padding: "10px 24px", fontSize: 11, fontWeight: 700, textTransform: "uppercase",
          background: "transparent", color: COLORS.textSub, border: `1px solid ${COLORS.border}`,
          borderRadius: 10, cursor: "pointer",
        }}>Desbloquear</button>
      </div>

      <div role="status" aria-live="polite" style={{ color: COLORS.danger, fontSize: 12, minHeight: 18 }}>
        {erro}
      </div>
    </div>
  );
}
