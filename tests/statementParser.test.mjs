import test from "node:test";
import assert from "node:assert/strict";
import {
  parsePtAmount,
  normalizeDateISO,
  parseCsvStatement,
  parseOfxStatement,
  dedupeTransactions,
} from "../src/utils/statementParser.ts";

test("parsePtAmount suporta formatos PT, negativos, parênteses e moeda", () => {
  assert.equal(parsePtAmount("1.234,56 €"), 1234.56);
  assert.equal(parsePtAmount("-45,90"), -45.9);
  assert.equal(parsePtAmount("(120,50)"), -120.5);
  assert.equal(parsePtAmount("+2 500,00"), 2500);
  assert.equal(parsePtAmount("384.59"), 384.59);
});

test("normalizeDateISO converte datas PT, ISO e OFX", () => {
  assert.equal(normalizeDateISO("24/12/2026"), "2026-12-24");
  assert.equal(normalizeDateISO("2026-11-05"), "2026-11-05");
  assert.equal(normalizeDateISO("20261224120000"), "2026-12-24");
  assert.equal(normalizeDateISO("invalido"), null);
});

test("parseCsvStatement lê CSV bancário PT com ponto-e-vírgula, negativos e BOM", () => {
  const csv = [
    "\uFEFFData;Descrição;Valor",
    '02/12/2026;"Pingo Doce; Supermercado";-45,90',
    "05/12/2026;Salário Mensal;1.450,00",
    "10/12/2026;Ginásio;-35,00",
  ].join("\n");

  const txs = parseCsvStatement(csv);
  assert.equal(txs.length, 3);
  assert.deepEqual(txs[0], {
    date: "2026-12-02",
    description: "Pingo Doce; Supermercado",
    amount: -45.9,
    type: "despesa",
    source: "csv",
  });
  assert.equal(txs[1].amount, 1450);
  assert.equal(txs[1].type, "receita");
  assert.equal(txs[2].amount, -35);
});

test("parseCsvStatement lê colunas separadas de Débito e Crédito", () => {
  const csv = [
    "Data,Descrição,Débito,Crédito",
    "2026-11-15,EDP Comercial,62.40,",
    "2026-11-25,Reembolso,,18.50",
  ].join("\n");
  const txs = parseCsvStatement(csv);
  assert.equal(txs.length, 2);
  assert.equal(txs[0].amount, -62.4);
  assert.equal(txs[1].amount, 18.5);
});

test("parseOfxStatement extrai blocos STMTTRN com FITID e valores negativos", () => {
  const ofx = `
    <OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
      <STMTTRN>
        <TRNTYPE>DEBIT
        <DTPOSTED>20261215000000
        <TRNAMT>-89.95
        <FITID>TX-001
        <NAME>CONTINENTE
        <MEMO>COMPRAS
      </STMTTRN>
      <STMTTRN>
        <TRNTYPE>CREDIT
        <DTPOSTED>20261220
        <TRNAMT>1500.00
        <FITID>TX-002
        <NAME>VENCIMENTO
      </STMTTRN>
    </BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>
  `;
  const txs = parseOfxStatement(ofx);
  assert.equal(txs.length, 2);
  assert.equal(txs[0].date, "2026-12-15");
  assert.equal(txs[0].amount, -89.95);
  assert.equal(txs[0].fitid, "TX-001");
  assert.equal(txs[1].type, "receita");
});

test("dedupeTransactions deteta duplicados por FITID e por chave composta data+valor+descrição", () => {
  const existing = [
    { date: "2026-12-02", description: "Pingo Doce", amount: -45.9 },
    { date: "2026-12-15", description: "Continente", amount: -89.95, fitid: "TX-001" },
  ];
  const incoming = [
    { date: "2026-12-02", description: "  pingo   doce ", amount: -45.9 },
    { date: "2026-12-15", description: "CONTINENTE — COMPRAS", amount: -89.95, fitid: "TX-001" },
    { date: "2026-12-18", description: "Farmácia", amount: -14.2 },
    { date: "2026-12-18", description: "Farmácia", amount: -14.2 },
  ];
  // Compras legítimas idênticas no mesmo dia dentro do mesmo CSV (2x Farmácia) NÃO são auto-deduplicadas
  const { unique, duplicates } = dedupeTransactions(incoming, existing);
  assert.equal(unique.length, 2);
  assert.equal(unique[0].description, "Farmácia");
  assert.equal(unique[1].description, "Farmácia");
  assert.equal(duplicates.length, 2);
});
