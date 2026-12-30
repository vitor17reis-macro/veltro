// Motor de Projeção do Plano Financeiro — Veltro Pro
import {
  mLabel, idadeNoMes, MO,
  getPlanStartYear, getPlanStartMonth,
  getUserBirthYear, getUserBirthMonth,
} from "./formatters.js";

export function runPlan(cfg, realOverrides = null) {
  const {
    sal, grow, desp, sp_pct, sp_ret, crypto_m,
    crypto_until_m = 9, crypto_ret = 0,
    numFases = 4, usarAno2026 = true,
    fm_t, fm_26, fm_f1, fm_f2, fm_sub, car_t, ca_f3,
    casa_v, cs_f3, cs_f4, fire_desp, fire_desp2,
    fm_f2_thresh = 0.533, casa_obj_pct = 0.13,
    car_f1 = 0.05, car_f2 = 0.10, casa_f1 = 0.05, casa_f2 = 0.10,
    car_sub_hi = 0.60, car_sub_lo = 0.20, casa_sub_f4 = 1.00, casa_sub_f3 = 0.40,
    extraGoals = [], planStartYear = getPlanStartYear(), planStartMonth = getPlanStartMonth(),
    f1_end_m = 0, f2_end_m = 0, f3_end_m = 0,
    sal_novo = 0, sal_novo_inicio = "", salGrowthAnchorYm = "", sub_val = 0, sub_mes_1 = 7, sub_mes_2 = 12,
    birthYear = 0, horizonAge = 67,
    completedGoals = null,
  } = cfg;

  const MONTHS = birthYear > 0
    ? Math.max(120, Math.min(720, (birthYear + horizonAge - planStartYear) * 12 + (12 - planStartMonth + 1)))
    : 417;
  const resolvedAnchorStr = String(salGrowthAnchorYm || (Number(sal_novo) > 0 && sal_novo_inicio ? sal_novo_inicio : "")).trim();
  const anchorMatch = /^(\d{4})-(\d{2})$/.exec(resolvedAnchorStr);
  const rawAnchorMo = anchorMatch ? Number(anchorMatch[2]) : null;
  const validAnchor = anchorMatch && rawAnchorMo >= 1 && rawAnchorMo <= 12;
  const anchorYr = validAnchor ? Number(anchorMatch[1]) : null;
  const anchorMo = validAnchor ? rawAnchorMo : null;
  const startOffset = planStartYear * 12 + (planStartMonth - 1);
  const defaultApr26 = planStartYear === 2026 && planStartMonth === 4;
  const cs_obj  = casa_v * casa_obj_pct;
  const sp_rm   = Math.pow(1+sp_ret, 1/12)-1;
  const crp_rm  = crypto_ret > 0 ? Math.pow(1+crypto_ret, 1/12)-1 : 0;
  const fm_lim  = fm_t * fm_f2_thresh;

  const validExtraGoals = Array.isArray(extraGoals) ? extraGoals.filter(g => g && Number(g.alvo) > 0) : [];
  const extraAcc = {};
  const extraDone = {};
  validExtraGoals.forEach(g => { extraAcc[g.id] = Number(g.init) || 0; extraDone[g.id] = null; });
  const cgMap = (completedGoals && typeof completedGoals === "object") ? completedGoals : {};

  let fm=0, car=0, cas=0, sp=0, crypto=0, base_sal=sal;
  let prevFase = 1;
  const growForFase = (f) => {
    const v = cfg[`grow_f${f}`];
    return v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? grow : Number(v);
  };
  const monthly = [];

  for(let i=0; i<MONTHS; i++) {
    const m       = i+1;
    const absMonth= startOffset + i;
    const yr      = Math.floor(absMonth/12);
    const mo      = ((absMonth % 12) + 12) % 12 + 1;
    const ym      = `${yr}-${String(mo).padStart(2, "0")}`;
    const is26    = yr === 2026 && usarAno2026 && numFases === 4;
    const isSubMes = (mo === Number(sub_mes_1 || 7)) || (mo === Number(sub_mes_2 || 12));
    const isSub   = defaultApr26 ? (!(yr === 2026) && isSubMes) : ((!usarAno2026 || yr !== 2026) && isSubMes);

    const shouldGrow = anchorYr && anchorMo
      ? (yr > anchorYr && mo === anchorMo)
      : (defaultApr26 ? (mo === 4 && !(yr === 2026)) : (mo === planStartMonth));
    if (i > 0 && shouldGrow) base_sal *= (1 + growForFase(prevFase));
    if (Number(sal_novo) > 0 && sal_novo_inicio && ym === sal_novo_inicio) {
      base_sal = Number(sal_novo);
    }

    const svSub = Number(sub_val) > 0 ? Number(sub_val) : base_sal;
    const cur_sal = isSub ? base_sal + svSub : base_sal;
    const base    = base_sal;

    const curYm = `${yr}-${String(mo).padStart(2, "0")}`;
    const isGoalDone = (key) => !!(cgMap[key]?.ym && curYm > cgMap[key].ym);
    const carMet = car >= car_t || isGoalDone("car");
    const fmMet  = fm >= fm_t || isGoalDone("fm");

    let fmp = 0, carp = 0, casp = 0, fase = 1;
    const f4_base = fmMet && carMet;
    const f3v_base = fmMet && !carMet;

    if (numFases === 1) {
      fmp  = fm >= fm_t ? 0 : fm_f1;
      carp = car >= car_t ? 0 : car_f1;
      casp = cas >= cs_obj ? 0 : casa_f1;
      fase = 1;
    } else if (numFases === 2) {
      const emFase2 = f1_end_m > 0 ? (m > f1_end_m) : (fm >= fm_t);
      fmp  = emFase2 ? 0 : fm_f1;
      carp = car >= car_t ? 0 : (emFase2 ? ca_f3 : car_f1);
      casp = cas >= cs_obj ? 0 : (emFase2 ? cs_f4 : casa_f1);
      fase = emFase2 ? 2 : 1;
    } else if (numFases === 3) {
      const f1Done3 = f1_end_m > 0 ? (m > f1_end_m) : (fm >= fm_t);
      const f2Done3 = f2_end_m > 0 ? (m > f2_end_m) : (fmMet && carMet);
      const emF3 = f1Done3 && f2Done3;
      const emF2 = f1Done3 && !f2Done3;
      fmp  = (emF2 || emF3) ? 0 : fm_f1;
      carp = car >= car_t ? 0 : (emF2 ? ca_f3 : car_f1);
      casp = cas >= cs_obj ? 0 : (emF3 ? cs_f4 : emF2 ? cs_f3 : casa_f1);
      fase = emF3 ? 3 : emF2 ? 2 : 1;
    } else {
      const f1Done4 = f1_end_m > 0 ? (m > f1_end_m) : (fm >= fm_lim);
      const f2Done4 = f2_end_m > 0 ? (m > f2_end_m) : (fm >= fm_t);
      const f3Done4 = f3_end_m > 0 ? (m > f3_end_m) : (fmMet && carMet);
      const f4Cur = f1Done4 && f2Done4 && f3Done4;
      const f3Cur = f1Done4 && f2Done4 && !f3Done4;
      const f2Cur = f1Done4 && !f2Done4;
      fmp  = is26 ? fm_26 : (f3Cur||f4Cur) ? 0 : f2Cur ? fm_f2 : fm_f1;
      carp = is26 ? car_f1 : car>=car_t ? 0 : (f3Cur||f4Cur) ? ca_f3 : f2Cur ? car_f2 : car_f1;
      casp = is26 ? casa_f1 : cas>=cs_obj ? 0 : f4Cur ? cs_f4 : f3Cur ? cs_f3 : f2Cur ? casa_f2 : casa_f1;
      fase = f4Cur ? 4 : f3Cur ? 3 : f2Cur ? 2 : 1;
    }

    const usePhaseSub = (f1_end_m > 0 || f2_end_m > 0 || f3_end_m > 0) && numFases >= 2;
    const f4 = usePhaseSub ? (fase === numFases) : f4_base;
    const f3v = usePhaseSub ? (numFases === 4 ? fase === 3 : numFases === 3 ? fase === 2 : false) : f3v_base;

    let afm  = fm>=fm_t    ? 0 : base*fmp;
    let acar = car>=car_t  ? 0 : base*carp;
    let acas = cas>=cs_obj ? 0 : base*casp;
    let asp  = base*sp_pct;
    let acrp = m <= crypto_until_m ? crypto_m : 0;

    // ── Realocação de % de objetivos concluídos antecipadamente ────────────
    const reallocateContribution = (amount, target) => {
      if (amount <= 0 || !target || target === "none") return;
      if (target === "fm")  afm  += amount;
      else if (target === "car") acar += amount;
      else if (target === "cas") acas += amount;
      else if (target === "sp")  asp  += amount;
    };
    const applyReallocForGoal = (freed, cg) => {
      if (freed <= 0) return;
      const split = cg?.reallocateSplitByPhase?.[`F${fase}`];
      if (split && typeof split === "object") {
        const pctFm  = Math.max(0, Number(split.fm)  || 0);
        const pctSp  = Math.max(0, Number(split.sp)  || 0);
        const pctCas = Math.max(0, Number(split.cas) || 0);
        const pctCar = Math.max(0, Number(split.car) || 0);
        const total = pctFm + pctSp + pctCas + pctCar;
        const scale = total > 100 ? (100 / total) : 1;
        afm  += freed * (pctFm  * scale) / 100;
        asp  += freed * (pctSp  * scale) / 100;
        acas += freed * (pctCas * scale) / 100;
        acar += freed * (pctCar * scale) / 100;
        return;
      }
      reallocateContribution(freed, cg?.reallocateByPhase?.[`F${fase}`] ?? cg?.reallocateTo ?? "none");
    };
    if (isGoalDone("car") && acar > 0) {
      const freed = acar; acar = 0;
      applyReallocForGoal(freed, cgMap.car);
    }
    if (isGoalDone("fm") && afm > 0) {
      const freed = afm; afm = 0;
      applyReallocForGoal(freed, cgMap.fm);
    }
    if (isGoalDone("cas") && acas > 0) {
      const freed = acas; acas = 0;
      applyReallocForGoal(freed, cgMap.cas);
    }

    if(isSub) {
      const sv = svSub;
      if(fm<fm_t && !isGoalDone("fm"))    afm  += sv*fm_sub;
      if(car<car_t && !isGoalDone("car")) acar += sv*((f3v||f4)?car_sub_hi:car_sub_lo);
      if(cas<cs_obj && !isGoalDone("cas")) { if(f4) acas+=sv*casa_sub_f4; else if(f3v) acas+=sv*casa_sub_f3; }
    }

    let aextra = 0;
    const pctFaseKey = `pctF${fase}`;
    validExtraGoals.forEach(g => {
      const alvo = Number(g.alvo) || 0;
      const pct = Number(g[pctFaseKey] ?? g.pctMensal ?? 0) || 0;
      if (isGoalDone(g.id)) {
        if (!extraDone[g.id]) extraDone[g.id] = m;
        if (pct > 0) applyReallocForGoal(base * pct, cgMap[g.id]);
        return;
      }
      if (extraAcc[g.id] < alvo && pct > 0) {
        const contrib = Math.min(alvo - extraAcc[g.id], base * pct);
        extraAcc[g.id] += contrib;
        aextra += contrib;
        if (!extraDone[g.id] && extraAcc[g.id] >= alvo) extraDone[g.id] = m;
      }
    });
    const extraTotal = Object.values(extraAcc).reduce((s, v) => s + v, 0);

    fm     = Math.min(fm+afm,   fm_t);
    car    = Math.min(car+acar, car_t);
    cas    = Math.min(cas+acas, cs_obj);
    sp     = (sp+asp)*(1+sp_rm);
    crypto = (crypto+acrp)*(1+crp_rm);

    // ── Override com histórico real (plano "realista") ─────────────────────
    let sal_eff = cur_sal;
    let livre_ov = null;
    if (realOverrides && realOverrides[m]) {
      const ov = realOverrides[m];
      if (ov.fm  != null) fm  = ov.fm;
      if (ov.car != null) car = ov.car;
      if (ov.cas != null) cas = ov.cas;
      if (ov.sp  != null) sp  = ov.sp;
      if (ov.crypto != null) crypto = ov.crypto;
      if (ov.sal_real != null) sal_eff = ov.sal_real;
      if (ov.livre != null) livre_ov = ov.livre;
    }

    // ── Eventos de conclusão antecipada (drena contas financiadoras no mês) ─
    const completedEvents = [];
    ["fm", "car", "cas", ...validExtraGoals.map((g) => g.id)].forEach((gKey) => {
      const cg = cgMap[gKey];
      if (cg?.ym && cg.ym === curYm) {
        const fundedBy = Array.isArray(cg.fundedBy) ? cg.fundedBy : [gKey];
        const drained = {};
        fundedBy.forEach((b) => {
          const keep = Math.max(0, Number(cg.residualByBucket?.[b]) || 0);
          if (b === "fm")  { const next = Math.min(fm, keep);  drained.fm  = fm - next;  fm  = next; }
          if (b === "car") { const next = Math.min(car, keep); drained.car = car - next; car = next; }
          if (b === "cas") { const next = Math.min(cas, keep); drained.cas = cas - next; cas = next; }
          if (extraAcc[b] !== undefined) { const next = Math.min(extraAcc[b], keep); drained[b] = extraAcc[b] - next; extraAcc[b] = next; }
        });
        completedEvents.push({ key: gKey, ym: curYm, fundedBy, drained, reallocateTo: cg.reallocateTo || null });
      }
    });

    const faseDrop = (prevFase != null && fase < prevFase) ? { from: prevFase, to: fase } : null;
    prevFase = fase;

    const livre       = livre_ov != null ? livre_ov : (sal_eff - desp - afm - acar - acas - asp - acrp - aextra);
    const total_saved = afm + acar + acas + asp + acrp + aextra;
    const save_rate   = sal_eff>0 ? total_saved/sal_eff : 0;
    const rich        = fm+sp+car+cas+extraTotal;

    monthly.push({
      m, mo, yr, isSub, is26, fase, fm, car, cas, sp, crypto, livre,
      sal:sal_eff, base_sal, rich, save_rate,
      label:`${MO[mo-1]} ${yr}`,
      afm, acar, acas, asp, acrp, aextra, extraTotal, total_saved, desp,
      completedEvents: completedEvents.length > 0 ? completedEvents : null,
      faseDrop,
    });
  }

  const fire_n1 = fire_desp*12*25;
  const fire_n2 = fire_desp2*12*25;

  const toDate = r => r ? mLabel(r.m, planStartYear, planStartMonth) : "—";
  const toAge  = r => r ? idadeNoMes(r.m, getUserBirthYear(), getUserBirthMonth(), planStartYear, planStartMonth) : null;

  const msr = {
    f2entry: f1_end_m > 0 ? monthly.find(r=>r.fase>=2) : monthly.find(r=>r.fm>=fm_lim),
    fm:  monthly.find(r=>r.fm>=fm_t),
    car: monthly.find(r=>r.car>=car_t),
    cas: monthly.find(r=>r.cas>=cs_obj),
    f4:  monthly.find(r=>r.fase===4),
    fc:  monthly.find(r=>r.sp>=fire_n2),
    fnc: monthly.find(r=>r.sp>=fire_n1),
  };

  return {
    monthly, cs_obj: Math.round(cs_obj),
    fire_n1: Math.round(fire_n1),
    fire_n2: Math.round(fire_n2),
    ms: {
      ...Object.fromEntries(
        Object.entries(msr).map(([k,v])=>[k,{date:toDate(v),age:toAge(v),m:v?.m}])
      ),
      extraGoals: validExtraGoals.map(g => ({
        ...g,
        m: extraDone[g.id],
        date: extraDone[g.id] ? mLabel(extraDone[g.id], planStartYear, planStartMonth) : ">2060",
        age: extraDone[g.id] ? idadeNoMes(extraDone[g.id], getUserBirthYear(), getUserBirthMonth(), planStartYear, planStartMonth) : null,
      })),
    },
    final: monthly[MONTHS-1],
  };
}

// ── Cenários ─────────────────────────────────────────────────────────────────
// ── MOTOR COM REGIMES (HISTÓRICO DE ESTRATÉGIA) ──────────────────────────────
// Permite que os pressupostos do plano mudem ao longo do tempo: até um certo
// mês usam-se os parâmetros do regime A, a partir daí os do regime B, etc.
// `regimes`: array ordenado por `fromMonth` ascendente, cada um com todos os
// campos que `runPlan` espera + `fromMonth` (mês do plano, 1-indexed, em que
// entra em vigor). O primeiro regime deve ter fromMonth = 1.
//
// Nota de desenho: quando se muda de regime, os saldos acumulados (fm, car,
// cas, sp, crypto) continuam a partir de onde estavam — só os pressupostos
// (salário, taxas, alvos) mudam a partir daí. O salário fica FIXO dentro de
// cada regime — não há crescimento automático anual. Se o salário mudar,
// cria-se um novo regime com o novo valor (a decisão é sempre manual, nunca
// assumida pelo motor).

export function runPlanWithRegimes(regimes, realOverrides = null) {
  if (!regimes || regimes.length === 0) return null;
  const sorted = [...regimes].sort((a, b) => a.fromMonth - b.fromMonth);

  const pStartYear = sorted[0]?.planStartYear ?? getPlanStartYear();
  const pStartMonth = sorted[0]?.planStartMonth ?? getPlanStartMonth();
  const rBirthYear = Number(sorted[0]?.birthYear) || 0;
  const rHorizonAge = Number(sorted[0]?.horizonAge) || 67;
  const MONTHS = rBirthYear > 0
    ? Math.max(120, Math.min(720, (rBirthYear + rHorizonAge - pStartYear) * 12 + (12 - pStartMonth + 1)))
    : 417;
  const startOffset = pStartYear * 12 + (pStartMonth - 1);
  const defaultApr26 = pStartYear === 2026 && pStartMonth === 4;

  let fm = 0, car = 0, cas = 0, sp = 0, crypto = 0;
  let base_sal = sorted[0].sal;
  let prevFase = 1;
  let regimeIdx = 0;
  const cgMap = (sorted[0]?.completedGoals && typeof sorted[0].completedGoals === "object") ? sorted[0].completedGoals : {};
  const monthly = [];
  const extraAcc = {};
  const extraDone = {};

  for (let i = 0; i < MONTHS; i++) {
    const m = i + 1;

    // Avança para o regime seguinte se já entrámos em vigor
    while (regimeIdx < sorted.length - 1 && sorted[regimeIdx + 1].fromMonth <= m) {
      regimeIdx++;
      base_sal = sorted[regimeIdx].sal; // salário fixo do novo regime
    }
    const cfg = sorted[regimeIdx];
    const {
      sal, desp, sp_pct, sp_ret, crypto_m,
      crypto_until_m = 9, crypto_ret = 0,
      numFases = 4, usarAno2026 = true,
      fm_t, fm_26, fm_f1, fm_f2, fm_sub, car_t, ca_f3,
      casa_v, cs_f3, cs_f4, fire_desp, fire_desp2,
      fm_f2_thresh = 0.533, casa_obj_pct = 0.13,
      car_f1 = 0.05, car_f2 = 0.10, casa_f1 = 0.05, casa_f2 = 0.10,
      car_sub_hi = 0.60, car_sub_lo = 0.20, casa_sub_f4 = 1.00, casa_sub_f3 = 0.40,
      extraGoals = [], f1_end_m = 0, f2_end_m = 0, f3_end_m = 0,
      sal_novo = 0, sal_novo_inicio = "", sub_val = 0, sub_mes_1 = 7, sub_mes_2 = 12,
    } = cfg;

    const cs_obj = casa_v * casa_obj_pct;
    const sp_rm  = Math.pow(1 + sp_ret, 1/12) - 1;
    const crp_rm = crypto_ret > 0 ? Math.pow(1 + crypto_ret, 1/12) - 1 : 0;
    const fm_lim = fm_t * fm_f2_thresh;

    const absMonth = startOffset + i;
    const yr = Math.floor(absMonth/12);
    const mo = ((absMonth % 12) + 12) % 12 + 1;
    const ym = `${yr}-${String(mo).padStart(2, "0")}`;
    const is26  = yr === 2026 && usarAno2026 && numFases === 4;
    const isSubMes = (mo === Number(sub_mes_1 || 7)) || (mo === Number(sub_mes_2 || 12));
    const isSub = defaultApr26 ? (!(yr === 2026) && isSubMes) : ((!usarAno2026 || yr !== 2026) && isSubMes);

    if (Number(sal_novo) > 0 && sal_novo_inicio && ym === sal_novo_inicio) {
      base_sal = Number(sal_novo);
    }

    const svSub = Number(sub_val) > 0 ? Number(sub_val) : base_sal;
    const cur_sal = isSub ? base_sal + svSub : base_sal;
    const base = base_sal;

    let fmp = 0, carp = 0, casp = 0, fase = 1;
    const f4_base  = fm >= fm_t && car >= car_t;
    const f3v_base = fm >= fm_t && car < car_t;

    if (numFases === 1) {
      fmp  = fm >= fm_t ? 0 : fm_f1;
      carp = car >= car_t ? 0 : car_f1;
      casp = cas >= cs_obj ? 0 : casa_f1;
      fase = 1;
    } else if (numFases === 2) {
      const emFase2 = f1_end_m > 0 ? (m > f1_end_m) : (fm >= fm_t);
      fmp  = emFase2 ? 0 : fm_f1;
      carp = car >= car_t ? 0 : (emFase2 ? ca_f3 : car_f1);
      casp = cas >= cs_obj ? 0 : (emFase2 ? cs_f4 : casa_f1);
      fase = emFase2 ? 2 : 1;
    } else if (numFases === 3) {
      const f1Done3 = f1_end_m > 0 ? (m > f1_end_m) : (fm >= fm_t);
      const f2Done3 = f2_end_m > 0 ? (m > f2_end_m) : (fm >= fm_t && car >= car_t);
      const emF3 = f1Done3 && f2Done3;
      const emF2 = f1Done3 && !f2Done3;
      fmp  = (emF2 || emF3) ? 0 : fm_f1;
      carp = car >= car_t ? 0 : (emF2 ? ca_f3 : car_f1);
      casp = cas >= cs_obj ? 0 : (emF3 ? cs_f4 : emF2 ? cs_f3 : casa_f1);
      fase = emF3 ? 3 : emF2 ? 2 : 1;
    } else {
      const f1Done4 = f1_end_m > 0 ? (m > f1_end_m) : (fm >= fm_lim);
      const f2Done4 = f2_end_m > 0 ? (m > f2_end_m) : (fm >= fm_t);
      const f3Done4 = f3_end_m > 0 ? (m > f3_end_m) : (fm >= fm_t && car >= car_t);
      const f4Cur = f1Done4 && f2Done4 && f3Done4;
      const f3Cur = f1Done4 && f2Done4 && !f3Done4;
      const f2Cur = f1Done4 && !f2Done4;
      fmp  = is26 ? fm_26 : (f3Cur||f4Cur) ? 0 : f2Cur ? fm_f2 : fm_f1;
      carp = is26 ? car_f1 : car>=car_t ? 0 : (f3Cur||f4Cur) ? ca_f3 : f2Cur ? car_f2 : car_f1;
      casp = is26 ? casa_f1 : cas>=cs_obj ? 0 : f4Cur ? cs_f4 : f3Cur ? cs_f3 : f2Cur ? casa_f2 : casa_f1;
      fase = f4Cur ? 4 : f3Cur ? 3 : f2Cur ? 2 : 1;
    }

    const usePhaseSub = (f1_end_m > 0 || f2_end_m > 0 || f3_end_m > 0) && numFases >= 2;
    const f4 = usePhaseSub ? (fase === numFases) : f4_base;
    const f3v = usePhaseSub ? (numFases === 4 ? fase === 3 : numFases === 3 ? fase === 2 : false) : f3v_base;

    let afm  = fm>=fm_t    ? 0 : base*fmp;
    let acar = car>=car_t  ? 0 : base*carp;
    let acas = cas>=cs_obj ? 0 : base*casp;
    let asp  = base*sp_pct;
    let acrp = m <= crypto_until_m ? crypto_m : 0;

    // ── Realocação de % de objetivos concluídos antecipadamente ────────────
    const curYm = `${yr}-${String(mo).padStart(2, "0")}`;
    const isGoalDone = (key) => !!(cgMap[key]?.ym && curYm > cgMap[key].ym);
    const reallocateContribution = (amount, target) => {
      if (amount <= 0 || !target || target === "none") return;
      if (target === "fm")  afm  += amount;
      else if (target === "car") acar += amount;
      else if (target === "cas") acas += amount;
      else if (target === "sp")  asp  += amount;
    };
    const applyReallocForGoal = (freed, cg) => {
      if (freed <= 0) return;
      const split = cg?.reallocateSplitByPhase?.[`F${fase}`];
      if (split && typeof split === "object") {
        const pctFm  = Math.max(0, Number(split.fm)  || 0);
        const pctSp  = Math.max(0, Number(split.sp)  || 0);
        const pctCas = Math.max(0, Number(split.cas) || 0);
        const pctCar = Math.max(0, Number(split.car) || 0);
        const total = pctFm + pctSp + pctCas + pctCar;
        const scale = total > 100 ? (100 / total) : 1;
        afm  += freed * (pctFm  * scale) / 100;
        asp  += freed * (pctSp  * scale) / 100;
        acas += freed * (pctCas * scale) / 100;
        acar += freed * (pctCar * scale) / 100;
        return;
      }
      reallocateContribution(freed, cg?.reallocateByPhase?.[`F${fase}`] ?? cg?.reallocateTo ?? "none");
    };
    if (isGoalDone("car") && acar > 0) {
      const freed = acar; acar = 0;
      applyReallocForGoal(freed, cgMap.car);
    }
    if (isGoalDone("fm") && afm > 0) {
      const freed = afm; afm = 0;
      applyReallocForGoal(freed, cgMap.fm);
    }
    if (isGoalDone("cas") && acas > 0) {
      const freed = acas; acas = 0;
      applyReallocForGoal(freed, cgMap.cas);
    }

    if (isSub) {
      const sv = svSub;
      if (fm<fm_t && !isGoalDone("fm"))    afm  += sv*fm_sub;
      if (car<car_t && !isGoalDone("car")) acar += sv*((f3v||f4)?car_sub_hi:car_sub_lo);
      if (cas<cs_obj && !isGoalDone("cas")) { if(f4) acas+=sv*casa_sub_f4; else if(f3v) acas+=sv*casa_sub_f3; }
    }

    const validExtraGoals = Array.isArray(extraGoals) ? extraGoals.filter(g => g && Number(g.alvo) > 0) : [];
    let aextra = 0;
    const pctFaseKey = `pctF${fase}`;
    validExtraGoals.forEach(g => {
      if (extraAcc[g.id] === undefined) extraAcc[g.id] = Number(g.init) || 0;
      if (extraDone[g.id] === undefined) extraDone[g.id] = null;
      const alvo = Number(g.alvo) || 0;
      const pct = Number(g[pctFaseKey] ?? g.pctMensal ?? 0) || 0;
      if (isGoalDone(g.id)) {
        if (!extraDone[g.id]) extraDone[g.id] = m;
        if (pct > 0) applyReallocForGoal(base * pct, cgMap[g.id]);
        return;
      }
      if (extraAcc[g.id] < alvo && pct > 0) {
        const contrib = Math.min(alvo - extraAcc[g.id], base * pct);
        extraAcc[g.id] += contrib;
        aextra += contrib;
        if (!extraDone[g.id] && extraAcc[g.id] >= alvo) extraDone[g.id] = m;
      }
    });
    const extraTotal = Object.values(extraAcc).reduce((s, v) => s + v, 0);

    fm     = Math.min(fm+afm,   fm_t);
    car    = Math.min(car+acar, car_t);
    cas    = Math.min(cas+acas, cs_obj);
    sp     = (sp+asp)*(1+sp_rm);
    crypto = (crypto+acrp)*(1+crp_rm);

    // ── Override com histórico real (plano "realista") ─────────────────────
    let sal_eff = cur_sal;
    let livre_ov = null;
    if (realOverrides && realOverrides[m]) {
      const ov = realOverrides[m];
      if (ov.fm  != null) fm  = ov.fm;
      if (ov.car != null) car = ov.car;
      if (ov.cas != null) cas = ov.cas;
      if (ov.sp  != null) sp  = ov.sp;
      if (ov.crypto != null) crypto = ov.crypto;
      if (ov.sal_real != null) sal_eff = ov.sal_real;
      if (ov.livre != null) livre_ov = ov.livre;
    }

    const livre       = livre_ov != null ? livre_ov : (sal_eff - desp - afm - acar - acas - asp - acrp - aextra);
    const total_saved = afm + acar + acas + asp + acrp + aextra;
    const save_rate   = sal_eff>0 ? total_saved/sal_eff : 0;
    const rich        = fm+sp+car+cas+extraTotal;

    monthly.push({
      m, mo, yr, isSub, is26, fase, fm, car, cas, sp, crypto, livre,
      sal:sal_eff, base_sal, rich, save_rate,
      label:`${MO[mo-1]} ${yr}`,
      afm, acar, acas, asp, acrp, aextra, extraTotal, total_saved, desp,
      regimeIndex: regimeIdx,
    });
  }

  const lastCfg = sorted[sorted.length - 1];
  const cs_obj_final = lastCfg.casa_v * (lastCfg.casa_obj_pct ?? 0.13);
  const fire_n1 = lastCfg.fire_desp*12*25;
  const fire_n2 = lastCfg.fire_desp2*12*25;

  const toDate = r => r ? mLabel(r.m, pStartYear, pStartMonth) : "—";
  const toAge  = r => r ? idadeNoMes(r.m, getUserBirthYear(), getUserBirthMonth(), pStartYear, pStartMonth) : null;

  const validExtraFinal = Array.isArray(lastCfg.extraGoals) ? lastCfg.extraGoals.filter(g => g && Number(g.alvo) > 0) : [];

  const msr = {
    f2entry: (lastCfg.f1_end_m > 0) ? monthly.find(r=>r.fase>=2) : monthly.find(r=>r.fm>=lastCfg.fm_t*(lastCfg.fm_f2_thresh??0.533)),
    fm:  monthly.find(r=>r.fm>=lastCfg.fm_t),
    car: monthly.find(r=>r.car>=lastCfg.car_t),
    cas: monthly.find(r=>r.cas>=cs_obj_final),
    f4:  monthly.find(r=>r.fase===4),
    fc:  monthly.find(r=>r.sp>=fire_n2),
    fnc: monthly.find(r=>r.sp>=fire_n1),
  };

  return {
    monthly, cs_obj: Math.round(cs_obj_final),
    fire_n1: Math.round(fire_n1),
    fire_n2: Math.round(fire_n2),
    ms: {
      ...Object.fromEntries(
        Object.entries(msr).map(([k,v])=>[k,{date:toDate(v),age:toAge(v),m:v?.m}])
      ),
      extraGoals: validExtraFinal.map(g => ({
        ...g,
        m: extraDone[g.id],
        date: extraDone[g.id] ? mLabel(extraDone[g.id], pStartYear, pStartMonth) : ">2060",
        age: extraDone[g.id] ? idadeNoMes(extraDone[g.id], getUserBirthYear(), getUserBirthMonth(), pStartYear, pStartMonth) : null,
      })),
    },
    final: monthly[MONTHS-1],
    regimesApplied: sorted,
  };
}


export function runScenarios(baseCfg) {
  const scenarios = [
    {name:"Base",      color:"#60a5fa", cfg:{}},
    {name:"Optimista", color:"#34d399", cfg:{sp_ret:0.12,grow:0.05}},
    {name:"Pessimista",color:"#fb7185", cfg:{sp_ret:0.07,grow:0.01}},
    {name:"Sem SP500", color:"#fb923c", cfg:{sp_pct:0.05}},
  ];
  return scenarios.map(s=>{
    const plan = runPlan({...baseCfg,...s.cfg});
    return{...s, plan,
      yr10:plan.monthly[119], yr20:plan.monthly[239],
      final:plan.final, fireAge:plan.ms.fc?.age||null,
      richFinal:plan.final.rich, spFinal:plan.final.sp};
  });
}

// ── Consistency Score (FIRE-grade) ────────────────────────────────────────────

export function calcFIREDistribution(baseCfg) {
  const scenarios = [
    { name:"Pessimista", p:"P10", color:"#f43f5e", cfg:{ sp_ret:0.06, grow:0.00 } },
    { name:"Base",       p:"P50", color:"#fbbf24", cfg:{} },
    { name:"Optimista",  p:"P90", color:"#00f5d4", cfg:{ sp_ret:0.13, grow:0.05 } },
  ];

  return scenarios.map(s => {
    const plan = runPlan({...baseCfg, ...s.cfg});
    const fireRow = plan.ms?.fnc;
    const fireCasaRow = plan.ms?.fc;
    return {
      ...s,
      fireDate:     fireRow?.date  ?? "—",
      fireAge:      fireRow?.age   ?? null,
      fireM:        fireRow?.m     ?? null,
      fireCasaDate: fireCasaRow?.date ?? "—",
      fireCasaAge:  fireCasaRow?.age  ?? null,
      richFinal:    plan.final.rich,
      spFinal:      plan.final.sp,
    };
  });
}

// ── AJUSTE À INFLAÇÃO (vista paralela, nunca altera o plano nominal) ────────
// Esta função NÃO modifica nada do plano existente — só traduz os valores já
// calculados por runPlan/runPlanWithRegimes para poder de compra de hoje.
// Serve para responder "quanto vale isto realmente, e não só em euros de 2060".

export function calcInflationAdjusted(plan, inflationData = null) {
  if (!plan?.monthly?.length) return null;

  // Taxa de projecção para anos sem dados reais (média histórica do Eurostat,
  // ou 2.5% como pressuposto de segurança se a API nunca tiver respondido)
  const projectionRate = inflationData?.projectionRate ?? 0.025;
  const byYear = inflationData?.byYear || {};

  // Constrói um deflator acumulado mês a mês: para cada ano do plano, usa a
  // taxa REAL se existir no Eurostat, senão usa a taxa de projecção.
  // O ano civil de cada mês do plano é `row.yr` (já calculado por runPlan).
  const monthlyRateForYear = (yr) => {
    const real = byYear[String(yr)];
    const annualRate = real != null ? real : projectionRate;
    return Math.pow(1 + annualRate, 1/12) - 1;
  };

  let cumulativeDeflator = 1;
  let lastYr = plan.monthly[0]?.yr;
  const deflatorByMonth = {};
  for (const row of plan.monthly) {
    if (row.yr !== lastYr) lastYr = row.yr;
    cumulativeDeflator *= (1 + monthlyRateForYear(row.yr));
    deflatorByMonth[row.m] = cumulativeDeflator;
  }

  const lastRealYear = inflationData?.lastYear ?? null;

  // Série anual (1 ponto por ano) com valor nominal e valor real (poder de compra de hoje).
  const yearlySeries = [];
  const lastMonth = plan.monthly.length;
  const totalYears = Math.ceil(lastMonth / 12);
  for (let yr = 1; yr <= totalYears; yr++) {
    const idx = Math.min(yr*12, lastMonth) - 1;
    const row = plan.monthly[idx];
    if (!row) continue;
    const deflator = deflatorByMonth[row.m];
    yearlySeries.push({
      m: row.m,
      yr: row.yr,
      age: idadeNoMes(row.m),
      nominalRich: row.rich,
      realRich: row.rich / deflator,
      nominalSp: row.sp,
      realSp: row.sp / deflator,
      isProjected: lastRealYear != null && row.yr > lastRealYear,
    });
  }
  // Garante que o último ponto da série é exactamente plan.final.
  // Compara por IDADE (não por mês exacto), porque o último ponto anual e o
  // ponto final do plano podem ter meses diferentes mas cair na mesma idade
  // arredondada — nesse caso actualiza o ponto existente em vez de duplicar.
  const finalM = plan.final.m;
  const finalAge = idadeNoMes(finalM);
  const lastPoint = yearlySeries[yearlySeries.length-1];
  const finalDeflatorPoint = deflatorByMonth[finalM];

  if (!lastPoint || lastPoint.age !== finalAge) {
    yearlySeries.push({
      m: finalM,
      yr: plan.final.yr,
      age: finalAge,
      nominalRich: plan.final.rich,
      realRich: plan.final.rich / finalDeflatorPoint,
      nominalSp: plan.final.sp,
      realSp: plan.final.sp / finalDeflatorPoint,
      isProjected: lastRealYear != null && plan.final.yr > lastRealYear,
    });
  } else {
    lastPoint.m = finalM;
    lastPoint.yr = plan.final.yr;
    lastPoint.nominalRich = plan.final.rich;
    lastPoint.realRich = plan.final.rich / finalDeflatorPoint;
    lastPoint.nominalSp = plan.final.sp;
    lastPoint.realSp = plan.final.sp / finalDeflatorPoint;
  }

  const finalRow = plan.final;
  const finalDeflator = deflatorByMonth[finalRow.m];

  // FIRE numbers ajustados: quanto precisarias em euros NOMINAIS de 2060 para teres
  // o mesmo poder de compra que o fire_n1/fire_n2 representam hoje.
  const fireN1Nominal = plan.fire_n1 * finalDeflator;
  const fireN2Nominal = plan.fire_n2 * finalDeflator;

  // Taxa média efectiva usada (para mostrar na UI, informativo)
  const effectiveAvgRate = Math.pow(finalDeflator, 1/(finalRow.m/12)) - 1;

  return {
    inflationRate: effectiveAvgRate,
    projectionRate,
    lastRealYear,
    hasRealData: Object.keys(byYear).length > 0,
    source: inflationData?.source || null,
    yearlySeries,
    finalNominalRich: finalRow.rich,
    finalRealRich: finalRow.rich / finalDeflator,
    purchasingPowerLoss: 1 - (1 / finalDeflator), // % de poder de compra perdido até ao fim do plano
    fireN1Real: plan.fire_n1,               // valor "hoje" (já é o pressuposto original)
    fireN2Real: plan.fire_n2,
    fireN1NominalAtEnd: Math.round(fireN1Nominal), // o mesmo poder de compra, em euros de 2060
    fireN2NominalAtEnd: Math.round(fireN2Nominal),
  };
}

// ── ANÁLISE DE DESPESAS ───────────────────────────────────────────────────────
// Detecta anomalias e padrões nas categorias de despesa

export function calcRetirementComparison(plan) {
  const PORTUGAL_AVG_RETIREMENT_AGE = 66.5; // referência pública aproximada (Seg. Social PT)
  const fireAge = plan.ms?.fnc?.age ?? null;
  const fireCasaAge = plan.ms?.fc?.age ?? null;

  if (fireAge == null) return null;

  const yearsGainedNoHouse = PORTUGAL_AVG_RETIREMENT_AGE - fireAge;
  const yearsGainedWithHouse = fireCasaAge != null ? PORTUGAL_AVG_RETIREMENT_AGE - fireCasaAge : null;

  return {
    portugalAvgAge: PORTUGAL_AVG_RETIREMENT_AGE,
    fireAge, fireCasaAge,
    yearsGainedNoHouse,
    yearsGainedWithHouse,
  };
}

// ── SEQUENCE OF RETURNS RISK ──────────────────────────────────────────────────
// Mesmo retorno médio anualizado, mas em ordens diferentes: queda cedo vs
// queda tarde. Mostra o impacto na riqueza final apesar da média ser igual.

export function calcSequenceRisk(baseCfg, opts = null) {
  // Sequência A: queda de -30% nos primeiros 3 anos, depois recuperação normal
  // Sequência B: crescimento normal, queda de -30% nos últimos 3 anos antes do fim
  const badYears = 3;
  const shockLen = badYears * 12;
  const plan = opts?.plan || null;

  if (plan?.monthly?.length) {
    const meses = plan.monthly;
    const ks = (opts.realKeys || []).map(Number).sort((a, b) => a - b).filter(k => opts.accumRealData?.[k]?.sp != null);
    const ultimoMesReal = ks.length ? ks[ks.length - 1] : 0;
    const horizonte = opts.horizonteMeses != null && Number.isFinite(Number(opts.horizonteMeses))
      ? Math.max(ultimoMesReal + shockLen, Math.min(meses.length, Math.round(Number(opts.horizonteMeses))))
      : meses.length;
    const passos = Math.max(1, horizonte - ultimoMesReal);
    const spInicial = opts.spInicialOverride != null && Number.isFinite(Number(opts.spInicialOverride)) && Number(opts.spInicialOverride) >= 0
      ? Number(opts.spInicialOverride)
      : (ultimoMesReal > 0 ? opts.accumRealData[ultimoMesReal].sp : 0);
    const spRet = baseCfg?.sp_ret ?? 0.08;
    const monthlyRet = Math.pow(1 + spRet, 1 / 12) - 1;
    const shockMonthlyRet = Math.pow(1 - 0.30, 1 / shockLen) - 1;
    const infAnual = Math.max(0, Number(opts.inflacaoAnual) || 0);
    const deflatorFim = Math.pow(1 + infAnual, passos / 12);

    const run = (shockStartIdx) => {
      let sp = spInicial;
      for (let j = 0; j < passos; j++) {
        const i = ultimoMesReal + j;
        const asp = meses[i]?.asp ?? 0;
        const inShock = shockStartIdx != null && j >= shockStartIdx && j < shockStartIdx + shockLen;
        sp = (sp + asp) * (1 + (inShock ? shockMonthlyRet : monthlyRet));
      }
      return sp;
    };

    const spNoShock = run(null);
    const spEarlyShock = run(0);
    const spLateShock = run(Math.max(0, passos - shockLen));
    return {
      spNoShock,
      spEarlyShock,
      spLateShock,
      spNoShockReal: spNoShock / deflatorFim,
      spEarlyShockReal: spEarlyShock / deflatorFim,
      spLateShockReal: spLateShock / deflatorFim,
      earlyShockImpact: spEarlyShock - spNoShock,
      lateShockImpact: spLateShock - spNoShock,
      earlyShockPct: spNoShock > 0 ? (spEarlyShock - spNoShock) / spNoShock : null,
      lateShockPct: spNoShock > 0 ? (spLateShock - spNoShock) / spNoShock : null,
      horizonteMeses: horizonte,
      horizonteAno: meses[horizonte - 1]?.yr ?? null,
      horizonteIdade: idadeNoMes(horizonte),
      spInicial,
      deflatorFim,
    };
  }

  const MONTHS = 417;

  function runWithShock(shockStartMonth) {
    const cfg = { ...baseCfg };
    const monthlyRet = Math.pow(1 + cfg.sp_ret, 1/12) - 1;
    const shockMonthlyRet = Math.pow(1 - 0.30, 1/(badYears*12)) - 1;

    let sp = 0;
    for (let i = 0; i < MONTHS; i++) {
      const m = i + 1;
      const inShockWindow = m >= shockStartMonth && m < shockStartMonth + badYears*12;
      const asp = cfg.sal * cfg.sp_pct;
      const rate = inShockWindow ? shockMonthlyRet : monthlyRet;
      sp = (sp + asp) * (1 + rate);
    }
    return sp;
  }

  const spEarlyShock = runWithShock(1);
  const spLateShock = runWithShock(MONTHS - badYears*12 + 1);
  const spNoShock = (() => {
    const cfg = baseCfg;
    const monthlyRet = Math.pow(1 + cfg.sp_ret, 1/12) - 1;
    let sp = 0;
    for (let i = 0; i < MONTHS; i++) {
      const asp = cfg.sal * cfg.sp_pct;
      sp = (sp + asp) * (1 + monthlyRet);
    }
    return sp;
  })();

  return {
    spNoShock,
    spEarlyShock,
    spLateShock,
    earlyShockImpact: spEarlyShock - spNoShock,
    lateShockImpact: spLateShock - spNoShock,
    earlyShockPct: spNoShock > 0 ? (spEarlyShock - spNoShock)/spNoShock : null,
    lateShockPct: spNoShock > 0 ? (spLateShock - spNoShock)/spNoShock : null,
  };
}
