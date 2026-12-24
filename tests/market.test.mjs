import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const market = require("../electron/market.js");

test("getKnownGeckoId mapeia BLOCK-EUR e BLOCK-USD corretamente", () => {
  assert.equal(market.getKnownGeckoId("BLOCK-EUR"), "blockasset");
  assert.equal(market.getKnownGeckoId("BLOCK-USD"), "blockasset");
  assert.equal(market.getKnownGeckoId("BTC-EUR"), "bitcoin");
});

test("fetchCoinGeckoBatchPrices lida com erro HTTP 500 e timeout sem lançar exceção", async () => {
  const origFetch = global.fetch;
  try {
    global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    const resErr = await market.fetchCoinGeckoBatchPrices(["BLOCK-EUR", "BLOCK-USD"]);
    assert.deepEqual(resErr, {});

    global.fetch = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };
    const resTimeout = await market.fetchCoinGeckoBatchPrices(["BLOCK-EUR"]);
    assert.deepEqual(resTimeout, {});
  } finally {
    global.fetch = origFetch;
  }
});

test("getEurUsdRate nunca congela eurUsdInFlight após erro/timeout e recupera na chamada seguinte", async () => {
  const origFetch = global.fetch;
  try {
    // 1. Falha em todas as fontes (simula timeout / 503)
    global.fetch = async () => {
      throw new Error("network timeout");
    };
    const fallbackRate = await market.getEurUsdRate();
    assert.ok(Number.isFinite(fallbackRate) && fallbackRate > 0.5 && fallbackRate < 2);

    // 2. Chamada seguinte bem-sucedida deve recuperar sem ficar presa em Promise rejeitada
    let calls = 0;
    global.fetch = async (url) => {
      calls++;
      if (String(url).includes("binance.com/api/v3/ticker/price")) {
        return { ok: true, json: async () => ({ price: "1.115" }) };
      }
      return { ok: false, status: 500, json: async () => ({}) };
    };
    const [r1, r2] = await Promise.all([market.getEurUsdRate(), market.getEurUsdRate()]);
    assert.equal(r1, 1.115);
    assert.equal(r2, 1.115);
    assert.equal(calls, 1, "Chamadas concorrentes devem partilhar eurUsdInFlight");
  } finally {
    global.fetch = origFetch;
  }
});

test("fetchBinanceHistory devolve pontos válidos e devolve [] em erro HTTP", async () => {
  const origFetch = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      json: async () => [
        [1735689600000, "90000", "92000", "89000", "91500.50"],
        [1735776000000, "91500", "93000", "91000", "92500.25"],
      ],
    });
    const okPts = await market.fetchBinanceHistory("BTC-EUR", "1d", 2);
    assert.equal(okPts.length, 2);
    assert.equal(okPts[0].close, 91500.5);

    global.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
    const errPts = await market.fetchBinanceHistory("BTC-EUR", "1d", 2);
    assert.deepEqual(errPts, []);
  } finally {
    global.fetch = origFetch;
  }
});

test("fetchStooqQuote extrai preço de CSV e devolve null em falha", async () => {
  const origFetch = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      text: async () => "Symbol,Date,Time,Open,High,Low,Close,Volume\nVWCE.DE,2026-12-23,17:30:00,130.00,131.50,129.80,131.20,100000\n",
    });
    const q = await market.fetchStooqQuote("VWCE.DE");
    assert.equal(q.price, 131.2);
    assert.equal(q.source, "stooq");

    global.fetch = async () => { throw new Error("timeout"); };
    const qErr = await market.fetchStooqQuote("VWCE.DE");
    assert.equal(qErr, null);
  } finally {
    global.fetch = origFetch;
  }
});
