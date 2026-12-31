import React from "react";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from "recharts";
import { Card, Slicer } from "../../components/ui";
import VeltroChartTooltip from "../../components/VeltroChartTooltip";
import { getChartGridProps, getXAxisProps, getYAxisProps, getActiveDot, getCursorProps, renderAreaGradients } from "../../components/charts/chartTheme";
import { T as THEME, withAlpha } from "../../theme";
import { ff, fmt } from "../../engine";
import { fM } from "./planningHelpers";

export default function PlanningTrajectorySection({
  T,
  cCyan,
  cOrange,
  cRose,
  cSub,
  cText,
  cViolet,
  cYellow,
  chartData,
  chartView,
  effectiveCarT,
  effectiveFmT,
  goalLabels,
  numFases,
  plan,
  planStartYear,
  setChartView,
}) {
  return (
  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: 20 }}>
    <Card style={{ padding: 26 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ minWidth: 0, flex: "1 1 280px" }}>
          <div className="sec-title" style={{ marginBottom: 4, fontSize: 12, letterSpacing: "0.07em" }}>Trajetória de Acumulação por Balde ({planStartYear}–{plan.final?.yr || planStartYear + 34})</div>
          <div style={{ fontSize: 11, color: cSub, marginBottom: 10 }}>Combina os meses reais já auditados com a projeção futura do teu plano ({numFases} {numFases === 1 ? "fase" : "fases"})</div>
          {chartView === "stack" && (
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 10, color: cSub }}>
              {[["S&P 500", THEME.cyan], ["Fundo Maneio", cViolet], ["Casa", cYellow], ["Carro", cOrange]].map(([lbl, col]) => (
                <span key={lbl} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 600 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: col }} />
                  {lbl}
                </span>
              ))}
            </div>
          )}
        </div>
        <Slicer
          size="sm"
          value={chartView}
          onChange={setChartView}
          options={[
            { value: "stack", label: "Por Balde" },
            { value: "wealth", label: "Riqueza Total" },
            { value: "cashflow", label: "Livre/Mês" },
          ]}
        />
      </div>
      <ResponsiveContainer width="100%" height={300}>
        {chartView === "cashflow" ? (
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid {...getChartGridProps(T)} />
            <XAxis dataKey="label" {...getXAxisProps(T, { minTickGap: 28 })} />
            <YAxis {...getYAxisProps(T, v => `€${v}`, { width: 52 })} />
            <Tooltip cursor={{ fill: T.isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)" }} content={<VeltroChartTooltip valueFormatter={v => ff(v)} />} />
            <ReferenceLine y={0} stroke={T.textFaint} strokeDasharray="4 4" strokeOpacity={0.6} />
            <Bar dataKey="Livre" name="Liquidez Livre" fill={cCyan} radius={[6, 6, 0, 0]} opacity={0.92} />
          </BarChart>
        ) : chartView === "stack" ? (
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              {renderAreaGradients([
                { id: "gssp",   color: THEME.cyan, topOpacity: 0.52, bottomOpacity: 0.10 },
                { id: "gsfm",   color: cViolet,    topOpacity: 0.48, bottomOpacity: 0.10 },
                { id: "gscasa", color: cYellow,    topOpacity: 0.45, bottomOpacity: 0.08 },
                { id: "gscar",  color: cOrange,    topOpacity: 0.45, bottomOpacity: 0.08 },
              ])}
            </defs>
            <CartesianGrid {...getChartGridProps(T)} />
            <XAxis dataKey="label" {...getXAxisProps(T, { minTickGap: 28 })} />
            <YAxis {...getYAxisProps(T, fM, { width: 54 })} />
            <Tooltip cursor={getCursorProps(T)} content={<VeltroChartTooltip valueFormatter={v => ff(v)} />} />
            {[["S&P500", THEME.cyan, "sp"], ["FM", cViolet, "fm"], ["Casa", cYellow, "casa"], ["Carro", cOrange, "car"]].map(([n, c, k]) => (
              <Area key={n} type="monotone" dataKey={n} stackId="1" stroke={c} fill={`url(#gs${k})`} strokeWidth={1.8} activeDot={getActiveDot(c, T)} />
            ))}
          </AreaChart>
        ) : (
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              {renderAreaGradients([{ id: "gRV3", color: cCyan, topOpacity: 0.36, bottomOpacity: 0.03 }])}
            </defs>
            <CartesianGrid {...getChartGridProps(T)} />
            <XAxis dataKey="label" {...getXAxisProps(T, { minTickGap: 28 })} />
            <YAxis {...getYAxisProps(T, fM, { width: 54 })} />
            <Tooltip cursor={getCursorProps(T)} content={<VeltroChartTooltip valueFormatter={v => ff(v)} />} />
            <ReferenceLine y={plan.fire_n2} stroke={cRose} strokeDasharray="5 4" strokeWidth={1.5} label={{ value: "FIRE c/casa", fill: cRose, fontSize: 10, fontWeight: 700, position: "insideTopRight" }} />
            <ReferenceLine y={plan.fire_n1} stroke={THEME.cyan} strokeDasharray="5 4" strokeWidth={1.5} label={{ value: "FIRE s/casa", fill: THEME.cyan, fontSize: 10, fontWeight: 700, position: "insideTopRight" }} />
            <Area type="monotone" dataKey="Riqueza" name="Riqueza Total" stroke={cCyan} fill="url(#gRV3)" strokeWidth={2.6} dot={false} activeDot={getActiveDot(cCyan, T)} />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </Card>

    <Card style={{ padding: 26 }}>
      <div className="sec-title">🏁 Marcos Previstos do Plano</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {[
          goalLabels.fm.ativo && { l: `${goalLabels.fm.icon} ${goalLabels.fm.nome} 100%`, ms: plan.ms.fm, t: ff(effectiveFmT), c: cViolet },
          goalLabels.car.ativo && { l: `${goalLabels.car.icon} ${goalLabels.car.nome} 100%`, ms: plan.ms.car, t: ff(effectiveCarT), c: cOrange },
          numFases === 4 && goalLabels.fm.ativo && goalLabels.car.ativo && { l: "Entrada na Fase 4", ms: plan.ms.f4, t: "Objetivos #1 e #2 concluídos", c: THEME.cyan },
          goalLabels.cas.ativo && { l: `${goalLabels.cas.icon} ${goalLabels.cas.nome} (${fmt(plan.cs_obj)})`, ms: plan.ms.cas, t: ff(plan.cs_obj), c: cYellow },
          ...(plan.ms?.extraGoals || []).map(eg => ({ l: `${eg.icon} ${eg.nome} 100%`, ms: eg, t: ff(eg.alvo), c: THEME.teal })),
          { l: "🔥 Independência FIRE (s/ Casa)", ms: plan.ms.fnc, t: ff(plan.fire_n1), c: cCyan },
          { l: "🔥 Independência FIRE (c/ Casa)", ms: plan.ms.fc, t: ff(plan.fire_n2), c: cRose },
        ].filter(Boolean).map((m, i) => (
          <div key={i} style={{ background: "rgba(255,255,255,0.02)", borderRadius: 11, padding: "11px 14px", border: `1px solid ${withAlpha(m.c, 15)}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: cText }}>{m.l}</div>
              <div style={{ fontSize: 10, color: cSub, marginTop: 2 }}>Alvo: <span className="money-blur">{m.t}</span></div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div className="v-num" style={{ fontSize: 14, fontWeight: 900, color: m.c }}>{m.ms?.date ?? "—"}</div>
              {m.ms?.age && <div style={{ fontSize: 10, color: cSub, marginTop: 1 }}>aos {m.ms.age} anos</div>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  </div>
  );
}
