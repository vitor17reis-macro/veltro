import React, { useState, useRef, useEffect } from "react";
import { withAlpha } from "../theme";
import { createPortal } from "react-dom";
import { useApp } from "../context/AppContext";

const MONTHS_SHORT_PT = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

const MONTHS_FULL_PT = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

function pad(n) {
  return String(n).padStart(2, "0");
}

function formatMonthDisplay(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return "Selecionar mês";
  const [y, m] = ym.split("-").map(Number);
  if (!m || m < 1 || m > 12) return ym;
  return `${MONTHS_FULL_PT[m - 1]} ${y}`;
}

export default function VeltroMonthPicker({
  value,
  onChange,
  style = {},
  ariaLabel = "Selecionar mês e ano",
  minYear = 2020,
  maxYear = 2070,
}) {
  const { T } = useApp();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);

  const now = new Date();
  const parsed = value && /^\d{4}-\d{2}$/.test(value) ? value.split("-").map(Number) : null;
  const [viewYear, setViewYear] = useState(parsed ? parsed[0] : now.getFullYear());

  useEffect(() => {
    if (parsed) setViewYear(parsed[0]);
  }, [value]);

  useEffect(() => {
    if (!open) return undefined;
    const updatePos = () => {
      if (!btnRef.current) return;
      const r = btnRef.current.getBoundingClientRect();
      const popW = 248;
      const popH = 236;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - popW - 8));
      const fitsBelow = r.bottom + 6 + popH < window.innerHeight - 8;
      const top = fitsBelow ? r.bottom + 6 : Math.max(8, r.top - popH - 6);
      setCoords({ top, left });
    };
    updatePos();

    const onDocClick = (e) => {
      if (wrapRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
    };
  }, [open]);

  const selectedYear = parsed ? parsed[0] : null;
  const selectedMonth = parsed ? parsed[1] : null;
  const currentYm = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;

  const handleSelect = (monthNum) => {
    const next = `${viewYear}-${pad(monthNum)}`;
    onChange?.(next);
    setOpen(false);
    btnRef.current?.focus();
  };

  return (
    <div ref={wrapRef} style={{ position: "relative", display: "inline-block", ...style }}>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          minWidth: 148,
          width: "100%",
          background: T.bgInput,
          border: `1px solid ${open ? T.accent : T.border}`,
          borderRadius: T.radiusSm || 8,
          padding: "7px 11px",
          color: value ? T.text : T.textMuted,
          fontSize: 11,
          fontWeight: 700,
          cursor: "pointer",
          transition: "border-color 0.15s ease",
        }}
      >
        <span className="v-num">{formatMonthDisplay(value)}</span>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={T.textSub} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={popRef}
          role="dialog"
          aria-label="Escolher mês e ano"
          style={{
            position: "fixed",
            top: coords.top,
            left: coords.left,
            width: 248,
            background: T.bgCard,
            border: `1px solid ${T.borderHover || T.border}`,
            borderRadius: T.radiusTile || 12,
            padding: 12,
            boxShadow: T.isDark ? "0 18px 42px rgba(0,0,0,0.68)" : "0 14px 34px rgba(15,23,42,0.16)",
            zIndex: 6500,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <button
              type="button"
              aria-label="Ano anterior"
              disabled={viewYear <= minYear}
              onClick={() => setViewYear(y => Math.max(minYear, y - 1))}
              style={{
                width: 28, height: 28, borderRadius: T.radiusSm || 6,
                border: `1px solid ${T.border}`, background: T.bgInput,
                color: T.textSub, cursor: viewYear <= minYear ? "not-allowed" : "pointer",
                opacity: viewYear <= minYear ? 0.4 : 1, fontSize: 12, fontWeight: 700,
              }}
            >
              ‹
            </button>
            <span className="v-num" style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{viewYear}</span>
            <button
              type="button"
              aria-label="Ano seguinte"
              disabled={viewYear >= maxYear}
              onClick={() => setViewYear(y => Math.min(maxYear, y + 1))}
              style={{
                width: 28, height: 28, borderRadius: T.radiusSm || 6,
                border: `1px solid ${T.border}`, background: T.bgInput,
                color: T.textSub, cursor: viewYear >= maxYear ? "not-allowed" : "pointer",
                opacity: viewYear >= maxYear ? 0.4 : 1, fontSize: 12, fontWeight: 700,
              }}
            >
              ›
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {MONTHS_SHORT_PT.map((label, idx) => {
              const mNum = idx + 1;
              const isSelected = selectedYear === viewYear && selectedMonth === mNum;
              const isToday = `${viewYear}-${pad(mNum)}` === currentYm;
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelect(mNum)}
                  style={{
                    padding: "7px 4px",
                    borderRadius: T.radiusSm || 8,
                    border: `1px solid ${isSelected ? T.accent : isToday ? withAlpha(T.accent, 33) : "transparent"}`,
                    background: isSelected ? T.accent : T.bgInput,
                    color: isSelected ? (T.onAccent || "var(--v-on-accent)") : T.text,
                    fontSize: 11,
                    fontWeight: isSelected ? 800 : 600,
                    cursor: "pointer",
                    transition: "all 0.12s ease",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, paddingTop: 8, borderTop: `1px solid ${T.border}` }}>
            <button
              type="button"
              onClick={() => {
                setViewYear(now.getFullYear());
                onChange?.(currentYm);
                setOpen(false);
              }}
              style={{ background: "transparent", border: "none", color: T.accent, fontSize: 11, fontWeight: 700, cursor: "pointer", padding: "2px 4px" }}
            >
              Este mês
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ background: "transparent", border: "none", color: T.textMuted, fontSize: 11, fontWeight: 600, cursor: "pointer", padding: "2px 4px" }}
            >
              Fechar
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
