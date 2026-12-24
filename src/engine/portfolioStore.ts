// Arquitetura Normalizada do Portfólio v2 — Migração Segura, Lotes Fiscais FIFO (PT), Snapshots TWR/MWR e Bandas de Rebalanceamento

export const PORTFOLIO_SCHEMA_VERSION = 2;

export type AssetClass = "ETF" | "Acoes" | "Crypto" | "Obrigacoes" | "Liquidez" | "Outro";

export interface RawTransaction {
  id?: string;
  tipo?: string;
  type?: string;
  quantidade?: number | string;
  preco?: number | string;
  custos?: number | string;
  data?: string;
  date?: string;
  nota?: string;
}

export interface LegacyPosition {
  id: string;
  nome: string;
  ticker: string;
  categoria?: string;
  moeda?: string;
  quantidade?: number;
  precoMedio?: number;
  precoActual?: number;
  precoAnterior?: number;
  change24?: number;
  precoAlvoCima?: number | null;
  precoAlvoBaixo?: number | null;
  transacoes?: RawTransaction[];
  // Campos v2 opcionais
  isin?: string;
  geografia?: string;
  setor?: string;
  alvoPct?: number | null;
  tese?: string;
}

export interface NormalizedAsset extends LegacyPosition {
  classe: AssetClass;
  isin: string;
  geografia: string;
  setor: string;
  moeda: string;
  alvoPct: number | null;
  tese: string;
}

export interface TaxLotPT {
  lotId: string;
  assetId: string;
  ticker: string;
  nome: string;
  classe: AssetClass;
  dataCompra: string;
  quantidadeInicial: number;
  quantidadeRemanescente: number;
  precoUnitario: number;
  custos: number;
  custoRemanescente: number;
  valorAtual: number;
  maisValiaLatente: number;
  diasDetencao: number;
  taxaIrsAplicavel: number;
  regimeLabel: string;
  isento365d: boolean;
  impostoEstimado: number;
}

export interface PortfolioSnapshotV2 {
  date: string;
  valor: number;
  investido: number;
  netFlow: number;
  twrIndex: number;
}

export interface PortfolioStrategyV2 {
  alvosPorClasse: Record<string, number>;
  bandaToleranciaPct: number;
  capAtivoPct: number;
  capCryptoPct: number;
  modoRebalanceamento: "aporte" | "completo";
  notas: string;
}

export interface PortfolioStoreV2 {
  schemaVersion: number;
  migratedAt: string;
  assets: NormalizedAsset[];
  taxLots: TaxLotPT[];
  snapshots: PortfolioSnapshotV2[];
  strategy: PortfolioStrategyV2;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function normalizeAssetClass(raw?: string): AssetClass {
  const s = String(raw || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (s === "etf") return "ETF";
  if (s === "crypto" || s === "cripto") return "Crypto";
  if (s === "acoes" || s === "acao" || s === "stocks" || s === "equity") return "Acoes";
  if (s === "obrigacoes" || s === "bonds" || s === "certificados") return "Obrigacoes";
  if (s === "liquidez" || s === "cash" || s === "stablecoin") return "Liquidez";
  return "Outro";
}

export function inferGeography(ticker = "", nome = "", classe: AssetClass = "Outro"): string {
  const t = ticker.toUpperCase();
  const n = nome.toUpperCase();
  if (classe === "Crypto") return "Global (Cripto)";
  if (n.includes("S&P") || n.includes("NASDAQ") || n.includes("USA") || n.includes("US ")) return "EUA";
  if (n.includes("WORLD") || n.includes("ALL-WORLD") || n.includes("GLOBAL") || t.startsWith("VWCE") || t.startsWith("IWDA")) return "Global";
  if (n.includes("EMERG") || t.startsWith("EMIM")) return "Emergentes";
  if (t.endsWith(".LS") || n.includes("PORTUGAL") || n.includes("PSI")) return "Portugal";
  if (t.endsWith(".DE") || t.endsWith(".AS") || t.endsWith(".PA") || t.endsWith(".MI")) return "Europa / UCITS";
  return "Global";
}

export function inferSector(ticker = "", nome = "", classe: AssetClass = "Outro"): string {
  if (classe === "Crypto") return "Ativos Digitais";
  if (classe === "ETF") return "Índice Diversificado";
  if (classe === "Obrigacoes") return "Renda Fixa";
  if (classe === "Liquidez") return "Tesouraria";
  const n = `${ticker} ${nome}`.toUpperCase();
  if (n.includes("TECH") || n.includes("AI") || n.includes("SEMI") || n.includes("NVDA") || n.includes("AAPL") || n.includes("MSFT")) return "Tecnologia";
  return "Geral";
}

export function getPtTaxRegimeForLot(classe: AssetClass, diasDetencao: number): { taxa: number; label: string; isento365d: boolean } {
  const dias = Math.max(0, Math.floor(Number(diasDetencao) || 0));
  if (classe === "Crypto") {
    if (dias >= 365) {
      return { taxa: 0, label: "Isento 0% (≥365d · Anexo G1)", isento365d: true };
    }
    return { taxa: 0.28, label: `28% (<365d · faltam ${365 - dias}d)`, isento365d: false };
  }
  // Lei 31/2024 — Exclusão parcial de mais-valias mobiliárias em Portugal
  const anos = dias / 365.25;
  if (anos >= 8) return { taxa: 0.196, label: "19,6% (≥8a · Lei 31/2024)", isento365d: false };
  if (anos >= 5) return { taxa: 0.224, label: "22,4% (5–8a · Lei 31/2024)", isento365d: false };
  if (anos > 2) return { taxa: 0.252, label: "25,2% (>2–5a · Lei 31/2024)", isento365d: false };
  return { taxa: 0.28, label: "28,0% (≤2a · Taxa Autónoma)", isento365d: false };
}

// Motor FIFO (Art. 43.º n.º 6 CIRS Portugal) para lotes fiscais abertos
export function buildFifoTaxLots(assets: NormalizedAsset[] = [], nowDate = new Date()): TaxLotPT[] {
  const nowMs = nowDate.getTime();
  const DAY_MS = 86400000;
  const openLots: TaxLotPT[] = [];

  for (const asset of assets || []) {
    if (!asset || asset.ticker === "USDC-EUR") continue;
    const classe = normalizeAssetClass(asset.classe || asset.categoria);
    const prAct = Number(asset.precoActual) || 0;
    const txs = [...(asset.transacoes || [])].sort((a, b) =>
      String(a.data || a.date || "").localeCompare(String(b.data || b.date || ""))
    );

    const queue: Array<{
      lotId: string;
      dataCompra: string;
      qInit: number;
      qRem: number;
      preco: number;
      custos: number;
    }> = [];

    txs.forEach((tx, idx) => {
      const tipo = String(tx.tipo || tx.type || "").toLowerCase();
      const q = Number(tx.quantidade) || 0;
      const p = Number(tx.preco) || 0;
      const c = Number(tx.custos) || 0;
      const dt = String(tx.data || tx.date || nowDate.toISOString().slice(0, 10)).slice(0, 10);

      if (tipo === "compra" || tipo === "buy") {
        if (q > 0) {
          queue.push({
            lotId: tx.id || `${asset.id}_lot_${idx}`,
            dataCompra: dt,
            qInit: q,
            qRem: q,
            preco: p,
            custos: c,
          });
        }
      } else if (tipo === "venda" || tipo === "sell") {
        let toSell = Math.max(0, q);
        while (toSell > 1e-10 && queue.length > 0) {
          const head = queue[0];
          if (head.qRem <= toSell + 1e-10) {
            toSell -= head.qRem;
            queue.shift();
          } else {
            head.qRem -= toSell;
            toSell = 0;
          }
        }
      } else if (tipo === "ajuste") {
        if (q > 0) {
          queue.push({
            lotId: tx.id || `${asset.id}_adj_${idx}`,
            dataCompra: dt,
            qInit: q,
            qRem: q,
            preco: 0,
            custos: 0,
          });
        } else if (q < 0) {
          let toSub = Math.abs(q);
          while (toSub > 1e-10 && queue.length > 0) {
            const head = queue[0];
            if (head.qRem <= toSub + 1e-10) {
              toSub -= head.qRem;
              queue.shift();
            } else {
              head.qRem -= toSub;
              toSub = 0;
            }
          }
        }
      }
    });

    // Fallback se ativo antigo não tiver transações mas tiver quantidade > 0
    if (queue.length === 0 && Number(asset.quantidade) > 0) {
      queue.push({
        lotId: `${asset.id}_legacy`,
        dataCompra: nowDate.toISOString().slice(0, 10),
        qInit: Number(asset.quantidade),
        qRem: Number(asset.quantidade),
        preco: Number(asset.precoMedio) || 0,
        custos: 0,
      });
    }

    for (const lot of queue) {
      if (lot.qRem <= 1e-9) continue;
      const d = new Date(lot.dataCompra);
      const dias = isNaN(d.getTime()) ? 0 : Math.max(0, Math.floor((nowMs - d.getTime()) / DAY_MS));
      const ratio = lot.qInit > 0 ? lot.qRem / lot.qInit : 1;
      const custoRem = lot.qRem * lot.preco + lot.custos * ratio;
      const valAtual = lot.qRem * prAct;
      const mv = valAtual - custoRem;
      const regime = getPtTaxRegimeForLot(classe, dias);
      const imposto = mv > 0 ? mv * regime.taxa : 0;

      openLots.push({
        lotId: lot.lotId,
        assetId: asset.id,
        ticker: asset.ticker,
        nome: asset.nome,
        classe,
        dataCompra: lot.dataCompra,
        quantidadeInicial: lot.qInit,
        quantidadeRemanescente: lot.qRem,
        precoUnitario: lot.preco,
        custos: lot.custos,
        custoRemanescente: round2(custoRem),
        valorAtual: round2(valAtual),
        maisValiaLatente: round2(mv),
        diasDetencao: dias,
        taxaIrsAplicavel: regime.taxa,
        regimeLabel: regime.label,
        isento365d: regime.isento365d,
        impostoEstimado: round2(imposto),
      });
    }
  }

  return openLots.sort((a, b) => a.dataCompra.localeCompare(b.dataCompra));
}

// Constrói snapshots normalizados com índice TWR (Time-Weighted Return)
export function buildPortfolioSnapshots(
  legacyHistory: Array<{ data?: string; date?: string; valor?: number; investido?: number }> = [],
  assets: NormalizedAsset[] = []
): PortfolioSnapshotV2[] {
  // Agregar fluxos líquidos diários (compras - vendas) a partir das transações
  const flowByDate: Record<string, number> = {};
  for (const a of assets || []) {
    for (const tx of a.transacoes || []) {
      const dt = String(tx.data || tx.date || "").slice(0, 10);
      if (!dt) continue;
      const q = Number(tx.quantidade) || 0;
      const p = Number(tx.preco) || 0;
      const tipo = String(tx.tipo || tx.type || "").toLowerCase();
      if (tipo === "compra" || tipo === "buy") flowByDate[dt] = (flowByDate[dt] || 0) + q * p;
      else if (tipo === "venda" || tipo === "sell") flowByDate[dt] = (flowByDate[dt] || 0) - q * p;
    }
  }

  const rawPoints = (legacyHistory || [])
    .map(h => ({
      date: String(h.date || h.data || "").slice(0, 10),
      valor: Number(h.valor) || 0,
      investido: Number(h.investido) || 0,
    }))
    .filter(h => h.date && h.valor >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (rawPoints.length === 0) return [];

  const snapshots: PortfolioSnapshotV2[] = [];
  let twrIndex = 100;
  let runningInvested = 0;

  for (let i = 0; i < rawPoints.length; i++) {
    const pt = rawPoints[i];
    const prev = i > 0 ? rawPoints[i - 1] : null;
    // Somar fluxos ocorridos entre prev.date (exclusivo) e pt.date (inclusivo)
    let periodFlow = 0;
    if (prev) {
      for (const [dt, fl] of Object.entries(flowByDate)) {
        if (dt > prev.date && dt <= pt.date) periodFlow += fl;
      }
    } else {
      for (const [dt, fl] of Object.entries(flowByDate)) {
        if (dt <= pt.date) periodFlow += fl;
      }
    }
    runningInvested = Math.max(0, pt.investido > 0 ? pt.investido : runningInvested + periodFlow);

    if (prev && prev.valor > 0) {
      const denom = prev.valor + periodFlow * 0.5;
      const periodRet = denom > 0 ? (pt.valor - prev.valor - periodFlow) / denom : 0;
      // Limitar saltos anómalos de dados incompletos para manter índice limpo
      const clampedRet = Math.max(-0.6, Math.min(1.5, periodRet));
      twrIndex = twrIndex * (1 + clampedRet);
    }

    snapshots.push({
      date: pt.date,
      valor: round2(pt.valor),
      investido: round2(runningInvested),
      netFlow: round2(periodFlow),
      twrIndex: round2(twrIndex),
    });
  }

  return snapshots;
}

export function calcPortfolioReturns(snapshots: PortfolioSnapshotV2[] = [], totalInvested = 0, totalCurrent = 0) {
  const mwrPct = totalInvested > 0 ? ((totalCurrent - totalInvested) / totalInvested) * 100 : 0;
  if (!snapshots || snapshots.length < 2) {
    return {
      twrPct: round2(mwrPct),
      mwrPct: round2(mwrPct),
      maxDrawdownPct: 0,
      hasSnapshotHistory: false,
    };
  }
  const firstIdx = snapshots[0].twrIndex || 100;
  const lastIdx = snapshots[snapshots.length - 1].twrIndex || 100;
  const twrPct = firstIdx > 0 ? ((lastIdx - firstIdx) / firstIdx) * 100 : 0;

  let peak = snapshots[0].twrIndex || 100;
  let maxDd = 0;
  for (const s of snapshots) {
    if (s.twrIndex > peak) peak = s.twrIndex;
    if (peak > 0) {
      const dd = ((s.twrIndex - peak) / peak) * 100;
      if (dd < maxDd) maxDd = dd;
    }
  }

  return {
    twrPct: round2(twrPct),
    mwrPct: round2(mwrPct),
    maxDrawdownPct: round2(maxDd),
    hasSnapshotHistory: true,
  };
}

export function calcBandRebalance(
  assets: NormalizedAsset[] = [],
  strategy: PortfolioStrategyV2,
  novoAporte = 0
) {
  const totalCurrent = (assets || []).reduce((s, a) => s + Math.max(0, (Number(a.quantidade) || 0) * (Number(a.precoActual) || 0)), 0);
  const byCat: Record<string, number> = {};
  for (const a of assets || []) {
    const k = a.categoria || a.classe || "Outro";
    const val = Math.max(0, (Number(a.quantidade) || 0) * (Number(a.precoActual) || 0));
    byCat[k] = (byCat[k] || 0) + val;
  }

  const alvos = strategy?.alvosPorClasse || {};
  const band = Math.max(1, Math.min(25, Number(strategy?.bandaToleranciaPct) || 5));
  const cats = [...new Set([...Object.keys(byCat), ...Object.keys(alvos)])];

  const rows = cats.map(cat => {
    const valorAtual = byCat[cat] || 0;
    const pesoAtual = totalCurrent > 0 ? (valorAtual / totalCurrent) * 100 : 0;
    const alvoPct = Number(alvos[cat]) || 0;
    const desvioPp = pesoAtual - alvoPct;
    const foraBanda = Math.abs(desvioPp) >= band;
    const alvoEur = (alvoPct / 100) * (totalCurrent + Math.max(0, novoAporte));
    const deltaEur = alvoEur - valorAtual;
    const estado: "comprar" | "reduzir" | "equilibrado" =
      !foraBanda ? "equilibrado" : (desvioPp < 0 ? "comprar" : "reduzir");

    return {
      categoria: cat,
      valorAtual: round2(valorAtual),
      pesoAtual: round2(pesoAtual),
      alvoPct: round2(alvoPct),
      desvioPp: round2(desvioPp),
      foraBanda,
      deltaEur: round2(deltaEur),
      estado,
    };
  }).sort((a, b) => b.alvoPct - a.alvoPct);

  // Smart Rebalance por novo aporte (zero vendas / zero IRS)
  const aporte = Math.max(0, Number(novoAporte) || 0);
  const underweighted = rows.filter(r => r.deltaEur > 0);
  const totalNeed = underweighted.reduce((s, r) => s + r.deltaEur, 0);
  const aportePlan = rows
    .map(r => {
      let valor = 0;
      if (aporte > 0) {
        if (totalNeed > 0 && r.deltaEur > 0) {
          valor = (r.deltaEur / totalNeed) * aporte;
        } else if (totalNeed === 0 && r.alvoPct > 0) {
          valor = (r.alvoPct / 100) * aporte;
        }
      }
      return {
        categoria: r.categoria,
        valor: round2(valor),
        pct: aporte > 0 ? round2((valor / aporte) * 100) : 0,
      };
    })
    .filter(a => a.valor >= 1);

  return {
    totalCurrent: round2(totalCurrent),
    bandaToleranciaPct: band,
    outOfBandCount: rows.filter(r => r.foraBanda).length,
    rows,
    aportePlan,
  };
}

// Migração idempotente e sem perdas de dados legados -> PortfolioStoreV2
export function migratePortfolioToV2(raw: {
  portfolio_posicoes?: LegacyPosition[];
  portfolio_historico?: Array<{ data?: string; date?: string; valor?: number; investido?: number }>;
  alocacaoAlvo?: Record<string, number>;
  portfolio_v2?: Partial<PortfolioStoreV2>;
} = {}, nowDate = new Date()): PortfolioStoreV2 {
  const existingV2 = raw?.portfolio_v2;
  const legacyPositions = Array.isArray(raw?.portfolio_posicoes) ? raw.portfolio_posicoes : [];

  // Mapa de metadados enriquecidos já guardados em v2 (ISIN, geografia, setor, tese, alvoPct)
  const v2MetaById = new Map<string, Partial<NormalizedAsset>>();
  const prevAssets = existingV2?.assets;
  if (Array.isArray(prevAssets)) {
    for (const a of prevAssets) {
      if (a?.id) v2MetaById.set(a.id, a);
    }
  }

  const assets: NormalizedAsset[] = legacyPositions.map(p => {
    const prevMeta = v2MetaById.get(p.id) || {};
    const classe = normalizeAssetClass(p.categoria || prevMeta.classe);
    return {
      ...p,
      classe,
      categoria: p.categoria || classe,
      moeda: p.moeda || prevMeta.moeda || "EUR",
      isin: p.isin ?? prevMeta.isin ?? "",
      geografia: p.geografia || prevMeta.geografia || inferGeography(p.ticker, p.nome, classe),
      setor: p.setor || prevMeta.setor || inferSector(p.ticker, p.nome, classe),
      alvoPct: p.alvoPct ?? prevMeta.alvoPct ?? null,
      tese: p.tese ?? prevMeta.tese ?? "",
      transacoes: Array.isArray(p.transacoes) ? p.transacoes : [],
    };
  });

  const taxLots = buildFifoTaxLots(assets, nowDate);
  const snapshots = buildPortfolioSnapshots(raw?.portfolio_historico || [], assets);

  const cats = [...new Set(assets.map(a => a.categoria || a.classe))];
  const fallbackAlvos = cats.length > 0
    ? Object.fromEntries(cats.map(c => [c, round2(100 / cats.length)]))
    : {};

  const alvosPorClasse =
    raw?.alocacaoAlvo && Object.keys(raw.alocacaoAlvo).length > 0
      ? raw.alocacaoAlvo
      : (existingV2?.strategy?.alvosPorClasse && Object.keys(existingV2.strategy.alvosPorClasse).length > 0
          ? existingV2.strategy.alvosPorClasse
          : fallbackAlvos);

  const strategy: PortfolioStrategyV2 = {
    alvosPorClasse,
    bandaToleranciaPct: Number(existingV2?.strategy?.bandaToleranciaPct) || 5,
    capAtivoPct: Number(existingV2?.strategy?.capAtivoPct) || 35,
    capCryptoPct: Number(existingV2?.strategy?.capCryptoPct) || 25,
    modoRebalanceamento: existingV2?.strategy?.modoRebalanceamento === "completo" ? "completo" : "aporte",
    notas: existingV2?.strategy?.notas || "",
  };

  return {
    schemaVersion: PORTFOLIO_SCHEMA_VERSION,
    migratedAt: existingV2?.migratedAt || nowDate.toISOString(),
    assets,
    taxLots,
    snapshots,
    strategy,
  };
}

// Serializa em dual-write (v2 + legado) preservando compatibilidade total com Transações e SQLite encriptado
export function serializePortfolioV2ForStorage(baseData: Record<string, any>, store: PortfolioStoreV2) {
  return {
    ...baseData,
    portfolio_posicoes: store.assets,
    alocacaoAlvo: store.strategy.alvosPorClasse,
    portfolio_v2: {
      schemaVersion: PORTFOLIO_SCHEMA_VERSION,
      migratedAt: store.migratedAt,
      assets: store.assets,
      taxLots: store.taxLots,
      snapshots: store.snapshots,
      strategy: store.strategy,
    },
  };
}
