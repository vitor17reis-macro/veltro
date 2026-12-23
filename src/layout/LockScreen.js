import { useState, useEffect, useRef } from "react";

const COLORS = {
  bg: "#0a0b0d", card: "#131417", border: "#2a2c30",
  text: "#ffffff", textSub: "#888888", textMuted: "#555555",
  accent: "#22d3ee", danger: "#fb7185",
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
    }
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: COLORS.bg,
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 9999, flexDirection: "column", gap: 24,
    }}>
      <div style={{ fontSize: 48 }}>🔒</div>
      <div style={{ color: COLORS.text, fontSize: 20, fontWeight: 800, fontFamily: "var(--app-font-heading, 'Syne', sans-serif)" }}>Veltro PRO Bloqueado</div>

      {canTouchID && (
        <button onClick={tentarTouchID} disabled={tentandoTouchID} style={{
          padding: "12px 28px", fontSize: 12, fontWeight: 700, textTransform: "uppercase",
          background: COLORS.accent, color: "#001014", border: "none", borderRadius: 10,
          cursor: tentandoTouchID ? "default" : "pointer", opacity: tentandoTouchID ? 0.6 : 1,
        }}>{tentandoTouchID ? "A verificar..." : "Desbloquear com Touch ID"}</button>
      )}

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        <input
          ref={inputRef}
          type="password"
          inputMode="numeric"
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
        <button onClick={handleVerificar} style={{
          padding: "10px 24px", fontSize: 11, fontWeight: 700, textTransform: "uppercase",
          background: "transparent", color: COLORS.textSub, border: `1px solid ${COLORS.border}`,
          borderRadius: 10, cursor: "pointer",
        }}>Desbloquear</button>
      </div>

      {erro && <div style={{ color: COLORS.danger, fontSize: 12 }}>{erro}</div>}
    </div>
  );
}
