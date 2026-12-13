import React, { useState, useRef, useEffect } from "react";
import { useApp } from "../context/AppContext";

export default function DarkDropdown({
  value,
  options = [],
  onChange,
  T: TProp,
  style,
  buttonStyle,
  menuWidth,
  placeholder = "Selecionar...",
}) {
  const ctx = useApp();
  const T = TProp || ctx?.T || { bg: "#0d0d12", bgCard: "#14141c", border: "#2a2a38", text: "#f4f4f6", textMuted: "#888", cyan: "#00f0ff" };
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
        setSearch("");
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const normalized = (options || []).map(opt =>
    typeof opt === "object" && opt !== null ? opt : { value: opt, label: String(opt) }
  );
  const current = normalized.find(o => String(o.value) === String(value));
  const showSearch = normalized.length > 8;
  const filteredOptions = showSearch && search.trim()
    ? normalized.filter(o => String(o.label || "").toLowerCase().includes(search.trim().toLowerCase()))
    : normalized;

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block", ...style }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          width: "100%",
          padding: "7px 12px",
          fontSize: 11,
          fontWeight: 600,
          background: T.bgInput || T.bg,
          color: current ? T.text : T.textMuted,
          border: `1px solid ${open ? T.cyan : T.border}`,
          borderRadius: 8,
          cursor: "pointer",
          whiteSpace: "nowrap",
          ...buttonStyle,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{current?.label ?? placeholder}</span>
        <span style={{ fontSize: 9, color: T.textMuted, flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}>▾</span>
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            minWidth: menuWidth || "100%",
            width: "max-content",
            maxWidth: 300,
            background: T.bgCard || "#14141c",
            border: `1px solid ${T.border}`,
            borderRadius: 10,
            padding: 4,
            zIndex: 9999,
            boxShadow: "0 12px 32px rgba(0,0,0,0.5)",
          }}
        >
          {showSearch && (
            <div style={{ padding: "2px 4px 6px" }}>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar..."
                autoFocus
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "6px 8px",
                  fontSize: 11,
                  background: T.bgInput || T.bg,
                  color: T.text,
                  border: `1px solid ${T.border}`,
                  borderRadius: 6,
                  outline: "none",
                }}
              />
            </div>
          )}
          <div style={{ maxHeight: 220, overflowY: "auto" }}>
            {filteredOptions.map((o, idx) => {
              const active = String(o.value) === String(value);
              return (
                <button
                  key={`${String(o.value)}-${idx}`}
                  type="button"
                  onClick={() => {
                    onChange?.(o.value);
                    setOpen(false);
                    setSearch("");
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    width: "100%",
                    textAlign: "left",
                    padding: "7px 10px",
                    fontSize: 11,
                    fontWeight: active ? 700 : 500,
                    color: active ? T.cyan : T.text,
                    background: active ? `${T.cyan}18` : "transparent",
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.label}</span>
                  {active && <span style={{ fontSize: 10, flexShrink: 0 }}>✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
