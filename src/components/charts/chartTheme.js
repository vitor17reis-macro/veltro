import React from "react";

/**
 * Motor Institucional de Gráficos VeltroPro (Design System v3)
 * Centraliza grelhas subtis, eixos tabulares, pontos ativos com halo e gradientes verticais.
 */

export function fmtChartEuro(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (abs >= 10_000) return `${sign}€${Math.round(abs / 1_000)}k`;
  if (abs >= 1_000) return `${sign}€${(abs / 1_000).toFixed(1).replace(".", ",")}k`;
  return `${sign}€${Math.round(abs)}`;
}

export function fmtChartPct(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

export function getChartGridProps(T) {
  return {
    stroke: T?.gridStroke || "rgba(255,255,255,0.05)",
    strokeDasharray: "3 4",
    vertical: false,
  };
}

export function getXAxisProps(T, extra = {}) {
  return {
    axisLine: false,
    tickLine: false,
    dy: 6,
    tick: {
      fontSize: 10,
      fontFamily: T?.fonts?.num || "'Inter', sans-serif",
      fill: T?.textMuted || "var(--v-text-muted)",
      fontWeight: 500,
    },
    ...extra,
  };
}

export function getYAxisProps(T, formatter = fmtChartEuro, extra = {}) {
  return {
    axisLine: false,
    tickLine: false,
    width: 54,
    tickFormatter: formatter,
    tick: {
      fontSize: 10,
      fontFamily: T?.fonts?.num || "'Inter', sans-serif",
      fill: T?.textMuted || "var(--v-text-muted)",
      fontWeight: 500,
    },
    ...extra,
  };
}

export function getActiveDot(color, T) {
  return {
    r: 4.5,
    fill: color,
    stroke: T?.bgCard || "var(--v-bg-card)",
    strokeWidth: 2,
  };
}

export function getCursorProps(T) {
  return {
    stroke: T?.isDark ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.18)",
    strokeWidth: 1,
    strokeDasharray: "3 3",
  };
}

/**
 * Gradientes verticais suaves (28% -> 0%) para séries de AreaChart.
 * Uso: <VeltroAreaDefs gradients={[{ id: "gCyan", color: T.cyan }]} />
 */
export function VeltroAreaDefs({ gradients = [] }) {
  return (
    <defs>
      {gradients.map(({ id, color, topOpacity = 0.28, bottomOpacity = 0.0 }) => (
        <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={topOpacity} />
          <stop offset="70%" stopColor={color} stopOpacity={topOpacity * 0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={bottomOpacity} />
        </linearGradient>
      ))}
    </defs>
  );
}

/**
 * Devolve os <linearGradient> diretamente para colocar dentro de <defs> filho direto do <AreaChart>.
 * (O Recharts v2 ignora <defs> embrulhados num componente React custom.)
 */
export function renderAreaGradients(gradients = []) {
  return gradients.map(({ id, color, topOpacity = 0.38, bottomOpacity = 0.04 }) => (
    <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={color} stopOpacity={topOpacity} />
      <stop offset="68%" stopColor={color} stopOpacity={topOpacity * 0.30} />
      <stop offset="100%" stopColor={color} stopOpacity={bottomOpacity} />
    </linearGradient>
  ));
}
