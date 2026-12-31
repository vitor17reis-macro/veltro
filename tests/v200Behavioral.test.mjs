import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  parseBrokerStatement,
  dedupeBrokerTransactions,
} from "../src/utils/brokerStatementParser.ts";
import { calcAnexoJResumo } from "../src/engine/marketAnalytics.ts";

describe("Veltro Pro v2.0.0 — Parser Multi-Corretora EU/PT & Anexo J (IRS PT)", () => {
  it("DEGIRO: importa CSV com BOM UTF-8, ponto-e-vírgula, decimais PT e comissões", () => {
    const csv = "\uFEFF" + [
      "Data;Hora;Produto;ISIN;Bolsa;Quantidade;Preço;Moeda;Valor local;Taxa de câmbio;Custos de transação;Total EUR;ID da ordem",
      "15-03-2026;10:15;iShares Core S&P 500 UCITS ETF;IE00B5BMR087;XET;4;512,45;EUR;-2.049,80;;-3,00;-2.052,80;DEG-1001",
      "20-06-2026;14:30;iShares Core S&P 500 UCITS ETF;IE00B5BMR087;XET;-1;540,10;EUR;540,10;;-3,00;537,10;DEG-1002",
    ].join("\n");

    const res = parseBrokerStatement(csv);
    assert.equal(res.broker, "degiro");
    assert.equal(res.transacoes.length, 2);
    assert.equal(res.duplicadasIgnoradas, 0);

    const buy = res.transacoes[0];
    assert.equal(buy.tipo, "compra");
    assert.equal(buy.data, "2026-03-15");
    assert.equal(buy.isin, "IE00B5BMR087");
    assert.equal(buy.paisOrigem, "IE");
    assert.equal(buy.quantidade, 4);
    assert.equal(buy.preco, 512.45);
    assert.equal(buy.comissao, 3);
    assert.equal(buy.custos, 3);
    assert.equal(buy.moeda, "EUR");
    assert.equal(buy.valorBrutoEur, 2049.8);

    const sell = res.transacoes[1];
    assert.equal(sell.tipo, "venda");
    assert.equal(sell.data, "2026-06-20");
    assert.equal(sell.quantidade, 1);
    assert.equal(sell.preco, 540.1);
  });

  it("Trading 212: importa compras, vendas e dividendos com retenção na fonte e conversão EUR", () => {
    const csv = [
      "Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Total (EUR),Withholding tax,Currency (Withholding tax),Currency conversion fee,ID,Notes",
      "Market buy,2026-02-10 15:01:22,US0378331005,AAPL,Apple Inc.,2.5,200.00,USD,1.10,454.55,0,,0.68,T212-1,Compra fracionada",
      "Dividend (Ordinary),2026-05-14 09:00:00,US0378331005,AAPL,Apple Inc.,10,0.25,USD,1.10,1.93,0.375,USD,0,T212-2,Dividendo trimestral",
      "Market sell,2026-08-01 16:40:00,US0378331005,AAPL,Apple Inc.,1.0,220.00,USD,1.10,200.00,0,,0.30,T212-3,Realização parcial",
    ].join("\n");

    const res = parseBrokerStatement(csv);
    assert.equal(res.broker, "trading212");
    assert.equal(res.transacoes.length, 3);

    const buy = res.transacoes[0];
    assert.equal(buy.tipo, "compra");
    assert.equal(buy.ticker, "AAPL");
    assert.equal(buy.paisOrigem, "US");
    assert.equal(buy.quantidade, 2.5);
    assert.equal(buy.preco, 200);
    assert.equal(buy.comissao, 0.68);
    assert.equal(buy.moeda, "USD");

    const div = res.transacoes[1];
    assert.equal(div.tipo, "dividendo");
    assert.equal(div.data, "2026-05-14");
    assert.equal(div.paisOrigem, "US");
    assert.equal(div.retencaoFonte, 0.38);
    assert.equal(div.retencaoFonteEur, 0.34);
    assert.equal(div.valorBrutoEur, 2.27); // 1.93 líquido + 0.34 retido

    const sell = res.transacoes[2];
    assert.equal(sell.tipo, "venda");
    assert.equal(sell.quantidade, 1);
    assert.equal(sell.preco, 220);
  });

  it("Interactive Brokers: normaliza GBX (pence ÷ 100 -> GBP), agrega withholding tax e deduplica idempotentemente", () => {
    const csv = [
      "Statement,Header,Field Name,Field Value",
      "Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,Comm/Fee",
      "Trades,Data,Order,Stocks,GBX,VWRL,\"2026-04-05, 11:20:00\",10,10450,-1.50",
      "Dividends,Header,Currency,Date,Description,Amount",
      "Dividends,Data,USD,2026-07-15,MSFT(US5949181045) Cash Dividend USD 0.75 per Share,30.00",
      "Withholding Tax,Header,Currency,Date,Description,Amount",
      "Withholding Tax,Data,USD,2026-07-15,MSFT(US5949181045) Cash Dividend - US Tax,-4.50",
    ].join("\n");

    const first = parseBrokerStatement(csv, { fxRatesToEur: { USD: 0.90, GBP: 1.18 } });
    assert.equal(first.broker, "ibkr");
    assert.equal(first.transacoes.length, 2);

    const gbxTrade = first.transacoes.find((t) => t.ticker === "VWRL");
    assert.ok(gbxTrade);
    assert.equal(gbxTrade.tipo, "compra");
    assert.equal(gbxTrade.moedaOriginal, "GBX");
    assert.equal(gbxTrade.moeda, "GBP");
    assert.equal(gbxTrade.preco, 104.5); // 10450 GBX ÷ 100 = 104.50 GBP
    assert.equal(gbxTrade.comissao, 1.5);

    const msftDiv = first.transacoes.find((t) => t.ticker === "MSFT");
    assert.ok(msftDiv);
    assert.equal(msftDiv.tipo, "dividendo");
    assert.equal(msftDiv.isin, "US5949181045");
    assert.equal(msftDiv.paisOrigem, "US");
    assert.equal(msftDiv.valorBrutoEur, 27); // 30.00 * 0.90
    assert.equal(msftDiv.retencaoFonteEur, 4.05); // 4.50 * 0.90

    // Re-importação idempotente: todas as linhas já existentes são ignoradas
    const second = parseBrokerStatement(csv, {
      fxRatesToEur: { USD: 0.90, GBP: 1.18 },
      existingTransactions: first.transacoes,
    });
    assert.equal(second.transacoes.length, 0);
    assert.equal(second.duplicadasIgnoradas, 2);

    // Dedupe direto com 1 repetida e 1 nova
    const extra = { ...msftDiv, id: "new_1", data: "2026-10-15", dedupeKey: "ibkr|2026-10-15|dividendo|US5949181045|0.000000|30.00" };
    const dedup = dedupeBrokerTransactions([msftDiv, extra], first.transacoes);
    assert.equal(dedup.unique.length, 1);
    assert.equal(dedup.duplicadasIgnoradas, 1);
  });

  it("calcAnexoJResumo: agrupa dividendos estrangeiros ao cêntimo por país e ticker (Quadro 8 IRS PT) e exclui PT/outros anos", () => {
    const transacoes = [
      { tipo: "dividendo", data: "2026-03-10", ticker: "AAPL", isin: "US0378331005", valorBrutoEur: 12.34, retencaoFonteEur: 1.85 },
      { tipo: "dividendo", data: "2026-06-10", ticker: "AAPL", isin: "US0378331005", valorBrutoEur: 12.66, retencaoFonteEur: 1.90 },
      { tipo: "dividendo", data: "2026-09-15", ticker: "MSFT", isin: "US5949181045", valorBrutoEur: 25.00, retencaoFonteEur: 3.75 },
      { tipo: "dividendo", data: "2026-04-20", ticker: "VWCE", isin: "IE00BK5BQT80", valorBrutoEur: 40.00, retencaoFonteEur: 0.00 },
      // Doméstico PT -> deve ser excluído do Anexo J
      { tipo: "dividendo", data: "2026-05-05", ticker: "EDP", isin: "PTEDP0AM0009", valorBrutoEur: 50.00, retencaoFonteEur: 14.00 },
      // Ano diferente -> deve ser ignorado
      { tipo: "dividendo", data: "2025-12-20", ticker: "AAPL", isin: "US0378331005", valorBrutoEur: 100.00, retencaoFonteEur: 15.00 },
      // Compra -> deve ser ignorada
      { tipo: "compra", data: "2026-01-10", ticker: "AAPL", isin: "US0378331005", valorBrutoEur: 500.00, retencaoFonteEur: 0 },
    ];

    const resumo = calcAnexoJResumo(transacoes, 2026);
    assert.equal(resumo.ano, 2026);
    assert.equal(resumo.codigoRendimentoAT, "E11");
    assert.equal(resumo.excluidosDomesticosPT, 1);
    assert.equal(resumo.totalPagamentos, 4);
    assert.equal(resumo.totalBrutoEur, 90.0);
    assert.equal(resumo.totalRetidoEur, 7.5);
    assert.equal(resumo.totalLiquidoEur, 82.5);
    assert.equal(resumo.taxaRetencaoMediaPct, 8.33); // 7.50 / 90.00 = 8.3333% -> 8.33%

    assert.equal(resumo.porPais.length, 2);
    const us = resumo.porPais.find((p) => p.paisCodigo === "US");
    const ie = resumo.porPais.find((p) => p.paisCodigo === "IE");
    assert.ok(us && ie);
    assert.equal(us.codigoPaisAT, "840");
    assert.equal(us.rendimentoBrutoEur, 50.0);
    assert.equal(us.impostoRetidoEur, 7.5);
    assert.equal(us.rendimentoLiquidoEur, 42.5);
    assert.equal(us.taxaRetencaoEfetivaPct, 15.0);
    assert.equal(us.tickers.length, 2);

    const aapl = us.tickers.find((t) => t.ticker === "AAPL");
    assert.ok(aapl);
    assert.equal(aapl.numPagamentos, 2);
    assert.equal(aapl.rendimentoBrutoEur, 25.0);
    assert.equal(aapl.impostoRetidoEur, 3.75);

    assert.equal(ie.codigoPaisAT, "372");
    assert.equal(ie.rendimentoBrutoEur, 40.0);
    assert.equal(ie.impostoRetidoEur, 0);
    assert.equal(ie.taxaRetencaoEfetivaPct, 0);
  });
});
