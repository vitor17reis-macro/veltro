import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import useModalA11y from "../hooks/useModalA11y";

const DESTINOS = [
  { label: "Visão Geral (Cockpit)", path: "/", icon: "◱", keywords: "home inicio dashboard cockpit" },
  { label: "Movimentos (CashBoard)", path: "/movimentos", icon: "⇄", keywords: "cashboard sqlite operacoes movimentos transacoes contas orcamentos recorrentes" },
  { label: "Auditoria Mensal", path: "/tracker", icon: "⌖", keywords: "tracker ledger auditoria mensal fecho" },
  { label: "Portfólio & Mercado", path: "/portfolio", icon: "◈", keywords: "ativos posicoes mercado sp500 cripto" },
  { label: "O Meu Plano (Fases & Aderência)", path: "/plano", icon: "◩", keywords: "planning estrategia fases aderencia plano" },
  { label: "Reforma & FIRE (Monte Carlo & Seg. Social)", path: "/pensoes", icon: "⚖", keywords: "reforma pensao seguranca social ias ppr fire monte carlo cenarios whatif" },
  { label: "Relatório PDF", path: "/relatorio", icon: "▤", keywords: "relatorio pdf imprimir exportar resumo anual" },
  { label: "Configurações", path: "/configuracoes", icon: "⚙", keywords: "sistema backup encriptacao" },
];

export default function CommandPalette() {
  const { T } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selIdx, setSelIdx] = useState(0);
  const { dialogProps } = useModalA11y(open, () => setOpen(false), { autoFocus: false });

  useEffect(() => {
    let awaitingSecondKey = false;
    let resetTimer = null;

    const isTypingContext = (target) => {
      const tag = target?.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
    };

    const SEQ_MAP = { h: "/", m: "/movimentos", t: "/tracker", p: "/portfolio", l: "/plano", s: "/pensoes", c: "/configuracoes" };

    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(o => !o);
        setQuery("");
        setSelIdx(0);
        return;
      }
      if (open || isTypingContext(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (awaitingSecondKey) {
        awaitingSecondKey = false;
        clearTimeout(resetTimer);
        if (SEQ_MAP[key]) {
          e.preventDefault();
          nav(SEQ_MAP[key]);
        }
        return;
      }
      if (key === "g") {
        awaitingSecondKey = true;
        resetTimer = setTimeout(() => { awaitingSecondKey = false; }, 900);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); clearTimeout(resetTimer); };
  }, [open, nav]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DESTINOS;
    return DESTINOS.filter(d => d.label.toLowerCase().includes(q) || d.keywords.includes(q));
  }, [query]);

  useEffect(() => { setSelIdx(0); }, [query]);

  const goTo = useCallback((path) => {
    nav(path);
    setOpen(false);
  }, [nav]);

  const onInputKeyDown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSelIdx(i => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSelIdx(i => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && results[selIdx]) { goTo(results[selIdx].path); }
  };

  if (!open) return null;

  return (
    <div
      style={{ position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "15vh", zIndex: 5000 }}
      onClick={() => setOpen(false)}
    >
      <div
        {...dialogProps}
        aria-label="Paleta de Comandos"
        style={{ background: T.bgCard, border: `1px solid ${T.borderHover}`, borderRadius: 16, width: "min(560px, 90vw)", overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,0.6)", outline: "none" }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 20px", borderBottom: `1px solid ${T.border}` }}>
          <span style={{ color: T.textMuted, fontSize: 16 }}>⌘</span>
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Ir para..."
            style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: T.text, fontSize: 15, fontFamily: "inherit" }}
          />
          <span style={{ fontSize: 10, color: T.textFaint, border: `1px solid ${T.border}`, borderRadius: 4, padding: "2px 6px" }}>ESC</span>
        </div>
        <div style={{ maxHeight: 320, overflowY: "auto", padding: 8 }}>
          {results.length === 0 && (
            <div style={{ padding: "20px", textAlign: "center", fontSize: 12, color: T.textMuted }}>Sem resultados</div>
          )}
          {results.map((d, i) => (
            <div
              key={d.path}
              onClick={() => goTo(d.path)}
              onMouseEnter={() => setSelIdx(i)}
              style={{
                display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10,
                background: i === selIdx ? T.bgHover : "transparent", cursor: "pointer", transition: "background 0.1s",
              }}
            >
              <span style={{ fontSize: 16, width: 20, textAlign: "center", color: T.textSub }}>{d.icon}</span>
              <span style={{ fontSize: 13, color: T.text, fontWeight: i === selIdx ? 700 : 500 }}>{d.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
