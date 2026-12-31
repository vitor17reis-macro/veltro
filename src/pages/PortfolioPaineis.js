import React, { useMemo, useState, useCallback, useEffect } from "react";
import { withAlpha } from "../theme";
import { WATCHLIST, CATEGORIAS_MERCADO } from "../data/watchlist";
import { ff, fmt, calcCoreVsSatellite, calcFIREContribution } from "../engine";
import { InfoTip, Badge, TableHeader, TableRow } from "../components/ui";
import { useApp } from "../context/AppContext";
import { TIPO_PARA_CATEGORIA, formatarPreco } from "./portfolioHelpers";
import { Sparkline, CardSkeleton } from "./PortfolioCharts";
import { MercadoDetalheModal, TrocaDiretaModal, CompareModal } from "./PortfolioModais";
import DarkDropdown from "../components/DarkDropdown";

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
            <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr)", gap: T.sp(12), alignItems: "center", padding: `${T.sp(10)}px ${T.sp(16)}px`, background: i%2===0 ? T.bgInput : "transparent", borderRadius: 10 }}>
              <div>
                <span className="font-syne" style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{d.nome}</span>
                <span style={{ fontSize: 10, color: T.textMuted, marginLeft: 8 }}>{d.ticker}</span>
              </div>
              <div style={{ fontSize: 11, color: T.textSub }}>vs ETF: <span className="money-blur">{ff(d.etfHypothetical)}</span></div>
              <div className="font-syne" style={{ fontSize: 12, fontWeight: 800, color }}>{d.fireContribution>=0?"+":""}<span className="money-blur">{ff(d.fireContribution)}</span></div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color, marginBottom: 4 }}>{d.fireMonthsImpact>=0?"+":""}{d.fireMonthsImpact} meses FIRE</div>
                <div style={{ height: 3, background: T.bgHover, borderRadius: 2 }}>
                  <div style={{ height: "100%", width: `${barWidth}%`, background: color, borderRadius: 2, boxShadow: `0 0 6px ${withAlpha(color, 50)}` }} />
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
        <div style={{ background: `${withAlpha(T.rose, 3)}`, border: `1px solid ${withAlpha(T.rose, 15)}`, borderRadius: 10, padding: `${T.sp(14)}px ${T.sp(18)}px`, fontSize: 11, color: T.orange, lineHeight: 1.6 }}>
          ⚠️ Satélite excede o recomendado ({data.recommendedMax}%) em <strong>{data.excessPct}pp</strong> — aproximadamente <strong><span className="money-blur">{ff(data.excessEur)}</span></strong> de exposição especulativa acima do prudente.
        </div>
      ) : (
        <div style={{ fontSize: 11, color: `${withAlpha(T.green, 38)}`, fontStyle: "italic" }}>Alocação satélite dentro do recomendado ✓</div>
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
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.45fr) minmax(0, 1fr)", gap: 18 }}>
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

            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr)", gap: 12, marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Ativo da Carteira</div>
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
                <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Montante a Investir (€)</div>
                <input
                  type="number"
                  value={dcaMontante}
                  onChange={e => setDcaMontante(e.target.value)}
                  style={{ width: "100%", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.cyan, fontSize: 13, fontWeight: 800 }}
                />
              </div>
              <div>
                <div style={{ fontSize: 10, color: T.textSub, textTransform: "uppercase", marginBottom: 4 }}>Preço de Execução (€)</div>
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
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10, background: T.bgInput, borderRadius: 12, padding: 14 }}>
                <div>
                  <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Preço Médio Atual</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: T.text, marginTop: 3 }}>
                    €{dcaSim.pmAtual.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                  </div>
                  <div style={{ fontSize: 10, color: T.textSub }}>Mercado: €{dcaSim.precoMkt.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Novo Preço Médio</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: dcaSim.diffPM <= 0 ? T.green : T.amber, marginTop: 3 }}>
                    €{dcaSim.novoPM.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                  </div>
                  <div style={{ fontSize: 10, fontWeight: 700, color: dcaSim.diffPM <= 0 ? T.green : T.amber }}>
                    {dcaSim.diffPM >= 0 ? "+" : ""}{dcaSim.diffPM.toFixed(2)}% vs PM antigo
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Unidades Adquiridas</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: T.cyan, marginTop: 3 }}>
                    +{dcaSim.novasUnidades.toFixed(4)}
                  </div>
                  <div style={{ fontSize: 10, color: T.textSub }}>Total: {dcaSim.novaQtd.toFixed(4)} un.</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textMuted, textTransform: "uppercase" }}>Subida p/ Breakeven</div>
                  <div className="font-syne" style={{ fontSize: 15, fontWeight: 800, color: dcaSim.breakevenGainNeeded === 0 ? T.green : T.text, marginTop: 3 }}>
                    {dcaSim.breakevenGainNeeded === 0 ? "✓ Em Lucro" : `+${dcaSim.breakevenGainNeeded.toFixed(1)}%`}
                  </div>
                  <div style={{ fontSize: 10, color: T.textSub }}>desde a cotação atual</div>
                </div>
              </div>
            )}
          </div>

          <div style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 18, padding: 22, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: T.text, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>
                📡 Pulso 24h da Tua Carteira (Destaques)
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                <div>
                  <div style={{ fontSize: 10, color: T.green, fontWeight: 800, textTransform: "uppercase", marginBottom: 6 }}>▲ Melhores 24h</div>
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
                  <div style={{ fontSize: 10, color: T.rose, fontWeight: 800, textTransform: "uppercase", marginBottom: 6 }}>▼ Maiores Quedas 24h</div>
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
          style={{ flex: "1 1 200px", background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 8, padding: `${T.sp(10)}px ${T.sp(14)}px`, fontSize: 12, color: T.text, outline: "none", boxSizing: "border-box", fontFamily: "inherit" }}
        />
        <div style={{ display: "flex", gap: T.sp(4) }}>
          {[["nome", "Nome"], ["variacao", "Variação 24h"]].map(([k, l]) => (
            <button key={k} onClick={() => setOrdem(k)} style={{ padding: `${T.sp(8)}px ${T.sp(14)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", background: ordem === k ? T.text : "transparent", color: ordem === k ? T.bg : T.textMuted, border: `1px solid ${ordem === k ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>{l}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: T.sp(4) }}>
          {[["todos", "Todos"], ["tenho", "Já tenho"], ["nao_tenho", "Não tenho"]].map(([k, l]) => (
            <button key={k} onClick={() => setFiltroPosse(k)} style={{ padding: `${T.sp(8)}px ${T.sp(14)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", background: filtroPosse === k ? T.text : "transparent", color: filtroPosse === k ? T.bg : T.textMuted, border: `1px solid ${filtroPosse === k ? T.text : T.textFaint}`, borderRadius: 6, cursor: "pointer" }}>{l}</button>
          ))}
        </div>
        {!busca.trim() && (
          <div style={{ display: "flex", gap: T.sp(6), flexWrap: "wrap" }}>
            {categoriasComFavoritos.map(c => (
              <button key={c} onClick={() => setCatAtiva(c)} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", background: catAtiva === c ? T.text : "transparent", color: catAtiva === c ? T.bg : c === "Favoritos" ? T.amber : T.textMuted, border: `1px solid ${catAtiva === c ? T.text : c === "Favoritos" ? `${withAlpha(T.amber, 25)}` : T.textFaint}`, borderRadius: 6, cursor: "pointer", display: "flex", alignItems: "center", gap: T.sp(6) }}>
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
        }} style={{ padding: `${T.sp(8)}px ${T.sp(14)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", background: "transparent", color: T.textMuted, border: `1px solid ${T.border}`, borderRadius: 6, cursor: "pointer" }}>↻ Atualizar</button>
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
                background: jaTenho ? `${withAlpha(T.cyan, 2)}` : "transparent",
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
                  <button onClick={(e) => { e.stopPropagation(); retry(a.ticker); }} style={{ fontSize: 10, color: T.orange, background: "transparent", border: `1px solid ${withAlpha(T.orange, 19)}`, borderRadius: 6, padding: "3px 8px", cursor: "pointer" }}>↻ Retry</button>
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
                  <button onClick={(e) => { e.stopPropagation(); onAdicionar({ nome: a.nome, ticker: a.ticker, categoria: TIPO_PARA_CATEGORIA[a.tipo] || "Outro", precoActual: p?.price || "" }); }} style={{ padding: "6px 10px", fontSize: 10, fontWeight: 700, background: `${withAlpha(T.cyan, 8)}`, color: T.cyan, border: `1px solid ${withAlpha(T.cyan, 27)}`, borderRadius: 8, cursor: "pointer", whiteSpace: "nowrap" }}>+ Adicionar</button>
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
        <div style={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", background: T.bgCardAlt, border: `1px solid ${T.border}`, borderRadius: 12, padding: `${T.sp(12)}px ${T.sp(16)}px`, display: "flex", alignItems: "center", gap: T.sp(12), zIndex: 2500, boxShadow: "0 8px 24px rgba(0,0,0,0.5)" }}>
          <span style={{ fontSize: 10, color: T.textSub }}>{compareList.length} selecionado{compareList.length > 1 ? "s" : ""}</span>
          <button onClick={() => setCompareOpen(true)} disabled={compareList.length < 2} style={{ padding: `${T.sp(8)}px ${T.sp(16)}px`, fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: compareList.length < 2 ? T.textFaint : T.text, color: compareList.length < 2 ? T.textSub : T.bg, border: "none", borderRadius: 8, cursor: compareList.length < 2 ? "default" : "pointer" }}>Comparar</button>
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

