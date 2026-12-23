import { useState, useEffect } from "react";
import { useApp } from "../context/AppContext";
import { THEME_PRESETS, ACCENT_PRESETS } from "../theme";
import { useToast } from "../context/ToastContext";
import { Card, Btn, PageHeader, Slicer } from "../components/ui";
import VeltroTabs from "../components/VeltroTabs";
import DarkDropdown from "../components/DarkDropdown";
import useModalA11y from "../hooks/useModalA11y";
import { ff, mLabel } from "../engine";

const CAMPOS_OPERACIONAIS = [
  "portfolio_posicoes", "portfolio_historico", "portfolio_dividendos",
  "realData", "notifications", "metas", "transferencias",
  "quotes_last_update", "favoritosMercado",
];

function ModalResetSistema({ onConfirm, onClose }) {
  const { T } = useApp();
  const [texto, setTexto] = useState("");
  const [resetting, setResetting] = useState(false);
  const podeConfirmar = texto.trim().toUpperCase() === "RESETAR";

  const { dialogProps } = useModalA11y(true, onClose, { disabled: resetting, autoFocus: false });

  const handleConfirm = async () => {
    if (!podeConfirmar || resetting) return;
    setResetting(true);
    await onConfirm();
    setResetting(false);
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: T.isDark ? "rgba(0,0,0,0.84)" : "rgba(15,23,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000, backdropFilter: "blur(6px)" }} onClick={onClose}>
      <div {...dialogProps} aria-label="Reset do Sistema" style={{ background: T.bgCard, border: `1px solid ${T.rose}44`, borderRadius: T.radius, padding: "32px", width: "min(440px, 90vw)", outline: "none" }} onClick={e => e.stopPropagation()}>
        <div className="v-display" style={{ fontSize: 20, fontWeight: 800, color: T.text, marginBottom: 10 }}>Reset do Sistema</div>
        <div style={{ fontSize: 13, color: T.textSub, marginBottom: 20, lineHeight: 1.6 }}>
          Isto vai apagar permanentemente: posições e histórico do portfólio, dados reais mensais, metas, transferências e favoritos do mercado. Os parâmetros de planeamento (salário, crescimento, etc.) são mantidos.
        </div>
        <div style={{ fontSize: 13, color: T.textSub, marginBottom: 10, lineHeight: 1.6 }}>
          Escreve <span style={{ color: T.rose, fontWeight: 700, fontFamily: "monospace" }}>RESETAR</span> para confirmar:
        </div>
        <input
          type="text"
          value={texto}
          onChange={e => setTexto(e.target.value)}
          placeholder="RESETAR"
          autoFocus
          style={{
            width: "100%", background: T.bgInput, border: `1px solid ${podeConfirmar ? T.rose : T.border}`,
            borderRadius: 8, padding: "10px 14px", fontSize: 13, color: T.text,
            outline: "none", boxSizing: "border-box", fontFamily: "monospace", marginBottom: 24,
          }}
        />
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, padding: "12px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: T.bgElevated, color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}>Cancelar</button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!podeConfirmar || resetting}
            style={{
              flex: 1, padding: "12px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
              background: podeConfirmar ? `${T.rose}1a` : "transparent",
              color: podeConfirmar ? T.rose : T.textMuted,
              border: `1px solid ${podeConfirmar ? `${T.rose}55` : T.border}`,
              borderRadius: 10, cursor: podeConfirmar && !resetting ? "pointer" : "not-allowed",
              opacity: resetting ? 0.5 : 1,
            }}
          >{resetting ? "A resetar..." : "Confirmar Reset"}</button>
        </div>
      </div>
    </div>
  );
}

function ToggleGroup({ options, value, onChange }) {
  return <Slicer options={options} value={value} onChange={onChange} size="sm" />;
}

function ModalDefinirPin({ onConfirm, onClose, requireCurrentPin = false }) {
  const { T } = useApp();
  const [currentPin, setCurrentPin] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);

  const { dialogProps } = useModalA11y(true, onClose, { disabled: saving, autoFocus: false });

  const handleConfirm = async () => {
    if (requireCurrentPin && !currentPin) { setErro("Insere o PIN atual"); return; }
    if (pin.length < 6) { setErro("PIN deve ter pelo menos 6 caracteres (letras, números ou símbolos)"); return; }
    if (pin !== confirmPin) { setErro("Os PINs não coincidem"); return; }
    setErro("");
    setSaving(true);
    if (requireCurrentPin && window.electronAPI?.securityVerifyPin) {
      const check = await window.electronAPI.securityVerifyPin(currentPin);
      if (!check?.ok) {
        setErro(check?.locked ? "Demasiadas tentativas. Aguarda um momento." : "PIN atual incorreto");
        setSaving(false);
        return;
      }
    }
    await onConfirm(pin);
    setSaving(false);
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: T.isDark ? "rgba(0,0,0,0.85)" : "rgba(15,23,42,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 4000, backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div {...dialogProps} aria-label={requireCurrentPin ? "Alterar PIN" : "Definir PIN"} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 20, padding: "32px", width: "min(360px, 90vw)", outline: "none" }} onClick={e => e.stopPropagation()}>
        <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginBottom: 20, fontFamily: "var(--v-font-display, 'Syne', sans-serif)" }}>{requireCurrentPin ? "Alterar PIN" : "Definir PIN"}</div>
        {requireCurrentPin && (
          <>
            <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>PIN Atual</div>
            <input type="password" value={currentPin} onChange={e => setCurrentPin(e.target.value)} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text, fontSize: 14, marginBottom: 14, outline: "none" }} autoFocus />
          </>
        )}
        <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Novo PIN</div>
        <input type="password" value={pin} onChange={e => setPin(e.target.value)} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text, fontSize: 14, marginBottom: 14, outline: "none" }} />
        <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>Confirmar PIN</div>
        <input type="password" value={confirmPin} onChange={e => setConfirmPin(e.target.value)} onKeyDown={e => e.key === "Enter" && handleConfirm()} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text, fontSize: 14, marginBottom: 14, outline: "none" }} />
        {erro && <div role="alert" style={{ color: T.rose, fontSize: 11, marginBottom: 12 }}>{erro}</div>}
        <div style={{ display: "flex", gap: 10 }}>
          <Btn variant="secondary" onClick={onClose} style={{ flex: 1 }}>Cancelar</Btn>
          <Btn variant="primary" onClick={handleConfirm} disabled={saving} style={{ flex: 1 }}>{saving ? "A guardar..." : "Confirmar"}</Btn>
        </div>
      </div>
    </div>
  );
}

function ModalConfirmarPin({ titulo, aviso, onConfirm, onClose }) {
  const { T } = useApp();
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);

  const { dialogProps } = useModalA11y(true, onClose, { disabled: saving, autoFocus: false });

  const handleConfirm = async () => {
    if (!pin) { setErro("Introduz o teu PIN"); return; }
    setErro("");
    setSaving(true);
    const res = await onConfirm(pin);
    setSaving(false);
    if (res?.error) setErro(res.error);
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: T.isDark ? "rgba(0,0,0,0.85)" : "rgba(15,23,42,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 4000, backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div {...dialogProps} aria-label={titulo} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 20, padding: "32px", width: "min(360px, 90vw)", outline: "none" }} onClick={e => e.stopPropagation()}>
        <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginBottom: 8, fontFamily: "var(--v-font-display, 'Syne', sans-serif)" }}>{titulo}</div>
        {aviso && <div style={{ fontSize: 11, color: T.rose, marginBottom: 16, lineHeight: 1.5 }}>{aviso}</div>}
        <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>PIN</div>
        <input type="password" value={pin} onChange={e => setPin(e.target.value)} onKeyDown={e => e.key === "Enter" && handleConfirm()} style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, color: T.text, fontSize: 14, marginBottom: 14, outline: "none" }} autoFocus />
        {erro && <div role="alert" style={{ color: T.rose, fontSize: 11, marginBottom: 12 }}>{erro}</div>}
        <div style={{ display: "flex", gap: 10 }}>
          <Btn variant="secondary" onClick={onClose} style={{ flex: 1 }}>Cancelar</Btn>
          <Btn variant="primary" onClick={handleConfirm} disabled={saving} style={{ flex: 1 }}>{saving ? "A verificar..." : "Confirmar"}</Btn>
        </div>
      </div>
    </div>
  );
}

export default function Configuracoes() {
  const appCtx = useApp();
  const { T, preferencias, savePreferencias } = appCtx;
  const [aba, setAba] = useState("geral");
  const [ptIas, setPtIas] = useState(String(preferencias?.ptPensionOverrides?.IAS_2026 ?? 537.13));
  const [ptFs, setPtFs] = useState(String(preferencias?.ptPensionOverrides?.FS_2026 ?? 0.8237));
  const [ptIdade, setPtIdade] = useState(String(preferencias?.ptPensionOverrides?.IDADE_NORMAL_2027_ANOS ?? 66.92));
  const { showToast } = useToast();
  const [modalReset, setModalReset] = useState(false);
  const [secStatus, setSecStatus] = useState(null);
  const [autoLockMin, setAutoLockMin] = useState(() => String(localStorage.getItem("veltro_autolock_min") ?? "15"));
  const [modalPin, setModalPin] = useState(false);

  useEffect(() => {
    window.electronAPI?.securityStatus?.().then(setSecStatus).catch(() => {});
  }, []);

  const [auditLog, setAuditLog] = useState([]);
  useEffect(() => {
    window.electronAPI?.loadData?.().then(d => setAuditLog((d?.auditLog || []).slice().reverse())).catch(() => {});
  }, []);

  const handleDefinirPin = async (pin) => {
    const res = await window.electronAPI?.securitySetPin?.(pin);
    if (res?.ok) {
      setSecStatus(s => ({ ...s, enabled: true }));
      setModalPin(false);
      showToast("✓ Bloqueio ativado", "success");
    } else {
      showToast(res?.error || "Erro ao definir PIN", "error");
    }
  };

  const handleDesativarSeguranca = async () => {
    const res = await window.electronAPI?.securityDisable?.();
    if (res?.ok) {
      setSecStatus(s => ({ ...s, enabled: false }));
      showToast("Bloqueio desativado", "info");
    } else if (res?.error) {
      showToast(res.error, "error");
    }
  };

  const [modalEncriptar, setModalEncriptar] = useState(null); // "on" | "off" | null

  const handleConfirmarEncriptacao = async (pin) => {
    const fn = modalEncriptar === "on" ? window.electronAPI?.securityEnableEncryption : window.electronAPI?.securityDisableEncryption;
    const res = await fn?.(pin);
    if (res?.ok) {
      setSecStatus(s => ({ ...s, encryptionEnabled: modalEncriptar === "on" }));
      setModalEncriptar(null);
      showToast(modalEncriptar === "on" ? "✓ Dados encriptados" : "Encriptação desativada", "success");
      return {};
    }
    return { error: res?.error || "Erro" };
  };

  const handlePref = async (campo, valor) => {
    await savePreferencias({ [campo]: valor });
    showToast("✓ Preferência atualizada", "success");
  };

  const handleExportarBackup = async () => {
    if (!window.electronAPI?.loadData) return;
    try {
      const dados = await window.electronAPI.loadData();
      const json = JSON.stringify(dados, null, 2);
      const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const hoje = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `dashboard-backup-${hoje}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast("✓ Backup exportado", "success");
    } catch (e) {
      console.error("Erro ao exportar backup:", e);
      showToast("Erro ao exportar backup", "error");
    }
  };

  const handleExportarBackupEncriptado = async () => {
    if (!window.electronAPI?.exportEncryptedBackup) return;
    try {
      showToast("A preparar cópia encriptada...", "info");
      const res = await window.electronAPI.exportEncryptedBackup();
      if (res?.ok) {
        showToast("✓ Backup encriptado guardado com sucesso", "success");
      } else if (!res?.cancelled) {
        showToast(res?.error || "Erro ao exportar backup encriptado", "error");
      }
    } catch (e) {
      console.error("Erro ao exportar backup encriptado:", e);
      showToast("Erro ao exportar backup encriptado", "error");
    }
  };

  const handleExportarPDF = async () => {
    if (!window.electronAPI?.exportPDF) return;
    showToast("A gerar relatório...", "info");
    try {
      const result = await window.electronAPI.exportPDF();
      if (result?.ok) {
        showToast("✓ Relatório exportado", "success");
      } else if (!result?.cancelled) {
        showToast("Erro ao exportar relatório", "error");
      }
    } catch (e) {
      console.error("Erro ao exportar PDF:", e);
      showToast("Erro ao exportar relatório", "error");
    }
  };

  const handleResetSistema = async () => {
    try {
      const dados = await window.electronAPI.loadData();
      const limpos = { ...dados };
      for (const campo of CAMPOS_OPERACIONAIS) {
        delete limpos[campo];
      }
      await window.electronAPI.saveData(limpos);
      setModalReset(false);
      showToast("✓ Sistema resetado", "info");
    } catch (e) {
      console.error("Erro ao resetar sistema:", e);
      showToast("Erro ao resetar sistema", "error");
    }
  };

  return (
    <div style={{ padding: "36px 44px", maxWidth: 980, margin: "0 auto", display: "flex", flexDirection: "column", gap: 24, minHeight: "100vh" }}>
<PageHeader eyebrow="Sistema" title="CONFIGURAÇÕES" size={48} />

      <VeltroTabs
        active={aba}
        onChange={setAba}
        tabs={[
          { id: "geral", label: "Geral & Perfil" },
          { id: "seguranca", label: "Segurança & Atalhos" },
          { id: "sistema", label: "Parâmetros PT & Base de Dados" },
        ]}
      />

      {aba === "geral" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>

      {(() => {
        const { nomeUtilizador } = preferencias || {};
        const nome = nomeUtilizador || "Utilizador Veltro";
        const initials = nome.split(" ").filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "VP";
        const now = new Date();
        const bYear = Number(preferencias?.birthYear || 2001);
        const bMonth = Number(preferencias?.birthMonth || 8);
        const idade = now.getFullYear() - bYear - ((now.getMonth() + 1) < bMonth ? 1 : 0);
        return (
          <Card style={{ padding: 28, border: `1px solid ${T.cyan}35` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div className="font-syne" style={{ width: 52, height: 52, borderRadius: 14, background: `${T.cyan}20`, border: `1px solid ${T.cyan}50`, color: T.cyan, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 900 }}>
                  {initials}
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.08em" }}>O Meu Perfil</div>
                  <div className="font-syne" style={{ fontSize: 20, fontWeight: 900, color: T.text }}>{nome}</div>
                  <div style={{ fontSize: 11, color: T.textMuted, marginTop: 2 }}>
                    🎂 {idade} anos · Início do Plano: <strong style={{ color: T.text }}>{mLabel(1, appCtx.planStartYear || 2026, appCtx.planStartMonth || 4)}</strong>
                  </div>
                </div>
              </div>
              <Btn variant="primary" onClick={() => window.dispatchEvent(new Event("show-onboarding"))}>
                🧙 Editar Perfil &amp; Plano
              </Btn>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginTop: 20, paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Salário Líquido Base</div>
                <div className="font-syne money-blur" style={{ fontSize: 16, fontWeight: 800, color: T.text, marginTop: 3 }}>{ff(appCtx.sal)}</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Alvo FIRE (s/ Casa)</div>
                <div className="font-syne money-blur" style={{ fontSize: 16, fontWeight: 800, color: T.cyan, marginTop: 3 }}>{ff(appCtx.plan?.fire_n1)}</div>
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Estrutura do Plano</div>
                <div className="font-syne" style={{ fontSize: 16, fontWeight: 800, color: T.violet, marginTop: 3 }}>{appCtx.numFases ?? 4} {(appCtx.numFases ?? 4) === 1 ? "Fase" : "Fases"}</div>
              </div>
            </div>
          </Card>
        );
      })()}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 20, alignItems: "start" }}>
      <Card style={{ padding: 28 }}>
        <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 24 }}>Preferências</div>
        <div style={{ padding: "4px 0 18px", borderBottom: `1px solid ${T.border}` }}>
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Estilo Visual (Preset Global)</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Altera superfícies, bordas e contraste em toda a app instantaneamente.</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
            {Object.values(THEME_PRESETS).map(pr => {
              const isSel = (T.preset || "obsidian") === pr.id;
              return (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    savePreferencias({
                      ...preferencias,
                      themePreset: pr.id,
                      tema: pr.dark ? "dark" : "light",
                      accentColor: pr.defaultAccent,
                    });
                    showToast(`✓ Estilo ${pr.label} aplicado`, "success");
                  }}
                  style={{
                    textAlign: "left",
                    padding: "12px",
                    borderRadius: T.radiusSm || 12,
                    background: isSel ? T.bgElevated : T.bgCardAlt,
                    border: `1.5px solid ${isSel ? T.accent : T.border}`,
                    boxShadow: isSel ? `0 0 0 1px ${T.accentSoft}` : "none",
                    cursor: "pointer",
                    transition: "all 0.16s ease",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                    <span style={{ width: 16, height: 16, borderRadius: 5, background: pr.surface.bg, border: `1px solid ${pr.surface.border}` }} />
                    <span style={{ width: 16, height: 16, borderRadius: 5, background: pr.surface.bgCard, border: `1px solid ${pr.surface.border}` }} />
                    <span style={{ width: 10, height: 10, borderRadius: "50%", background: pr.dark ? (ACCENT_PRESETS.find(a => a.id === pr.defaultAccent)?.dark || "#22d3ee") : (ACCENT_PRESETS.find(a => a.id === pr.defaultAccent)?.light || "#0b6e80") }} />
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{pr.label}</div>
                  <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2, lineHeight: 1.3 }}>{pr.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, padding: "16px 0", borderBottom: `1px solid ${T.border}`, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Cor de Destaque</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Aplica-se a indicadores ativos, abas, focos e realces.</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {ACCENT_PRESETS.map(a => {
              const col = T.isDark ? a.dark : a.light;
              const isSel = (T.accentKey || "cyan") === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  title={a.label}
                  onClick={() => handlePref("accentColor", a.id)}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    background: col,
                    border: isSel ? `2px solid ${T.text}` : "2px solid transparent",
                    boxShadow: isSel ? `0 0 10px ${col}90` : "none",
                    cursor: "pointer",
                    transition: "transform 0.14s ease",
                    transform: isSel ? "scale(1.1)" : "scale(1)",
                  }}
                />
              );
            })}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Estilo de Cantos</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Cartões e controlos mais arredondados ou mais nítidos.</div>
          </div>
          <ToggleGroup
            T={T}
            value={preferencias.radiusStyle || "soft"}
            onChange={v => handlePref("radiusStyle", v)}
            options={[{ value: "soft", label: "Suave" }, { value: "sharp", label: "Preciso" }]}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Estilo de Slicers &amp; Abas</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Altera automaticamente todas as abas, filtros e ordenadores da app inteira.</div>
          </div>
          <ToggleGroup
            T={T}
            value={preferencias.slicerStyle || "pill"}
            onChange={v => handlePref("slicerStyle", v)}
            options={[
              { value: "pill", label: "Pílula" },
              { value: "underline", label: "Sublinhado" },
              { value: "glass", label: "Vidro" },
            ]}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}`, gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Tipografia Global</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Controla a letra de todos os cards, títulos e números financeiros (tabular-nums).</div>
          </div>
          <ToggleGroup
            T={T}
            value={preferencias.fontPreset || "editorial"}
            onChange={v => handlePref("fontPreset", v)}
            options={[
              { value: "editorial", label: "Editorial Pro" },
              { value: "clean", label: "Clean" },
              { value: "mono", label: "Técnico Mono" },
            ]}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}`, gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Estilo de Cards</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Atualiza globalmente o acabamento e elevação de todos os cartões da aplicação.</div>
          </div>
          <ToggleGroup
            T={T}
            value={preferencias.cardStyle || "elevated"}
            onChange={v => handlePref("cardStyle", v)}
            options={[
              { value: "elevated", label: "Elevado" },
              { value: "flat", label: "Plano" },
              { value: "glass", label: "Vidro" },
            ]}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Densidade</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Espaçamento normal ou compacto entre elementos.</div>
          </div>
          <ToggleGroup
            T={T}
            value={preferencias.densidade || "normal"}
            onChange={v => handlePref("densidade", v)}
            options={[{ value: "normal", label: "Normal" }, { value: "compact", label: "Compacto" }]}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Símbolo de Moeda</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Só troca o símbolo apresentado — não converte valores.</div>
          </div>
          <ToggleGroup
            T={T}
            value={preferencias.moeda}
            onChange={v => handlePref("moeda", v)}
            options={[{ value: "EUR", label: "€ EUR" }, { value: "USD", label: "$ USD" }, { value: "GBP", label: "£ GBP" }]}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0" }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Formato de Data</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Como as datas são apresentadas na app.</div>
          </div>
          <ToggleGroup
            T={T}
            value={preferencias.formatoData}
            onChange={v => handlePref("formatoData", v)}
            options={[{ value: "DD/MM/AAAA", label: "DD/MM/AAAA" }, { value: "MM/DD/AAAA", label: "MM/DD/AAAA" }]}
          />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderTop: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Tipo de Letra</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Fonte principal usada nos textos e tabelas da app.</div>
          </div>
          <DarkDropdown
            value={preferencias.fonte || "inter"}
            onChange={v => handlePref("fonte", v)}
            menuWidth={240}
            options={[
              { value: "inter", label: "Inter + Syne (Padrão)" },
              { value: "avenir", label: "Avenir Next (Premium)" },
              { value: "futura", label: "Futura + Avenir (Minimalista)" },
              { value: "didot", label: "Didot + Inter (Luxo)" },
              { value: "baskerville", label: "Baskerville + Inter (Clássica)" },
              { value: "optima", label: "Optima (Humanista)" },
              { value: "fintech", label: "Syne + Mono (Fintech)" },
              { value: "system", label: "Sistema (SF Pro / Segoe)" },
              { value: "mono", label: "Monoespaçada (SF Mono)" },
              { value: "syne", label: "Syne (Geométrica)" },
              { value: "serif", label: "Editorial (Georgia)" },
              { value: "rounded", label: "Arredondada (SF Rounded)" },
            ]}
          />
        </div>
      </Card>
      </div>
        </div>
      )}

      {aba === "seguranca" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <Card style={{ padding: 28 }}>
        <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 24 }}>Segurança</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0" }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Bloqueio com PIN</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>
              {secStatus?.enabled ? "Ativo — a app pede o PIN ao abrir." : "Desativado — qualquer pessoa com acesso ao Mac pode abrir a app."}
            </div>
          </div>
          {secStatus?.enabled ? (
            <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
              <Btn variant="primary" onClick={() => setModalPin(true)}>ALTERAR PIN</Btn>
              <Btn variant="secondary" onClick={handleDesativarSeguranca}>DESATIVAR</Btn>
            </div>
          ) : (
            <Btn variant="primary" onClick={() => setModalPin(true)}>ATIVAR</Btn>
          )}
        </div>
        {secStatus?.enabled && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderTop: `1px solid ${T.border}` }}>
            <div>
              <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Auto-Lock por inatividade</div>
              <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Bloqueia a app com o PIN após X minutos sem interação.</div>
            </div>
            <ToggleGroup
              T={T}
              value={autoLockMin}
              onChange={v => { setAutoLockMin(v); localStorage.setItem("veltro_autolock_min", v); window.dispatchEvent(new Event("veltro:autolock-changed")); showToast("✓ Auto-Lock atualizado", "success"); }}
              options={[{ value: "0", label: "Off" }, { value: "5", label: "5 min" }, { value: "15", label: "15 min" }, { value: "30", label: "30 min" }]}
            />
          </div>
        )}
        {secStatus?.enabled && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0" }}>
            <div>
              <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Encriptar dados em repouso</div>
              <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4, maxWidth: 420, lineHeight: 1.5 }}>
                {secStatus?.encryptionEnabled
                  ? "Ativo — dados.json e backups estão cifrados (AES-256). Sem recuperação se esqueceres o PIN."
                  : "Cifra o dados.json e os backups diários. Sem qualquer forma de recuperação se esqueceres o PIN — perda permanente de dados."}
              </div>
            </div>
            {secStatus?.encryptionEnabled ? (
              <Btn variant="secondary" onClick={() => setModalEncriptar("off")}>DESATIVAR</Btn>
            ) : (
              <Btn variant="primary" onClick={() => setModalEncriptar("on")}>ATIVAR</Btn>
            )}
          </div>
        )}
      </Card>

      <Card style={{ padding: 28 }}>
        <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 24 }}>Log de Auditoria</div>
        {auditLog.length === 0 ? (
          <div style={{ fontSize: 12, color: T.textMuted, fontStyle: "italic" }}>Sem alterações registadas ainda.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 320, overflowY: "auto" }}>
            {auditLog.slice(0, 50).map((e, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < auditLog.length - 1 ? `1px solid ${T.border}` : "none", gap: 16 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.05em" }}>{e.campo}</div>
                  <div style={{ fontSize: 12, color: T.text, marginTop: 2 }}>{e.resumo}</div>
                </div>
                <div style={{ fontSize: 10, color: T.textMuted, whiteSpace: "nowrap", flexShrink: 0 }}>
                  {new Date(e.ts).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card style={{ padding: 28 }}>
        <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 16 }}>⌨️ Atalhos de Teclado &amp; Produtividade</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
          {[
            { k: "⌘ + K", d: "Abrir Command Palette" },
            { k: "⌘ + J", d: "Abrir / Fechar Copiloto Local" },
            { k: "⌘ + P / H", d: "Esconder / Mostrar Valores" },
            { k: "⌘ + N", d: "Registar Novo Movimento" },
            { k: "Esc", d: "Fechar Assistente / Modais" },
            { k: "⌘ + 1", d: "Ir para Início (Dashboard)" },
            { k: "⌘ + 2", d: "Ir para Movimentos" },
            { k: "⌘ + 3", d: "Ir para Auditoria Mensal" },
            { k: "⌘ + 4", d: "Ir para Portfólio" },
            { k: "⌘ + 5", d: "Ir para O Meu Plano" },
            { k: "⌘ + 6", d: "Ir para Pensões PT" },
            { k: "⌘ + 7", d: "Ir para Configurações" },
          ].map((item, idx) => (
            <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: 10, border: `1px solid ${T.border}`, background: T.bgInput }}>
              <span style={{ fontSize: 11, color: T.textMuted }}>{item.d}</span>
              <kbd style={{ fontSize: 10, fontWeight: 800, color: T.cyan, background: `${T.cyan}15`, border: `1px solid ${T.cyan}40`, borderRadius: 6, padding: "3px 8px" }}>{item.k}</kbd>
            </div>
          ))}
        </div>
      </Card>
        </div>
      )}

      {aba === "sistema" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <Card style={{ padding: 28 }}>
        <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>🕒 Versões dos Parâmetros do Plano</div>
        <div style={{ fontSize: 12, color: T.textMuted, marginBottom: 18 }}>
          Consulta os parâmetros atuais e restaura qualquer versão anterior sem perder o histórico.
        </div>

        {/* Versão Atual */}
        <div style={{ padding: "14px 16px", borderRadius: 12, border: `1px solid ${T.cyan}40`, background: `${T.cyan}0d`, marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.06em" }}>● Versão Atual em Vigor</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12, color: T.text }}>
            <span style={{ padding: "4px 8px", borderRadius: 6, background: T.bgInput }}>Salário Base: <strong className="money-blur">{ff(appCtx.planConfig?.sal ?? appCtx.sal)}</strong></span>
            {Number(appCtx.planConfig?.sal_novo || 0) > 0 && (
              <span style={{ padding: "4px 8px", borderRadius: 6, background: T.bgInput }}>Novo Salário: <strong className="money-blur">{ff(appCtx.planConfig.sal_novo)}</strong> ({appCtx.planConfig.sal_novo_inicio || "—"})</span>
            )}
            {Number(appCtx.planConfig?.sub_val || 0) > 0 && (
              <span style={{ padding: "4px 8px", borderRadius: 6, background: T.bgInput }}>Subsídios: <strong className="money-blur">{ff(appCtx.planConfig.sub_val)}</strong></span>
            )}
            <span style={{ padding: "4px 8px", borderRadius: 6, background: T.bgInput }}>Despesas: <strong className="money-blur">{ff(appCtx.desp)}</strong></span>
            <span style={{ padding: "4px 8px", borderRadius: 6, background: T.bgInput }}>Meta FM: <strong className="money-blur">{ff(appCtx.fm_t)}</strong></span>
            <span style={{ padding: "4px 8px", borderRadius: 6, background: T.bgInput }}>Meta Carro: <strong className="money-blur">{ff(appCtx.car_t)}</strong></span>
            <span style={{ padding: "4px 8px", borderRadius: 6, background: T.bgInput }}>Meta Casa: <strong className="money-blur">{ff(appCtx.casa_v)}</strong></span>
          </div>
        </div>

        {/* Versões Anteriores */}
        {(() => {
          const log = Array.isArray(appCtx.decisionLog) ? appCtx.decisionLog : [];
          const versions = log.filter((item) => item && item.prevSnapshot);
          if (versions.length === 0) {
            return (
              <div style={{ fontSize: 12, color: T.textMuted, fontStyle: "italic" }}>
                Ainda não existem versões anteriores guardadas.
              </div>
            );
          }
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {versions.map((item) => {
                const prev = item.prevSnapshot;
                return (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 14px", borderRadius: 10, border: `1px solid ${T.border}`, background: T.bgInput }}>
                    <div style={{ flex: 1, minWidth: 240 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 6 }}>
                        {item.date} — <span style={{ color: T.textMuted, fontWeight: 500 }}>antes de "{item.title}"</span>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 11, color: T.textMuted }}>
                        <span>Salário: <strong className="money-blur" style={{ color: T.text }}>{ff(prev.sal ?? 0)}</strong></span>
                        {Number(prev.sal_novo || 0) > 0 && (
                          <span>· Novo Salário: <strong className="money-blur" style={{ color: T.text }}>{ff(prev.sal_novo)}</strong> ({prev.sal_novo_inicio || "—"})</span>
                        )}
                        {Number(prev.sub_val || 0) > 0 && (
                          <span>· Subsídios: <strong className="money-blur" style={{ color: T.text }}>{ff(prev.sub_val)}</strong></span>
                        )}
                        <span>· Despesas: <strong className="money-blur" style={{ color: T.text }}>{ff(prev.desp ?? 0)}</strong></span>
                        <span>· FM: <strong className="money-blur" style={{ color: T.text }}>{ff(prev.fm_t ?? 0)}</strong></span>
                        <span>· Carro: <strong className="money-blur" style={{ color: T.text }}>{ff(prev.car_t ?? 0)}</strong></span>
                        {Number(prev.cas_t || 0) > 0 && (
                          <span>· Casa: <strong className="money-blur" style={{ color: T.text }}>{ff(prev.cas_t)}</strong></span>
                        )}
                      </div>
                    </div>
                    <Btn
                      variant="secondary"
                      onClick={() => {
                        if (!appCtx.savePlanConfig) return;
                        const currSnap = {
                          sal: Number(appCtx.planConfig?.sal ?? appCtx.sal ?? 0),
                          sal_novo: Number(appCtx.planConfig?.sal_novo || 0),
                          sal_novo_inicio: appCtx.planConfig?.sal_novo_inicio ?? "",
                          salGrowthAnchorYm: appCtx.planConfig?.salGrowthAnchorYm ?? "",
                          sub_val: Number(appCtx.planConfig?.sub_val || 0),
                          sub_mes_1: Number(appCtx.planConfig?.sub_mes_1 ?? 7),
                          sub_mes_2: Number(appCtx.planConfig?.sub_mes_2 ?? 12),
                          desp: Number(appCtx.desp || 0),
                          fm_t: Number(appCtx.fm_t || 0),
                          car_t: Number(appCtx.car_t || 0),
                          cas_t: Number(appCtx.casa_v || 0),
                        };
                        const restoreEntry = {
                          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                          date: new Date().toISOString().slice(0, 10),
                          title: `Restauração de Versão (${item.date})`,
                          note: "",
                          prevSnapshot: currSnap,
                          snapshot: prev,
                        };
                        appCtx.savePlanConfig({
                          sal: prev.sal ?? appCtx.planConfig?.sal,
                          sal_novo: prev.sal_novo ?? 0,
                          sal_novo_inicio: prev.sal_novo_inicio ?? "",
                          salGrowthAnchorYm: prev.salGrowthAnchorYm ?? "",
                          sub_val: prev.sub_val ?? 0,
                          sub_mes_1: prev.sub_mes_1 ?? 7,
                          sub_mes_2: prev.sub_mes_2 ?? 12,
                          desp: prev.desp ?? appCtx.desp,
                          fm_t: prev.fm_t ?? appCtx.fm_t,
                          car_t: prev.car_t ?? appCtx.car_t,
                          casa_v: prev.cas_t > 0 ? prev.cas_t : appCtx.casa_v,
                          decisionLog: [restoreEntry, ...log],
                        });
                        showToast(`↩️ Versão de ${item.date} restaurada`, "success");
                      }}
                    >
                      ↩️ Restaurar esta versão
                    </Btn>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </Card>

      <Card style={{ padding: 28 }}>
        <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 24 }}>Base de Dados</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Cópia Encriptada (.enc)</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Exporta a base de dados SQLite protegida com o teu PIN (ideal para guardar em iCloud ou pen drive).</div>
          </div>
          <Btn variant="primary" onClick={handleExportarBackupEncriptado}>GUARDAR .ENC</Btn>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Exportar Backup JSON</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Guarda um snapshot JSON legível de todos os teus dados.</div>
          </div>
          <Btn variant="secondary" onClick={handleExportarBackup}>DOWNLOAD .JSON</Btn>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Relatório Mensal (PDF)</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Exporta um resumo com património, alocação, histórico mensal e métricas FIRE.</div>
          </div>
          <Btn variant="primary" onClick={handleExportarPDF}>EXPORTAR PDF</Btn>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontSize: 13, color: T.text, fontWeight: 600 }}>Tour de Boas-Vindas</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Revê a introdução às secções principais da app.</div>
          </div>
          <Btn variant="primary" onClick={() => window.dispatchEvent(new Event("show-onboarding"))}>REVER TOUR</Btn>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0" }}>
          <div>
            <div style={{ fontSize: 13, color: T.rose, fontWeight: 600 }}>Zona de Perigo</div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>Apagar todos os dados operacionais (irrecuperável).</div>
          </div>
          <Btn variant="danger" onClick={() => setModalReset(true)}>RESET SISTEMA</Btn>
        </div>
      </Card>

      <Card style={{ padding: T.sp(20), marginTop: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: T.text, marginBottom: 4 }}>
          Parâmetros Fiscais & Pensões PT
        </div>
        <div style={{ fontSize: 11, color: T.textMuted, marginBottom: 14 }}>
          Atualiza anualmente os valores legais de Portugal (IAS, Fator de Sustentabilidade e Idade Normal de Reforma) sem precisar de nova versão da app.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, fontWeight: 700, marginBottom: 4 }}>IAS (€)</div>
            <input
              type="number"
              step="0.01"
              value={ptIas}
              onChange={(e) => setPtIas(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, background: T.bgInput || "#0d0d12", border: `1px solid ${T.border}`, color: T.text, fontSize: 12 }}
            />
          </div>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, fontWeight: 700, marginBottom: 4 }}>Fator Sustentabilidade</div>
            <input
              type="number"
              step="0.0001"
              value={ptFs}
              onChange={(e) => setPtFs(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, background: T.bgInput || "#0d0d12", border: `1px solid ${T.border}`, color: T.text, fontSize: 12 }}
            />
          </div>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, fontWeight: 700, marginBottom: 4 }}>Idade Normal Reforma (anos)</div>
            <input
              type="number"
              step="0.01"
              value={ptIdade}
              onChange={(e) => setPtIdade(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, background: T.bgInput || "#0d0d12", border: `1px solid ${T.border}`, color: T.text, fontSize: 12 }}
            />
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            onClick={async () => {
              await savePreferencias({
                ptPensionOverrides: {
                  IAS_2026: Number(ptIas) || 537.13,
                  FS_2026: Number(ptFs) || 0.8237,
                  IDADE_NORMAL_2027_ANOS: Number(ptIdade) || 66.92,
                },
              });
              showToast("✓ Parâmetros PT guardados", "success");
            }}
            style={{ background: T.cyan, color: T.isDark ? "#05070a" : "#ffffff", border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}
          >
            Guardar Parâmetros
          </button>
          <button
            type="button"
            onClick={async () => {
              setPtIas("537.13");
              setPtFs("0.8237");
              setPtIdade("66.92");
              await savePreferencias({ ptPensionOverrides: null });
              showToast("Parâmetros PT repostos para defaults", "info");
            }}
            style={{ background: "transparent", color: T.textMuted, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 14px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
          >
            Repor Defaults
          </button>
        </div>
      </Card>
        </div>
      )}

      {modalReset && <ModalResetSistema onConfirm={handleResetSistema} onClose={() => setModalReset(false)} />}
      {modalPin && <ModalDefinirPin requireCurrentPin={Boolean(secStatus?.enabled)} onConfirm={handleDefinirPin} onClose={() => setModalPin(false)} />}
      {modalEncriptar && (
        <ModalConfirmarPin
          titulo={modalEncriptar === "on" ? "Ativar Encriptação" : "Desativar Encriptação"}
          aviso={modalEncriptar === "on" ? "Confirma o teu PIN para cifrar os dados. Se esqueceres o PIN depois disto, os dados ficam permanentemente inacessíveis." : undefined}
          onConfirm={handleConfirmarEncriptacao}
          onClose={() => setModalEncriptar(null)}
        />
      )}
    </div>
  );
}
