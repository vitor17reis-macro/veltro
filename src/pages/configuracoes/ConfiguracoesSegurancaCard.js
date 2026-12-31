import React, { useState, useEffect } from "react";
import { withAlpha } from "../../theme";
import { useApp } from "../../context/AppContext";
import { useToast } from "../../context/ToastContext";
import { Card, Btn, Slicer, Badge } from "../../components/ui";
import ConfirmModal from "../../components/ConfirmModal";
import useModalA11y from "../../hooks/useModalA11y";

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
    <div style={{ position: "fixed", inset: 0, background: T.isDark ? "rgba(0,0,0,0.85)" : "rgba(15,23,42,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 4000 }} onClick={onClose}>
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
    <div style={{ position: "fixed", inset: 0, background: T.isDark ? "rgba(0,0,0,0.85)" : "rgba(15,23,42,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 4000 }} onClick={onClose}>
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

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function ConfiguracoesSegurancaCard() {
  const { T, refreshCashboardSummary } = useApp();
  const { showToast } = useToast();
  const [secStatus, setSecStatus] = useState(null);
  const [autoLockMin, setAutoLockMin] = useState(() => String(localStorage.getItem("veltro_autolock_min") ?? "15"));
  const [modalPin, setModalPin] = useState(false);
  const [modalEncriptar, setModalEncriptar] = useState(null); // "on" | "off" | "reconcile" | null
  const [backupsStatus, setBackupsStatus] = useState(null);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [restoreConfirmTarget, setRestoreConfirmTarget] = useState(null); // { name, date, encrypted } | null
  const [restorePinTarget, setRestorePinTarget] = useState(null); // { name, date, encrypted } | null
  const [restoring, setRestoring] = useState(false);

  const refreshSecStatus = async (notify = false) => {
    try {
      const next = await window.electronAPI?.securityStatus?.();
      if (next) setSecStatus(next);
      if (notify) {
        showToast(
          next?.dbStatus?.hybridState
            ? "Estado híbrido ainda detetado — reconciliação recomendada"
            : "✓ Estado de segurança sincronizado",
          next?.dbStatus?.hybridState ? "info" : "success",
        );
      }
    } catch (e) {
      console.warn("[Security] Erro ao verificar estado:", e?.message);
      if (notify) showToast("Não foi possível verificar o estado de segurança", "error");
    }
  };

  const refreshBackupsStatus = async (notify = false) => {
    if (!window.electronAPI?.backupsStatus) return;
    setBackupsLoading(true);
    try {
      const res = await window.electronAPI.backupsStatus();
      if (res?.ok) setBackupsStatus(res);
      if (notify) {
        showToast(res?.ok ? "✓ Saúde dos backups atualizada" : (res?.error || "Erro ao ler backups"), res?.ok ? "success" : "error");
      }
    } catch (e) {
      console.warn("[Backups] Erro ao ler metadados:", e?.message);
      if (notify) showToast("Não foi possível ler o estado dos backups", "error");
    } finally {
      setBackupsLoading(false);
    }
  };

  useEffect(() => {
    refreshSecStatus(false);
    refreshBackupsStatus(false);
  }, []);

  const handleExecutarRestauroPlain = async () => {
    if (!restoreConfirmTarget) return;
    setRestoring(true);
    try {
      const res = await window.electronAPI?.backupsRestoreSqlite?.({ fileName: restoreConfirmTarget.name });
      if (res?.ok) {
        setRestoreConfirmTarget(null);
        showToast(`✓ Base de dados restaurada a partir de ${restoreConfirmTarget.date} (cópia .pre-restore guardada)`, "success");
        await refreshCashboardSummary?.();
        await refreshBackupsStatus(false);
      } else {
        showToast(res?.error || "Falha ao restaurar backup", "error");
      }
    } finally {
      setRestoring(false);
    }
  };

  const handleExecutarRestauroPin = async (pin) => {
    if (!restorePinTarget) return { error: "Backup não selecionado" };
    const res = await window.electronAPI?.backupsRestoreSqlite?.({ fileName: restorePinTarget.name, pin });
    if (res?.ok) {
      const restoredDate = restorePinTarget.date;
      setRestorePinTarget(null);
      showToast(`✓ Base de dados cifrada restaurada (${restoredDate})`, "success");
      await refreshCashboardSummary?.();
      await refreshBackupsStatus(false);
      return {};
    }
    return { error: res?.error || "Erro ao restaurar backup encriptado" };
  };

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

  const handleConfirmarEncriptacao = async (pin) => {
    if (modalEncriptar === "reconcile") {
      const res = await window.electronAPI?.securityReconcileEncryption?.(pin);
      if (res?.ok) {
        setModalEncriptar(null);
        showToast("✓ Base de dados SQLite reconciliada e encriptada", "success");
        await refreshSecStatus(false);
        return {};
      }
      return { error: res?.error || "Erro ao reconciliar encriptação" };
    }
    const fn = modalEncriptar === "on"
      ? window.electronAPI?.securityEnableEncryption
      : window.electronAPI?.securityDisableEncryption;
    const res = await fn?.(pin);
    if (res?.ok) {
      setSecStatus(s => ({ ...s, encryptionEnabled: modalEncriptar === "on" }));
      setModalEncriptar(null);
      showToast(modalEncriptar === "on" ? "✓ Dados encriptados" : "Encriptação desativada", "success");
      refreshSecStatus(false);
      return {};
    }
    return { error: res?.error || "Erro" };
  };

  const modalTitulo = modalEncriptar === "reconcile"
    ? "Reconciliar Encriptação SQLite"
    : modalEncriptar === "on"
      ? "Ativar Encriptação"
      : "Desativar Encriptação";

  const modalAviso = modalEncriptar === "reconcile"
    ? "Confirma o teu PIN atual para cifrar diretamente cashboard.db em cashboard.db.enc sem desativar a encriptação."
    : modalEncriptar === "on"
      ? "Confirma o teu PIN para cifrar os dados. Se esqueceres o PIN depois disto, os dados ficam permanentemente inacessíveis."
      : undefined;

  return (
    <>
      <Card style={{ padding: 28 }}>
        <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 24 }}>Segurança</div>
        {secStatus?.dbStatus?.hybridState && (() => {
          const { plainExists, encExists } = secStatus.dbStatus;
          const canDirectReconcile = Boolean(secStatus.encryptionEnabled && plainExists && !encExists);
          const hybridMsg = (plainExists && encExists)
            ? "Coexistem cashboard.db e cashboard.db.enc — reconciliação recomendada."
            : canDirectReconcile
              ? "dados.json está encriptado, mas cashboard.db ainda está em texto simples."
              : "Existe cashboard.db.enc, mas dados.json não está encriptado.";
          return (
            <div
              role="alert"
              aria-live="assertive"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 14,
                flexWrap: "wrap",
                padding: "14px 18px",
                marginBottom: 18,
                borderRadius: 12,
                border: `1px solid ${T.amber}`,
                background: `${withAlpha(T.amber, 8)}`,
              }}
            >
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: T.amber, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
                  ⚠ Estado Híbrido de Encriptação Detetado
                </div>
                <div style={{ fontSize: 12, color: T.text, lineHeight: 1.45 }}>
                  {hybridMsg}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Btn
                  variant="primary"
                  onClick={() => {
                    if (canDirectReconcile) setModalEncriptar("reconcile");
                    else if (!secStatus?.enabled) setModalPin(true);
                    else setModalEncriptar(secStatus.encryptionEnabled ? "off" : "on");
                  }}
                >
                  Reconciliar / Re-encriptar
                </Btn>
                <Btn variant="secondary" onClick={() => refreshSecStatus(true)}>
                  Re-verificar estado
                </Btn>
              </div>
            </div>
          );
        })()}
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
            <Slicer
              size="sm"
              value={autoLockMin}
              onChange={v => {
                setAutoLockMin(v);
                localStorage.setItem("veltro_autolock_min", v);
                window.dispatchEvent(new Event("veltro:autolock-changed"));
                showToast("✓ Auto-Lock atualizado", "success");
              }}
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

      <Card style={{ padding: 28, marginTop: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 14, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>
              Saúde dos Backups
            </div>
            <div style={{ fontSize: 11, color: T.textMuted, marginTop: 4 }}>
              Metadados locais das cópias automáticas (rotação 30 dias · permissões 0600).
            </div>
          </div>
          <Btn variant="secondary" onClick={() => refreshBackupsStatus(true)} disabled={backupsLoading}>
            {backupsLoading ? "A atualizar..." : "Atualizar"}
          </Btn>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 16 }}>
          {(() => {
            const lastDados = backupsStatus?.dadosBackups?.[0] || null;
            const lastSql = backupsStatus?.sqliteBackups?.[0] || null;
            return (
              <>
                <div style={{ padding: "14px 16px", borderRadius: 12, background: T.bgElevated, border: `1px solid ${T.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textMuted }}>
                      Dados & Plano (JSON)
                    </span>
                    {lastDados && (
                      <Badge color={lastDados.encrypted ? T.green : T.amber}>
                        {lastDados.encrypted ? "Cifrado" : "Texto simples"}
                      </Badge>
                    )}
                  </div>
                  <div className="v-num" style={{ fontSize: 15, fontWeight: 800, color: T.text }}>
                    {lastDados ? lastDados.date : "Sem backups"}
                  </div>
                  <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
                    {lastDados
                      ? `${formatBytes(lastDados.sizeBytes)} · ${backupsStatus.dadosBackups.length} cópia(s)`
                      : "Criado automaticamente ao guardar dados."}
                  </div>
                </div>

                <div style={{ padding: "14px 16px", borderRadius: 12, background: T.bgElevated, border: `1px solid ${T.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textMuted }}>
                      CashBoard (SQLite)
                    </span>
                    {lastSql && (
                      <Badge color={lastSql.encrypted ? T.green : T.amber}>
                        {lastSql.encrypted ? "Cifrado" : "Texto simples"}
                      </Badge>
                    )}
                  </div>
                  <div className="v-num" style={{ fontSize: 15, fontWeight: 800, color: T.text }}>
                    {lastSql ? lastSql.date : "Sem backups"}
                  </div>
                  <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
                    {lastSql
                      ? `${formatBytes(lastSql.sizeBytes)} · ${backupsStatus.sqliteBackups.length} cópia(s) · Total ${formatBytes(backupsStatus.totalBytes)}`
                      : "Criado automaticamente ao abrir ou gravar."}
                  </div>
                </div>
              </>
            );
          })()}
        </div>

        {(backupsStatus?.sqliteBackups?.length || 0) > 0 && (
          <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 14 }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: T.textMuted, marginBottom: 10 }}>
              Restauro Assistido SQLite (cria cópia .pre-restore antes de substituir)
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {backupsStatus.sqliteBackups.slice(0, 5).map((b) => (
                <div
                  key={b.name}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                    padding: "10px 14px",
                    borderRadius: 10,
                    background: T.bgInput,
                    border: `1px solid ${T.border}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span className="v-num" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{b.date}</span>
                    <span style={{ fontSize: 11, color: T.textMuted }}>{b.name}</span>
                    <span className="v-num" style={{ fontSize: 11, color: T.textSub }}>{formatBytes(b.sizeBytes)}</span>
                    <Badge color={b.encrypted ? T.green : T.amber}>{b.encrypted ? "AES-256" : "Texto simples"}</Badge>
                  </div>
                  <Btn
                    variant="secondary"
                    onClick={() => {
                      if (b.encrypted) setRestorePinTarget(b);
                      else setRestoreConfirmTarget(b);
                    }}
                  >
                    Restaurar
                  </Btn>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <ConfirmModal
        open={Boolean(restoreConfirmTarget)}
        title="Restaurar Backup SQLite?"
        message={restoreConfirmTarget
          ? `Vais substituir a base de dados CashBoard atual pela cópia de ${restoreConfirmTarget.date} (${restoreConfirmTarget.name}). Será guardada primeiro uma cópia de segurança .pre-restore.`
          : ""}
        confirmLabel={restoring ? "A restaurar..." : "Confirmar Restauro"}
        danger
        onConfirm={handleExecutarRestauroPlain}
        onCancel={() => !restoring && setRestoreConfirmTarget(null)}
      />

      {restorePinTarget && (
        <ModalConfirmarPin
          titulo="Restaurar Backup SQLite Cifrado"
          aviso={`Confirma o teu PIN para validar a integridade AES-256-GCM e restaurar ${restorePinTarget.name} (${restorePinTarget.date}). O ficheiro atual será guardado em .pre-restore.`}
          onConfirm={handleExecutarRestauroPin}
          onClose={() => setRestorePinTarget(null)}
        />
      )}

      {modalPin && <ModalDefinirPin requireCurrentPin={Boolean(secStatus?.enabled)} onConfirm={handleDefinirPin} onClose={() => setModalPin(false)} />}
      {modalEncriptar && (
        <ModalConfirmarPin
          titulo={modalTitulo}
          aviso={modalAviso}
          onConfirm={handleConfirmarEncriptacao}
          onClose={() => setModalEncriptar(null)}
        />
      )}
    </>
  );
}

export default React.memo(ConfiguracoesSegurancaCard);
