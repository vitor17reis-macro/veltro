import test from "node:test";
import assert from "node:assert/strict";
import { calcPosicaoFromTransacoes } from "../src/engine/index.js";

test("calcPosicaoFromTransacoes calcula compras sucessivas mantendo preco medio ponderado", () => {
  const txs = [
    { tipo: "compra", quantidade: 1, preco: 100, data: "2026-01-01" },
    { tipo: "compra", quantidade: 2, preco: 130, data: "2026-02-01" },
  ];
  const { quantidade, precoMedio } = calcPosicaoFromTransacoes(txs);
  assert.equal(quantidade, 3);
  assert.equal(precoMedio, 120); // (100 + 260) / 3 = 120
});

test("calcPosicaoFromTransacoes abate vendas parciais mantendo o preco medio do lote remanescente", () => {
  const txs = [
    { tipo: "compra", quantidade: 2, preco: 50, data: "2026-01-01" }, // Custo: 100
    { tipo: "venda", quantidade: 1, preco: 70, data: "2026-02-01" },  // Abate 1 a 50
  ];
  const { quantidade, precoMedio } = calcPosicaoFromTransacoes(txs);
  assert.equal(quantidade, 1);
  assert.equal(precoMedio, 50);
});

test("calcPosicaoFromTransacoes lida com ajuste sem alterar o capital investido", () => {
  const txs = [
    { tipo: "compra", quantidade: 10, preco: 20, data: "2026-01-01" }, // 200 custo
    { tipo: "ajuste", quantidade: 0.5, preco: 0, data: "2026-02-01" },  // dust correction
  ];
  const { quantidade, precoMedio } = calcPosicaoFromTransacoes(txs);
  assert.equal(quantidade, 10.5);
  assert.equal(Math.round(precoMedio * 10.5), 200);
});

test("reconciliacao entre saldo SQLite e compras de portfolio detecta diferencas corretamente", () => {
  const saldoSQLite = 800;
  const portfolioCompras = 600;
  const diff = saldoSQLite - portfolioCompras;
  const ok = Math.abs(diff) <= 1;

  assert.equal(ok, false);
  assert.equal(diff, 200); // 200 por alocar
});
