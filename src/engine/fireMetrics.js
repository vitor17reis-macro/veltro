// Métricas FIRE, Monte Carlo, Eficiência & Alertas — Veltro Pro
import {
  ff, fmt, pp, mLabel, idadeNoMes, MO,
  getPlanStartYear, getPlanStartMonth,
} from "./formatters.js";
import { runPlan } from "./planEngine.js";

export function calcScore(realData, plan, sal, desp) {
  const entries = Object.entries(realData).filter(([,v])=>v&&Object.values(v).some(x=>x!=null));
  if(!entries.length) return null;

  const nM    = entries.length;
  const lastM = Math.max(...entries.map(([k])=>Number(k)));
  const last  = realData[lastM];
  const planRow = plan.monthly[lastM-1];

  let score=0, max=0;
  const bd=[];

  // 1. S&P500 vs Plano (25 pts)
  const sp_ratio = last.sp!=null && planRow?.sp>0 ? last.sp/planRow.sp : null;
  if(sp_ratio!=null){
    const pts=Math.min(Math.round(sp_ratio*25),25);
    score+=pts; max+=25;
    bd.push({label:"S&P500 vs Plano",pts,max:25,pct:sp_ratio,
      status:sp_ratio>=1?"on-track":sp_ratio>=0.9?"watch":"lagging"});
  }

  // 2. FM Runway (20 pts)
  if(last.fm!=null){
    const runway=last.fm/desp;
    const pts=Math.min(Math.round((runway/6)*20),20);
    score+=pts; max+=20;
    bd.push({label:`FM Runway (${runway.toFixed(1)}× despesas)`,pts,max:20,pct:runway/6,
      status:runway>=6?"on-track":runway>=3?"watch":"lagging"});
  }

  // 3. Cashflow livre (20 pts)
  if(last.livre!=null){
    const livre_pct=last.livre/sal;
    const pts=last.livre>=0?Math.min(Math.round(livre_pct*40),20):0;
    score+=pts; max+=20;
    bd.push({label:`Cashflow livre (${pp(Math.max(0,livre_pct))} sal.)`,pts,max:20,pct:Math.max(0,livre_pct)*2,
      status:livre_pct>=0.2?"on-track":livre_pct>=0?"watch":"lagging"});
  }

  // 4. Poupança casa (15 pts)
  if(last.cas!=null && plan.cs_obj>0){
    const pct=last.cas/plan.cs_obj;
    const pts=Math.min(Math.round(pct*15),15);
    score+=pts; max+=15;
    bd.push({label:"Poupança Casa",pts,max:15,pct,
      status:pct>=1?"on-track":pct>=0.5?"watch":"lagging"});
  }

  // 5. Streak de consistência (20 pts) — 6 meses consecutivos = máximo
  const allKeys=entries.map(([k])=>Number(k)).sort((a,b)=>a-b);
  let streak=1, maxStreak=1;
  for(let i=1;i<allKeys.length;i++){
    if(allKeys[i]-allKeys[i-1]===1){streak++;maxStreak=Math.max(maxStreak,streak);}
    else streak=1;
  }
  const consistPct=Math.min(maxStreak/6,1);
  const pts2=Math.round(consistPct*20);
  score+=pts2; max+=20;
  bd.push({label:`Consistência (streak: ${maxStreak} meses)`,pts:pts2,max:20,pct:consistPct,
    status:maxStreak>=6?"on-track":maxStreak>=3?"watch":"lagging"});

  const finalScore=max>0?Math.round(score/max*100):0;
  const fireGrade=
    finalScore>=90?{label:"FIRE Elite",  color:"#00d4ff"}:
    finalScore>=75?{label:"On Track",    color:"#00f5d4"}:
    finalScore>=55?{label:"Watch",       color:"#fbbf24"}:
    finalScore>=35?{label:"At Risk",     color:"#fb923c"}:
                   {label:"Off Track",   color:"#f43f5e"};

  return{score:finalScore,bd,fireGrade,nMonths:nM,streak:maxStreak};
}

// ── FIRE Metrics ──────────────────────────────────────────────────────────────

export function calcFIREMetrics(realData, plan, sal, desp) {
  const entries=Object.entries(realData).filter(([,v])=>v&&Object.values(v).some(x=>x!=null));
  if(!entries.length) return null;

  const sortedKeys=entries.map(([k])=>Number(k)).sort((a,b)=>a-b);
  const nM=sortedKeys.length;
  const lastM=sortedKeys[nM-1];
  const last=realData[lastM];
  const planRow=plan.monthly[lastM-1];

  const savingsRates=entries.map(([,v])=>{
    if(v.sal_real==null) return null;
    const sumRubricas=(v.d_alimentacao||0)+(v.d_transporte||0)+(v.d_renda||0)+(v.d_saude||0)+(v.d_lazer||0)+(v.d_outros||0);
    const despTotal=sumRubricas>0?sumRubricas:(Number(v.desp_real)||0);
    const poupado=v.sal_real-despTotal;
    return v.sal_real>0?poupado/v.sal_real:null;
  }).filter(x=>x!=null);
  const avgSavingsRate=savingsRates.length?savingsRates.reduce((a,b)=>a+b,0)/savingsRates.length:null;

  const richReal=(last.sp??0)+(last.fm??0)+(last.car??0)+(last.cas??0);
  const richPlan=planRow?planRow.rich:null;
  const richDelta=richPlan!=null?richReal-richPlan:null;
  const richDeltaPct=richPlan!=null&&richPlan>0?richDelta/richPlan:null;

  const fireProgress=last.sp!=null?last.sp/plan.fire_n1:null;
  const fireProgressCasa=last.sp!=null?last.sp/plan.fire_n2:null;
  const mesesAteFirePlano=plan.ms?.fnc?.m!=null?plan.ms.fnc.m-lastM:null;

  return{
    nMonths:nM, avgSavingsRate,
    fireProgress, fireProgressCasa, mesesAteFirePlano,
    richReal, richDelta, richDeltaPct, lastM,
    annualizedWarning:nM<12?`Histórico de ${nM} mês${nM>1?"es":""} — retornos anualizados não aplicáveis`:null,
  };
}

// ── FIRE VELOCITY & ACCELERATION ─────────────────────────────────────────────
// Velocidade: % do FIRE number conquistada por mês
// Aceleração: se estás a ganhar ou perder momentum

export function calcFIREVelocity(accumRealData, plan) {
  const keys = Object.keys(accumRealData).map(Number).sort((a,b)=>a-b);
  if(keys.length < 2) return null;

  const richOf = k => {
    const r = accumRealData[k];
    if(!r) return null;
    return (r.sp??0)+(r.fm??0)+(r.car??0)+(r.cas??0);
  };

  const velocities = [];
  for(let i=1; i<keys.length; i++){
    const prev = richOf(keys[i-1]);
    const curr = richOf(keys[i]);
    if(prev==null||curr==null) continue;
    const delta = curr - prev;
    const vel   = plan.fire_n1 > 0 ? delta / plan.fire_n1 * 100 : 0;
    velocities.push({ m: keys[i], label: mLabel(keys[i]), velocity: vel, richDelta: delta });
  }

  if(!velocities.length) return null;

  const last     = velocities[velocities.length-1];
  const prevLast = velocities.length >= 2 ? velocities[velocities.length-2] : null;
  const acceleration = prevLast ? last.velocity - prevLast.velocity : null;

  // Meses estimados até FIRE ao ritmo actual
  const lastRich = richOf(keys[keys.length-1]) ?? 0;
  const remaining = plan.fire_n1 - lastRich;
  const avgVelEur = velocities.reduce((s,v)=>s+v.richDelta,0) / velocities.length;
  const mesesEstimados = avgVelEur > 0 ? Math.round(remaining / avgVelEur) : null;

  return {
    velocities,
    currentVelocity: last.velocity,
    acceleration,
    mesesEstimados,
    trend: acceleration == null ? "neutral" : acceleration > 0 ? "accelerating" : acceleration < 0 ? "decelerating" : "stable",
  };
}

// ── CROSSOVER POINT ───────────────────────────────────────────────────────────
// Quando os rendimentos passivos (4% da riqueza / 12) superam as despesas mensais
// Esta é a definição real de independência financeira

export function calcCrossover(plan, accumRealData, desp) {
  const passiveIncome = rich => rich * 0.04 / 12;

  // Crossover no plano
  const crossoverRow = plan.monthly.find(r => passiveIncome(r.rich) >= desp);

  // Crossover actual baseado nos dados reais
  const keys = Object.keys(accumRealData).map(Number).sort((a,b)=>a-b);
  const realPoints = keys.map(k => {
    const r = accumRealData[k];
    const rich = (r?.sp??0)+(r?.fm??0)+(r?.car??0)+(r?.cas??0);
    return { m: k, label: mLabel(k), rich, passive: passiveIncome(rich), desp };
  });

  const lastReal = realPoints[realPoints.length-1];
  const crossoverPct = lastReal ? (lastReal.passive / desp) * 100 : 0;

  return {
    crossoverRow,
    crossoverDate: crossoverRow ? `${MO[crossoverRow.mo-1]} ${crossoverRow.yr}` : "—",
    crossoverAge:  crossoverRow ? idadeNoMes(crossoverRow.m) : null,
    crossoverPct:  Math.min(crossoverPct, 100),
    currentPassive: lastReal?.passive ?? 0,
    desp,
    realPoints,
    // Série do plano para gráfico (anual)
    planSeries: plan.monthly
      .filter((_,i) => i%12===11)
      .map(r => ({
        label: `${r.yr}`,
        passive: passiveIncome(r.rich),
        desp,
        rich: r.rich,
      })),
  };
}

// ── RESILIENCE INDEX ──────────────────────────────────────────────────────────
// Antifragilidade: quanto tempo sobrevives a 3 tipos de choque

export function calcResilience(accumRealData, plan, fm_t, car_t, desp, sal) {
  const keys = Object.keys(accumRealData).map(Number).sort((a,b)=>a-b);
  if(!keys.length) return null;
  const last = accumRealData[keys[keys.length-1]];
  if(!last) return null;

  const fm  = last.fm  ?? 0;
  const sp  = last.sp  ?? 0;
  const rich = fm + sp + (last.car??0) + (last.cas??0);

  // 1. Choque de emprego — meses de FM ao ritmo de despesas actuais
  const employmentShock = desp > 0 ? fm / desp : 0;

  // 2. Choque de mercado — se S&P cair 40%, impacto no FIRE date em meses
  const spAfterCrash   = sp * 0.60;
  const richAfterCrash = fm + spAfterCrash + (last.car??0) + (last.cas??0);
  const planFire       = plan.ms?.fnc?.m ?? null;
  // Encontrar o mês do plano onde rich_plan >= richAfterCrash
  const recoveryRow    = plan.monthly.find(r => r.sp >= spAfterCrash);
  const marketShockMonths = recoveryRow && planFire
    ? Math.max(0, recoveryRow.m - (keys[keys.length-1]))
    : null;

  // 3. Choque de despesas — se despesas subirem 30%
  const newDesp         = desp * 1.30;
  const fmRunwayStressed= newDesp > 0 ? fm / newDesp : 0;

  // Score composto 0-100
  let score = 0;
  // Emprego: 6 meses = 33 pts
  score += Math.min(employmentShock / 6 * 33, 33);
  // Mercado: se impacto < 12 meses = 33 pts, proporcional
  if(marketShockMonths != null)
    score += Math.max(0, 33 - (marketShockMonths / 24 * 33));
  else
    score += 16; // sem dados suficientes, neutro
  // Despesas: 3 meses stressado = 34 pts
  score += Math.min(fmRunwayStressed / 3 * 34, 34);

  const finalScore = Math.round(score);
  const grade =
    finalScore >= 80 ? { label:"Antifrágil",  color:"#00f5d4" } :
    finalScore >= 60 ? { label:"Resiliente",  color:"#60a5fa" } :
    finalScore >= 40 ? { label:"Vulnerável",  color:"#fbbf24" } :
                       { label:"Frágil",      color:"#f43f5e" };

  return {
    score: finalScore, grade,
    employmentShock:      +employmentShock.toFixed(1),
    marketShockMonths,
    expenseShockRunway:   +fmRunwayStressed.toFixed(1),
    fm, rich,
  };
}

// ── CUSTO FIRE DAS DESPESAS ───────────────────────────────────────────────────
// Cada euro de despesa mensal "custa" 300€ no FIRE number (regra 4%: €1/mês × 12 × 25)
// E representa X dias de independência financeira perdidos

export function calcDespesasFIRECost(realData, plan, desp) {
  const keys = Object.keys(realData).map(Number).sort((a,b)=>a-b);
  if(!keys.length) return null;

  const DESP_CATS = [
    { k:"d_renda",       l:"Renda / Prestação" },
    { k:"d_alimentacao", l:"Alimentação"        },
    { k:"d_transporte",  l:"Transporte"         },
    { k:"d_saude",       l:"Saúde / Seguros"    },
    { k:"d_lazer",       l:"Lazer"              },
    { k:"d_outros",      l:"Outros"             },
  ];

  // Médias por categoria
  const avgs = {};
  DESP_CATS.forEach(cat => {
    const vals = keys.map(k => realData[k]?.[cat.k]).filter(x=>x!=null&&x>0);
    avgs[cat.k] = vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : 0;
  });

  const fireCostPerEuro = 12 * 25; // regra 4%: €1/mês = €300 no FIRE number

  return DESP_CATS.map(cat => {
    const avg      = avgs[cat.k];
    const fireCost = avg * fireCostPerEuro;       // custo no FIRE number
    const firePct  = plan.fire_n1 > 0 ? fireCost / plan.fire_n1 * 100 : 0;
    // Dias de independência financeira que esta despesa "consome" por mês
    const fireDays = plan.fire_n1 > 0 && avg > 0
      ? (avg / (plan.fire_n1 / (12*25))) / 30
      : 0;
    return { ...cat, avg, fireCost, firePct, fireDays: +fireDays.toFixed(1) };
  }).filter(c => c.avg > 0);
}

// ── SAVINGS RATE EFFICIENCY ───────────────────────────────────────────────────
// Compara a taxa de poupança real com a taxa necessária para FIRE na data planeada

export function calcSavingsEfficiency(realData, plan, sal, desp) {
  const keys = Object.keys(realData).map(Number).sort((a,b)=>a-b);
  if(!keys.length) return null;

  // Taxa de poupança real média
  const rates = keys.map(k => {
    const v = realData[k];
    if(!v?.sal_real) return null;
    const despTotal = (v.d_alimentacao||0)+(v.d_transporte||0)+(v.d_renda||0)+(v.d_saude||0)+(v.d_lazer||0)+(v.d_outros||0);
    return v.sal_real > 0 ? (v.sal_real - despTotal) / v.sal_real : null;
  }).filter(x=>x!=null);

  const realRate = rates.length ? rates.reduce((a,b)=>a+b,0)/rates.length : null;

  // Taxa necessária: baseada no plano
  // Aproximação: save_rate médio dos primeiros meses do plano
  const planRates = plan.monthly.slice(0, 12).map(r => r.save_rate);
  const neededRate = planRates.reduce((a,b)=>a+b,0)/planRates.length;

  if(realRate == null) return null;

  const efficiency  = neededRate > 0 ? realRate / neededRate : null;
  // Margem: quanto pode relaxar ou tem de apertar por mês
  const margin      = sal * (realRate - neededRate);
  // Impacto no FIRE date: cada 1% abaixo do necessário = ~X meses de atraso
  const fireImpact  = efficiency != null && plan.ms?.fnc?.m
    ? Math.round((1 - efficiency) * plan.ms.fnc.m * 0.1)
    : null;

  return {
    realRate, neededRate, efficiency,
    margin,   // positivo = pode relaxar, negativo = tem de apertar
    fireImpact, // meses de atraso/avanço
    status: efficiency == null ? "unknown"
      : efficiency >= 1.1 ? "excellent"
      : efficiency >= 0.9 ? "on-track"
      : efficiency >= 0.7 ? "watch"
      : "critical",
  };
}

// ── SHADOW PORTFOLIO ──────────────────────────────────────────────────────────
// Custo de oportunidade: e se o capital crypto estivesse em ETF?
// Usa retorno do SXR8 aproximado (sp_ret do plano) desde a data de entrada

export function calcDespesasAnalysis(realData) {
  const keys = Object.keys(realData).map(Number).sort((a,b)=>a-b);
  if(keys.length < 1) return null;

  const CATS = [
    { k:"d_renda",       l:"Renda",        color:"#7c3aed" },
    { k:"d_alimentacao", l:"Alimentação",   color:"#00d4ff" },
    { k:"d_transporte",  l:"Transporte",    color:"#f59e0b" },
    { k:"d_saude",       l:"Saúde",         color:"#10b981" },
    { k:"d_lazer",       l:"Lazer",         color:"#f43f5e" },
    { k:"d_outros",      l:"Outros",        color:"#8b5cf6" },
  ];

  const analysis = CATS.map(cat => {
    const vals = keys.map(k => realData[k]?.[cat.k] ?? 0);
    const nonZero = vals.filter(v=>v>0);
    const avg  = nonZero.length ? nonZero.reduce((a,b)=>a+b,0)/nonZero.length : 0;
    const last = vals[vals.length-1];
    const max  = Math.max(...vals);
    const min  = nonZero.length ? Math.min(...nonZero) : 0;

    // Desvio padrão
    const variance = nonZero.length > 1
      ? nonZero.reduce((s,v)=>s+Math.pow(v-avg,2),0)/nonZero.length
      : 0;
    const std = Math.sqrt(variance);

    // Anomalia: último mês > avg + 1.5×std
    const isAnomaly = std > 0 && last > avg + 1.5*std;
    const anomalyFactor = avg > 0 ? last/avg : 1;

    return {
      ...cat, vals, avg, last, max, min, std,
      isAnomaly, anomalyFactor,
      trend: vals.length >= 2 ? vals[vals.length-1] - vals[vals.length-2] : 0,
    };
  }).filter(c => c.avg > 0 || c.last > 0);

  const totalByMonth = keys.map(k => ({
    label: mLabel(k),
    total: CATS.reduce((s,c) => s+(realData[k]?.[c.k]??0), 0),
  }));

  return { categories: analysis, totalByMonth, keys };
}

// ── ALERTS ────────────────────────────────────────────────────────────────────
// ── VALUE AT RISK (VaR 95%, 30 dias) ──────────────────────────────────────────
// Baseado na volatilidade histórica diária do portfólio total

function criarPRNG(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gerarChoques(seed, n) {
  const rnd = criarPRNG(seed);
  const z = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const u = 1 - rnd(), v = rnd(); // u em (0,1] — sem Math.log(0)
    const r = Math.sqrt(-2 * Math.log(u));
    z[i] = r * Math.cos(2 * Math.PI * v);
    if (i + 1 < n) z[i + 1] = r * Math.sin(2 * Math.PI * v);
  }
  return z;
}

export function calcMonteCarloFIRE(plan, cfg, accumRealData, realKeys, opts = {}) {
  if (typeof opts === "number") opts = { nSims: opts };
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
  // Só o FUTURO é aleatório: arranca do último mês real com S&P500 confirmado.
  const ks = (realKeys || []).map(Number).sort((a, b) => a - b);
  const ksValidas = ks.filter(k => accumRealData?.[k]?.sp != null);
  const ultimoMesReal = ksValidas.length ? ksValidas[ksValidas.length - 1] : 0;
  const horizonte = horizonteMeses != null && Number.isFinite(Number(horizonteMeses))
    ? Math.max(ultimoMesReal + 1, Math.min(meses.length, Math.round(Number(horizonteMeses))))
    : meses.length;
  const spRetAnual = cfg?.sp_ret ?? 0.10;
  const sM = volatilidadeAnual / Math.sqrt(12);
  // E[G] = exp(mu + s²/2). Aritmético: E[G] = (1+r)^(1/12). CAGR: mediana de G^12 = 1+r.
  const muLog = Math.log(1 + spRetAnual) / 12 - (modoRetorno === "cagr" ? 0 : (sM * sM) / 2);

  const spInicial = spInicialOverride != null && Number.isFinite(Number(spInicialOverride)) && Number(spInicialOverride) >= 0
    ? Number(spInicialOverride)
    : (ultimoMesReal > 0 ? accumRealData[ultimoMesReal].sp : 0);
  const passos = horizonte - ultimoMesReal;
  if (passos <= 0) return null;

  // Alvo: euros do último mês real, inflacionado desde aí (inflacaoAnual = 0 → euros de hoje).
  const alvos = new Float64Array(horizonte + 1);
  for (let m = 0; m <= horizonte; m++) {
    alvos[m] = plan.fire_n1 * Math.pow(1 + inflacaoAnual, Math.max(0, m - ultimoMesReal) / 12);
  }

  const z = gerarChoques(seed, nSims * passos);
  const concluidos = [];
  const finais = new Float64Array(nSims);

  for (let s = 0; s < nSims; s++) {
    let sp = spInicial;
    let concl = spInicial >= alvos[ultimoMesReal] ? ultimoMesReal : -1;
    const base = s * passos;
    for (let j = 0; j < passos; j++) {
      const i = ultimoMesReal + j; // meses[i] é o mês i+1
      const aporte = (meses[i]?.asp ?? 0) * fatorAporte;
      sp = (sp + aporte) * Math.exp(muLog + sM * z[base + j]);
      if (concl < 0 && sp >= alvos[i + 1]) concl = i + 1;
    }
    if (concl >= 0) concluidos.push(concl);
    finais[s] = sp;
  }
  concluidos.sort((a, b) => a - b);

  const probabilidade = concluidos.length / nSims;
  // Intervalo de Wilson a 95%
  const zc = 1.96, n = nSims;
  const den = 1 + (zc * zc) / n;
  const centro = (probabilidade + (zc * zc) / (2 * n)) / den;
  const meia = (zc * Math.sqrt((probabilidade * (1 - probabilidade)) / n + (zc * zc) / (4 * n * n))) / den;
  const ic95 = [Math.max(0, centro - meia), Math.min(1, centro + meia)];

  const toAge = m => m != null ? idadeNoMes(m) : null;
  const toDate = m => m == null ? null : mLabel(m);
  const percentil = p => {
    const idx = Math.floor(p * nSims);
    return idx < concluidos.length ? concluidos[idx] : null;
  };
  const mk = m => ({ m, age: toAge(m), date: toDate(m) });

  const ordenados = Float64Array.from(finais).sort();
  const pf = p => ordenados[Math.min(nSims - 1, Math.floor(p * nSims))];
  let acima = 0;
  for (let s = 0; s < nSims; s++) if (finais[s] >= alvos[horizonte]) acima++;

  const deflatorFim = Math.pow(1 + Math.max(0, inflacaoAnual), passos / 12);
  const p10Nom = pf(0.10);
  const p50Nom = pf(0.50);
  const p90Nom = pf(0.90);

  return {
    nSims, seed, probabilidade, ic95,
    probFinal: acima / nSims,
    p10: mk(percentil(0.10)), p50: mk(percentil(0.50)), p90: mk(percentil(0.90)),
    patrimonioFinal: { p10: p10Nom, p50: p50Nom, p90: p90Nom },
    patrimonioFinalReal: { p10: p10Nom / deflatorFim, p50: p50Nom / deflatorFim, p90: p90Nom / deflatorFim },
    alvoFinal: alvos[horizonte],
    alvoFinalReal: plan.fire_n1,
    horizonteMeses: horizonte,
    horizonteAno: meses[horizonte - 1]?.yr ?? null,
    horizonteIdade: idadeNoMes(horizonte),
    spInicial,
    deflatorFim,
    volatilidadeAnual, modoRetorno, fatorAporte, inflacaoAnual,
  };
}

// Coast FIRE: o valor que, sem mais nenhum aporte, cresce só por retorno
// composto e chega ao fire_n1 exatamente na data em que o PLANO (com aportes
// normais) o atingiria — plan.ms.fnc.m. Se o plano nunca atinge, usa o fim
// do horizonte como alvo de referência (marcado em semAlvoNoPlano).

export function calcCoastFire(plan, accumRealData, realKeys, sp_ret) {
  const horizonte = plan.monthly.length;
  const semAlvoNoPlano = !plan.ms?.fnc;
  const mesAlvo = plan.ms?.fnc?.m ?? horizonte;
  const sp_rm = Math.pow(1 + sp_ret, 1/12) - 1;
  const fire_n1 = plan.fire_n1;

  const coastNumberNoMes = m => fire_n1 / Math.pow(1 + sp_rm, Math.max(0, mesAlvo - m));

  const ks = (realKeys || []).map(Number).sort((a,b)=>a-b).filter(k => accumRealData?.[k]?.sp != null);
  const ultimoMesReal = ks.length ? ks[ks.length - 1] : 0;
  const spAtual = ultimoMesReal > 0 ? accumRealData[ultimoMesReal].sp : 0;

  const coastAtual = coastNumberNoMes(ultimoMesReal);
  const jaAtingiu = spAtual >= coastAtual;

  // Busca-se até ao FIM DO HORIZONTE, não só até mesAlvo: se estiveres atrasado
  // face ao trajeto teórico (arranque do zero), aportando exatamente o plano o
  // hiato em euros nunca fecha antes de mesAlvo (ambos compõem à mesma taxa) —
  // mas pode fechar pouco depois. Sem isto, "atraso de 1 mês" e "nunca" ficam
  // indistinguíveis.
  let mesCoast = jaAtingiu ? ultimoMesReal : null;
  if (!jaAtingiu) {
    let sp = spAtual;
    for (let i = ultimoMesReal; i < horizonte; i++) {
      const aporte = plan.monthly[i]?.asp ?? 0;
      sp = (sp + aporte) * (1 + sp_rm);
      if (sp >= coastNumberNoMes(i + 1)) { mesCoast = i + 1; break; }
    }
  }
  const atrasoFaceAoPlano = mesCoast != null && mesCoast > mesAlvo ? mesCoast - mesAlvo : 0;

  const toDate = m => m == null ? null : mLabel(m);
  const mk = m => m == null ? null : { m, idade: idadeNoMes(m), data: toDate(m) };

  return {
    spAtual, coastAtual, jaAtingiu, semAlvoNoPlano, mesAlvo, atrasoFaceAoPlano,
    dataAlvo: mk(mesAlvo), mesCoast: mk(mesCoast),
    faltaEmEuros: Math.max(0, coastAtual - spAtual),
  };
}

// Recuperar atraso: ao RITMO REAL atual (extrapolação linear do histórico,
// sem assumir composição — mesma lógica simples do calcTargetProjection),
// quanto falta aportar A MAIS por mês, dos meses que restam até à data do
// plano, para fechar o atraso e chegar ao fire_n1 na mesma data prevista.

export function calcRecuperarAtraso(accumRealData, realKeys, plan, sp_ret) {
  const ks = (realKeys || []).map(Number).sort((a,b)=>a-b).filter(k => accumRealData?.[k]?.sp != null);
  const ultimoMesReal = ks.length ? ks[ks.length - 1] : 0;
  const spAtual = ultimoMesReal > 0 ? accumRealData[ultimoMesReal].sp : 0;

  const mesAlvo = plan.ms?.fnc?.m ?? plan.monthly.length;
  const mesesRestantes = mesAlvo - ultimoMesReal;
  const fire_n1 = plan.fire_n1;
  const sp_rm = Math.pow(1 + sp_ret, 1/12) - 1;

  const projeta = extra => {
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


export function calcFatorAporteParaProbabilidade(plan, cfg, accumRealData, realKeys, probAlvo, opts = {}) {
  const { nSims = 2000, fatorMin = 0, fatorMax = 3, iteracoes = 22, ...resto } = opts;
  const avalia = f => calcMonteCarloFIRE(plan, cfg, accumRealData, realKeys, { ...resto, nSims, fatorAporte: f });

  const rMin = avalia(fatorMin), rMax = avalia(fatorMax);
  if (!rMin || !rMax) return null;
  if (rMin.probabilidade >= probAlvo) return { fator: fatorMin, resultado: rMin, saturado: "min" };
  if (rMax.probabilidade < probAlvo) return { fator: fatorMax, resultado: rMax, saturado: "max" };

  let lo = fatorMin, hi = fatorMax;
  for (let i = 0; i < iteracoes; i++) {
    const mid = (lo + hi) / 2;
    const r = avalia(mid);
    if (r.probabilidade >= probAlvo) hi = mid; else lo = mid;
  }
  const fator = hi;
  return { fator, resultado: avalia(fator), saturado: null };
}

// Grelha de sensibilidade (volatilidade × interpretação do retorno), com os
// mesmos choques aleatórios em todas as células.

export function calcMonteCarloSensibilidade(plan, cfg, accumRealData, realKeys, opts = {}) {
  const vols = opts.vols ?? [0.10, 0.16, 0.20, 0.25];
  return vols.map(v => {
    const linha = { vol: v };
    ["aritmetico", "cagr"].forEach(modo => {
      const r = calcMonteCarloFIRE(plan, cfg, accumRealData, realKeys, { ...opts, nSims: opts.nSims ?? 5000, volatilidadeAnual: v, modoRetorno: modo });
      linha[modo] = r ? { prob: r.probabilidade, p50: r.p50.date } : null;
    });
    return linha;
  });
}


export function calcLifestyleCreep(realData, paramHistory) {
  const keys = Object.keys(realData).map(Number).sort((a,b)=>a-b);
  if (keys.length < 2 || !paramHistory || paramHistory.length < 2) return null;

  const sortedRegimes = [...paramHistory].sort((a,b)=>(a.planMonthFrom||1)-(b.planMonthFrom||1));

  // Para cada par de regimes consecutivos, calcula a média real de salário e
  // despesas nos meses efectivamente registados dentro de cada regime
  const segments = sortedRegimes.map((regime, i) => {
    const from = regime.planMonthFrom || 1;
    const to = sortedRegimes[i+1]?.planMonthFrom ? sortedRegimes[i+1].planMonthFrom - 1 : Infinity;
    const monthsInSegment = keys.filter(k => k >= from && k <= to);
    if (!monthsInSegment.length) return null;

    const sals = monthsInSegment.map(k => realData[k]?.sal_real).filter(x=>x!=null);
    const desps = monthsInSegment.map(k => {
      const v = realData[k];
      const total = (v.d_alimentacao||0)+(v.d_transporte||0)+(v.d_renda||0)+(v.d_saude||0)+(v.d_lazer||0)+(v.d_outros||0);
      return total > 0 ? total : null;
    }).filter(x=>x!=null);

    return {
      label: regime.label || `Regime desde ${mLabel(from)}`,
      fromMonth: from,
      avgSal: sals.length ? sals.reduce((a,b)=>a+b,0)/sals.length : null,
      avgDesp: desps.length ? desps.reduce((a,b)=>a+b,0)/desps.length : null,
      nMonths: monthsInSegment.length,
    };
  }).filter(s => s && s.avgSal != null && s.avgDesp != null);

  if (segments.length < 2) return null;

  const comparisons = [];
  for (let i = 1; i < segments.length; i++) {
    const prev = segments[i-1], curr = segments[i];
    const salChangePct = prev.avgSal > 0 ? (curr.avgSal - prev.avgSal) / prev.avgSal : 0;
    const despChangePct = prev.avgDesp > 0 ? (curr.avgDesp - prev.avgDesp) / prev.avgDesp : 0;
    // Creep ratio: 0 = despesas não subiram nada; 1 = despesas subiram exactamente
    // o mesmo % que o salário (todo o aumento foi "consumido"); >1 = pior que isso
    const creepRatio = salChangePct !== 0 ? despChangePct / salChangePct : null;
    comparisons.push({
      from: prev.label, to: curr.label,
      salChangePct, despChangePct, creepRatio,
      isCreeping: creepRatio != null && creepRatio > 0.5,
    });
  }

  return { segments, comparisons };
}

// ── HEATMAP CATEGORIA × MÊS ───────────────────────────────────────────────────
// Grelha de desvios (real vs plano) por categoria e por mês — identifica de
// relance que categorias falham consistentemente.

export function calcCategoryHeatmap(accumRealData, plan) {
  const keys = Object.keys(accumRealData).map(Number).sort((a,b)=>a-b);
  if (!keys.length) return null;

  const CATS = [
    { k:"sp",  l:"S&P500" },
    { k:"fm",  l:"FM"     },
    { k:"car", l:"Carro"  },
    { k:"cas", l:"Casa"   },
  ];

  const rows = CATS.map(cat => {
    const cells = keys.map(m => {
      const real = accumRealData[m]?.[cat.k];
      const planned = plan.monthly[m-1]?.[cat.k];
      if (real == null || planned == null || planned === 0) return { m, label: mLabel(m), pct: null };
      const pct = (real - planned) / planned;
      return { m, label: mLabel(m), pct };
    });
    return { ...cat, cells };
  });

  return { rows, months: keys.map(m => ({ m, label: mLabel(m) })) };
}

// ── SENSIBILIDADE DO FIRE DATE ────────────────────────────────────────────────
// Quantos meses o FIRE date muda por cada 1pp de variação na taxa de poupança
// (sp_pct). Corre o plano em torno do valor actual para medir a sensibilidade
// local — não é o What-If interactivo, é uma leitura fixa "quanto vale 1pp".

export function calcFIRESensitivity(baseCfg) {
  const steps = [-2, -1, 0, 1, 2]; // pontos percentuais de sp_pct
  const results = steps.map(deltaPp => {
    const cfg = { ...baseCfg, sp_pct: Math.max(0.01, baseCfg.sp_pct + deltaPp/100) };
    const plan = runPlan(cfg);
    return {
      deltaPp,
      sp_pct: cfg.sp_pct,
      fireM: plan.ms?.fnc?.m ?? null,
      fireDate: plan.ms?.fnc?.date ?? "—",
    };
  });

  const baseline = results.find(r => r.deltaPp === 0);
  const withDeltas = results.map(r => ({
    ...r,
    monthsDiff: (baseline?.fireM != null && r.fireM != null) ? r.fireM - baseline.fireM : null,
  }));

  // Sensibilidade média: quantos meses ganha/perde por 1pp (baseado no intervalo -2..+2)
  const minus2 = withDeltas.find(r => r.deltaPp === -2);
  const plus2 = withDeltas.find(r => r.deltaPp === 2);
  const avgMonthsPerPp = (minus2?.monthsDiff != null && plus2?.monthsDiff != null)
    ? (minus2.monthsDiff - plus2.monthsDiff) / 4
    : null;

  return { results: withDeltas, avgMonthsPerPp };
}

// ── RUNWAY PROJETADO DO FM (baseado no ritmo real, não no plano) ────────────

export function calcFMProjectedRunway(accumRealData, fm_t) {
  const keys = Object.keys(accumRealData).map(Number).sort((a,b)=>a-b);
  if (keys.length < 2) return null;

  const last = accumRealData[keys[keys.length-1]];
  const first = accumRealData[keys[0]];
  if (last?.fm == null || first?.fm == null) return null;

  const monthsElapsed = keys[keys.length-1] - keys[0];
  if (monthsElapsed <= 0) return null;

  const avgMonthlyGrowth = (last.fm - first.fm) / monthsElapsed;
  const remaining = fm_t - last.fm;

  if (remaining <= 0) return { alreadyReached: true, monthsToTarget: 0, avgMonthlyGrowth };
  if (avgMonthlyGrowth <= 0) return { alreadyReached: false, monthsToTarget: null, avgMonthlyGrowth, stalled: true };

  const monthsToTarget = Math.ceil(remaining / avgMonthlyGrowth);
  return { alreadyReached: false, monthsToTarget, avgMonthlyGrowth, stalled: false };
}

// ── PREVISÃO "QUANDO TEREI X€" ────────────────────────────────────────────────
// Regressão linear simples sobre o histórico do património líquido (fm+sp+car+cas)
// para estimar em que mês um valor-alvo livre será atingido.

export function calcTargetProjection(accumRealData, targetValue) {
  const keys = Object.keys(accumRealData).map(Number).sort((a, b) => a - b);
  if (keys.length < 2) return null;

  const nwAt = (k) => {
    const d = accumRealData[k];
    if (!d) return null;
    const fm = d.fm ?? 0, sp = d.sp ?? 0, car = d.car ?? 0, cas = d.cas ?? 0;
    return fm + sp + car + cas;
  };

  const firstKey = keys[0], lastKey = keys[keys.length - 1];
  const first = nwAt(firstKey), last = nwAt(lastKey);
  if (first == null || last == null) return null;

  const monthsElapsed = lastKey - firstKey;
  if (monthsElapsed <= 0) return null;

  const avgMonthlyGrowth = (last - first) / monthsElapsed;
  const remaining = targetValue - last;

  if (remaining <= 0) {
    return { alreadyReached: true, monthsToTarget: 0, avgMonthlyGrowth, currentValue: last, targetMonth: lastKey };
  }
  if (avgMonthlyGrowth <= 0) {
    return { alreadyReached: false, monthsToTarget: null, avgMonthlyGrowth, stalled: true, currentValue: last };
  }

  const monthsToTarget = Math.ceil(remaining / avgMonthlyGrowth);
  return {
    alreadyReached: false, monthsToTarget, avgMonthlyGrowth, stalled: false,
    currentValue: last, targetMonth: lastKey + monthsToTarget,
  };
}

// ── TAXA DE ACERTO DO PLANO ───────────────────────────────────────────────────
// % de meses dentro de ±5% do previsto, por categoria, ao longo do histórico.

export function calcPlanAccuracy(accumRealData, plan) {
  const keys = Object.keys(accumRealData).map(Number).sort((a,b)=>a-b);
  if (!keys.length) return null;

  const CATS = [
    { k:"sp",  l:"S&P500" },
    { k:"fm",  l:"FM"     },
    { k:"car", l:"Carro"  },
    { k:"cas", l:"Casa"   },
  ];

  const rows = CATS.map(cat => {
    let within5 = 0, total = 0;
    keys.forEach(m => {
      const realCum = accumRealData[m]?.[cat.k];
      const planCum = plan.monthly[m - 1]?.[cat.k];
      if (realCum == null || planCum == null) return;
      const prevReal = m > 1 ? (accumRealData[m - 1]?.[cat.k] ?? 0) : 0;
      const prevPlan = m > 1 ? (plan.monthly[m - 2]?.[cat.k] ?? 0) : 0;
      const realMes = realCum - prevReal;
      const planMes = planCum - prevPlan;
      if (planMes <= 0) return;
      total++;
      if (realMes >= planMes * 0.95) within5++;
    });
    return { ...cat, within5, total, accuracyPct: total > 0 ? within5/total : null };
  }).filter(r => r.total > 0);

  if (!rows.length) return null;

  const overallAccuracy = rows.reduce((s,r)=>s+(r.accuracyPct||0),0) / rows.length;
  return { rows, overallAccuracy };
}

// ── VOLATILIDADE DO CASHFLOW LIVRE ────────────────────────────────────────────

export function calcCashflowVolatility(realData) {
  const keys = Object.keys(realData).map(Number).sort((a,b)=>a-b);
  const livres = keys.map(k => realData[k]?.livre).filter(x=>x!=null);
  if (livres.length < 2) return null;

  const avg = livres.reduce((a,b)=>a+b,0) / livres.length;
  const variance = livres.reduce((s,v)=>s+Math.pow(v-avg,2),0) / livres.length;
  const stdDev = Math.sqrt(variance);
  const coefficientOfVariation = avg !== 0 ? Math.abs(stdDev/avg) : null;

  const grade =
    coefficientOfVariation == null ? "unknown" :
    coefficientOfVariation < 0.2 ? "stable" :
    coefficientOfVariation < 0.5 ? "moderate" : "volatile";

  return { avg, stdDev, coefficientOfVariation, grade, nMonths: livres.length };
}

// ── IDADE DE REFORMA — CONTEXTO COMPARATIVO ──────────────────────────────────
// Compara a idade FIRE projectada com a idade média de reforma tradicional em
// Portugal (aprox. 66-67 anos, valor de referência, não uma API dinâmica).

export function getAlerts(realData, plan, fm_t, car_t, desp) {
  const alerts=[];
  const keys=Object.keys(realData).map(Number).sort((a,b)=>a-b);
  if(!keys.length) return alerts;
  const lastM=keys[keys.length-1], rv=realData[lastM], pr=plan.monthly[lastM-1];
  if(!rv||!pr) return alerts;
  if(rv.sp!=null&&rv.sp<pr.sp*0.95)   alerts.push({type:"warn",   icon:"📉",msg:`S&P500 abaixo do plano em ${ff(pr.sp-rv.sp)}`});
  if(rv.fm!=null&&rv.fm<desp*3)       alerts.push({type:"danger", icon:"⚠️", msg:`FM cobre só ${(rv.fm/desp).toFixed(1)}× despesas — mínimo 3×`});
  if(rv.fm!=null&&rv.fm>=fm_t)        alerts.push({type:"success",icon:"✅", msg:"Fundo de Maneio completo!"});
  if(rv.car!=null&&rv.car>=car_t)     alerts.push({type:"success",icon:"🚗", msg:"Poupança carro atingida!"});
  if(rv.livre!=null&&rv.livre<0)      alerts.push({type:"danger", icon:"🔴", msg:`Cashflow negativo em ${ff(rv.livre)}`});
  if(rv.sp!=null&&rv.sp>=plan.fire_n2)alerts.push({type:"fire",   icon:"🔥", msg:"FIRE com casa atingido!"});
  return alerts;
}
