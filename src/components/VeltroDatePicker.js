import React, { useState, useRef, useEffect } from "react";
import { withAlpha } from "../theme";
import { createPortal } from "react-dom";
import { useApp } from "../context/AppContext";

const MONTHS_PT = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const WEEKDAYS_PT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function pad(n) {
  return String(n).padStart(2, "0");
}

function formatDisplay(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Selecionar data";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export default function VeltroDatePicker({ value, onChange, style = {} }) {
  const { T } = useApp();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const ref = useRef(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);

  const parsed = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").map(Number) : null;
  const now = new Date();
  const [viewYear, setViewYear] = useState(parsed ? parsed[0] : now.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed ? parsed[1] - 1 : now.getMonth());

  useEffect(() => {
    if (parsed) {
      setViewYear(parsed[0]);
      setViewMonth(parsed[1] - 1);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      if (!btnRef.current) return;
      const r = btnRef.current.getBoundingClientRect();
      const popW = 248;
      const popH = popRef.current?.offsetHeight || 310;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - popW - 8));
      const fitsBelow = r.bottom + 6 + popH <= window.innerHeight - 8;
      const rawTop = fitsBelow ? r.bottom + 6 : r.top - popH - 6;
      const top = Math.max(8, Math.min(rawTop, window.innerHeight - popH - 8));
      setCoords({ top, left });
    };
    updatePos();
    const onDocClick = (e) => {
      if (ref.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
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

  const firstDay = new Date(viewYear, viewMonth, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Segunda = 0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const todayISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const selectDate = (iso) => {
    onChange?.({ target: { value: iso } });
    setOpen(false);
  };

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block", width: "100%", ...style }}>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          background: T.bgInput,
          border: `1px solid ${open ? (T.accent || T.cyan) : T.border}`,
          borderRadius: 10,
          padding: "9px 12px",
          color: value ? T.text : T.textSub,
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span>{formatDisplay(value)}</span>
        <span style={{ fontSize: 12, opacity: 0.7 }}>📅</span>
      </button>

      {open && createPortal(
        <div
          ref={popRef}
          style={{
            position: "fixed",
            top: coords.top,
            left: coords.left,
            zIndex: 99999,
            width: 248,
            boxSizing: "border-box",
            background: T.bgCard,
            border: `1px solid ${T.border}`,
            borderRadius: 14,
            padding: 10,
            boxShadow: T.shadowHover || "var(--v-shadow-hover)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <button
              type="button"
              onClick={prevMonth}
              style={{ background: T.bgInput, border: `1px solid ${T.border}`, color: T.text, borderRadius: 8, width: 26, height: 26, cursor: "pointer", fontSize: 13 }}
            >
              ‹
            </button>
            <span style={{ fontSize: 12, fontWeight: 800, color: T.text }}>
              {MONTHS_PT[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              style={{ background: T.bgInput, border: `1px solid ${T.border}`, color: T.text, borderRadius: 8, width: 26, height: 26, cursor: "pointer", fontSize: 13 }}
            >
              ›
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2, marginBottom: 4 }}>
            {WEEKDAYS_PT.map(w => (
              <div key={w} style={{ textAlign: "center", fontSize: 10, fontWeight: 700, color: T.textSub, padding: "2px 0" }}>
                {w}
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3 }}>
            {cells.map((day, idx) => {
              if (!day) return <div key={idx} />;
              const iso = `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`;
              const isSelected = iso === value;
              const isToday = iso === todayISO;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => selectDate(iso)}
                  style={{
                    height: 30,
                    borderRadius: 8,
                    border: isToday && !isSelected ? `1px solid ${T.accentBorder || T.cyan}` : "1px solid transparent",
                    background: isSelected ? (T.accent || T.cyan) : "transparent",
                    color: isSelected ? (T.onAccent || "var(--v-on-accent)") : T.text,
                    fontSize: 11,
                    fontWeight: isSelected || isToday ? 800 : 500,
                    cursor: "pointer",
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, paddingTop: 8, borderTop: `1px solid ${T.border}` }}>
            <button
              type="button"
              onClick={() => selectDate("")}
              style={{ background: "transparent", border: "none", color: T.textSub, fontSize: 11, cursor: "pointer", fontWeight: 600 }}
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={() => selectDate(todayISO)}
              style={{ background: T.accentSoft || withAlpha(T.cyan, 10), border: `1px solid ${T.accentBorder || withAlpha(T.cyan, 33)}`, color: T.accent || T.cyan, borderRadius: 6, padding: "3px 10px", fontSize: 11, cursor: "pointer", fontWeight: 700 }}
            >
              Hoje
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
