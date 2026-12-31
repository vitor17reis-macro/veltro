import { useState, useEffect } from "react";
import { useApp } from "../context/AppContext";
import { THEME_PRESETS, ACCENT_PRESETS, withAlpha } from "../theme";
import { useToast } from "../context/ToastContext";
import { Card, Btn, PageHeader, PageShell, Slicer } from "../components/ui";
import VeltroTabs from "../components/VeltroTabs";
import DarkDropdown from "../components/DarkDropdown";
import useModalA11y from "../hooks/useModalA11y";
import { ff, mLabel } from "../engine";
import ConfiguracoesSegurancaCard from "./configuracoes/ConfiguracoesSegurancaCard";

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
    <div style={{ position: "fixed", inset: 0, background: T.isDark ? "rgba(0,0,0,0.84)" : "rgba(15,23,42,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000 }} onClick={onClose}>
      <div {...dialogProps} aria-label="Reset do Sistema" style={{ background: T.bgCard, border: `1px solid ${withAlpha(T.rose, 27)}`, borderRadius: T.radius, padding: "32px", width: "min(440px, 90vw)", outline: "none" }} onClick={e => e.stopPropagation()}>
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
              background: podeConfirmar ? `${withAlpha(T.rose, 10)}` : "transparent",
              color: podeConfirmar ? T.rose : T.textMuted,
              border: `1px solid ${podeConfirmar ? `${withAlpha(T.rose, 33)}` : T.border}`,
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

export default function Configuracoes() {
  const appCtx = useApp();
  const { T, preferencias, savePreferencias } = appCtx;
  const [aba, setAba] = useState("geral");
  const [editPerfil, setEditPerfil] = useState(false);
  const [perfilNome, setPerfilNome] = useState("");
  const [perfilIdade, setPerfilIdade] = useState(25);
  const [perfilMesNasc, setPerfilMesNasc] = useState(8);
  const [ptIas, setPtIas] = useState(String(preferencias?.ptPensionOverrides?.IAS_2026 ?? 537.13));
  const [ptFs, setPtFs] = useState(String(preferencias?.ptPensionOverrides?.FS_2026 ?? 0.8237));
  const [ptIdade, setPtIdade] = useState(String(preferencias?.ptPensionOverrides?.IDADE_NORMAL_2027_ANOS ?? 66.92));
  const { showToast } = useToast();
  const [modalReset, setModalReset] = useState(false);
  const [auditLog, setAuditLog] = useState([]);
  useEffect(() => {
    window.electronAPI?.loadData?.().then(d => setAuditLog((d?.auditLog || []).slice().reverse())).catch(() => {});
  }, []);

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
      const dados = (await window.electronAPI.loadData()) || {};
      const limpos = { ...dados };
      for (const campo of CAMPOS_OPERACIONAIS) {
        delete limpos[campo];
      }
      const res = await window.electronAPI.saveData({ ...limpos, _allowEmptyPortfolio: true });
      if (res && res.ok === false) {
        throw new Error(res.error || "Não foi possível guardar o reset do sistema.");
      }
      await appCtx?.reloadAppData?.();
      setModalReset(false);
      showToast("✓ Sistema resetado", "info");
    } catch (e) {
      console.error("Erro ao resetar sistema:", e);
      showToast(e?.message || "Erro ao resetar sistema", "error");
    }
  };

  return (
    <PageShell gap={24}>
      <PageHeader eyebrow="Sistema" title="CONFIGURAÇÕES" />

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
        const idade = Math.max(16, Math.min(95, now.getFullYear() - bYear - ((now.getMonth() + 1) < bMonth ? 1 : 0)));

        const abrirEdicaoPerfil = () => {
          setPerfilNome(nome);
          setPerfilIdade(idade);
          setPerfilMesNasc(Math.max(1, Math.min(12, bMonth)));
          setEditPerfil(true);
        };

        const guardarPerfilRapido = async () => {
          const nomeLimpo = String(perfilNome || "").trim() || "Utilizador Veltro";
          const idadeNum = Math.max(16, Math.min(95, Math.round(Number(perfilIdade) || idade)));
          const mesNum = Math.max(1, Math.min(12, Math.round(Number(perfilMesNasc) || bMonth)));
          const hadBirthday = (now.getMonth() + 1) >= mesNum;
          const novoBirthYear = now.getFullYear() - idadeNum - (hadBirthday ? 0 : 1);
          const prevPensoes = preferencias?.pensoesPT || {};
          await savePreferencias({
            ...preferencias,
            nomeUtilizador: nomeLimpo,
            birthYear: novoBirthYear,
            birthMonth: mesNum,
            pensoesPT: {
              ...prevPensoes,
              idadeAtual: Math.max(18, Math.min(65, idadeNum)),
            },
          });
          setEditPerfil(false);
          showToast("✓ Perfil atualizado (nome e idade sincronizados)", "success");
        };

        return (
          <Card style={{ padding: 28, border: `1px solid ${withAlpha(T.cyan, 21)}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div className="font-syne" style={{ width: 52, height: 52, borderRadius: 14, background: `${withAlpha(T.cyan, 13)}`, border: `1px solid ${withAlpha(T.cyan, 31)}`, color: T.cyan, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 900 }}>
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
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Btn variant="ghost" onClick={abrirEdicaoPerfil}>
                  ✏️ Editar Nome / Idade
                </Btn>
                <Btn variant="primary" onClick={() => window.dispatchEvent(new Event("show-onboarding"))}>
                  🧙 Editar Plano Completo
                </Btn>
              </div>
            </div>

            {editPerfil && (
              <div style={{ marginTop: 18, padding: 16, borderRadius: 12, background: T.bgInput, border: `1px solid ${withAlpha(T.cyan, 25)}`, display: "grid", gridTemplateColumns: "minmax(180px, 2fr) minmax(100px, 1fr) minmax(130px, 1fr) auto", gap: 12, alignItems: "end" }}>
                <div>
                  <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: T.textSub, textTransform: "uppercase", marginBottom: 6 }}>Nome</label>
                  <input
                    type="text"
                    aria-label="Nome do utilizador"
                    value={perfilNome}
                    onChange={e => setPerfilNome(e.target.value)}
                    placeholder="O teu nome"
                    style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 13, color: T.text, outline: "none", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: T.textSub, textTransform: "uppercase", marginBottom: 6 }}>Idade (anos)</label>
                  <input
                    type="number"
                    aria-label="Idade do utilizador"
                    min={16}
                    max={95}
                    value={perfilIdade}
                    onChange={e => setPerfilIdade(e.target.value)}
                    style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 13, color: T.text, outline: "none", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: T.textSub, textTransform: "uppercase", marginBottom: 6 }}>Mês Nascimento</label>
                  <select
                    aria-label="Mês de nascimento"
                    value={perfilMesNasc}
                    onChange={e => setPerfilMesNasc(Number(e.target.value))}
                    style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 13, color: T.text, outline: "none", boxSizing: "border-box" }}
                  >
                    {["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"].map((m, idx) => (
                      <option key={m} value={idx + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <Btn variant="primary" onClick={guardarPerfilRapido}>Guardar</Btn>
                  <Btn variant="ghost" onClick={() => setEditPerfil(false)}>Cancelar</Btn>
                </div>
              </div>
            )}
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

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 20, alignItems: "start" }}>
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
                    <span style={{ width: 10, height: 10, borderRadius: "50%", background: pr.dark ? (ACCENT_PRESETS.find(a => a.id === pr.defaultAccent)?.dark || ACCENT_PRESETS[0].dark) : (ACCENT_PRESETS.find(a => a.id === pr.defaultAccent)?.light || ACCENT_PRESETS[0].light) }} />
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
                  aria-label={`Cor de destaque ${a.label}`}
                  onClick={() => handlePref("accentColor", a.id)}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    background: col,
                    border: isSel ? `2px solid ${T.text}` : "2px solid transparent",
                    boxShadow: isSel ? `0 0 10px ${withAlpha(col, 56)}` : "none",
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
      <ConfiguracoesSegurancaCard />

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
            { k: "⌘ + H", d: "Esconder / Mostrar Valores" },
            { k: "⌘ + N", d: "Registar Novo Movimento" },
            { k: "Esc", d: "Fechar Assistente / Modais" },
            { k: "⌘ + 1", d: "Ir para Visão Geral" },
            { k: "⌘ + 2", d: "Ir para Movimentos" },
            { k: "⌘ + 3", d: "Ir para Auditoria Mensal" },
            { k: "⌘ + 4", d: "Ir para Portfólio" },
            { k: "⌘ + 5", d: "Ir para O Meu Plano" },
            { k: "⌘ + 6", d: "Ir para Reforma & FIRE" },
            { k: "⌘ + 7", d: "Ir para Configurações" },
          ].map((item, idx) => (
            <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: 10, border: `1px solid ${T.border}`, background: T.bgInput }}>
              <span style={{ fontSize: 11, color: T.textMuted }}>{item.d}</span>
              <kbd style={{ fontSize: 10, fontWeight: 800, color: T.cyan, background: `${withAlpha(T.cyan, 8)}`, border: `1px solid ${withAlpha(T.cyan, 25)}`, borderRadius: 6, padding: "3px 8px" }}>{item.k}</kbd>
            </div>
          ))}
        </div>
      </Card>
        </div>
      )}

      {aba === "sistema" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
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
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, background: T.bgInput || "var(--v-bg-input)", border: `1px solid ${T.border}`, color: T.text, fontSize: 12 }}
            />
          </div>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, fontWeight: 700, marginBottom: 4 }}>Fator Sustentabilidade</div>
            <input
              type="number"
              step="0.0001"
              value={ptFs}
              onChange={(e) => setPtFs(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, background: T.bgInput || "var(--v-bg-input)", border: `1px solid ${T.border}`, color: T.text, fontSize: 12 }}
            />
          </div>
          <div>
            <div style={{ fontSize: 10, color: T.textMuted, fontWeight: 700, marginBottom: 4 }}>Idade Normal Reforma (anos)</div>
            <input
              type="number"
              step="0.01"
              value={ptIdade}
              onChange={(e) => setPtIdade(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, background: T.bgInput || "var(--v-bg-input)", border: `1px solid ${T.border}`, color: T.text, fontSize: 12 }}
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
            style={{ background: T.cyan, color: T.onAccent || "var(--v-on-accent)", border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}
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
    </PageShell>
  );
}
