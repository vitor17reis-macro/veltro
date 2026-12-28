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

  const { openLots: lots, realizedDisposals } = buildFifoTaxLots(assets, new Date("2026-12-24T00:00:00Z"));
  assert.equal(realizedDisposals.length, 1);
  assert.equal(realizedDisposals[0].anexo, "G1");
  assert.equal(realizedDisposals[0].isento365d, true);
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


test("migratePortfolioToV2 é idempotente e preserva totais ao cêntimo em edge cases (sem lotes, EUR/USD, compras/vendas parciais)", () => {
  const legacy = {
    portfolio_posicoes: [
      {
        id: "no_tx_eur",
        nome: "Certificados de Aforro",
        ticker: "CA-F",
        categoria: "Obrigacoes",
        moeda: "EUR",
        quantidade: 1250,
        precoMedio: 1.00,
        precoActual: 1.03,
        transacoes: [],
      },
      {
        id: "usd_partial",
        nome: "Apple Inc.",
        ticker: "AAPL",
        categoria: "Acoes",
        moeda: "USD",
        quantidade: 7.5,
        precoMedio: 185.40,
        precoActual: 224.80,
        transacoes: [
          { id: "a1", tipo: "compra", quantidade: 5, preco: 170.20, custos: 2.50, data: "2024-02-15" },
          { id: "a2", tipo: "compra", quantidade: 5, preco: 200.60, custos: 2.50, data: "2025-07-10" },
          { id: "a3", tipo: "venda", quantidade: 2.5, preco: 215.00, custos: 1.50, data: "2026-04-01" },
        ],
      },
      {
        id: "crypto_zero_tx",
        nome: "Ethereum",
        ticker: "ETH-EUR",
        categoria: "Crypto",
        moeda: "EUR",
        quantidade: 1.25,
        precoMedio: 2400.12,
        precoActual: 2950.44,
      },
    ],
    portfolio_historico: [
      { data: "2026-01-01", valor: 5800.25 },
      { data: "2026-12-01", valor: 6661.55 },
    ],
    alocacaoAlvo: { Obrigacoes: 20, Acoes: 40, Crypto: 40 },
  };

  const sumLegacyVal = legacy.portfolio_posicoes.reduce((a, p) => a + p.quantidade * p.precoActual, 0);
  const sumLegacyQty = legacy.portfolio_posicoes.reduce((a, p) => a + p.quantidade, 0);

  const run1 = migratePortfolioToV2(legacy, new Date("2026-12-25T00:00:00Z"));
  const serialized1 = serializePortfolioV2ForStorage(legacy, run1);
  const run2 = migratePortfolioToV2(serialized1, new Date("2026-12-25T00:00:00Z"));

  const sumV2Run1Val = run1.assets.reduce((a, p) => a + (Number(p.quantidade) || 0) * (Number(p.precoActual) || 0), 0);
  const sumV2Run2Val = run2.assets.reduce((a, p) => a + (Number(p.quantidade) || 0) * (Number(p.precoActual) || 0), 0);
  const sumV2Run1Qty = run1.assets.reduce((a, p) => a + (Number(p.quantidade) || 0), 0);
  const sumLotsVal = run1.taxLots.reduce((a, l) => a + l.valorAtual, 0);

  // Totais ao cêntimo idênticos pré e pós-migração (e entre 1.ª e 2.ª migração)
  assert.equal(Math.round(sumV2Run1Val * 100), Math.round(sumLegacyVal * 100));
  assert.equal(Math.round(sumV2Run2Val * 100), Math.round(sumLegacyVal * 100));
  assert.equal(Math.round(sumLotsVal * 100), Math.round(sumLegacyVal * 100));
  assert.ok(Math.abs(sumV2Run1Qty - sumLegacyQty) < 1e-9);

  // Moedas EUR e USD preservadas intactas
  assert.equal(run1.assets.find(a => a.id === "usd_partial").moeda, "USD");
  assert.equal(run1.assets.find(a => a.id === "no_tx_eur").moeda, "EUR");
  // Posição sem transações gera lote fallback exato (1250 un.)
  const caLot = run1.taxLots.find(l => l.assetId === "no_tx_eur");
  assert.ok(caLot && caLot.quantidadeRemanescente === 1250);
  // Idempotência: número de ativos, lotes e snapshots idêntico na 2.ª passagem
  assert.equal(run2.assets.length, run1.assets.length);
  assert.equal(run2.taxLots.length, run1.taxLots.length);
  assert.equal(run2.snapshots.length, run1.snapshots.length);
});
