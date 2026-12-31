import React, { useState, useEffect, useRef } from "react";
import { withAlpha } from "../theme";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import { trainCopilot, getCopilotStatus } from "../copilot/wasmBridge";
import { evaluateCopilotInput } from "../copilot/copilotExecutor";
import VeltroDatePicker from "./VeltroDatePicker";
import DarkDropdown from "./DarkDropdown";

const DEFAULT_SUGGESTIONS = [
  "Estou a gastar muito?",
  "O que achas do meu portfólio?",
  "Podes-me explicar o meu plano?",
  "Fecha a auditoria deste mês",
];

const FLOW_GROUPS = [
  {
    id: "movimentos",
    label: "💳 Movimentos",
    items: [
      { label: "Registar despesa", mode: "fill", text: "Gastei 15€ em café hoje" },
      { label: "Registar receita", mode: "fill", text: "Recebi 1500€ de salário" },
      { label: "Transferir entre contas", mode: "fill", text: "Transfere 200€ da conta à ordem para a poupança" },
      { label: "Editar última despesa", mode: "fill", text: "Muda o valor da última despesa para 25€" },
      { label: "Anular última despesa", mode: "run", text: "Anula a última despesa" },
      { label: "Gastos últimos 30 dias", mode: "run", text: "Quanto gastei nos últimos 30 dias?" },
      { label: "Top recorrências", mode: "run", text: "Top recorrências" },
      { label: "Saldo livre", mode: "run", text: "Qual a minha liquidez livre?" },
    ],
  },
  {
    id: "orcamentos",
    label: "📊 Orçamentos",
    items: [
      { label: "Ver orçamentos", mode: "run", text: "Mostra-me os meus orçamentos" },
      { label: "O que está por definir?", mode: "run", text: "O que está por definir?" },
      { label: "Definir orçamento", mode: "fill", text: "Define o orçamento de alimentação em 300€" },
      { label: "Remover limite", mode: "fill", text: "Tira o limite do ginásio" },
      { label: "Estou a gastar muito?", mode: "run", text: "Estou a gastar muito?" },
      { label: "Histórico completo", mode: "run", text: "Mostra o histórico todo de despesas" },
    ],
  },
  {
    id: "portfolio",
    label: "📈 Portfólio",
    items: [
      { label: "Auditoria do portfólio", mode: "run", text: "O que achas do meu portfólio?" },
      { label: "Comprar ativo", mode: "fill", text: "Comprei 100€ de BTC" },
      { label: "Simular rebalanceamento", mode: "fill", text: "Simula distribuir 500€ pelo portfólio" },
      { label: "Stress test (-50%)", mode: "run", text: "Como ficava a carteira se caísse 50%?" },
      { label: "Ciclo Cripto 4 anos", mode: "run", text: "Em que fase do ciclo cripto estamos?" },
      { label: "IRS mais-valias", mode: "run", text: "Quanto vou pagar de IRS pelas mais-valias?" },
      { label: "Atualizar cotações", mode: "run", text: "Atualiza os preços do portfólio" },
    ],
  },
  {
    id: "fire",
    label: "🔥 FIRE & Pensões",
    items: [
      { label: "Explicar o meu plano", mode: "run", text: "Podes-me explicar o meu plano?" },
      { label: "Real vs. Plano", mode: "run", text: "Estou adiantado ou atrasado face ao plano?" },
      { label: "Fechar auditoria mensal", mode: "run", text: "Fecha a auditoria deste mês" },
      { label: "Simular Pensões PT", mode: "run", text: "Quanto vou receber de reforma em Portugal?" },
      { label: "Amortizar vs S&P 500", mode: "run", text: "Vale a pena amortizar a casa ou investir no SP500?" },
    ],
  },
  {
    id: "sistema",
    label: "⚙️ Sistema",
    items: [
      { label: "Abrir Portfólio", mode: "run", text: "Vai para o portfólio" },
      { label: "Abrir Movimentos", mode: "run", text: "Abre os movimentos" },
      { label: "Modo Privado", mode: "run", text: "Ativa o modo privado" },
      { label: "Alternar Tema", mode: "run", text: "Muda para modo escuro" },
      { label: "Exportar PDF", mode: "run", text: "Gera o relatório em PDF" },
      { label: "Exportar Backup", mode: "run", text: "Exporta um backup dos dados" },
    ],
  },
];

function renderFormattedText(text) {
  return String(text || "").split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return (
      <div key={i} style={{ minHeight: line ? undefined : 6 }}>
        {parts.map((p, idx) => {
          if (p.startsWith("**") && p.endsWith("**")) {
            return <strong key={idx} style={{ fontWeight: 800 }}>{p.slice(2, -2)}</strong>;
          }
          if (p.startsWith("*") && p.endsWith("*")) {
            return <em key={idx} style={{ opacity: 0.85 }}>{p.slice(1, -1)}</em>;
          }
          return <span key={idx}>{p}</span>;
        })}
      </div>
    );
  });
}

export default function CopilotDrawer({ open, onClose }) {
  const appCtx = useApp();
  const { T, portfolio_posicoes } = appCtx;
  const { showToast } = useToast();
  const nav = useNavigate();

  const [input, setInput] = useState("");
  const [showFlows, setShowFlows] = useState(false);
  const [activeFlowGroup, setActiveFlowGroup] = useState("movimentos");
  const [cashboardData, setCashboardData] = useState(null);
  const [trainedInfo, setTrainedInfo] = useState({ trainedCount: 0, usingWasm: false });
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      text: "Olá! Sou o **Copiloto Local do Veltro PRO** (100% privado e offline). Posso registar movimentos, gerir orçamentos, simular rebalanceamentos, analisar gastos ou navegar para qualquer secção da app.",
    },
  ]);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionValues, setActionValues] = useState({});
  const [executing, setExecuting] = useState(false);
  const [memory, setMemory] = useState({ lastTopic: null, lastCreatedTx: null, pendingSlot: null, lastAction: null });
  const [dynamicSuggestions, setDynamicSuggestions] = useState(DEFAULT_SUGGESTIONS);

  const inputRef = useRef(null);
  const endRef = useRef(null);

  // Carrega SQLite e treina o classificador ML sempre que abre
  useEffect(() => {
    if (!open) return;
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 60);
    if (window.electronAPI?.cashboardLoad) {
      window.electronAPI.cashboardLoad()
        .then(data => {
          if (data) {
            setCashboardData(data);
            const info = trainCopilot(
              data.transactions || [],
              data.categories || [],
              data.accounts || [],
              portfolio_posicoes || [],
            );
            setTrainedInfo(info);
          }
        })
        .catch(() => {});
    } else {
      setTrainedInfo(getCopilotStatus());
    }
    return () => clearTimeout(focusTimer);
  }, [open, portfolio_posicoes]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pendingAction]);

  // Atalhos dentro do Drawer: Esc fecha, Enter confirma cartão pendente se input vazio
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (pendingAction) setPendingAction(null);
        else onClose?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pendingAction, onClose]);

  const handleSend = async (textOverride) => {
    const query = String(textOverride ?? input).trim();
    if (!query) return;
    setInput("");
    setMessages(prev => [...prev, { id: `u-${Date.now()}`, role: "user", text: query }]);

    // Recarrega sempre o SQLite fresco antes de responder (garante deteção em tempo real de alterações feitas na app)
    let freshDb = cashboardData;
    if (window.electronAPI?.cashboardLoad) {
      try {
        const loaded = await window.electronAPI.cashboardLoad();
        if (loaded) {
          freshDb = loaded;
          setCashboardData(loaded);
          setTrainedInfo(trainCopilot(loaded.transactions || [], loaded.categories || [], loaded.accounts || [], portfolio_posicoes || []));
        }
      } catch {}
    }

    const res = evaluateCopilotInput(query, appCtx, freshDb, nav, showToast, memory);
    if (res.nextMemory) {
      setMemory(prev => ({ ...prev, ...res.nextMemory }));
    }
    if (Array.isArray(res.suggestions) && res.suggestions.length > 0) {
      setDynamicSuggestions(res.suggestions);
    }
    setMessages(prev => [...prev, { id: `a-${Date.now() + 1}`, role: "assistant", text: res.reply }]);

    if (res.pendingAction) {
      const initVals = {};
      (res.pendingAction.fields || []).forEach(f => { initVals[f.key] = f.value; });
      setActionValues(initVals);
      setPendingAction(res.pendingAction);
    } else {
      setPendingAction(null);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction || executing) return;
    setExecuting(true);
    try {
      const result = await pendingAction.execute(actionValues);
      const resultMsg = typeof result === "object" && result !== null ? result.text : result;
      setMemory(prev => ({
        ...prev,
        ...(result?.createdTx ? { lastTopic: "tx", lastCreatedTx: result.createdTx } : {}),
        ...(result?.clearedLastTx ? { lastCreatedTx: null } : {}),
        ...(result?.lastAction ? { lastAction: result.lastAction } : {}),
        ...(result?.clearedLastAction ? { lastAction: null } : {}),
      }));
      setMessages(prev => [...prev, { id: `ok-${Date.now()}`, role: "assistant", text: `✓ ${resultMsg}` }]);
      setPendingAction(null);
      if (window.electronAPI?.cashboardLoad) {
        const fresh = await window.electronAPI.cashboardLoad();
        if (fresh) {
          setCashboardData(fresh);
          setTrainedInfo(trainCopilot(fresh.transactions || [], fresh.categories || [], fresh.accounts || [], portfolio_posicoes || []));
        }
      }
    } catch (e) {
      setMessages(prev => [...prev, { id: `err-${Date.now()}`, role: "assistant", text: `⚠️ Erro: ${e.message}` }]);
    } finally {
      setExecuting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="veltro-modal-backdrop" style={{ position: "fixed", inset: 0, zIndex: 6000, display: "flex", justifyContent: "flex-end", background: T.backdrop || "var(--v-backdrop)", backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Copiloto Veltro"
        onClick={e => e.stopPropagation()}
        style={{
          width: 440,
          maxWidth: "95vw",
          height: "100vh",
          background: T.bgCard,
          borderLeft: `1px solid ${T.border}`,
          display: "flex",
          flexDirection: "column",
          boxShadow: T.isDark ? "-12px 0 40px rgba(0,0,0,0.5)" : "-12px 0 32px rgba(15,23,42,0.14)",
        }}
      >
        {/* Header */}
        <div style={{
          flexShrink: 0,
          padding: "14px 18px",
          borderBottom: `1px solid ${T.border}`,
          background: T.isDark ? "linear-gradient(135deg, rgba(34,211,238,0.08) 0%, rgba(15,23,42,0.4) 100%)" : `linear-gradient(135deg, ${withAlpha(T.cyan, 7)} 0%, ${T.bgElevated} 100%)`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              background: `linear-gradient(135deg, ${T.cyan} 0%, ${T.accent} 100%)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 15,
              color: T.isDark ? T.bg : T.bgCard,
              fontWeight: 900,
              boxShadow: "0 4px 14px rgba(34,211,238,0.3)",
            }}>
              ⚡
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: T.text, letterSpacing: "0.02em" }}>
                  Copiloto Veltro
                </span>
                <span style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: "2px 6px",
                  borderRadius: 999,
                  background: "rgba(16,185,129,0.14)",
                  color: T.green,
                  border: `1px solid ${withAlpha(T.green, 30)}`,
                }}>
                  100% Offline
                </span>
              </div>
              <div style={{ fontSize: 10, color: T.textSub, marginTop: 2 }}>
                Treinado com <strong>{trainedInfo.trainedCount}</strong> movimentos · ⌘+J
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {messages.length > 1 && (
              <button
                type="button"
                title="Nova conversa"
                aria-label="Nova conversa"
                onClick={() => {
                  setMessages([messages[0]]);
                  setPendingAction(null);
                  setMemory({ lastTopic: null, lastCreatedTx: null, lastAction: null, pendingSlot: null });
                }}
                style={{ background: T.bgElevated, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: 8, width: 28, height: 28, cursor: "pointer", fontSize: 12 }}
              >
                ↺
              </button>
            )}
            <button
              type="button"
              aria-label="Fechar Copiloto"
              onClick={onClose}
              style={{ background: T.bgElevated, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: 8, width: 28, height: 28, cursor: "pointer", fontSize: 12 }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Mensagens */}
        <div role="log" aria-live="polite" style={{ flex: 1, overflowY: "auto", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12 }}>
          {messages.length <= 1 && !pendingAction ? (
            <div style={{ margin: "auto 0", display: "flex", flexDirection: "column", gap: 14, padding: "8px 4px" }}>
              <div style={{ textAlign: "center", paddingBottom: 4 }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>Em que posso ajudar hoje?</div>
                <div style={{ fontSize: 11, color: T.textSub, marginTop: 4 }}>
                  Escolhe uma área abaixo ou escreve livremente em português.
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                {FLOW_GROUPS.map((g, idx) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => { setActiveFlowGroup(g.id); setShowFlows(true); }}
                    style={{
                      gridColumn: idx === FLOW_GROUPS.length - 1 && FLOW_GROUPS.length % 2 === 1 ? "span 2" : undefined,
                      textAlign: "left",
                      padding: "11px 12px",
                      borderRadius: 12,
                      background: T.bgElevated,
                      border: `1px solid ${T.border}`,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{g.label}</span>
                    <span style={{ fontSize: 10, color: T.textSub }}>{g.items.length} ações disponíveis</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map(m => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: "88%",
                  background: m.role === "user"
                    ? (T.isDark ? "linear-gradient(135deg, rgba(34,211,238,0.18) 0%, rgba(2,132,199,0.18) 100%)" : (T.accentSoft || withAlpha(T.cyan, 9)))
                    : T.bgElevated,
                  border: `1px solid ${m.role === "user" ? (T.accentBorder || withAlpha(T.cyan, 33)) : T.border}`,
                  borderRadius: m.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                  padding: "10px 14px",
                  fontSize: 12,
                  lineHeight: 1.55,
                  color: T.text,
                }}
              >
                <span className={m.role === "assistant" && /€/.test(String(m.text || "")) ? "money-blur" : undefined}>{renderFormattedText(m.text)}</span>
              </div>
            ))
          )}

          {/* Cartão de Confirmação Rápido */}
          {pendingAction && (
            <div
              style={{
                background: T.bgHover,
                border: `1px solid ${withAlpha(pendingAction.danger ? T.rose : T.cyan, 38)}`,
                borderRadius: 14,
                padding: 14,
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: pendingAction.danger ? T.rose : T.cyan, textTransform: "uppercase" }}>
                  {pendingAction.title}
                </span>
                <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 6, background: T.bgInput, color: T.textSub, fontWeight: 700 }}>
                  {pendingAction.badge}
                </span>
              </div>

              {(pendingAction.fields || []).map(f => (
                <div key={f.key} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <label style={{ fontSize: 10, color: T.textSub, fontWeight: 700 }}>{f.label}</label>
                  {f.type === "select" ? (
                    <DarkDropdown
                      value={actionValues[f.key] ?? ""}
                      onChange={val => setActionValues(v => ({ ...v, [f.key]: val }))}
                      options={f.options || []}
                    />
                  ) : f.type === "date" ? (
                    <VeltroDatePicker
                      value={actionValues[f.key] ?? ""}
                      onChange={e => setActionValues(v => ({ ...v, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      type={f.type || "text"}
                      step={f.type === "number" ? "0.01" : undefined}
                      value={actionValues[f.key] ?? ""}
                      onChange={e => setActionValues(v => ({ ...v, [f.key]: e.target.value }))}
                      onKeyDown={e => { if (e.key === "Enter") handleConfirmAction(); }}
                      style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", color: T.text, fontSize: 12 }}
                    />
                  )}
                </div>
              ))}

              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  aria-label="Confirmar ação do Copiloto"
                  onClick={handleConfirmAction}
                  disabled={executing}
                  style={{
                    flex: 1,
                    padding: "9px 12px",
                    borderRadius: 8,
                    border: "none",
                    background: pendingAction.danger ? T.rose : T.green,
                    color: T.isDark ? T.bg : T.bgCard,
                    fontWeight: 800,
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {executing ? "A executar..." : "✓ Confirmar (Enter)"}
                </button>
                <button type="button"
                  onClick={() => setPendingAction(null)}
                  style={{ padding: "9px 12px", borderRadius: 8, border: `1px solid ${T.border}`, background: "transparent", color: T.textSub, fontSize: 12, cursor: "pointer" }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Painel de Fluxos Guiados (Command Palette limpa) */}
        {showFlows && (
          <div style={{
            padding: "12px 14px",
            borderTop: `1px solid ${T.border}`,
            background: T.bgCardAlt || T.bgElevated,
          }}>
            <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 8, marginBottom: 8, borderBottom: `1px solid ${T.border}` }}>
              {FLOW_GROUPS.map(g => {
                const active = activeFlowGroup === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setActiveFlowGroup(g.id)}
                    style={{
                      fontSize: 11,
                      fontWeight: active ? 700 : 500,
                      padding: "5px 10px",
                      borderRadius: 999,
                      whiteSpace: "nowrap",
                      background: active ? withAlpha(T.cyan, 14) : "transparent",
                      color: active ? T.cyan : T.textSub,
                      border: `1px solid ${active ? withAlpha(T.cyan, 40) : "transparent"}`,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, maxHeight: 150, overflowY: "auto" }}>
              {(FLOW_GROUPS.find(g => g.id === activeFlowGroup)?.items || []).map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setShowFlows(false);
                    if (item.mode === "run") {
                      handleSend(item.text);
                    } else {
                      setInput(item.text);
                      setTimeout(() => inputRef.current?.focus(), 30);
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 6,
                    textAlign: "left",
                    fontSize: 11,
                    fontWeight: 500,
                    padding: "7px 10px",
                    borderRadius: 8,
                    background: T.bgElevated,
                    border: `1px solid ${T.border}`,
                    color: T.text,
                    cursor: "pointer",
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.label}</span>
                  <span style={{ fontSize: 10, color: item.mode === "fill" ? T.textMuted : T.cyan, flexShrink: 0 }}>
                    {item.mode === "fill" ? "Editar" : "Abrir"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Sugestões rápidas em linha única sem corte */}
        <div style={{
          padding: "8px 14px",
          borderTop: `1px solid ${T.border}`,
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          alignItems: "center",
        }}>
          <button
            type="button"
            aria-expanded={showFlows}
            aria-label="Mostrar ou ocultar fluxos guiados"
            onClick={() => setShowFlows(v => !v)}
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "5px 10px",
              borderRadius: 999,
              whiteSpace: "nowrap",
              background: showFlows ? T.cyan : withAlpha(T.cyan, 13),
              border: `1px solid ${withAlpha(T.cyan, 40)}`,
              color: showFlows ? (T.isDark ? T.bg : T.bgCard) : T.cyan,
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            ✨ Fluxos
          </button>
          {dynamicSuggestions.slice(0, 2).map((s, idx) => (
            <button type="button"
              key={idx}
              onClick={() => handleSend(s)}
              style={{
                fontSize: 11,
                padding: "5px 10px",
                borderRadius: 999,
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                background: T.bgElevated,
                border: `1px solid ${T.border}`,
                color: T.textSub,
                cursor: "pointer",
              }}
            >
              {s}
            </button>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={e => { e.preventDefault(); handleSend(); }}
          style={{ flexShrink: 0, padding: "12px 16px", borderTop: `1px solid ${T.border}`, background: T.bgCard, display: "flex", gap: 8 }}
        >
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Escreve um comando ou pergunta em PT..."
            style={{
              flex: 1,
              background: T.bgInput,
              border: `1px solid ${T.border}`,
              borderRadius: 10,
              padding: "10px 12px",
              color: T.text,
              fontSize: 12,
            }}
          />
          <button
            type="submit"
            aria-label="Enviar mensagem ao Copiloto"
            style={{
              padding: "10px 16px",
              borderRadius: 10,
              border: "none",
              background: T.cyan,
              color: T.isDark ? T.bg : T.bgCard,
              fontWeight: 800,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}
