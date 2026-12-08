import React, { useMemo, useState, useCallback, useEffect } from "react";

const PRESETS_ALOCACAO = {
  "Core ETF (80/15/5)": { ETF: 80, Crypto: 15, Outro: 5 },
  "Equilibrado (60/30/10)": { ETF: 60, Crypto: 30, Outro: 10 },
  "Cripto Agressivo (20/70/10)": { ETF: 20, Crypto: 70, Outro: 10 },
};
import { PieChart, Pie, Cell } from "recharts";
import { WATCHLIST, CATEGORIAS_MERCADO } from "../data/watchlist";
import { ff, fmt, calcRebalanceamento, calcCoreVsSatellite, calcFIREContribution } from "../engine";
import { InfoTip, Badge, TableHeader, TableRow } from "../components/ui";
import { useApp } from "../context/AppContext";
import { getCatColors, TIPO_PARA_CATEGORIA, formatarPreco } from "./portfolioHelpers";
import { Sparkline, CardSkeleton } from "./PortfolioCharts";
import { MercadoDetalheModal, TrocaDiretaModal, CompareModal } from "./PortfolioModais";
import DarkDropdown from "../components/DarkDropdown";

export function ScoreConcentracao({ posicoes, totais }) {
  const { T } = useApp();
  if (!posicoes.length) return null;
  const top = [...posicoes].sort((a,b) => b.current - a.current);
  const alertas = top.filter(p => totais.current > 0 && (p.current / totais.current) > 0.30);
  const hhi = totais.current > 0
    ? posicoes.reduce((s,p) => s + Math.pow(p.current / totais.current, 2), 0)
    : 0;
  const catMap = {};
  if (totais.current > 0) {
    posicoes.forEach(p => {
      const cat = p.categoria || "Outros";
      catMap[cat] = (catMap[cat] || 0) + p.current;
    });
  }
  const hhiCat = totais.current > 0
    ? Object.values(catMap).reduce((s, v) => s + Math.pow(v / totais.current, 2), 0)
    : 0;
  const hhiCombinado = 0.55 * hhi + 0.45 * hhiCat;
  const score = Math.max(0, Math.round((1 - hhiCombinado) * 100));
  const scoreColor = score >= 70 ? T.green : score >= 40 ? T.amber : T.rose;
  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(28)}px ${T.sp(32)}px` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>Score de Diversificação</div>
          <div style={{ fontSize: 10, color: T.textFaint }}>Índice HHI · concentração entre ativos (não mede risco especulativo — ver Core vs Satélite)</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="font-syne" style={{ fontSize: 40, fontWeight: 800, color: scoreColor, lineHeight: 1 }}>{score}</div>
          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginTop: 4 }}>/100</div>
        </div>
      </div>
      <div style={{ height: 4, background: T.bgHover, borderRadius: 4, marginBottom: 20 }}>
        <div style={{ height: "100%", width: `${score}%`, background: scoreColor, borderRadius: 4, boxShadow: `0 0 8px ${scoreColor}60`, transition: "width 0.5s" }} />
      </div>
      {alertas.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: T.sp(8) }}>
          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em" }}>Concentração elevada (&gt;30%)</div>
          {alertas.map((p,i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: `${T.rose}08`, border: "1px solid #ff005520", borderRadius: 8, padding: `${T.sp(8)}px ${T.sp(14)}px` }}>
              <span className="font-syne" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{p.nome}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: T.orange }}>{totais.current > 0 ? ((p.current/totais.current)*100).toFixed(1) : 0}%</span>
            </div>
          ))}
        </div>
      )}
      {alertas.length === 0 && (
        <div style={{ fontSize: 11, color: `${T.green}60`, fontStyle: "italic" }}>Nenhum ativo com concentração excessiva ✓</div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 18, paddingTop: 14, borderTop: `1px solid ${T.border}` }}>
        <div>
          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>Ativos / Classes</div>
          <div className="font-syne" style={{ fontSize: 14, fontWeight: 800, color: T.text, marginTop: 2 }}>{posicoes.length} · {Object.keys(catMap).length}</div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>HHI / Top 3</div>
          <div className="font-syne" style={{ fontSize: 14, fontWeight: 800, color: T.text, marginTop: 2 }}>
            {hhiCombinado.toFixed(2)} · {totais.current > 0 ? ((top.slice(0, 3).reduce((s, p) => s + p.current, 0) / totais.current) * 100).toFixed(0) : 0}%
          </div>
        </div>
        <div>
          <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>Maior Posição</div>
          <div className="font-syne" style={{ fontSize: 13, fontWeight: 800, color: T.cyan, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {top[0] ? `${top[0].ticker || top[0].nome} (${totais.current > 0 ? ((top[0].current / totais.current) * 100).toFixed(0) : 0}%)` : "—"}
          </div>
        </div>
      </div>
      {(() => {
        const cryptoVal = Object.entries(catMap).filter(([k]) => k.toLowerCase().includes("crypto")).reduce((s, [, v]) => s + v, 0);
        const etfVal = Object.entries(catMap).filter(([k]) => k.toLowerCase().includes("etf") || k.toLowerCase().includes("ação") || k.toLowerCase().includes("acoes")).reduce((s, [, v]) => s + v, 0);
        const cryptoPct = totais.current > 0 ? (cryptoVal / totais.current) * 100 : 0;
        const etfPct = totais.current > 0 ? (etfVal / totais.current) * 100 : 0;
        const dica = cryptoPct > 50
          ? "Concentração elevada em Crypto — reforça ETFs/Obrigações para reduzir volatilidade."
          : score >= 70
            ? "Boa diversificação entre ativos e classes."
            : "Considera distribuir novos aportes por classes com menor peso.";
        return (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${T.border}`, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: T.textSub }}>
              <span>Crypto: <strong style={{ color: T.orange }}>{cryptoPct.toFixed(0)}%</strong></span>
              <span>ETFs/Ações: <strong style={{ color: T.violet }}>{etfPct.toFixed(0)}%</strong></span>
            </div>
            <div style={{ fontSize: 10, color: T.textMuted, fontStyle: "italic" }}>💡 {dica}</div>
          </div>
        );
      })()}
    </div>
  );
}


export function Alocacao({ posicoes, porCategoria, totais }) {
  const { T } = useApp();
  const CAT_COLORS = getCatColors(T);
  const [vista, setVista] = React.useState("categoria");
  const COLORS_ATIVOS = [T.cyan,T.orange,T.violet,T.amber,T.green,T.rose,"#00aaff","#ffaa00","#aa00ff","#00ffaa","#ff00aa","#aaff00"];

  const dadosAtivos = React.useMemo(() => {
    return [...posicoes]
      .sort((a,b) => b.current - a.current)
      .slice(0, 10)
      .map((p,i) => ({ name: p.nome, value: p.current, color: COLORS_ATIVOS[i % COLORS_ATIVOS.length] }));
  }, [posicoes]);

  const dados = vista === "categoria" ? porCategoria : dadosAtivos;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px`, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>Alocação</div>
        <div style={{ display: "flex", gap: T.sp(4) }}>
          {["categoria","ativo"].map(v => (
            <button key={v} onClick={() => setVista(v)} style={{
              padding: `${T.sp(4)}px ${T.sp(12)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
              background: vista === v ? T.text : "transparent", color: vista === v ? T.bg : T.textMuted,
              border: `1px solid ${vista === v ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer"
            }}>{v}</button>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "center" }}>
        <svg viewBox="0 0 120 120" width="120" height="120">
          {(() => {
            const total = dados.reduce((s,d) => s+d.value, 0);
            let angle = -90;
            return dados.map((d, i) => {
              const pct = total > 0 ? d.value / total : 0;
              const deg = pct * 360;
              const r = 45, cx = 60, cy = 60;
              const start = angle * Math.PI / 180;
              const end = (angle + deg) * Math.PI / 180;
              const x1 = cx + r * Math.cos(start), y1 = cy + r * Math.sin(start);
              const x2 = cx + r * Math.cos(end),   y2 = cy + r * Math.sin(end);
              const large = deg > 180 ? 1 : 0;
              const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
              angle += deg;
              return <path key={i} d={path} fill={d.color} opacity={0.85} stroke={T.bgCard} strokeWidth="1.5" />;
            });
          })()}
          <circle cx="60" cy="60" r="28" fill={T.bgCard} />
        </svg>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: T.sp(8), marginTop: 8 }}>
        {dados.map(cat => (
          <div key={cat.name}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "70%" }}>{cat.name}</span>
              <span className="font-syne" style={{ fontSize: 12, fontWeight: 700, color: cat.color }}>{totais.current > 0 ? ((cat.value/totais.current)*100).toFixed(1) : 0}%</span>
            </div>
            <div style={{ height: 2, background: T.bgHover, borderRadius: 2 }}>
              <div style={{ height: "100%", width: `${totais.current > 0 ? (cat.value/totais.current)*100 : 0}%`, background: cat.color, borderRadius: 2, boxShadow: `0 0 6px ${cat.color}80` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


export function Rebalanceamento({ posicoes, alvos, onSaveAlvos, onFiltrarCategoria }) {
  const { T } = useApp();
  const CAT_COLORS = getCatColors(T);
  const dados = useMemo(() => calcRebalanceamento(posicoes, alvos), [posicoes, alvos]);
  const [editando, setEditando] = React.useState(false);
  const [form, setForm] = React.useState(alvos);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => { if (!editando) setForm(alvos); }, [alvos, editando]);

  const [sugestaoAporte, setSugestaoAporte] = React.useState("300");

  const alocacaoAportes = useMemo(() => {
    const cash = Number(sugestaoAporte) || 0;
    if (cash <= 0 || !dados?.linhas) return [];
    const totalAtual = dados.total ?? dados.linhas.reduce((s, l) => s + (l.atual || 0), 0);
    const totalNovo = totalAtual + cash;
    const necessidades = dados.linhas.map(l => {
      const alvoNovo = totalNovo * ((l.alvoPct || 0) / 100);
      const emFalta = Math.max(0, alvoNovo - (l.atual || 0));
      return { categoria: l.categoria, emFalta, alvoPct: l.alvoPct || 0 };
    });
    const somaEmFalta = necessidades.reduce((s, n) => s + n.emFalta, 0);
    if (somaEmFalta <= 0) {
      return dados.linhas
        .filter(l => (l.alvoPct || 0) > 0)
        .map(l => ({
          categoria: l.categoria,
          valor: (cash * l.alvoPct) / 100,
          pct: l.alvoPct,
        }));
    }
    return necessidades
      .filter(n => n.emFalta > 0.01)
      .map(n => {
        const valor = cash * (n.emFalta / somaEmFalta);
        return {
          categoria: n.categoria,
          valor,
          pct: (valor / cash) * 100,
        };
      });
  }, [sugestaoAporte, dados]);

  const somaForm = Object.values(form).reduce((s, v) => s + (Number(v) || 0), 0);

  const handleSave = async () => {
    setSaving(true);
    const limpo = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v) || 0]));
    await onSaveAlvos(limpo);
    setSaving(false);
    setEditando(false);
  };

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>Rebalanceamento</div>
        <button onClick={() => setEditando(e => !e)} style={{ padding: `${T.sp(4)}px ${T.sp(12)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: editando ? T.text : "transparent", color: editando ? T.bg : T.textMuted, border: `1px solid ${editando ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>
          {editando ? "Cancelar" : "Editar Alvos"}
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: T.sp(14) }}>
        {dados.linhas.map(l => (
          <div key={l.categoria} style={{ display: "flex", flexDirection: "column", gap: T.sp(5) }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.05em" }}>{l.categoria}</span>
              {editando ? (
                <div style={{ display: "flex", alignItems: "center", gap: T.sp(4) }}>
                  <input
                    type="number"
                    value={form[l.categoria] ?? 0}
                    onChange={e => setForm(f => ({ ...f, [l.categoria]: e.target.value }))}
                    style={{ width: 56, background: T.bgInput, border: "1px solid #2a2a2a", borderRadius: 6, padding: `${T.sp(4)}px ${T.sp(8)}px`, fontSize: 11, color: T.text, textAlign: "right", boxSizing: "border-box" }}
                  />
                  <span style={{ fontSize: 10, color: T.textMuted }}>%</span>
                </div>
              ) : (
                <span className="font-syne" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>
                  {l.atualPct.toFixed(1)}% <span style={{ color: T.textMuted, fontWeight: 400 }}>→ {l.alvoPct}%</span>
                </span>
              )}
            </div>
            {!editando && (
              <>
                <div style={{ height: 4, background: T.bgHover, borderRadius: 2, position: "relative", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(l.atualPct, 100)}%`, background: CAT_COLORS[l.categoria] || T.textSub, borderRadius: 2 }} />
                  <div style={{ position: "absolute", top: 0, left: `${Math.min(l.alvoPct, 100)}%`, width: 2, height: "100%", background: T.text }} />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: T.sp(10) }}>
                  <div style={{ fontSize: 10, color: Math.abs(l.delta) < 50 ? T.textMuted : l.delta > 0 ? T.green : T.rose }}>
                    {Math.abs(l.delta) < 50 ? "Equilibrado" : `${l.delta > 0 ? "Comprar" : "Vender"} ${ff(Math.abs(l.delta))}`}
                  </div>
                  {Math.abs(l.delta) >= 50 && onFiltrarCategoria && (
                    <button
                      onClick={() => onFiltrarCategoria(l.categoria)}
                      style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", background: "transparent", border: "none", color: T.cyan, cursor: "pointer", padding: 0 }}
                    >Ver ativos →</button>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {!editando && (
        <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", color: T.cyan, letterSpacing: "0.08em" }}>
              💡 Smart Rebalance por Aporte (Sem Vendas / Sem IRS)
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 10, color: T.textMuted }}>Novo aporte:</span>
              <input
                type="number"
                value={sugestaoAporte}
                onChange={e => setSugestaoAporte(e.target.value)}
                style={{ width: 64, background: T.bgInput, border: "1px solid #333", borderRadius: 6, padding: "3px 6px", fontSize: 11, color: T.text, textAlign: "right" }}
              />
              <span style={{ fontSize: 10, color: T.textMuted }}>€</span>
            </div>
          </div>
          <div style={{ fontSize: 10, color: T.textSub, marginBottom: 10 }}>
            Distribuição ideal dos novos <strong>€{Number(sugestaoAporte) || 0}</strong> para aproximar a carteira dos teus alvos sem vender posições:
          </div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, alocacaoAportes.length)}, 1fr)`, gap: 8 }}>
            {alocacaoAportes.map(a => (
              <div key={a.categoria} style={{ background: T.bgHover, border: `1px solid ${CAT_COLORS[a.categoria] || T.border}40`, borderRadius: 10, padding: "8px 10px" }}>
                <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>{a.categoria}</div>
                <div className="font-syne" style={{ fontSize: 13, fontWeight: 800, color: T.green, marginTop: 2 }}>
                  +€{Math.round(a.valor)}
                </div>
                <div style={{ fontSize: 9, color: T.textSub, marginTop: 1 }}>{a.pct.toFixed(0)}% do aporte</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {editando && (
        <div style={{ marginTop: 20 }}>
          <div style={{ display: "flex", gap: T.sp(6), flexWrap: "wrap", marginBottom: 14 }}>
            {Object.entries(PRESETS_ALOCACAO).map(([nome, preset]) => (
              <button key={nome} onClick={() => setForm(preset)} style={{ padding: `${T.sp(6)}px ${T.sp(12)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", background: "transparent", color: T.cyan, border: "1px solid #00f0ff30", borderRadius: 6, cursor: "pointer" }}>{nome}</button>
            ))}
          </div>
          <div style={{ fontSize: 10, color: somaForm === 100 ? T.green : T.rose, marginBottom: 12 }}>
            Soma dos alvos: {somaForm.toFixed(1)}% {somaForm !== 100 && "(tem de somar 100%)"}
          </div>
          <button onClick={handleSave} disabled={saving || somaForm !== 100} style={{ width: "100%", padding: `${T.sp(10)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", background: (saving || somaForm !== 100) ? T.textFaint : T.text, color: (saving || somaForm !== 100) ? T.textSub : T.bg, border: "none", borderRadius: 8, cursor: (saving || somaForm !== 100) ? "default" : "pointer" }}>
            {saving ? "A guardar..." : "Guardar Alvos"}
          </button>
        </div>
      )}
    </div>
  );
}


export function FIREContributionTable({ portfolio_posicoes, sp_ret, fire_n1 }) {
  const { T } = useApp();
  const data = React.useMemo(() => calcFIREContribution(portfolio_posicoes, sp_ret, fire_n1), [portfolio_posicoes, sp_ret, fire_n1]);
  if (!data?.length) return null;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>🎯 FIRE Contribution Score<InfoTip text="Cada posição é comparada ao que valeria se, desde a data de entrada, tivesses investido o mesmo capital em ETF S&P500. O valor em euros/meses mostra quanto essa escolha te aproximou ou afastou do FIRE." /></div>
      </div>
      <div style={{ fontSize: 10, color: T.textMuted, marginBottom: 24 }}>Cada posição comparada a estar investida em S&P500 desde a entrada — quem ajuda e quem atrasa o FIRE</div>
      <div style={{ display: "flex", flexDirection: "column", gap: T.sp(8) }}>
        {data.map((d, i) => {
          const color = d.isHelping ? T.green : T.rose;
          const barWidth = Math.min(Math.abs(d.fireMonthsImpact) / 3 * 100, 100);
          return (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr 1.2fr", gap: T.sp(12), alignItems: "center", padding: `${T.sp(10)}px ${T.sp(16)}px`, background: i%2===0 ? T.bgInput : "transparent", borderRadius: 10 }}>
              <div>
                <span className="font-syne" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{d.nome}</span>
                <span style={{ fontSize: 9, color: T.textMuted, marginLeft: 8 }}>{d.ticker}</span>
              </div>
              <div style={{ fontSize: 11, color: T.textSub }}>vs ETF: <span className="money-blur">{ff(d.etfHypothetical)}</span></div>
              <div className="font-syne" style={{ fontSize: 12, fontWeight: 800, color }}>{d.fireContribution>=0?"+":""}<span className="money-blur">{ff(d.fireContribution)}</span></div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color, marginBottom: 4 }}>{d.fireMonthsImpact>=0?"+":""}{d.fireMonthsImpact} meses FIRE</div>
                <div style={{ height: 3, background: T.bgHover, borderRadius: 2 }}>
                  <div style={{ height: "100%", width: `${barWidth}%`, background: color, borderRadius: 2, boxShadow: `0 0 6px ${color}80` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


export function CoreSatellite({ portfolio_posicoes }) {
  const { T } = useApp();
  const data = React.useMemo(() => calcCoreVsSatellite(portfolio_posicoes), [portfolio_posicoes]);
  if (!data) return null;

  return (
    <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24, padding: `${T.sp(32)}px` }}>
      <div style={{ fontSize: 11, color: T.text, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>⚖️ Core vs Satélite</div>
      <div style={{ fontSize: 10, color: T.textMuted, marginBottom: 20 }}>Capital "a caminho do FIRE" (ETF/Ações) vs especulativo (Crypto/Outro)</div>

      <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", marginBottom: 16 }}>
        <div style={{ width: `${data.corePct}%`, background: T.violet }} />
        <div style={{ width: `${data.satellitePct}%`, background: data.isOverSatellite ? T.rose : T.amber }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <span style={{ width: 8, height: 8, display: "inline-block", borderRadius: 2, background: T.violet, marginRight: 6 }} />
          <span style={{ fontSize: 11, color: T.textSub }}>Core (ETF/Ações)</span>
          <div className="font-syne" style={{ fontSize: 18, fontWeight: 800, color: T.text }}>{data.corePct}%</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ fontSize: 11, color: T.textSub }}>Satélite (Crypto/Outro)</span>
          <span style={{ width: 8, height: 8, display: "inline-block", borderRadius: 2, background: data.isOverSatellite ? T.rose : T.amber, marginLeft: 6 }} />
          <div className="font-syne" style={{ fontSize: 18, fontWeight: 800, color: data.isOverSatellite ? T.rose : T.text }}>{data.satellitePct}%</div>
        </div>
      </div>
      {data.isOverSatellite ? (
        <div style={{ background: `${T.rose}08`, border: "1px solid #ff005525", borderRadius: 10, padding: `${T.sp(14)}px ${T.sp(18)}px`, fontSize: 11, color: T.orange, lineHeight: 1.6 }}>
          ⚠️ Satélite excede o recomendado ({data.recommendedMax}%) em <strong>{data.excessPct}pp</strong> — aproximadamente <strong><span className="money-blur">{ff(data.excessEur)}</span></strong> de exposição especulativa acima do prudente.
        </div>
      ) : (
        <div style={{ fontSize: 11, color: `${T.green}60`, fontStyle: "italic" }}>Alocação satélite dentro do recomendado ✓</div>
      )}
    </div>
  );
}


export function MercadoView({ onAdicionar, onVerPosicao, onTrocarDireta, portfolio_posicoes = [] }) {
  const { T } = useApp();
  const [catAtiva, setCatAtiva] = useState(CATEGORIAS_MERCADO[0]);
  const [precos, setPrecos] = useState({});
  const [falhas, setFalhas] = useState({});
  const [historicos, setHistoricos] = useState({});
  const [loading, setLoading] = useState(false);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState("nome");
  const [favoritos, setFavoritos] = useState([]);
  const [favoritosCarregados, setFavoritosCarregados] = useState(false);
  const [alertasMercado, setAlertasMercado] = useState({});
  const [ativoDetalhe, setAtivoDetalhe] = useState(null);
  const [modalTroca, setModalTroca] = useState(null);
  const [rangeModal, setRangeModal] = useState("3mo");
  const [filtroPosse, setFiltroPosse] = useState("todos");
  const [compareList, setCompareList] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Simulador de Ordem / DCA & Preço-Médio
  const [dcaPosId, setDcaPosId] = useState(portfolio_posicoes[0]?.id || "");
  const [dcaMontante, setDcaMontante] = useState(250);
  const [dcaPrecoExec, setDcaPrecoExec] = useState("");

  const jaTenhoTicker = useMemo(() => new Set(portfolio_posicoes.map(p => p.ticker)), [portfolio_posicoes]);

  useEffect(() => {
    if (!window.electronAPI?.loadData) return;
    window.electronAPI.loadData().then(d => {
      setFavoritos(d?.favoritosMercado || []);
      setAlertasMercado(d?.alertasMercado || {});
      setFavoritosCarregados(true);
    }).catch(() => setFavoritosCarregados(true));
  }, []);

  const toggleFavorito = async (ticker) => {
    const novos = favoritos.includes(ticker) ? favoritos.filter(t => t !== ticker) : [...favoritos, ticker];
    setFavoritos(novos);
    if (window.electronAPI?.loadData && window.electronAPI?.saveData) {
      try {
        const dados = await window.electronAPI.loadData();
        await window.electronAPI.saveData({ ...dados, favoritosMercado: novos });
      } catch (e) { /* falha silenciosa, mantém estado local */ }
    }
  };

  const definirAlertaMercado = async (ticker) => {
    const atual = alertasMercado[ticker];
    const input = window.prompt(`Alertar quando a variação diária de ${ticker} atingir ± quantos %? (vazio para remover)`, atual ? String(atual) : "10");
    if (input === null) return;
    const novos = { ...alertasMercado };
    const val = Number(input);
    if (!input.trim() || isNaN(val) || val <= 0) {
      delete novos[ticker];
    } else {
      novos[ticker] = val;
    }
    setAlertasMercado(novos);
    if (window.electronAPI?.loadData && window.electronAPI?.saveData) {
      try {
        const dados = await window.electronAPI.loadData();
        await window.electronAPI.saveData({ ...dados, alertasMercado: novos });
      } catch (e) { /* falha silenciosa */ }
    }
  };

  const contagemPorCategoria = useMemo(() => {
    const map = {};
    WATCHLIST.forEach(a => { map[a.categoria] = (map[a.categoria] || 0) + 1; });
    return map;
  }, []);

  const ativosBase = useMemo(() => {
    if (busca.trim()) {
      const q = busca.trim().toLowerCase();
      return WATCHLIST.filter(a => a.nome.toLowerCase().includes(q) || a.ticker.toLowerCase().includes(q));
    }
    if (catAtiva === "Favoritos") return WATCHLIST.filter(a => favoritos.includes(a.ticker));
    return WATCHLIST.filter(a => a.categoria === catAtiva);
  }, [catAtiva, busca, favoritos]);

  const ativosFiltrados = useMemo(() => {
    let lista = [...ativosBase];
    if (filtroPosse === "tenho") lista = lista.filter(a => jaTenhoTicker.has(a.ticker));
    if (filtroPosse === "nao_tenho") lista = lista.filter(a => !jaTenhoTicker.has(a.ticker));
    if (ordem === "variacao") {
      lista.sort((a, b) => {
        const ca = precos[a.ticker]?.changePercent ?? precos[a.ticker]?.change24 ?? -999;
        const cb = precos[b.ticker]?.changePercent ?? precos[b.ticker]?.change24 ?? -999;
        return cb - ca;
      });
    } else {
      lista.sort((a, b) => a.nome.localeCompare(b.nome));
    }
    return lista;
  }, [ativosBase, ordem, precos, filtroPosse, jaTenhoTicker]);

  useEffect(() => {
    if (!window.electronAPI?.fetchPrice) return;
    const porFazer = ativosFiltrados.filter(a => !precos[a.ticker] && !falhas[a.ticker]);
    if (!porFazer.length) return;
    setLoading(true);
    let restantes = porFazer.length;
    porFazer.forEach(a => {
      window.electronAPI.fetchPrice(a.ticker, a.nome)
        .then(r => {
          if (r?.price != null) {
            setPrecos(prev => ({ ...prev, [a.ticker]: { ...r, _fetchedAt: Date.now() } }));
          } else {
            setFalhas(prev => ({ ...prev, [a.ticker]: true }));
          }
        })
        .catch(() => setFalhas(prev => ({ ...prev, [a.ticker]: true })))
        .finally(() => { restantes -= 1; if (restantes <= 0) setLoading(false); });
    });
  }, [ativosFiltrados, precos, falhas]);

  const carregarHistorico = (ticker, nome) => {
    if (!window.electronAPI?.fetchPriceHistory || historicos[ticker]) return;
    setHistoricos(prev => ({ ...prev, [ticker]: "loading" }));
    window.electronAPI.fetchPriceHistory(ticker, "1mo", nome)
      .then(data => setHistoricos(prev => ({ ...prev, [ticker]: data || [] })))
      .catch(() => setHistoricos(prev => ({ ...prev, [ticker]: [] })));
  };

  // Expira preços com mais de 5 minutos, forçando um novo pedido na próxima renderização
  useEffect(() => {
    const id = setInterval(() => {
      const limite = Date.now() - 5 * 60 * 1000;
      setPrecos(prev => {
        let mudou = false;
        const novo = { ...prev };
        ativosFiltrados.forEach(a => {
          if (novo[a.ticker]?._fetchedAt && novo[a.ticker]._fetchedAt < limite) {
            delete novo[a.ticker];
            mudou = true;
          }
        });
        return mudou ? novo : prev;
      });
    }, 60 * 1000);
    return () => clearInterval(id);
  }, [ativosFiltrados]);

  // Pré-carrega silenciosamente a categoria seguinte (sem bloquear a atual nem mostrar skeleton)
  useEffect(() => {
    if (!window.electronAPI?.fetchPrice || busca.trim()) return;
    const idx = CATEGORIAS_MERCADO.indexOf(catAtiva);
    const seguinte = CATEGORIAS_MERCADO[idx + 1];
    if (!seguinte) return;
    const ativosSeguinte = WATCHLIST.filter(a => a.categoria === seguinte).filter(a => !precos[a.ticker] && !falhas[a.ticker]);
    if (!ativosSeguinte.length) return;
    const timer = setTimeout(() => {
      ativosSeguinte.forEach(a => {
        window.electronAPI.fetchPrice(a.ticker, a.nome)
          .then(r => { if (r?.price != null) setPrecos(prev => prev[a.ticker] ? prev : { ...prev, [a.ticker]: { ...r, _fetchedAt: Date.now() } }); })
          .catch(() => {});
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [catAtiva, busca, precos, falhas]);

  const toggleCompare = (ticker) => {
    setCompareList(prev => prev.includes(ticker) ? prev.filter(t => t !== ticker) : prev.length < 3 ? [...prev, ticker] : prev);
  };

  const retry = (ticker) => {
    setFalhas(prev => { const n = { ...prev }; delete n[ticker]; return n; });
  };

  const categoriasComFavoritos = favoritosCarregados && favoritos.length > 0 ? ["Favoritos", ...CATEGORIAS_MERCADO] : CATEGORIAS_MERCADO;

  const posSimulada = useMemo(
    () => portfolio_posicoes.find(p => String(p.id) === String(dcaPosId)) || portfolio_posicoes[0] || null,
    [portfolio_posicoes, dcaPosId]
  );

  const dcaSim = useMemo(() => {
    if (!posSimulada) return null;
    const qtdAtual = Number(posSimulada.quantidade) || 0;
    const pmAtual = Number(posSimulada.precoMedio) || 0;
    const precoMkt = Number(posSimulada.precoActual) || pmAtual || 1;
    const precoCompra = dcaPrecoExec !== "" && Number(dcaPrecoExec) > 0 ? Number(dcaPrecoExec) : precoMkt;
    const montante = Math.max(0, Number(dcaMontante) || 0);
    const novasUnidades = precoCompra > 0 ? montante / precoCompra : 0;
    const novaQtd = qtdAtual + novasUnidades;
    const custoTotalAntes = qtdAtual * pmAtual;
    const novoPM = novaQtd > 0 ? (custoTotalAntes + montante) / novaQtd : precoCompra;
    const diffPM = pmAtual > 0 ? ((novoPM - pmAtual) / pmAtual) * 100 : 0;
    const breakevenGainNeeded = novoPM > precoMkt && precoMkt > 0 ? ((novoPM - precoMkt) / precoMkt) * 100 : 0;
    return {
      qtdAtual, pmAtual, precoMkt, precoCompra, montante,
      novasUnidades, novaQtd, novoPM, diffPM, breakevenGainNeeded,
    };
  }, [posSimulada, dcaMontante, dcaPrecoExec]);

  // Top Ganhadores e Perdedores da tua própria carteira
  const moversCarteira = useMemo(() => {
    if (!portfolio_posicoes.length) return { gainers: [], losers: [] };
    const sorted24 = [...portfolio_posicoes].sort((a, b) => (Number(b.change24) || 0) - (Number(a.change24) || 0));
    return {
      gainers: sorted24.slice(0, 3),
      losers: [...sorted24].reverse().slice(0, 3),
    };
  }, [portfolio_posicoes]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: T.sp(22) }}>
      {/* ── 1. SIMULADOR DE ORDEM / DCA & IMPACTO NO PREÇO MÉDIO + PULSO DA CARTEIRA ── */}
      {portfolio_posicoes.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1.45fr 1fr", gap: 18 }}>
          <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 18, padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                  ⚡ Simulador de Ordem & Impacto no Preço Médio (DCA / Averaging Down)
                </div>
                <div style={{ fontSize: 10, color: T.textMuted, marginTop: 2 }}>
                  Simula quanto baixa o teu preço médio e quantas unidades compras antes de executares uma ordem real
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr", gap: 12, marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 9, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Ativo da Carteira</div>
                <DarkDropdown
                  value={posSimulada?.id || ""}
                  onChange={val => { setDcaPosId(val); setDcaPrecoExec(""); }}
                  T={T}
                  options={portfolio_posicoes.map(p => ({ value: p.id, label: `${p.nome} (${p.ticker})` }))}
                  style={{ width: "100%" }}
                  buttonStyle={{ padding: "9px 10px", fontSize: 12, fontWeight: 700, background: T.bgInput }}
                />
              </div>
              <div>
                <div style={{ fontSize: 9, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Montante a Investir (€)</div>
                <input
                  type="number"
                  value={dcaMontante}
                  onChange={e => setDcaMontante(e.target.value)}
                  style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.cyan, fontSize: 13, fontWeight: 800 }}
                />
              </div>
              <div>
                <div style={{ fontSize: 9, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Preço de Execução (€)</div>
                <input
                  type="number"
                  step="any"
                  placeholder={dcaSim ? dcaSim.precoMkt.toFixed(4) : ""}
                  value={dcaPrecoExec}
                  onChange={e => setDcaPrecoExec(e.target.value)}
                  style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.text, fontSize: 12 }}
                />
              </div>
            </div>

            {dcaSim && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, background: T.bgInput, borderRadius: 12, padding: 14 }}>
                <div>
                  <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>Preço Médio Atual</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: T.text, marginTop: 3 }}>
                    €{dcaSim.pmAtual.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                  </div>
                  <div style={{ fontSize: 9, color: T.textSub }}>Mercado: €{dcaSim.precoMkt.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</div>
                </div>
                <div>
                  <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>Novo Preço Médio</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: dcaSim.diffPM <= 0 ? T.green : T.amber, marginTop: 3 }}>
                    €{dcaSim.novoPM.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                  </div>
                  <div style={{ fontSize: 9, fontWeight: 700, color: dcaSim.diffPM <= 0 ? T.green : T.amber }}>
                    {dcaSim.diffPM >= 0 ? "+" : ""}{dcaSim.diffPM.toFixed(2)}% vs PM antigo
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>Unidades Adquiridas</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: T.cyan, marginTop: 3 }}>
                    +{dcaSim.novasUnidades.toFixed(4)}
                  </div>
                  <div style={{ fontSize: 9, color: T.textSub }}>Total: {dcaSim.novaQtd.toFixed(4)} un.</div>
                </div>
                <div>
                  <div style={{ fontSize: 9, color: T.textMuted, textTransform: "uppercase" }}>Subida p/ Breakeven</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: dcaSim.breakevenGainNeeded === 0 ? T.green : T.text, marginTop: 3 }}>
                    {dcaSim.breakevenGainNeeded === 0 ? "✓ Em Lucro" : `+${dcaSim.breakevenGainNeeded.toFixed(1)}%`}
                  </div>
                  <div style={{ fontSize: 9, color: T.textSub }}>desde a cotação atual</div>
                </div>
              </div>
            )}
          </div>

          <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 18, padding: 22, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>
                📡 Pulso 24h da Tua Carteira (Destaques)
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <div style={{ fontSize: 9, color: T.green, fontWeight: 800, textTransform: "uppercase", marginBottom: 6 }}>▲ Melhores 24h</div>
                  {moversCarteira.gainers.map(p => (
                    <div key={p.id} onClick={() => onVerPosicao(p.ticker)} style={{ display: "flex", justifyContent: "space-between", padding: "6px 8px", background: T.bgInput, borderRadius: 8, marginBottom: 6, cursor: "pointer", fontSize: 11 }}>
                      <span style={{ fontWeight: 700, color: T.text }}>{p.nome}</span>
                      <span className="font-syne" style={{ fontWeight: 800, color: (p.change24 || 0) >= 0 ? T.green : T.rose }}>
                        {(p.change24 || 0) >= 0 ? "+" : ""}{(Number(p.change24) || 0).toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: 9, color: T.rose, fontWeight: 800, textTransform: "uppercase", marginBottom: 6 }}>▼ Maiores Quedas 24h</div>
                  {moversCarteira.losers.map(p => (
                    <div key={p.id} onClick={() => onVerPosicao(p.ticker)} style={{ display: "flex", justifyContent: "space-between", padding: "6px 8px", background: T.bgInput, borderRadius: 8, marginBottom: 6, cursor: "pointer", fontSize: 11 }}>
                      <span style={{ fontWeight: 700, color: T.text }}>{p.nome}</span>
                      <span className="font-syne" style={{ fontWeight: 800, color: (p.change24 || 0) >= 0 ? T.green : T.rose }}>
                        {(p.change24 || 0) >= 0 ? "+" : ""}{(Number(p.change24) || 0).toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ fontSize: 10, color: T.textMuted, marginTop: 8 }}>
              💡 Abaixo podes explorar ativos globais (ETFs, Ações, Cripto e Índices), comparar até 3 tickers (botão ⇕) ou simular uma troca direta da tua carteira.
            </div>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: T.sp(12), alignItems: "center", flexWrap: "wrap" }}>
        <input
          type="text" value={busca} onChange={e => setBusca(e.target.value)}
          placeholder="Pesquisar ativo ou ticker..."
          style={{ flex: "1 1 200px", background: T.bgInput, border: "1px solid #2a2a2a", borderRadius: 8, padding: `${T.sp(10)}px ${T.sp(14)}px`, fontSize: 12, color: T.text, outline: "none", boxSizing: "border-box", fontFamily: "inherit" }}
        />
        <div style={{ display: "flex", gap: T.sp(4) }}>
          {[["nome", "Nome"], ["variacao", "Variação 24h"]].map(([k, l]) => (
            <button key={k} onClick={() => setOrdem(k)} style={{ padding: `${T.sp(8)}px ${T.sp(14)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", background: ordem === k ? T.text : "transparent", color: ordem === k ? T.bg : T.textMuted, border: `1px solid ${ordem === k ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>{l}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: T.sp(4) }}>
          {[["todos", "Todos"], ["tenho", "Já tenho"], ["nao_tenho", "Não tenho"]].map(([k, l]) => (
            <button key={k} onClick={() => setFiltroPosse(k)} style={{ padding: `${T.sp(8)}px ${T.sp(14)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", background: filtroPosse === k ? T.text : "transparent", color: filtroPosse === k ? T.bg : T.textMuted, border: `1px solid ${filtroPosse === k ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>{l}</button>
          ))}
        </div>
        {!busca.trim() && (
          <div style={{ display: "flex", gap: T.sp(6), flexWrap: "wrap" }}>
            {categoriasComFavoritos.map(c => (
              <button key={c} onClick={() => setCatAtiva(c)} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: catAtiva === c ? T.text : "transparent", color: catAtiva === c ? T.bg : c === "Favoritos" ? T.amber : T.textMuted, border: `1px solid ${catAtiva === c ? T.text : c === "Favoritos" ? `${T.amber}40` : T.textFaint}`, borderRadius: 6, cursor: "pointer", display: "flex", alignItems: "center", gap: T.sp(6) }}>
                {c === "Favoritos" ? "★ Favoritos" : c}<span style={{ opacity: 0.5, fontWeight: 400 }}>{c === "Favoritos" ? favoritos.length : contagemPorCategoria[c]}</span>
              </button>
            ))}
          </div>
        )}
        <button onClick={() => {
          const tickersAtual = ativosFiltrados.map(a => a.ticker);
          setPrecos(prev => { const n = { ...prev }; tickersAtual.forEach(t => delete n[t]); return n; });
          setFalhas(prev => { const n = { ...prev }; tickersAtual.forEach(t => delete n[t]); return n; });
          setHistoricos(prev => { const n = { ...prev }; tickersAtual.forEach(t => delete n[t]); return n; });
        }} style={{ padding: `${T.sp(8)}px ${T.sp(14)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", background: "transparent", color: T.textMuted, border: "1px solid #222", borderRadius: 6, cursor: "pointer" }}>↻ Atualizar</button>
      </div>

      {!busca.trim() && ativosFiltrados.length > 0 && (() => {
        const comPreco = ativosFiltrados.filter(a => precos[a.ticker]?.price != null);
        if (!comPreco.length) return null;
        const changes = comPreco.map(a => precos[a.ticker]?.change24 ?? precos[a.ticker]?.changePercent ?? 0);
        const media = changes.reduce((s, c) => s + c, 0) / changes.length;
        const cor = media >= 0 ? T.green : T.rose;
        return (
          <div style={{ fontSize: 10, color: T.textMuted }}>
            Média de variação em <span style={{ color: T.textSub }}>{catAtiva}</span>: <span style={{ color: cor, fontWeight: 700 }}>{media >= 0 ? "▲" : "▼"} {Math.abs(media).toFixed(2)}%</span> <span style={{ opacity: 0.5 }}>({comPreco.length}/{ativosFiltrados.length} carregados)</span>
          </div>
        );
      })()}

      <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 16, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "2.2fr 1fr 0.9fr 110px 1.2fr", gap: 12, padding: "10px 16px", borderBottom: `1px solid ${T.border}`, fontSize: 10, fontWeight: 700, color: T.textSub, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          <div>Ativo</div>
          <div style={{ textAlign: "right" }}>Preço</div>
          <div style={{ textAlign: "right" }}>Var. 24h</div>
          <div style={{ textAlign: "right" }}>Tendência</div>
          <div style={{ textAlign: "right" }}>Ação</div>
        </div>
        {ativosFiltrados.map((a, idx) => {
          const p = precos[a.ticker];
          const falhou = falhas[a.ticker];
          if (!p && !falhou && loading) return <CardSkeleton key={a.ticker} />;
          const change = p?.change24 ?? p?.changePercent ?? null;
          const changeColor = change == null ? T.textMuted : change >= 0 ? T.green : T.rose;
          const unidade = a.tipo === "indice" ? "pts" : "€";
          const jaTenho = jaTenhoTicker.has(a.ticker);
          const hist = historicos[a.ticker];
          const isFav = favoritos.includes(a.ticker);
          return (
            <div
              key={a.ticker}
              onClick={() => setAtivoDetalhe(a)}
              onMouseEnter={() => carregarHistorico(a.ticker, a.nome)}
              style={{
                display: "grid",
                gridTemplateColumns: "2.2fr 1fr 0.9fr 110px 1.2fr",
                gap: 12,
                alignItems: "center",
                padding: "12px 16px",
                borderBottom: idx < ativosFiltrados.length - 1 ? `1px solid ${T.border}` : "none",
                background: jaTenho ? `${T.cyan}06` : "transparent",
                opacity: falhou ? 0.55 : 1,
                cursor: "pointer",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button onClick={(e) => { e.stopPropagation(); toggleFavorito(a.ticker); }} style={{ background: "transparent", border: "none", cursor: "pointer", fontSize: 13, color: isFav ? T.amber : T.textFaint, padding: 0, flexShrink: 0 }}>★</button>
                  <span className="font-syne" style={{ fontSize: 13, fontWeight: 800, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.nome}</span>
                  <span style={{ fontSize: 10, color: T.textMuted, fontWeight: 700 }}>{a.ticker}</span>
                  {jaTenho && <Badge color={T.cyan} filled size="sm">Em carteira</Badge>}
                </div>
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 2, marginLeft: 19, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.descricao}</div>
              </div>

              <div className="font-syne" style={{ textAlign: "right", fontSize: 13, fontWeight: 700, color: T.text }}>
                {falhou ? (
                  <button onClick={(e) => { e.stopPropagation(); retry(a.ticker); }} style={{ fontSize: 10, color: T.orange, background: "transparent", border: "1px solid #ff550030", borderRadius: 6, padding: "3px 8px", cursor: "pointer" }}>↻ Retry</button>
                ) : p?.price != null ? formatarPreco(p.price, unidade) : "—"}
              </div>

              <div style={{ textAlign: "right", fontSize: 12, fontWeight: 700, color: changeColor }}>
                {change != null ? `${change >= 0 ? "▲" : "▼"} ${Math.abs(change).toFixed(2)}%` : "—"}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", height: 32 }}>
                {hist === "loading" ? (
                  <div style={{ width: 90, height: 24, background: T.bgHover, borderRadius: 4 }} />
                ) : hist && hist.length > 1 ? (
                  <Sparkline pontos={hist} cor={changeColor} />
                ) : (
                  <span style={{ fontSize: 10, color: T.textFaint }}>—</span>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 6 }}>
                <button onClick={(e) => { e.stopPropagation(); definirAlertaMercado(a.ticker); }} title="Definir alerta" style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "5px 8px", cursor: "pointer", fontSize: 11, color: alertasMercado[a.ticker] ? T.cyan : T.textSub }}>🔔</button>
                <button onClick={(e) => { e.stopPropagation(); toggleCompare(a.ticker); }} title="Comparar" style={{ background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "5px 8px", cursor: "pointer", fontSize: 11, color: compareList.includes(a.ticker) ? T.amber : T.textSub }}>⇕</button>
                {jaTenho ? (
                  <button onClick={(e) => { e.stopPropagation(); onVerPosicao(a.ticker); }} style={{ padding: "6px 10px", fontSize: 10, fontWeight: 700, background: T.bgInput, color: T.text, border: `1px solid ${T.border}`, borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap" }}>Ver</button>
                ) : (
                  <button onClick={(e) => { e.stopPropagation(); onAdicionar({ nome: a.nome, ticker: a.ticker, categoria: TIPO_PARA_CATEGORIA[a.tipo] || "Outro", precoActual: p?.price || "" }); }} style={{ padding: "6px 10px", fontSize: 10, fontWeight: 700, background: `${T.cyan}14`, color: T.cyan, border: `1px solid ${T.cyan}45`, borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap" }}>+ Adicionar</button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {ativoDetalhe && (
        <MercadoDetalheModal
          ativo={ativoDetalhe}
          precoInfo={precos[ativoDetalhe.ticker]}
          jaTenho={jaTenhoTicker.has(ativoDetalhe.ticker)}
          minhaPosicao={portfolio_posicoes.find(p => p.ticker === ativoDetalhe.ticker)}
          portfolio_posicoes={portfolio_posicoes}
          range={rangeModal}
          onRangeChange={setRangeModal}
          onClose={() => setAtivoDetalhe(null)}
          onAdicionar={() => { onAdicionar({ nome: ativoDetalhe.nome, ticker: ativoDetalhe.ticker, categoria: TIPO_PARA_CATEGORIA[ativoDetalhe.tipo] || "Outro", precoActual: precos[ativoDetalhe.ticker]?.price || "" }); setAtivoDetalhe(null); }}
          onVerPosicao={() => { onVerPosicao(ativoDetalhe.ticker); setAtivoDetalhe(null); }}
          onTrocar={onTrocarDireta ? () => setModalTroca(ativoDetalhe) : null}
        />
      )}
      {modalTroca && (
        <TrocaDiretaModal
          ativoDestino={modalTroca}
          precoDestinoAtual={precos[modalTroca.ticker]?.price}
          minhasPosicoes={portfolio_posicoes}
          onClose={() => setModalTroca(null)}
          onConfirm={(origemId, txOrigem, txDestino) => {
            onTrocarDireta(origemId, txOrigem, { ...txDestino, nome: modalTroca.nome, ticker: modalTroca.ticker, categoria: TIPO_PARA_CATEGORIA[modalTroca.tipo] || "Outro" });
            setModalTroca(null);
            setAtivoDetalhe(null);
          }}
        />
      )}
      {compareList.length > 0 && (
        <div style={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", background: T.bgCardAlt, border: "1px solid #333", borderRadius: 12, padding: `${T.sp(12)}px ${T.sp(16)}px`, display: "flex", alignItems: "center", gap: T.sp(12), zIndex: 2500, boxShadow: "0 8px 24px rgba(0,0,0,0.5)" }}>
          <span style={{ fontSize: 10, color: T.textSub }}>{compareList.length} selecionado{compareList.length > 1 ? "s" : ""}</span>
          <button onClick={() => setCompareOpen(true)} disabled={compareList.length < 2} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 9, fontWeight: 700, textTransform: "uppercase", background: compareList.length < 2 ? T.textFaint : T.text, color: compareList.length < 2 ? T.textSub : T.bg, border: "none", borderRadius: 8, cursor: compareList.length < 2 ? "default" : "pointer" }}>Comparar</button>
          <button onClick={() => setCompareList([])} style={{ background: "transparent", border: "none", color: T.textMuted, cursor: "pointer", fontSize: 13 }}>✕</button>
        </div>
      )}
      {compareOpen && (
        <CompareModal
          compareTickers={compareList}
          onChangeTickers={setCompareList}
          onClose={() => setCompareOpen(false)}
        />
      )}
      <style>{`@keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }`}</style>
    </div>
  );
}

