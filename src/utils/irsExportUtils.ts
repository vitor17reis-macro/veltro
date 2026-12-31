import type { BrokerNormalizedTransaction } from "./brokerStatementParser";

export interface AnexoJCountryRowLike {
  paisCodigo: string;
  paisNome: string;
  codigoPaisAT: string;
  codigoRendimentoAT: string;
  numPagamentos: number;
  rendimentoBrutoEur: number;
  impostoRetidoEur: number;
  rendimentoLiquidoEur: number;
  taxaRetencaoEfetivaPct: number;
}

export interface AnexoJTickerRowLike {
  ticker: string;
  paisCodigo: string;
  codigoPaisAT: string;
  numPagamentos: number;
  rendimentoBrutoEur: number;
  impostoRetidoEur: number;
  rendimentoLiquidoEur: number;
}

export interface AnexoJResumoLike {
  ano?: number;
  anoFiscal?: number;
  codigoRendimentoAT: string;
  totalBrutoEur: number;
  totalRetidoEur: number;
  totalLiquidoEur: number;
  taxaRetencaoMediaPct: number;
  totalPagamentos: number;
  porPais: ReadonlyArray<AnexoJCountryRowLike>;
  porTicker?: ReadonlyArray<AnexoJTickerRowLike>;
  porAtivo?: ReadonlyArray<AnexoJTickerRowLike>;
}

export interface RealizedDisposalLike {
  anexo?: string;
  ticker?: string;
  nome?: string;
  dataCompra?: string;
  dataVenda?: string;
  diasDetencao?: number;
  quantidade?: number;
  custoAquisicao?: number;
  valorRealizacao?: number;
  comissoes?: number;
  ganho?: number;
  impostoEstimado?: number;
  regimeLabel?: string;
}

export interface PortfolioTxRecord {
  id?: string;
  dedupeKey?: string;
  corretora?: string;
  tipo: string;
  data: string;
  ticker?: string;
  isin?: string;
  nome?: string;
  quantidade?: number;
  preco?: number;
  custos?: number;
  comissao?: number;
  moeda?: string;
  valorBruto?: number;
  valorBrutoEur?: number;
  retencaoFonte?: number;
  retencaoFonteEur?: number;
  paisOrigem?: string;
  nota?: string;
  notas?: string;
}

export interface PortfolioPosRecord {
  id?: string;
  ticker: string;
  isin?: string;
  nome: string;
  categoria: string;
  quantidade: number;
  precoMedio: number;
  precoActual?: number;
  transacoes?: PortfolioTxRecord[];
  [key: string]: unknown;
}

export interface BrokerMergeResult {
  nextPositions: PortfolioPosRecord[];
  addedCount: number;
  skippedDuplicates: number;
  newPositionsCount: number;
}

function fmtPtNum(value: number | undefined, decimals = 2): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return (0).toFixed(decimals).replace(".", ",");
  return n.toFixed(decimals).replace(".", ",");
}

function escCsv(value: string | number | undefined | null): string {
  if (typeof value === "number") return String(value);
  let s = String(value ?? "");
  if (s.length > 0 && /^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+([.,]\d+)?$/.test(s.trim())) {
    s = `'${s}`;
  }
  if (s.includes(";") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Gera CSV pronto para declaração IRS PT — Anexo J (Quadro 8 · Código E11).
 * Formato: UTF-8 com BOM, separador `;`, decimais `,`.
 */
export function buildAnexoJCsv(resumo: AnexoJResumoLike): string {
  const ano = resumo.ano ?? resumo.anoFiscal ?? new Date().getFullYear();
  const porAtivo = resumo.porTicker || resumo.porAtivo || [];
  const header = [
    "Secção",
    "Ano Fiscal",
    "Código AT País",
    "País (ISO)",
    "País",
    "Código Rendimento",
    "Ativo",
    "Pagamentos",
    "Rendimento Bruto (EUR)",
    "Imposto Retido (EUR)",
    "Rendimento Líquido (EUR)",
    "Taxa Retenção Efetiva (%)",
  ].join(";");

  const lines: string[] = [header];

  for (const p of resumo.porPais || []) {
    lines.push(
      [
        "POR_PAIS",
        ano,
        escCsv(p.codigoPaisAT),
        escCsv(p.paisCodigo),
        escCsv(p.paisNome),
        escCsv(p.codigoRendimentoAT || resumo.codigoRendimentoAT),
        "",
        p.numPagamentos,
        fmtPtNum(p.rendimentoBrutoEur, 2),
        fmtPtNum(p.impostoRetidoEur, 2),
        fmtPtNum(p.rendimentoLiquidoEur, 2),
        fmtPtNum(p.taxaRetencaoEfetivaPct, 2),
      ].join(";")
    );
  }

  for (const a of porAtivo) {
    const taxa = a.rendimentoBrutoEur > 0 ? (a.impostoRetidoEur / a.rendimentoBrutoEur) * 100 : 0;
    lines.push(
      [
        "POR_ATIVO",
        ano,
        escCsv(a.codigoPaisAT),
        escCsv(a.paisCodigo),
        "",
        escCsv(resumo.codigoRendimentoAT),
        escCsv(a.ticker),
        a.numPagamentos,
        fmtPtNum(a.rendimentoBrutoEur, 2),
        fmtPtNum(a.impostoRetidoEur, 2),
        fmtPtNum(a.rendimentoLiquidoEur, 2),
        fmtPtNum(taxa, 2),
      ].join(";")
    );
  }

  lines.push(
    [
      "TOTAL",
      ano,
      "",
      "",
      "Total Estrangeiro",
      escCsv(resumo.codigoRendimentoAT),
      "",
      resumo.totalPagamentos,
      fmtPtNum(resumo.totalBrutoEur, 2),
      fmtPtNum(resumo.totalRetidoEur, 2),
      fmtPtNum(resumo.totalLiquidoEur, 2),
      fmtPtNum(resumo.taxaRetencaoMediaPct, 2),
    ].join(";")
  );

  return `\uFEFF${lines.join("\r\n")}`;
}

/**
 * Gera CSV pronto para declaração IRS PT — Mais-Valias (Anexo G / G1).
 */
export function buildMaisValiasCsv(
  disposals: ReadonlyArray<RealizedDisposalLike>,
  anoFiscal: number
): string {
  const header = [
    "Ano Fiscal",
    "Anexo",
    "Ticker",
    "Ativo",
    "Data Aquisição",
    "Data Realização",
    "Dias Detenção",
    "Quantidade",
    "Valor Realização (EUR)",
    "Custo Aquisição (EUR)",
    "Despesas/Comissões (EUR)",
    "Saldo (EUR)",
    "IRS Estimado (EUR)",
    "Regime PT",
  ].join(";");

  const lines: string[] = [header];
  for (const d of disposals || []) {
    lines.push(
      [
        anoFiscal,
        escCsv(d.anexo || "G"),
        escCsv(d.ticker || ""),
        escCsv(d.nome || ""),
        escCsv(d.dataCompra || ""),
        escCsv(d.dataVenda || ""),
        d.diasDetencao ?? 0,
        fmtPtNum(d.quantidade, 6),
        fmtPtNum(d.valorRealizacao, 2),
        fmtPtNum(d.custoAquisicao, 2),
        fmtPtNum(d.comissoes, 2),
        fmtPtNum(d.ganho, 2),
        fmtPtNum(d.impostoEstimado, 2),
        escCsv(d.regimeLabel || ""),
      ].join(";")
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

function txCompositeKey(tx: {
  dedupeKey?: string;
  ticker?: string;
  isin?: string;
  data?: string;
  tipo?: string;
  quantidade?: number;
  preco?: number;
  valorBrutoEur?: number;
}): string {
  if (tx.dedupeKey) return tx.dedupeKey;
  const sym = String(tx.ticker || tx.isin || "").trim().toUpperCase();
  const dt = String(tx.data || "").slice(0, 10);
  const tp = String(tx.tipo || "").toLowerCase();
  const qty = Math.round((Number(tx.quantidade) || 0) * 1e6);
  const val = Math.round((Number(tx.valorBrutoEur ?? tx.preco) || 0) * 100);
  return `${sym}|${dt}|${tp}|${qty}|${val}`;
}

function inferPositionCategory(tx: BrokerNormalizedTransaction): string {
  const isin = (tx.isin || "").toUpperCase();
  const nome = (tx.nome || "").toUpperCase();
  if (isin.startsWith("IE") || isin.startsWith("LU") || nome.includes("ETF") || nome.includes("UCITS")) {
    return "ETF";
  }
  return "Ações";
}

function recomputePositionTotals(pos: PortfolioPosRecord): PortfolioPosRecord {
  const txs = [...(pos.transacoes || [])].sort((a, b) => String(a.data || "").localeCompare(String(b.data || "")));
  let qty = 0;
  let cost = 0;
  for (const t of txs) {
    const tipo = String(t.tipo || "").toLowerCase();
    const q = Math.abs(Number(t.quantidade) || 0);
    const p = Number(t.preco) || 0;
    const c = Number(t.custos ?? t.comissao) || 0;
    if (tipo === "compra" || tipo === "buy") {
      qty += q;
      cost += q * p + c;
    } else if (tipo === "venda" || tipo === "sell") {
      if (qty > 0 && q > 0) {
        const avg = cost / qty;
        const sold = Math.min(qty, q);
        qty = Math.max(0, qty - sold);
        cost = Math.max(0, cost - sold * avg);
      }
    } else if (tipo === "ajuste") {
      const signedQ = Number(t.quantidade) || 0;
      qty = Math.max(0, qty + signedQ);
      if (qty === 0) cost = 0;
    }
  }
  const precoMedio = qty > 0 ? Math.round((cost / qty) * 1e4) / 1e4 : pos.precoMedio || 0;
  return {
    ...pos,
    quantidade: Math.round(qty * 1e6) / 1e6,
    precoMedio,
    transacoes: txs,
  };
}

/**
 * Funde transações importadas de corretora nas posições do portfólio de forma idempotente.
 * Re-importar o mesmo extrato resulta em addedCount === 0.
 */
export function mergeBrokerTransactionsIntoPositions(
  existingPositions: ReadonlyArray<PortfolioPosRecord>,
  importedTxs: ReadonlyArray<BrokerNormalizedTransaction>
): BrokerMergeResult {
  const positions: PortfolioPosRecord[] = (existingPositions || []).map((p) => ({
    ...p,
    transacoes: [...(p.transacoes || [])],
  }));

  const seenKeys = new Set<string>();
  for (const p of positions) {
    for (const t of p.transacoes || []) {
      seenKeys.add(
        txCompositeKey({
          ...t,
          ticker: t.ticker || p.ticker,
          isin: t.isin || p.isin,
        })
      );
      if (t.dedupeKey) seenKeys.add(t.dedupeKey);
    }
  }

  let addedCount = 0;
  let skippedDuplicates = 0;
  let newPositionsCount = 0;

  for (const tx of importedTxs || []) {
    const key1 = tx.dedupeKey;
    const key2 = txCompositeKey(tx);
    if ((key1 && seenKeys.has(key1)) || seenKeys.has(key2)) {
      skippedDuplicates++;
      continue;
    }

    const normTicker = (tx.ticker || tx.isin || "ATIVO").trim().toUpperCase();
    const normIsin = (tx.isin || "").trim().toUpperCase();

    let target = positions.find(
      (p) =>
        (normIsin && p.isin && p.isin.toUpperCase() === normIsin) ||
        p.ticker.toUpperCase() === normTicker
    );

    if (!target) {
      target = {
        id: `pos_broker_${normTicker.toLowerCase().replace(/[^a-z0-9]/g, "")}_${Date.now()}_${newPositionsCount}`,
        ticker: normTicker,
        isin: normIsin || undefined,
        nome: tx.nome || normTicker,
        categoria: inferPositionCategory(tx),
        quantidade: 0,
        precoMedio: 0,
        precoActual: tx.preco > 0 ? tx.preco : undefined,
        transacoes: [],
      };
      positions.push(target);
      newPositionsCount++;
    } else if (!target.isin && normIsin) {
      target.isin = normIsin;
    }

    const record: PortfolioTxRecord = {
      id: tx.id,
      dedupeKey: tx.dedupeKey,
      corretora: tx.corretora,
      tipo: tx.tipo,
      data: tx.data,
      ticker: normTicker,
      isin: normIsin || undefined,
      nome: tx.nome || target.nome,
      quantidade: tx.quantidade,
      preco: tx.preco,
      custos: tx.comissao,
      comissao: tx.comissao,
      moeda: tx.moeda,
      valorBruto: tx.valorBruto,
      valorBrutoEur: tx.valorBrutoEur,
      retencaoFonte: tx.retencaoFonte,
      retencaoFonteEur: tx.retencaoFonteEur,
      paisOrigem: tx.paisOrigem,
      nota: tx.nota || tx.notas,
      notas: tx.notas,
    };

    target.transacoes = [...(target.transacoes || []), record];
    if (key1) seenKeys.add(key1);
    seenKeys.add(key2);
    addedCount++;
  }

  const nextPositions = positions.map((p) => (addedCount > 0 ? recomputePositionTotals(p) : p));
  return { nextPositions, addedCount, skippedDuplicates, newPositionsCount };
}
