import React, { useState } from "react";
import { useApp } from "../context/AppContext";

export default function DarkDropdown({ value, options = [], onChange, T: TProp, style, buttonStyle, placeholder = "Selecionar..." }) {
  const ctx = useApp();
  const T = TProp || ctx?.T || { bg: "#0d0d12", bgCard: "#14141c", border: "#2a2a38", text: "#f4f4f6", textMuted: "#888", cyan: "#00f0ff" };
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const current = options.find(o => String(o.value) === String(value)) || options[0];
  const showSearch = options.length > 8;
  const filteredOptions = showSearch && search.trim()
    ? options.filter(o => String(o.label || "").toLowerCase().includes(search.trim().toLowerCase()))
    : options;

  return (
    <div style={{ position: "relative", display: "inline-block", ...style }}>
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
          background: T.bg,
          color: T.text,
          border: `1px solid ${open ? T.cyan : T.border}`,
          borderRadius: 8,
          cursor: "pointer",
          whiteSpace: "nowrap",
          ...buttonStyle,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{current?.label ?? placeholder}</span>
        <span style={{ fontSize: 9, color: T.textMuted, flexShrink: 0 }}>▾</span>
      </button>
      {open && (
        <>
          <div onClick={() => { setOpen(false); setSearch(""); }} style={{ position: "fixed", inset: 0, zIndex: 40 }} />
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 4px)",
              right: 0,
              minWidth: "100%",
              width: "max-content",
              maxWidth: 280,
              background: T.bgCard || "#14141c",
              border: `1px solid ${T.border}`,
              borderRadius: 10,
              padding: 4,
              zIndex: 50,
              boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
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
                    background: T.bg,
                    color: T.text,
                    border: `1px solid ${T.border}`,
                    borderRadius: 6,
                    outline: "none",
                  }}
                />
              </div>
            )}
            <div style={{ maxHeight: 220, overflowY: "auto" }}>
            {filteredOptions.map(o => {
              const active = String(o.value) === String(value);
              return (
                <button
                  key={String(o.value)}
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "7px 10px",
                    fontSize: 11,
                    borderRadius: 6,
                    background: active ? `${T.cyan}18` : "transparent",
                    color: active ? T.cyan : T.text,
                    fontWeight: active ? 700 : 500,
                    border: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {o.label}
                </button>
              );
            })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
