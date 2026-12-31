import { useState, useRef, useEffect } from "react";
import { withAlpha } from "../theme";

const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/**
 * Seletor de período compacto e escalável (10+ anos sem listas longas):
 * - Pills rápidas: 3M, 6M, Ano, Tudo
 * - Navegador ‹ Mês AAAA › com popover em grelha 4x3 (Jan…Dez)
 */
export default function PeriodSelector({ value, onChange, activeYm, ymOptions = [], byYearMonth = {}, T }) {
  const [open, setOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => Number((activeYm || "2026-01").slice(0, 4)) || new Date().getFullYear());
  const rootRef = useRef(null);

  const isMonth = /^\d{4}-\d{2}$/.test(value || "");
  const curYm = isMonth ? value : (activeYm || ymOptions[0] || new Date().toISOString().slice(0, 7));
  const curYear = Number(curYm.slice(0, 4));
  const curMonthIdx = Math.max(0, Math.min(11, Number(curYm.slice(5, 7)) - 1));
  const curLabel = `${MONTHS_PT[curMonthIdx]} ${curYear}`;
  const curCount = byYearMonth[curYm]?.txCount || 0;

  useEffect(() => {
    if (!open) return undefined;
    setPickerYear(curYear);
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, curYear]);

  const stepMonth = (delta) => {
    const abs = curYear * 12 + curMonthIdx + delta;
    const ny = Math.floor(abs / 12);
    const nm = ((abs % 12) + 12) % 12 + 1;
    onChange(`${ny}-${String(nm).padStart(2, "0")}`);
  };

  const quickPills = [
    { key: "last3", label: "3M" },
    { key: "last6", label: "6M" },
    { key: `year:${curYear}`, label: `${curYear}` },
    { key: "all", label: "Tudo" },
  ];

  const pillStyle = (active) => ({
    padding: "7px 12px",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 11,
    fontWeight: 700,
    border: `1px solid ${active ? T.cyan : T.border}`,
    background: active ? withAlpha(T.cyan, 12) : T.bgCard,
    color: active ? T.cyan : T.textSub,
    transition: "all 0.15s ease",
  });

  const navBtnStyle = {
    background: "transparent",
    border: "none",
    color: T.textSub,
    cursor: "pointer",
    padding: "6px 9px",
    fontSize: 14,
    fontWeight: 700,
    lineHeight: 1,
    borderRadius: 6,
  };

  return (
    <div ref={rootRef} style={{ position: "relative", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {quickPills.map((pill) => (
          <button key={pill.key} type="button" aria-pressed={value === pill.key} onClick={() => onChange(pill.key)} style={pillStyle(value === pill.key)}>
            {pill.label}
          </button>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          borderRadius: 9,
          border: `1px solid ${isMonth ? T.cyan : T.border}`,
          background: isMonth ? withAlpha(T.cyan, 8) : T.bgCard,
          padding: "1px 2px",
        }}
      >
        <button type="button" onClick={() => stepMonth(-1)} title="Mês anterior" aria-label="Mês anterior" style={navBtnStyle}>‹</button>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`Selecionar mês e ano (${curLabel})`}
          onClick={() => setOpen((o) => !o)}
          style={{
            background: "transparent",
            border: "none",
            color: isMonth ? T.cyan : T.text,
            cursor: "pointer",
            padding: "6px 10px",
            fontSize: 12,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          {curLabel} {curCount > 0 && <span style={{ opacity: 0.75, fontSize: 10 }}>({curCount})</span>}
        </button>
        <button type="button" onClick={() => stepMonth(1)} title="Mês seguinte" aria-label="Mês seguinte" style={navBtnStyle}>›</button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Seletor de mês e ano"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            left: 0,
            zIndex: 200,
            width: 268,
            padding: 12,
            borderRadius: 12,
            background: T.bgCard,
            border: `1px solid ${T.border}`,
            boxShadow: T.shadowHover || "0 16px 40px rgba(0,0,0,0.45)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <button type="button" onClick={() => setPickerYear((y) => y - 1)} aria-label="Ano anterior" style={navBtnStyle}>‹</button>
            <button
              type="button"
              onClick={() => { onChange(`year:${pickerYear}`); setOpen(false); }}
              title={`Ver ano ${pickerYear} completo`}
              style={{
                background: "transparent",
                border: "none",
                color: T.text,
                cursor: "pointer",
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              {pickerYear}
            </button>
            <button type="button" onClick={() => setPickerYear((y) => y + 1)} aria-label="Ano seguinte" style={navBtnStyle}>›</button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {MONTHS_PT.map((label, idx) => {
              const ym = `${pickerYear}-${String(idx + 1).padStart(2, "0")}`;
              const count = byYearMonth[ym]?.txCount || 0;
              const selected = value === ym;
              return (
                <button
                  key={ym}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => { onChange(ym); setOpen(false); }}
                  style={{
                    padding: "8px 4px",
                    borderRadius: 8,
                    cursor: "pointer",
                    border: `1px solid ${selected ? T.cyan : count > 0 ? T.border : "transparent"}`,
                    background: selected ? withAlpha(T.cyan, 14) : count > 0 ? T.bgInput : "transparent",
                    color: selected ? T.cyan : count > 0 ? T.text : T.textMuted,
                    fontSize: 11,
                    fontWeight: selected ? 800 : 600,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 1,
                  }}
                >
                  <span>{label}</span>
                  <span style={{ fontSize: 10, opacity: count > 0 ? 0.85 : 0.78 }}>{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
