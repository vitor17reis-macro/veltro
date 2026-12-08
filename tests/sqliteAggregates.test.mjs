import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  sqlStr,
  mapCategoryToTrackerBucket,
  mapInvestmentToTrackerBucket,
  computeCashboardAggregates,
} = require("../electron/sqlite.js");

test("computeCashboardAggregates agrega movimentos em byPlanM e byYearMonth", () => {
  const accounts = [
    { id: "acc-1", name: "Conta Ordem" },
    { id: "acc-etf", name: "ETFs" },
  ];
  const categories = [
    { id: "cat-sal", name: "Salário" },
    { id: "cat-hab", name: "Habitação" },
  ];
  const transactions = [
    { id: "t1", date: "2026-04-05", type: "income", amount: 1850, category: "cat-sal", account_id: "acc-1" },
    { id: "t2", date: "2026-04-10", type: "expense", amount: 400, category: "cat-hab", account_id: "acc-1" },
    { id: "t3", date: "2026-04-15", type: "investment", amount: 350, category: "ETF", account_id: "acc-1", to_account_id: "acc-etf" },
  ];

  const { byPlanM, byYearMonth } = computeCashboardAggregates(accounts, categories, transactions);
  assert.equal(byPlanM[1].sal_real, 1850);
  assert.equal(byPlanM[1].d_renda, 400);
  assert.equal(byPlanM[1].sp, 350);
  assert.equal(byPlanM[1].livre, 1100);
  assert.equal(byPlanM[1].txCount, 3);
  assert.equal(byYearMonth["2026-04"].txCount, 3);
});

test("computeCashboardAggregates suporta horizonte dinâmico acima de 417 meses", () => {
  const transactions = [
    // 2065-04 -> (2065 - 2026)*12 + 1 = 469 (> 417)
    { id: "t-future", date: "2065-04-01", type: "income", amount: 2500, category: "Salário", account_id: "acc-1" },
  ];

  const { byPlanM, byYearMonth } = computeCashboardAggregates([], [], transactions);
  assert.equal(byPlanM[469].sal_real, 2500);
  assert.equal(byPlanM[469].txCount, 1);
  assert.equal(byYearMonth["2065-04"].sal_real, 2500);
});

test("sqlStr escapa plicas e trata null/vazio", () => {
  assert.equal(sqlStr(null), "NULL");
  assert.equal(sqlStr("O'Reilly"), "'O''Reilly'");
});

test("mapCategoryToTrackerBucket e mapInvestmentToTrackerBucket mapeiam corretamente", () => {
  assert.equal(mapCategoryToTrackerBucket("Alimentação"), "d_alimentacao");
  assert.equal(mapCategoryToTrackerBucket("Transportes"), "d_transporte");
  assert.equal(mapCategoryToTrackerBucket("Saúde"), "d_saude");
  assert.equal(mapCategoryToTrackerBucket("Lazer"), "d_lazer");
  assert.equal(mapCategoryToTrackerBucket("Outro"), "d_outros");

  assert.equal(mapInvestmentToTrackerBucket("Cripto", "", ""), "crypto");
  assert.equal(mapInvestmentToTrackerBucket("Poupança Carro", "", "Conta Carro"), "car");
  assert.equal(mapInvestmentToTrackerBucket("Casa", "", ""), "cas");
  assert.equal(mapInvestmentToTrackerBucket("Fundo de Emergência", "", ""), "fm");
  assert.equal(mapInvestmentToTrackerBucket("ETF", "", ""), "sp");
});

test("computeCashboardAggregates ignora byPlanM fora de [1, 1200] e calcula livre negativo", () => {
  const transactions = [
    { id: "pre", date: "2026-01-15", type: "expense", amount: 200, category: "Lazer" },
    { id: "over", date: "2150-01-01", type: "income", amount: 100, category: "Salário" },
  ];
  const { byPlanM, byYearMonth } = computeCashboardAggregates([], [], transactions);
  assert.equal(Object.keys(byPlanM).length, 0);
  assert.equal(byYearMonth["2026-01"].livre, -200);
  assert.equal(byYearMonth["2150-01"].sal_real, 100);
});
