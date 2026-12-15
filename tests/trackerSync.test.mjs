import test from 'node:test';
import assert from 'node:assert/strict';
import { planMonthToYearMonth, hasBucketData, resolveTrackerBucket } from '../src/utils/trackerSync.js';

test('planMonthToYearMonth converte corretamente com início padrão (2026-04) e personalizado', () => {
  assert.equal(planMonthToYearMonth(1, 2026, 4), '2026-04');
  assert.equal(planMonthToYearMonth(10, 2026, 4), '2027-01');
  assert.equal(planMonthToYearMonth(1, 2026, 1), '2026-01');
  assert.equal(planMonthToYearMonth(13, 2026, 1), '2027-01');
});

test('hasBucketData deteta txCount > 0 ou valores monetários sem txCount', () => {
  assert.equal(hasBucketData(null), false);
  assert.equal(hasBucketData({ txCount: 0, sal_real: 0 }), false);
  assert.equal(hasBucketData({ txCount: 2, sal_real: 0 }), true);
  assert.equal(hasBucketData({ sal_real: 1500 }), true);
});

test('resolveTrackerBucket usa byYearMonth exato para planStartYear/planStartMonth e não cai para outro mês', () => {
  const res = {
    byPlanM: {
      1: { txCount: 0, sal_real: 0 },
    },
    byYearMonth: {
      '2026-01': { txCount: 3, sal_real: 2000 },
      '2026-05': { txCount: 1, sal_real: 1800 },
    },
  };

  // Plano começa em 2026-01: mês 1 deve resolver 2026-01 mesmo com byPlanM[1].txCount === 0
  const m1 = resolveTrackerBucket(res, 1, 2026, 1);
  assert.equal(m1?.originLabel, '2026-01');
  assert.equal(m1?.bucket.sal_real, 2000);

  // Mês 2 (2026-02) não tem movimentos: deve devolver null (nunca 2026-05)
  const m2 = resolveTrackerBucket(res, 2, 2026, 1);
  assert.equal(m2, null);
});
