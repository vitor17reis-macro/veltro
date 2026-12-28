import test from "node:test";
import assert from "node:assert/strict";
import {
  calcSMA, calcEMA, calcRSI, calcBollinger, analyzePriceSeries,
  calcDCABacktest, calcReverseAverageDown, calcCryptoTaxExemption,
  detectETFOverlap, calcPortfolioAllocationImpact,
  analyzePortfolioHealth,
  calcTaxOpportunitiesPT,
} from "../src/engine/marketAnalytics.ts";

test("calcSMA e calcBollinger calculam medias e bandas sem NaN", () => {
  const prices = Array.from({ length: 30 }, (_, i) => 100 + i * 2);
  const sma = calcSMA(prices, 20);
  const bb = calcBollinger(prices, 20, 2);
  assert.equal(sma[18], null);
  assert.ok(Number.isFinite(sma[19]));
  assert.ok(bb[29].upper > sma[29] && bb[29].lower < sma[29]);
});

test("calcRSI devolve ~100 em subida pura e ~0 em queda pura", () => {
  const up = Array.from({ length: 25 }, (_, i) => 10 + i);
  const down = Array.from({ length: 25 }, (_, i) => 100 - i);
  assert.equal(calcRSI(up, 14), 100);
  assert.ok(calcRSI(down, 14) < 1);
});

test("analyzePriceSeries devolve todas as 8 metricas analiticas validas", () => {
  const serie = Array.from({ length: 40 }, (_, i) => ({
    date: `2026-10-${String((i % 28) + 1).padStart(2, "0")}T13:30:00.000Z`,
    price: 200 + Math.sin(i / 4) * 20 + i * 0.5,
  }));
  const res = analyzePriceSeries(serie);
  assert.ok(res);
  assert.ok(Number.isFinite(res.retPct));
  assert.ok(Number.isFinite(res.maxDd) && res.maxDd <= 0);
  assert.ok(Number.isFinite(res.volAnnualPct) && res.volAnnualPct > 0);
  assert.ok(Number.isFinite(res.sharpe));
  assert.ok(res.rsi14 >= 0 && res.rsi14 <= 100);
  assert.ok(res.support <= res.resistance);
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.equal(res.chartData.length, 40);
  assert.ok(/^\d{2}\/\d{2}$/.test(res.chartData[0].label));
});

test("calcDCABacktest, calcReverseAverageDown, calcCryptoTaxExemption, detectETFOverlap e calcPortfolioAllocationImpact", () => {
  const serie = [
    { date: "2026-01-15", price: 100 },
    { date: "2026-02-15", price: 120 },
    { date: "2026-03-15", price: 150 },
  ];
  const dca = calcDCABacktest(serie, 100);
  assert.equal(dca.months, 3);
  assert.equal(dca.totalInvested, 300);
  assert.ok(dca.currentValue > 300 && dca.profit > 0);

  const rev = calcReverseAverageDown(10, 100, 50, 75);
  assert.equal(rev.impossible, false);
  assert.equal(Math.round(rev.extraEur), 500);

  const tax = calcCryptoTaxExemption([
    { tipo: "compra", data: "2025-01-01" },
    { tipo: "compra", data: "2026-10-01" },
  ], new Date("2026-11-29"));
  assert.equal(tax.exemptLots, 1);
  assert.equal(tax.pendingLots, 1);
  assert.ok(tax.nextExemptDays > 0);

  const overlap = detectETFOverlap("AAPL", [{ ticker: "SXR8.DE", nome: "iShares Core S&P 500" }]);
  assert.ok(overlap && overlap.weightPct > 5);

  const imp = calcPortfolioAllocationImpact("Crypto", 500, [
    { categoria: "Crypto", current: 1000 },
    { categoria: "ETF", current: 1000 },
  ]);
  assert.equal(Math.round(imp.pctBefore), 50);
  assert.equal(Math.round(imp.pctAfter), 60);
});

test("analyzePortfolioHealth e calcTaxOpportunitiesPT calculam HHI, drift, harvesting e janelas fiscais PT", () => {
  const posicoes = [
    {
      ticker: "VUAA.DE", nome: "S&P 500 UCITS", categoria: "ETF",
      current: 6000, invested: 5000, pl: 1000, precoActual: 100,
      transacoes: [{ tipo: "compra", data: "2025-01-10", quantidade: 60, preco: 83.33 }],
    },
    {
      ticker: "BTC-EUR", nome: "Bitcoin", categoria: "Crypto",
      current: 4000, invested: 4500, pl: -500, precoActual: 80000,
      transacoes: [{ tipo: "compra", data: "2026-02-01", quantidade: 0.05, preco: 90000 }],
    },
  ];
  const h = analyzePortfolioHealth(posicoes, { ETF: 80, Crypto: 20 });
  assert.ok(h.score >= 15 && h.score <= 100);
  assert.ok(h.effectivePositions > 1 && h.effectivePositions <= 2);
  assert.equal(h.maxWeightTicker, "VUAA.DE");
  assert.equal(h.maxDriftPct, 20);
  assert.ok(h.actions.length >= 1);

  const tax = calcTaxOpportunitiesPT(posicoes, new Date("2026-12-24T00:00:00Z"), {
    realizedDisposals: [{ classe: "Crypto", anoFiscal: 2026, anexo: "G", deferred: false, isento365d: false, ganho: 1000 }],
    anoFiscal: 2026,
  });
  assert.equal(tax.harvesting.length, 1);
  assert.equal(tax.harvesting[0].ticker, "BTC-EUR");
  assert.equal(tax.harvesting[0].poupancaIrs28, 140);
  assert.ok(tax.upcomingWindows.some(w => w.ticker === "BTC-EUR" && w.diasRestantes <= 60));
});
