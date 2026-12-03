import test from "node:test";
import assert from "node:assert/strict";
import {
  runPlan,
  calcVaR,
  calcMonteCarloFIRE,
  calcImpactoFiscal,
  calcEfficientFrontier,
  calcSequenceRisk,
} from "../src/engine/index.js";

const BASE_CFG = {
  sal: 1600,
  grow: 0.02,
  desp: 650,
  sp_pct: 0.15,
  sp_ret: 0.08,
  crypto_m: 100,
  fm_t: 15000,
  fm_26: 0.2,
  fm_f1: 0.4,
  fm_f2: 0.2,
  fm_sub: 0.8,
  car_t: 10000,
  ca_f3: 0.15,
  casa_v: 300000,
  cs_f3: 0.2,
  cs_f4: 0.35,
  fire_desp: 1200,
  fire_desp2: 800,
};

test("calcVaR calcula Value at Risk historico sem NaN", () => {
  const hist = [
    { data: "2026-01-01", valor: 10000 },
    { data: "2026-01-02", valor: 10200 },
    { data: "2026-01-03", valor: 9800 },
    { data: "2026-01-04", valor: 10100 },
    { data: "2026-01-05", valor: 9700 },
    { data: "2026-01-06", valor: 10300 },
    { data: "2026-01-07", valor: 10050 },
  ];
  const varRes = calcVaR(hist, 10050);
  assert.ok(varRes !== null);
  assert.ok(Number.isFinite(varRes.var30dPct));
  assert.ok(Number.isFinite(varRes.var30dEur));
});

test("calcMonteCarloFIRE retorna probabilidade e percentis validos", () => {
  const plan = runPlan(BASE_CFG);
  const accumRealData = {
    1: { fm: 2000, sp: 5000, car: 500, cas: 500 },
    2: { fm: 2500, sp: 5500, car: 700, cas: 700 },
  };
  const mc = calcMonteCarloFIRE(plan, BASE_CFG, accumRealData, [1, 2], { nSims: 200, seed: 42 });
  assert.ok(mc !== null);
  assert.ok(mc.probFinal >= 0 && mc.probFinal <= 1);
  assert.ok(Number.isFinite(mc.patrimonioFinal.p50));
});

test("calcImpactoFiscal calcula imposto estimado sobre mais-valias", () => {
  const posicoes = [
    { ticker: "VWCE.DE", categoria: "ETF", quantidade: 100, precoMedio: 100, precoActual: 120, dataCompra: "2024-01-10" },
    { ticker: "BTC-EUR", categoria: "Cripto", quantidade: 0.5, precoMedio: 40000, precoActual: 60000, dataCompra: "2024-01-10" },
  ];
  const fisc = calcImpactoFiscal(posicoes, 2026);
  assert.ok(fisc !== null);
  assert.ok(Number.isFinite(fisc.totalImposto));
});

test("calcEfficientFrontier e calcSequenceRisk retornam estruturas validas", () => {
  const posicoes = [
    { ticker: "VWCE.DE", categoria: "ETF", quantidade: 50, precoMedio: 100, precoActual: 115 },
    { ticker: "AGGH.DE", categoria: "Obrigações", quantidade: 100, precoMedio: 5, precoActual: 5.2 },
  ];
  const hist = [
    { data: "2026-01-01", valor: 6000 },
    { data: "2026-02-01", valor: 6200 },
    { data: "2026-03-01", valor: 6100 },
  ];
  const ef = calcEfficientFrontier(posicoes, hist, 0.08);
  assert.ok(ef !== null);

  const seq = calcSequenceRisk(BASE_CFG);
  assert.ok(seq !== null);
  assert.ok(Number.isFinite(seq.earlyShockImpact));
  assert.ok(Number.isFinite(seq.lateShockImpact));
});
