import React from "react";
import { useApp } from "../context/AppContext";

export default function VeltroCheckbox({
  checked = false,
  onChange,
  label,
  disabled = false,
  style = {},
}) {
  const { T } = useApp();
  const accent = T.accent || T.cyan;

  const toggle = () => {
    if (disabled) return;
    onChange?.(!checked);
  };

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={!!checked}
      disabled={disabled}
      onClick={toggle}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        background: "transparent",
        border: "none",
        padding: 0,
        margin: 0,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        color: T.text,
        fontSize: 11,
        fontWeight: 600,
        fontFamily: "inherit",
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 16,
          height: 16,
          borderRadius: Math.min(5, T.radiusSm || 5),
          border: `1.5px solid ${checked ? accent : T.borderHover || T.border}`,
          background: checked ? accent : T.bgInput,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "all 0.14s ease",
          flexShrink: 0,
        }}
      >
        {checked && (
          <svg
            width="10"
            height="10"
            viewBox="0 0 12 12"
            fill="none"
            stroke={T.onAccent || (T.isDark ? "#05070a" : "#ffffff")}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="2 6.5 4.8 9.2 10 3" />
          </svg>
        )}
      </span>
      {label && <span>{label}</span>}
    </button>
  );
}
