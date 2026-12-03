import React, { useState, useRef, useEffect } from "react";
import { useApp } from "../context/AppContext";

export default function VeltroSelect({ value, onChange, options = [], placeholder = "Selecionar...", style = {}, menuWidth }) {
  const { T } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const normalized = options.map(opt =>
    typeof opt === "object" && opt !== null ? opt : { value: opt, label: String(opt) }
  );
  const selected = normalized.find(o => String(o.value) === String(value));

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block", ...style }}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          background: T.bgInput,
          border: `1px solid ${open ? "#22d3ee" : T.border}`,
          borderRadius: 10,
          padding: "8px 12px",
          color: selected ? T.text : T.textSub,
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          textAlign: "left",
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
          {selected ? selected.label : placeholder}
        </span>
        <span style={{ fontSize: 10, opacity: 0.7, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}>
          ▼
        </span>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 9999,
            minWidth: menuWidth || "100%",
            maxHeight: 260,
            overflowY: "auto",
            background: T.bgCard,
            border: `1px solid ${T.border}`,
            borderRadius: 12,
            padding: 6,
            boxShadow: "0 16px 40px rgba(0,0,0,0.55)",
            backdropFilter: "blur(12px)",
          }}
        >
          {normalized.map((opt, idx) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onClick={() => {
                  onChange?.({ target: { value: opt.value } });
                  setOpen(false);
                }}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "none",
                  background: isSelected ? "rgba(34,211,238,0.16)" : "transparent",
                  color: isSelected ? "#22d3ee" : T.text,
                  fontSize: 12,
                  fontWeight: isSelected ? 700 : 500,
                  cursor: "pointer",
                  textAlign: "left",
                  whiteSpace: "nowrap",
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <span style={{ fontSize: 11 }}>✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
