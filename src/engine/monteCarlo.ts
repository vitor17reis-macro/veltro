// Simulação Monte Carlo, Coast FIRE & Sensibilidade — Veltro Pro
import { mLabel, idadeNoMes } from "./formatters";
import type {
  PlanConfig,
  PlanResult,
  RealDataMap,
  MonteCarloOptions,
  MonteCarloPercentile,
  MonteCarloResult,
  CoastFireDateInfo,
  CoastFireResult,
  RecuperarAtrasoResult,
  FatorAporteOptions,
  MonteCarloSensibilidadeRow,
} from "./engineTypes";

// ── MONTE CARLO FIRE ─────────────────────────────────────────────────────────

function criarPRNG(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gerarChoques(seed: number, n: number): Float32Array {
  const rnd = criarPRNG(seed);
  const z = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const u = 1 - rnd();
    const v = rnd();
    const r = Math.sqrt(-2 * Math.log(u));
    z[i] = r * Math.cos(2 * Math.PI * v);
    if (i + 1 < n) z[i + 1] = r * Math.sin(2 * Math.PI * v);
  }
  return z;
}

export function calcMonteCarloFIRE(
  plan: PlanResult | null | undefined,
  cfg: Partial<PlanConfig> | null | undefined,
  accumRealData: RealDataMap,
  realKeys: Array<number | string>,
  optsInput: MonteCarloOptions | number = {},
): MonteCarloResult | null {
  const opts: MonteCarloOptions = typeof optsInput === "number" ? { nSims: optsInput } : optsInput;
  const {
    nSims = 10000,
    volatilidadeAnual = 0.16,
    modoRetorno = "aritmetico",
    fatorAporte = 1,
    inflacaoAnual = 0,
    seed = 20260920,
    horizonteMeses = null,
    spInicialOverride = null,
  } = opts;
  if (!plan?.monthly?.length || !plan?.fire_n1) return null;

  const meses = plan.monthly;
  const ks = (realKeys || []).map(Number).sort((a, b) => a - b);
  const ksValidas = ks.filter((k) => accumRealData?.[k]?.sp != null);
  const ultimoMesReal = ksValidas.length ? ksValidas[ksValidas.length - 1] : 0;
  const horizonte =
    horizonteMeses != null && Number.isFinite(Number(horizonteMeses))
      ? Math.max(ultimoMesReal + 1, Math.min(meses.length, Math.round(Number(horizonteMeses))))
      : meses.length;
  const spRetAnual = cfg?.sp_ret ?? 0.10;
  const sM = volatilidadeAnual / Math.sqrt(12);
  const muLog = Math.log(1 + spRetAnual) / 12 - (modoRetorno === "cagr" ? 0 : (sM * sM) / 2);

  const spInicial =
    spInicialOverride != null &&
    Number.isFinite(Number(spInicialOverride)) &&
    Number(spInicialOverride) >= 0
      ? Number(spInicialOverride)
      : ultimoMesReal > 0
        ? Number(accumRealData[ultimoMesReal]?.sp ?? 0)
        : 0;
  const passos = horizonte - ultimoMesReal;
  if (passos <= 0) return null;

  const alvos = new Float64Array(horizonte + 1);
  for (let m = 0; m <= horizonte; m++) {
    alvos[m] = plan.fire_n1 * Math.pow(1 + inflacaoAnual, Math.max(0, m - ultimoMesReal) / 12);
  }

  const z = gerarChoques(seed, nSims * passos);
  const concluidos: number[] = [];
  const finais = new Float64Array(nSims);

  for (let s = 0; s < nSims; s++) {
    let sp = spInicial;
    let concl = spInicial >= alvos[ultimoMesReal] ? ultimoMesReal : -1;
    const base = s * passos;
    for (let j = 0; j < passos; j++) {
      const i = ultimoMesReal + j;
      const aporte = (meses[i]?.asp ?? 0) * fatorAporte;
      sp = (sp + aporte) * Math.exp(muLog + sM * z[base + j]);
      if (concl < 0 && sp >= alvos[i + 1]) concl = i + 1;
    }
    if (concl >= 0) concluidos.push(concl);
    finais[s] = sp;
  }
  concluidos.sort((a, b) => a - b);

  const probabilidade = concluidos.length / nSims;
  const zc = 1.96;
  const n = nSims;
  const den = 1 + (zc * zc) / n;
  const centro = (probabilidade + (zc * zc) / (2 * n)) / den;
  const meia =
    (zc * Math.sqrt((probabilidade * (1 - probabilidade)) / n + (zc * zc) / (4 * n * n))) / den;
  const ic95: [number, number] = [Math.max(0, centro - meia), Math.min(1, centro + meia)];

  const toAge = (m: number | null): number | null => (m != null ? idadeNoMes(m) : null);
  const toDate = (m: number | null): string | null => (m == null ? null : mLabel(m));
  const percentil = (p: number): number | null => {
    const idx = Math.floor(p * nSims);
    return idx < concluidos.length ? concluidos[idx] : null;
  };
  const mk = (m: number | null): MonteCarloPercentile => ({ m, age: toAge(m), date: toDate(m) });

  const ordenados = Float64Array.from(finais).sort();
  const pf = (p: number): number => ordenados[Math.min(nSims - 1, Math.floor(p * nSims))];
  let acima = 0;
  for (let s = 0; s < nSims; s++) if (finais[s] >= alvos[horizonte]) acima++;

  const deflatorFim = Math.pow(1 + Math.max(0, inflacaoAnual), passos / 12);
  const p10Nom = pf(0.10);
  const p50Nom = pf(0.50);
  const p90Nom = pf(0.90);

  return {
    nSims,
    seed,
    probabilidade,
    ic95,
    probFinal: acima / nSims,
    p10: mk(percentil(0.10)),
    p50: mk(percentil(0.50)),
    p90: mk(percentil(0.90)),
    patrimonioFinal: { p10: p10Nom, p50: p50Nom, p90: p90Nom },
    patrimonioFinalReal: {
      p10: p10Nom / deflatorFim,
      p50: p50Nom / deflatorFim,
      p90: p90Nom / deflatorFim,
    },
    alvoFinal: alvos[horizonte],
    alvoFinalReal: plan.fire_n1,
    horizonteMeses: horizonte,
    horizonteAno: meses[horizonte - 1]?.yr ?? null,
    horizonteIdade: idadeNoMes(horizonte),
    spInicial,
    deflatorFim,
    volatilidadeAnual,
    modoRetorno,
    fatorAporte,
    inflacaoAnual,
  };
}

// ── COAST FIRE ───────────────────────────────────────────────────────────────

export function calcCoastFire(
  plan: PlanResult,
  accumRealData: RealDataMap,
  realKeys: Array<number | string>,
  sp_ret: number,
): CoastFireResult {
  const horizonte = plan.monthly.length;
  const semAlvoNoPlano = !plan.ms?.fnc;
  const mesAlvo = plan.ms?.fnc?.m ?? horizonte;
  const sp_rm = Math.pow(1 + sp_ret, 1 / 12) - 1;
  const fire_n1 = plan.fire_n1;

  const coastNumberNoMes = (m: number): number => fire_n1 / Math.pow(1 + sp_rm, Math.max(0, mesAlvo - m));

  const ks = (realKeys || [])
    .map(Number)
    .sort((a, b) => a - b)
    .filter((k) => accumRealData?.[k]?.sp != null);
  const ultimoMesReal = ks.length ? ks[ks.length - 1] : 0;
  const spAtual = ultimoMesReal > 0 ? Number(accumRealData[ultimoMesReal]?.sp ?? 0) : 0;

  const coastAtual = coastNumberNoMes(ultimoMesReal);
  const jaAtingiu = spAtual >= coastAtual;

  let mesCoast: number | null = jaAtingiu ? ultimoMesReal : null;
  if (!jaAtingiu) {
    let sp = spAtual;
    for (let i = ultimoMesReal; i < horizonte; i++) {
      const aporte = plan.monthly[i]?.asp ?? 0;
      sp = (sp + aporte) * (1 + sp_rm);
      if (sp >= coastNumberNoMes(i + 1)) {
        mesCoast = i + 1;
        break;
      }
    }
  }
  const atrasoFaceAoPlano = mesCoast != null && mesCoast > mesAlvo ? mesCoast - mesAlvo : 0;

  const mk = (m: number | null): CoastFireDateInfo | null =>
    m == null ? null : { m, idade: idadeNoMes(m), data: mLabel(m) };

  return {
    spAtual,
    coastAtual,
    jaAtingiu,
    semAlvoNoPlano,
    mesAlvo,
    atrasoFaceAoPlano,
    dataAlvo: mk(mesAlvo),
    mesCoast: mk(mesCoast),
    faltaEmEuros: Math.max(0, coastAtual - spAtual),
  };
}

// ── RECUPERAR ATRASO ─────────────────────────────────────────────────────────

export function calcRecuperarAtraso(
  accumRealData: RealDataMap,
  realKeys: Array<number | string>,
  plan: PlanResult,
  sp_ret: number,
): RecuperarAtrasoResult {
  const ks = (realKeys || [])
    .map(Number)
    .sort((a, b) => a - b)
    .filter((k) => accumRealData?.[k]?.sp != null);
  const ultimoMesReal = ks.length ? ks[ks.length - 1] : 0;
  const spAtual = ultimoMesReal > 0 ? Number(accumRealData[ultimoMesReal]?.sp ?? 0) : 0;

  const mesAlvo = plan.ms?.fnc?.m ?? plan.monthly.length;
  const mesesRestantes = mesAlvo - ultimoMesReal;
  const fire_n1 = plan.fire_n1;
  const sp_rm = Math.pow(1 + sp_ret, 1 / 12) - 1;

  const projeta = (extra: number): number => {
    let sp = spAtual;
    for (let i = ultimoMesReal; i < mesAlvo; i++) {
      const aporte = (plan.monthly[i]?.asp ?? 0) + extra;
      sp = (sp + aporte) * (1 + sp_rm);
    }
    return sp;
  };

  if (mesesRestantes <= 0) {
    return { jaAtingido: spAtual >= fire_n1, mesAlvo, mesesRestantes: 0, extraPorMes: null, prazoEsgotado: true };
  }

  const spBase = projeta(0);
  if (spBase >= fire_n1) {
    return { jaAtingido: true, mesAlvo, mesesRestantes, spBase, extraPorMes: 0, prazoEsgotado: false };
  }

  const spComExtra1 = projeta(1);
  const sensibilidade = spComExtra1 - spBase;
  const extraPorMes = (fire_n1 - spBase) / sensibilidade;

  return { jaAtingido: false, mesAlvo, mesesRestantes, spBase, extraPorMes, prazoEsgotado: false };
}

export function calcFatorAporteParaProbabilidade(
  plan: PlanResult,
  cfg: Partial<PlanConfig>,
  accumRealData: RealDataMap,
  realKeys: Array<number | string>,
  probAlvo: number,
  opts: FatorAporteOptions = {},
): { fator: number; resultado: MonteCarloResult; saturado: "min" | "max" | null } | null {
  const { nSims = 2000, fatorMin = 0, fatorMax = 3, iteracoes = 22, ...resto } = opts;
  const avalia = (f: number): MonteCarloResult | null =>
    calcMonteCarloFIRE(plan, cfg, accumRealData, realKeys, { ...resto, nSims, fatorAporte: f });

  const rMin = avalia(fatorMin);
  const rMax = avalia(fatorMax);
  if (!rMin || !rMax) return null;
  if (rMin.probabilidade >= probAlvo) return { fator: fatorMin, resultado: rMin, saturado: "min" };
  if (rMax.probabilidade < probAlvo) return { fator: fatorMax, resultado: rMax, saturado: "max" };

  let lo = fatorMin;
  let hi = fatorMax;
  for (let i = 0; i < iteracoes; i++) {
    const mid = (lo + hi) / 2;
    const r = avalia(mid);
    if (r && r.probabilidade >= probAlvo) hi = mid;
    else lo = mid;
  }
  const fator = hi;
  const finalRes = avalia(fator);
  if (!finalRes) return null;
  return { fator, resultado: finalRes, saturado: null };
}

export function calcMonteCarloSensibilidade(
  plan: PlanResult,
  cfg: Partial<PlanConfig>,
  accumRealData: RealDataMap,
  realKeys: Array<number | string>,
  opts: MonteCarloOptions & { vols?: number[] } = {},
): MonteCarloSensibilidadeRow[] {
  const vols = opts.vols ?? [0.10, 0.16, 0.20, 0.25];
  return vols.map((v) => {
    const rArit = calcMonteCarloFIRE(plan, cfg, accumRealData, realKeys, {
      ...opts,
      nSims: opts.nSims ?? 5000,
      volatilidadeAnual: v,
      modoRetorno: "aritmetico",
    });
    const rCagr = calcMonteCarloFIRE(plan, cfg, accumRealData, realKeys, {
      ...opts,
      nSims: opts.nSims ?? 5000,
      volatilidadeAnual: v,
      modoRetorno: "cagr",
    });
    return {
      vol: v,
      aritmetico: rArit ? { prob: rArit.probabilidade, p50: rArit.p50.date } : null,
      cagr: rCagr ? { prob: rCagr.probabilidade, p50: rCagr.p50.date } : null,
    };
  });
}
