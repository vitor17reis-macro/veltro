import test from "node:test";
import assert from "node:assert/strict";
import {
  idadeNoMes,
  runPlan,
  calcScore,
  calcFIREMetrics,
  calcMaxDrawdown,
} from "../src/engine/index.js";

const BASE_CFG = {
  sal: 1500,
  grow: 0.02,
  desp: 600,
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

test("idadeNoMes calcula idade corretamente com default e parametros custom", () => {
  assert.equal(idadeNoMes(1), 30);  // Abr 2026 (default birthYear 1995)
  assert.equal(idadeNoMes(5), 31);  // Ago 2026
  assert.equal(idadeNoMes(1, 1995, 1), 31); // Jan 1995 -> 31 em Abr 2026
});

test("runPlan gera 417 meses, calcula FIRE numbers e aplica realOverrides", () => {
  const plan = runPlan(BASE_CFG);
  assert.equal(plan.monthly.length, 417);
  assert.equal(plan.fire_n1, 1200 * 12 * 25);
  assert.equal(plan.fire_n2, 800 * 12 * 25);
  assert.ok(plan.final.rich > 0);

  const planOverride = runPlan(BASE_CFG, { 1: { sp: 50000 } });
  assert.equal(planOverride.monthly[0].sp, 50000);
});

test("calcScore e calcFIREMetrics retornam metricas validas sem NaN", () => {
  const plan = runPlan(BASE_CFG);
  const accumRealData = {
    1: { fm: 1000, sp: 500, car: 200, cas: 100, livre: 300, desp: 600, sal: 1500 },
    2: { fm: 1500, sp: 1000, car: 400, cas: 200, livre: 350, desp: 600, sal: 1500 },
  };
  const score = calcScore(accumRealData, plan, BASE_CFG.sal, BASE_CFG.desp);
  assert.ok(score.score >= 0 && score.score <= 100);

  const fire = calcFIREMetrics(accumRealData, plan, BASE_CFG.sal, BASE_CFG.desp);
  assert.ok(fire !== null);
  assert.ok(Number.isFinite(fire.fireProgress));
});

test("calcMaxDrawdown calcula queda maxima corretamente", () => {
  const hist = [
    { data: "2026-01-01", valor: 10000 },
    { data: "2026-02-01", valor: 12000 },
    { data: "2026-03-01", valor: 9000 },
    { data: "2026-04-01", valor: 11000 },
  ];
  const dd = calcMaxDrawdown(hist);
  assert.ok(dd !== null);
  assert.ok(Math.abs(Math.abs(dd.maxDD) - 25) < 1e-2);
});
