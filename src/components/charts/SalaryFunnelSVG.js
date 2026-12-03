import React from "react";
import { ff2 } from "../../engine";

/**
 * Diagrama de fluxo mensal (Sankey) entre receita/reserva e despesas/aportes.
 * @param {{ sal: number, desp: number, livre: number, contribs: Record<string, number>, T: Record<string, string> }} props
 */
export default function SalaryFunnelSVG({ sal, desp, livre, contribs, T, hidden = false }) {
  const showVal = (v) => (hidden ? "••••" : ff2(v));
  const despVal = Math.max(desp ?? 0, 0);
  const livreVal = Math.max(livre ?? 0, 0);

  const labelsAll = { fm: "Fundo Maneio", sp: "S&P 500", crypto: "Cripto", car: "Veículo", cas: "Imóvel" };
  const colorsAll = { fm: T.cyan, sp: T.violet, crypto: "#ff5500", car: T.amber, cas: T.green };

  const segments = ["fm", "sp", "crypto", "car", "cas"]
    .map(k => ({ k, v: Math.max(contribs?.[k] ?? 0, 0), label: labelsAll[k], color: colorsAll[k] }))
    .filter(s => s.v > 0.01);
  segments.unshift({ k: "desp", v: despVal, label: "Despesas", color: T.rose });
  if (livreVal > 0.01) segments.push({ k: "livre", v: livreVal, label: "Livre (Ordem)", color: T.teal });

  const total = segments.reduce((a, s) => a + s.v, 0) || 1;
  const salReal = Math.max(sal ?? 0, 0);
  const deficit = Math.max(0, total - salReal);
  const safeSal = Math.max(salReal, total, 1);

  const W = 680, H = 225;
  const nodeW = 12;
  const col1X = 145, col2X = 490;
  const topPad = 10, botPad = 10;
  const usableH = H - topPad - botPad;
  const bandGap = segments.length > 1 ? 5 : 0;
  const totalGap = bandGap * Math.max(segments.length - 1, 0);

  const salY0 = topPad;
  const salY1 = topPad + usableH;

  let acc = 0;
  const bands = segments.map(s => {
    const h = (s.v / total) * (usableH - totalGap);
    const y0 = salY0 + acc;
    acc += h + bandGap;
    return { ...s, y0, y1: y0 + h };
  });

  const ribbon = (x0, y0a, y0b, x1, y1a, y1b) => {
    const mx = (x0 + x1) / 2;
    return `M ${x0} ${y0a} C ${mx} ${y0a}, ${mx} ${y1a}, ${x1} ${y1a}
            L ${x1} ${y1b} C ${mx} ${y1b}, ${mx} ${y0b}, ${x0} ${y0b} Z`;
  };

  return (
    <div style={{ width: "100%", maxWidth: 680, margin: "0 auto" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
        {bands.map((b, i) => (
          <path key={i} d={ribbon(col1X + nodeW, salY0, salY1, col2X, b.y0, b.y1)} fill={b.color} opacity={0.28} />
        ))}
        <rect x={col1X} y={salY0} width={nodeW} height={salY1 - salY0} fill={T.text} rx={3} />
        {bands.map((b, i) => (
          <rect key={i} x={col2X} y={b.y0} width={nodeW} height={Math.max(b.y1 - b.y0, 2)} fill={b.color} rx={3} />
        ))}
        {deficit > 0.01 ? (
          <g>
            <text x={col1X - 10} y={(salY0 + salY1) / 2 - 8} textAnchor="end" dominantBaseline="middle" fontSize="12" fontWeight="800" fill={T.text}>
              Receita {showVal(salReal)}
            </text>
            <text x={col1X - 10} y={(salY0 + salY1) / 2 + 10} textAnchor="end" dominantBaseline="middle" fontSize="10.5" fontWeight="700" fill={T.textSub}>
              + Reserva {showVal(deficit)}
            </text>
          </g>
        ) : (
          <text x={col1X - 10} y={(salY0 + salY1) / 2} textAnchor="end" dominantBaseline="middle" fontSize="12" fontWeight="800" fill={T.text}>
            Salário {showVal(safeSal)}
          </text>
        )}
        {bands.map((b, i) => (
          <text key={i} x={col2X + nodeW + 10} y={(b.y0 + b.y1) / 2} dominantBaseline="middle" fontSize="11" fontWeight="700" fill={b.color}>
            {b.label} · {showVal(b.v)}
          </text>
        ))}
      </svg>
    </div>
  );
}
