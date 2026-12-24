import test from "node:test";
import assert from "node:assert/strict";
import {
  PORTFOLIO_SCHEMA_VERSION,
  migratePortfolioToV2,
  buildFifoTaxLots,
  buildPortfolioSnapshots,
  calcPortfolioReturns,
  calcBandRebalance,
  serializePortfolioV2ForStorage,
} from "../src/engine/portfolioStore.ts";

test("migratePortfolioToV2 migra posições legadas sem perda de transações e preserva metadados v2", () => {
  const legacy = {
    portfolio_posicoes: [
      {
        id: "etf_1",
        nome: "Vanguard S&P 500",
        ticker: "VUAA.DE",
        categoria: "ETF",
        moeda: "EUR",
        quantidade: 10,
        precoMedio: 95,
        precoActual: 110,
        transacoes: [
          { id: "t1", tipo: "compra", quantidade: 6, preco: 90, data: "2024-01-10" },
          { id: "t2", tipo: "compra", quantidade: 4, preco: 102.5, data: "2026-03-01" },
        ],
      },
    ],
    portfolio_historico: [
      { data: "2026-01-01", valor: 900 },
      { data: "2026-06-01", valor: 1100 },
    ],
    alocacaoAlvo: { ETF: 80, Crypto: 20 },
  };

  const store = migratePortfolioToV2(legacy, new Date("2026-12-24T00:00:00Z"));
  assert.equal(store.schemaVersion, PORTFOLIO_SCHEMA_VERSION);
  assert.equal(store.assets.length, 1);
  assert.equal(store.assets[0].transacoes.length, 2);
  assert.equal(store.assets[0].geografia, "EUA");
  assert.equal(store.taxLots.length, 2);
  assert.equal(store.strategy.alvosPorClasse.ETF, 80);
  assert.equal(store.strategy.bandaToleranciaPct, 5);

  // Dual-write mantém compatibilidade total com portfolio_posicoes e alocacaoAlvo
  const saved = serializePortfolioV2ForStorage(legacy, store);
  assert.equal(saved.portfolio_posicoes.length, 1);
  assert.equal(saved.portfolio_v2.schemaVersion, 2);
  assert.equal(saved.alocacaoAlvo.ETF, 80);
});

test("buildFifoTaxLots aplica consumo FIFO (Art. 43.º CIRS) e regimes fiscais PT (365d Crypto e Lei 31/2024)", () => {
  const assets = [
    {
      id: "btc_1",
      nome: "Bitcoin",
      ticker: "BTC-EUR",
      categoria: "Crypto",
      classe: "Crypto",
      moeda: "EUR",
      isin: "",
      geografia: "Global (Cripto)",
      setor: "Ativos Digitais",
      alvoPct: null,
      tese: "",
      quantidade: 0.5,
      precoMedio: 50000,
      precoActual: 80000,
      transacoes: [
        { id: "b1", tipo: "compra", quantidade: 0.4, preco: 30000, data: "2024-06-01" },
        { id: "b2", tipo: "compra", quantidade: 0.4, preco: 60000, data: "2026-09-01" },
        { id: "s1", tipo: "venda", quantidade: 0.3, preco: 75000, data: "2026-10-01" },
      ],
    },
    {
      id: "etf_long",
      nome: "All-World ETF",
      ticker: "VWCE.DE",
      categoria: "ETF",
      classe: "ETF",
      moeda: "EUR",
      isin: "IE00BK5BQT80",
      geografia: "Global",
      setor: "Índice Diversificado",
      alvoPct: null,
      tese: "Core longo prazo",
      quantidade: 10,
      precoMedio: 80,
      precoActual: 130,
      transacoes: [
        { id: "e1", tipo: "compra", quantidade: 10, preco: 80, data: "2020-01-10" },
      ],
    },
  ];

  const lots = buildFifoTaxLots(assets, new Date("2026-12-24T00:00:00Z"));
  const btcLots = lots.filter(l => l.ticker === "BTC-EUR");
  assert.equal(btcLots.length, 2);
  // FIFO consumiu 0.3 do lote mais antigo (0.4 -> 0.1 remanescente)
  assert.ok(Math.abs(btcLots[0].quantidadeRemanescente - 0.1) < 1e-6);
  assert.equal(btcLots[0].isento365d, true);
  assert.equal(btcLots[0].impostoEstimado, 0);
  // Segundo lote Crypto (<365d) tributado a 28%
  assert.equal(btcLots[1].isento365d, false);
  assert.equal(btcLots[1].taxaIrsAplicavel, 0.28);
  assert.ok(btcLots[1].impostoEstimado > 0);

  // ETF detido >5 anos -> Lei 31/2024 22,4%
  const etfLot = lots.find(l => l.ticker === "VWCE.DE");
  assert.equal(etfLot.taxaIrsAplicavel, 0.224);
});

test("buildPortfolioSnapshots e calcPortfolioReturns calculam TWR/MWR e Max Drawdown sem NaN", () => {
  const hist = [
    { data: "2026-01-01", valor: 1000 },
    { data: "2026-02-01", valor: 1100 },
    { data: "2026-03-01", valor: 990 },
    { data: "2026-04-01", valor: 1200 },
  ];
  const snaps = buildPortfolioSnapshots(hist, []);
  assert.equal(snaps.length, 4);
  const ret = calcPortfolioReturns(snaps, 1000, 1200);
  assert.ok(Number.isFinite(ret.twrPct) && ret.twrPct > 0);
  assert.equal(ret.mwrPct, 20);
  assert.ok(ret.maxDrawdownPct <= -9.5 && ret.maxDrawdownPct >= -10.5);
});

test("calcBandRebalance respeita bandas de tolerância e calcula Smart Aporte sem vendas", () => {
  const assets = [
    { id: "1", nome: "ETF", ticker: "VUAA.DE", categoria: "ETF", classe: "ETF", moeda: "EUR", isin: "", geografia: "EUA", setor: "", alvoPct: null, tese: "", quantidade: 7, precoMedio: 100, precoActual: 100, transacoes: [] },
    { id: "2", nome: "BTC", ticker: "BTC-EUR", categoria: "Crypto", classe: "Crypto", moeda: "EUR", isin: "", geografia: "Global", setor: "", alvoPct: null, tese: "", quantidade: 3, precoMedio: 100, precoActual: 100, transacoes: [] },
  ];
  const res = calcBandRebalance(assets, {
    alvosPorClasse: { ETF: 80, Crypto: 20 },
    bandaToleranciaPct: 5,
    capAtivoPct: 35,
    capCryptoPct: 25,
    modoRebalanceamento: "aporte",
    notas: "",
  }, 500);

  assert.equal(res.outOfBandCount, 2);
  const etfRow = res.rows.find(r => r.categoria === "ETF");
  assert.equal(etfRow.estado, "comprar");
  assert.equal(res.aportePlan[0].categoria, "ETF");
  assert.equal(res.aportePlan[0].valor, 500);
});
