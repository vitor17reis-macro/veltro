import test from "node:test";
import assert from "node:assert/strict";
import { runPlan } from "../src/engine/index.js";

test("Transição salarial Janeiro 2027 aplica sal_novo sem duplicar aumento em Abril 2027 e cresce em Janeiro 2028", () => {
  const plan = runPlan({
    planStartYear: 2026,
    planStartMonth: 4,
    sal: 1250,
    grow: 0.05,
    sal_novo: 1600,
    sal_novo_inicio: "2027-01",
    salGrowthAnchorYm: "", // deve auto-ancorar em 2027-01
    birthYear: 2001,
    horizonAge: 85,
  });

  const getYm = (yr, mo) => plan.monthly.find(r => r.yr === yr && r.mo === mo);
  const dec26 = getYm(2026, 12);
  const jan27 = getYm(2027, 1);
  const apr27 = getYm(2027, 4);
  const jan28 = getYm(2028, 1);

  assert.equal(dec26.base_sal, 1250, "Dez 2026 mantém salário base original");
  assert.equal(jan27.base_sal, 1600, "Jan 2027 ativa sal_novo automaticamente");
  assert.equal(apr27.base_sal, 1600, "Abr 2027 NÃO duplica aumento anual após transição de Jan 2027");
  assert.ok(Math.abs(jan28.base_sal - 1680) < 0.01, `Jan 2028 deve crescer 5% sobre 1600 (=1680), obtido ${jan28.base_sal}`);

  // Verifica também expansão de horizonte de idades (Print 6)
  const lastRow = plan.monthly[plan.monthly.length - 1];
  assert.ok(lastRow.yr >= 2080, `Projeção com horizonAge=85 deve estender-se além de 2080 (obtido ${lastRow.yr})`);
});
