import test from 'node:test';
import assert from 'node:assert/strict';
import { runPlan, runPlanWithRegimes } from '../src/engine/index.js';

const baseCfg = {
  sal: 2000,
  grow: 0.02,
  desp: 1000,
  sp_pct: 0.5,
  sp_ret: 0.07,
  crypto_m: 0,
  fm_t: 6000,
  fm_26: 100,
  fm_f1: 100,
  fm_f2: 100,
  fm_sub: 0,
  car_t: 5000,
  ca_f3: 100,
  casa_v: 100000,
  cs_f3: 100,
  cs_f4: 100,
  fire_desp: 1000,
  fire_desp2: 1000,
  planStartYear: 2026,
  planStartMonth: 4,
  birthYear: 1995,
};

test('salGrowthAnchorYm="2027-01" salta Abril 2027 e aplica +2% em Janeiro 2028', () => {
  const { monthly } = runPlan({ ...baseCfg, salGrowthAnchorYm: '2027-01' });
  const apr27 = monthly.find((m) => m.yr === 2027 && m.mo === 4);
  const nov27 = monthly.find((m) => m.yr === 2027 && m.mo === 11);
  const jan28 = monthly.find((m) => m.yr === 2028 && m.mo === 1);

  assert.equal(apr27.sal, 2000);
  assert.equal(nov27.sal, 2000);
  assert.equal(Math.round(jan28.sal * 100) / 100, 2040);
});

test('salGrowthAnchorYm="2028-01" salta Janeiro 2028 e aplica +2% em Janeiro 2029', () => {
  const { monthly } = runPlan({ ...baseCfg, salGrowthAnchorYm: '2028-01' });
  const jan28 = monthly.find((m) => m.yr === 2028 && m.mo === 1);
  const jan29 = monthly.find((m) => m.yr === 2029 && m.mo === 1);

  assert.equal(jan28.sal, 2000);
  assert.equal(Math.round(jan29.sal * 100) / 100, 2040);
});

test('runPlanWithRegimes aplica sal_novo em sal_novo_inicio e usa sub_val nos subsídios', () => {
  const { monthly } = runPlanWithRegimes([
    { ...baseCfg, fromMonth: 1, sal: 1250, sal_novo: 1425, sal_novo_inicio: '2027-01', sub_val: 960 },
    { ...baseCfg, fromMonth: 2, sal: 1250, sal_novo: 1425, sal_novo_inicio: '2027-01', sub_val: 960 },
  ]);
  const dec26 = monthly.find((m) => m.yr === 2026 && m.mo === 12);
  const jan27 = monthly.find((m) => m.yr === 2027 && m.mo === 1);
  const jul27 = monthly.find((m) => m.yr === 2027 && m.mo === 7);

  assert.equal(dec26.sal, 1250);
  assert.equal(jan27.sal, 1425);
  assert.equal(jul27.sal, 1425 + 960);
});
