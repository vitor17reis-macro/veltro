import test from "node:test";
import assert from "node:assert/strict";
import { calcMaisValiasRealizadas } from "../src/engine/index.js";

test("calcMaisValiasRealizadas apura ganho por custo medio ponderado apenas no ano pedido", () => {
  const posicoes = [{
    nome: "Teste", ticker: "TST",
    transacoes: [
      { tipo: "compra", quantidade: 1, preco: 100, data: "2025-01-10" },
      { tipo: "compra", quantidade: 1, preco: 200, data: "2025-06-10" }, // custo medio 150
      { tipo: "venda", quantidade: 1, preco: 180, data: "2025-12-01" },  // +30 em 2025
      { tipo: "venda", quantidade: 1, preco: 120, data: "2026-03-01" },  // -30 em 2026
    ],
  }];
  const r2025 = calcMaisValiasRealizadas(posicoes, 2025);
  assert.equal(r2025.length, 1);
  assert.equal(r2025[0].custoMedio, 150);
  assert.equal(r2025[0].ganho, 30);

  const r2026 = calcMaisValiasRealizadas(posicoes, 2026);
  assert.equal(r2026.length, 1);
  assert.equal(r2026[0].ganho, -30);
});

test("calcMaisValiasRealizadas devolve lista vazia sem vendas", () => {
  const posicoes = [{ nome: "X", ticker: "X", transacoes: [{ tipo: "compra", quantidade: 2, preco: 10, data: "2026-01-01" }] }];
  assert.deepEqual(calcMaisValiasRealizadas(posicoes, 2026), []);
});
