import test from "node:test";
import assert from "node:assert/strict";
import { calcNetWorthMonthlyHistory } from "../src/engine/netWorthHistory.js";

test("FM, Carro e Casa que comecam em Abril ficam a 0 em Jan-Mar e batem no saldo atual em Nov", () => {
  const accounts = [
    { id: "a_ordem", name: "Conta à Ordem", type: "checking", balance: 500 },
    { id: "a_sa", name: "Cartão SA", type: "cash", balance: 150 },
    { id: "a_fm", name: "Fundo de Maneio", type: "savings", balance: 1750 },
    { id: "a_car", name: "Poupança Carro", type: "savings", balance: 441 },
    { id: "a_cas", name: "Poupança Casa", type: "savings", balance: 441 },
  ];

  // 7 meses (Abr..Out) de contribuicoes: FM 250/mes = 1750, Carro 63/mes = 441, Casa 63/mes = 441
  const transactions = [
    { date: "2026-01-31", type: "income", amount: 205.1, account_id: "a_ordem" },
    { date: "2026-04-01", type: "income", amount: 3166.9, account_id: "a_ordem" },
  ];
  for (let m = 4; m <= 10; m++) {
    const d = `2026-${String(m).padStart(2, "0")}-28`;
    transactions.push({ date: d, type: "savings", amount: 250, account_id: "a_ordem", to_account_id: "a_fm" });
    transactions.push({ date: d, type: "savings", amount: 63, account_id: "a_ordem", to_account_id: "a_car" });
    transactions.push({ date: d, type: "savings", amount: 63, account_id: "a_ordem", to_account_id: "a_cas" });
  }
  // Transacao futura em Dezembro (2026-12): despesa de 90€ na Conta à Ordem (deve ser revertida antes de Nov!)
  transactions.push({ date: "2026-12-04", type: "expense", amount: 90, account_id: "a_ordem", to_account_id: null });

  const series = calcNetWorthMonthlyHistory({
    year: 2026,
    currentMonth: 11,
    accounts,
    transactions,
  });

  assert.equal(series.length, 11);
  // Jan, Fev, Mar: FM, Carro e Casa têm de ser 0!
  for (const idx of [0, 1, 2]) {
    assert.equal(series[idx].FM, 0, `FM devia ser 0 em ${series[idx].ym}`);
    assert.equal(series[idx].Carro, 0, `Carro devia ser 0 em ${series[idx].ym}`);
    assert.equal(series[idx].Casa, 0, `Casa devia ser 0 em ${series[idx].ym}`);
  }
  // Abril (idx 3): primeira contribuicao
  assert.equal(series[3].FM, 250);
  assert.equal(series[3].Carro, 63);
  assert.equal(series[3].Casa, 63);

  // Novembro (idx 10): saldos finais + Ordem (+ SA) revertendo a despesa futura de 90€ em Dez (500 + 150 + 90 = 740)
  assert.equal(series[10].FM, 1750);
  assert.equal(series[10].Carro, 441);
  assert.equal(series[10].Casa, 441);
  assert.equal(series[10].Ordem, 740);
});

test("Fallback por byYearMonth quando poupancas nao tem to_account_id tambem zera Jan-Mar", () => {
  const byYearMonth = {};
  for (let m = 4; m <= 10; m++) {
    byYearMonth[`2026-${String(m).padStart(2, "0")}`] = { fm: 250, car: 63, cas: 63 };
  }
  const series = calcNetWorthMonthlyHistory({
    year: 2026,
    currentMonth: 11,
    accounts: [{ id: "a_fm", name: "Fundo de Maneio", type: "savings", balance: 1750 }],
    transactions: [],
    byYearMonth,
    accFallback: { fm: 1750, car: 441, cas: 441, liq: 500 },
  });

  assert.equal(series[0].FM, 0);
  assert.equal(series[2].FM, 0);
  assert.equal(series[3].FM, 250);
  assert.equal(series[10].FM, 1750);
});

test("Inv. Tradicional comeca a 0 antes das compras e Crypto antiga conta desde Jan a precos historicos", () => {
  const portfolioPosicoes = [
    {
      ticker: "SXR8.DE",
      categoria: "ETF",
      quantidade: 2,
      precoMedio: 500,
      precoActual: 600,
      transacoes: [
        { tipo: "compra", data: "2026-04-15", quantidade: 1, preco: 480 },
        { tipo: "compra", data: "2026-07-15", quantidade: 1, preco: 520 },
      ],
    },
    {
      ticker: "BTC-EUR",
      categoria: "Crypto",
      quantidade: 0.05,
      precoMedio: 50000,
      precoActual: 80000,
      transacoes: [
        { tipo: "compra", data: "2024-06-01", quantidade: 0.05, preco: 50000 },
      ],
    },
  ];

  const priceHistoryByTicker = {
    "SXR8.DE": [
      { date: "2026-04-30", price: 490 },
      { date: "2026-07-31", price: 550 },
      { date: "2026-10-31", price: 580 },
    ],
    "BTC-EUR": [
      { date: "2026-01-31", price: 60000 },
      { date: "2026-04-30", price: 70000 },
      { date: "2026-10-31", price: 75000 },
    ],
  };

  const series = calcNetWorthMonthlyHistory({
    year: 2026,
    currentMonth: 11,
    portfolioPosicoes,
    priceHistoryByTicker,
  });

  // Janeiro: Tradicional = 0 (ainda nao comprou SXR8), Crypto = 0.05 * 60000 = 3000
  assert.equal(series[0].Tradicional, 0);
  assert.equal(series[0].Crypto, 3000);

  // Abril: 1 unidade de SXR8 * 490 = 490; Crypto = 0.05 * 70000 = 3500
  assert.equal(series[3].Tradicional, 490);
  assert.equal(series[3].Crypto, 3500);

  // Novembro (atual): 2 * 600 = 1200; Crypto = 0.05 * 80000 = 4000
  assert.equal(series[10].Tradicional, 1200);
  assert.equal(series[10].Crypto, 4000);

  // Invariante global: Total === soma exata das 6 series sem NaN nem negativos
  for (const pt of series) {
    assert.equal(pt.Total, pt.Ordem + pt.FM + pt.Carro + pt.Casa + pt.Tradicional + pt.Crypto);
    assert.ok(Number.isFinite(pt.Total) && pt.Total >= 0);
  }
});
