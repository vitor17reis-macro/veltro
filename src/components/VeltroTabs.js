import React from "react";
import { useApp } from "../context/AppContext";

export default function VeltroTabs({ tabs = [], active, onChange, style = {} }) {
  const { T } = useApp();
  return (
    <div
      style={{
        display: "inline-flex",
        alignSelf: "flex-start",
        gap: 4,
        padding: 4,
        background: T.bgCard,
        border: `1px solid ${T.border}`,
        borderRadius: 12,
        flexWrap: "wrap",
        ...style,
      }}
    >
      {tabs.map(tab => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            style={{
              padding: "8px 15px",
              fontSize: 11,
              fontWeight: isActive ? 800 : 600,
              background: isActive ? T.text : "transparent",
              color: isActive ? T.bg : T.textSub,
              border: "none",
              borderRadius: 9,
              cursor: "pointer",
              transition: "all 0.15s ease",
              whiteSpace: "nowrap",
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
