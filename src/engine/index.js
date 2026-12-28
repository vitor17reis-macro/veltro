// ── Formatadores ─────────────────────────────────────────────────────────────
// Símbolo de moeda cosmético (não converte valores, só troca o símbolo apresentado).
let CURRENCY_SYMBOL = "€";
export function setCurrencySymbol(sym) { CURRENCY_SYMBOL = sym || "€"; }
export const ff  = n => n == null || isNaN(n) ? "—" : `${CURRENCY_SYMBOL}${Math.round(n).toLocaleString("pt-PT")}`;
export const ff2 = n => n == null || isNaN(n) ? "—" : `${CURRENCY_SYMBOL}${Number(n).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmt = n => n >= 1e6 ? `${CURRENCY_SYMBOL}${(n/1e6).toFixed(1)}M` : n >= 1000 ? `${CURRENCY_SYMBOL}${Math.round(n/1000)}k` : `${CURRENCY_SYMBOL}${Math.round(n)}`;
let DATE_FORMAT = "DD/MM/AAAA";
export function setDateFormatPref(fmt) { DATE_FORMAT = fmt || "DD/MM/AAAA"; }
// Formata uma data ISO ("AAAA-MM-DD" ou objeto Date) de acordo com a preferência guardada.
export const fData = (dataISO) => {
  if (!dataISO) return "—";
  const d = typeof dataISO === "string" ? dataISO.slice(0, 10).split("-") : null;
  if (!d || d.length !== 3) return String(dataISO);
  const [aaaa, mm, dd] = d;
  return DATE_FORMAT === "MM/DD/AAAA" ? `${mm}/${dd}/${aaaa}` : `${dd}/${mm}/${aaaa}`;
};
export const pp  = v => `${(v*100).toFixed(1)}%`;
export const ppI = v => `${(v*100).toFixed(0)}%`;
export const f3  = n => n == null || isNaN(n) ? "—" : n.toFixed(3);
export const MO  = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

let PLAN_START_YEAR = 2026;
let PLAN_START_MONTH = 4; // 1 = Jan, 4 = Abr
export function setPlanStartPref(year, month) {
  if (year && !isNaN(year)) PLAN_START_YEAR = Number(year);
  if (month && !isNaN(month) && month >= 1 && month <= 12) PLAN_START_MONTH = Number(month);
}
export const mLabel = (m, startYear = PLAN_START_YEAR, startMonth = PLAN_START_MONTH) => {
  const t = startYear * 12 + (startMonth - 1) + (m - 1);
  return `${MO[((t % 12) + 12) % 12]} ${Math.floor(t / 12)}`;
};

// ── Motor Principal ───────────────────────────────────────────────────────────
// Idade no fim do mês m do plano. Nascimento predefinido: 17/08/2001,
// configurável no Onboarding/Preferências para qualquer utilizador.
let USER_BIRTH_YEAR = 1995;
let USER_BIRTH_MONTH = 8;
export function setBirthDatePref(year, month) {
  if (year && !isNaN(year)) USER_BIRTH_YEAR = Number(year);
  if (month && !isNaN(month)) USER_BIRTH_MONTH = Number(month);
}
export function idadeNoMes(m, birthYear = USER_BIRTH_YEAR, birthMonth = USER_BIRTH_MONTH, startYear = PLAN_START_YEAR, startMonth = PLAN_START_MONTH) {
  const t = startYear * 12 + (startMonth - 1) + m - 1;
  return Math.floor(t / 12) - birthYear - ((((t % 12) + 12) % 12) < (birthMonth - 1) ? 1 : 0);
}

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
    extraGoals = [], planStartYear = PLAN_START_YEAR, planStartMonth = PLAN_START_MONTH,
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
  const toAge  = r => r ? idadeNoMes(r.m, USER_BIRTH_YEAR, USER_BIRTH_MONTH, planStartYear, planStartMonth) : null;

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
        age: extraDone[g.id] ? idadeNoMes(extraDone[g.id], USER_BIRTH_YEAR, USER_BIRTH_MONTH, planStartYear, planStartMonth) : null,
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

  const pStartYear = sorted[0]?.planStartYear ?? PLAN_START_YEAR;
  const pStartMonth = sorted[0]?.planStartMonth ?? PLAN_START_MONTH;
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
  const toAge  = r => r ? idadeNoMes(r.m, USER_BIRTH_YEAR, USER_BIRTH_MONTH, pStartYear, pStartMonth) : null;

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
        age: extraDone[g.id] ? idadeNoMes(extraDone[g.id], USER_BIRTH_YEAR, USER_BIRTH_MONTH, pStartYear, pStartMonth) : null,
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
export function calcShadowPortfolio(portfolio_posicoes, sp_ret) {
  if(!portfolio_posicoes?.length) return null;

  const cryptos  = portfolio_posicoes.filter(p => p.categoria === "Crypto");
  const etfs     = portfolio_posicoes.filter(p => p.categoria === "ETF");

  if(!cryptos.length) return null;

  const totalInvested = cryptos.reduce((s,p) => s + p.precoMedio*p.quantidade, 0);
  const totalCurrent  = cryptos.reduce((s,p) => s + p.precoActual*p.quantidade, 0);
  const cryptoPL      = totalCurrent - totalInvested;
  const cryptoPLPct   = totalInvested > 0 ? cryptoPL/totalInvested*100 : 0;

  // Estimativa do retorno ETF no mesmo período
  // Assumindo ~14 meses desde entrada média (baseado nos IDs ~ Nov 2023)
  const monthsHeld    = 14;
  const etfReturn     = Math.pow(1 + sp_ret, monthsHeld/12) - 1;
  const etfHypothetical = totalInvested * (1 + etfReturn);
  const opportunityCost = etfHypothetical - totalCurrent;

  // Concentração de risco crypto
  const totalPortfolio = portfolio_posicoes.reduce((s,p)=>s+p.precoActual*p.quantidade,0);
  const cryptoConcentration = totalPortfolio > 0 ? totalCurrent/totalPortfolio*100 : 0;

  return {
    totalInvested, totalCurrent,
    cryptoPL, cryptoPLPct,
    etfHypothetical, opportunityCost,
    cryptoConcentration,
    monthsHeld,
    // Activo mais afundado
    worstAsset: cryptos
      .map(p => ({
        nome: p.nome,
        pl: (p.precoActual-p.precoMedio)*p.quantidade,
        pct: p.precoMedio>0?(p.precoActual-p.precoMedio)/p.precoMedio*100:0
      }))
      .sort((a,b)=>a.pct-b.pct)[0],
  };
}

// ── MAX DRAWDOWN ──────────────────────────────────────────────────────────────
export function calcMaxDrawdown(portfolio_historico) {
  if(!portfolio_historico?.length || portfolio_historico.length < 2) return null;

  const vals = portfolio_historico.map(h => (Number.isFinite(Number(h.twrIndex)) && Number(h.twrIndex) > 0 ? Number(h.twrIndex) : Number(h.valor) || 0));
  let maxDD = 0, peak = vals[0], peakIdx = 0, troughIdx = 0, ddStart = 0, ddEnd = 0;

  for(let i=1; i<vals.length; i++){
    if(vals[i] > peak){ peak=vals[i]; peakIdx=i; }
    const dd = peak > 0 ? (vals[i]-peak)/peak*100 : 0;
    if(dd < maxDD){ maxDD=dd; troughIdx=i; ddStart=peakIdx; ddEnd=i; }
  }

  // Volatilidade: desvio padrão dos retornos diários
  const returns = [];
  for(let i=1; i<vals.length; i++){
    if(vals[i-1]>0) returns.push((vals[i]-vals[i-1])/vals[i-1]);
  }
  const meanR = returns.reduce((a,b)=>a+b,0)/returns.length;
  const variance = returns.reduce((s,r)=>s+Math.pow(r-meanR,2),0)/returns.length;
  const volatility = Math.sqrt(variance)*100;

  // Recovery: dias estimados para recuperar ao peak
  const current = vals[vals.length-1];
  const peakVal = vals[ddStart];
  const daysToRecovery = current < peakVal
    ? (meanR > 0 ? Math.round(Math.log(peakVal/current) / Math.log(1+meanR)) : null)
    : 0;

  return {
    maxDD: +maxDD.toFixed(2),
    peakValue: peakVal,
    troughValue: vals[ddEnd],
    peakDate:   portfolio_historico[ddStart]?.data,
    troughDate: portfolio_historico[ddEnd]?.data,
    currentValue: current,
    volatility: +volatility.toFixed(2),
    daysToRecovery,
    isInDrawdown: current < peakVal,
  };
}

// ── FIRE DATE DISTRIBUTION (3 cenários) ──────────────────────────────────────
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
export function calcVaR(portfolio_historico, totalCurrent) {
  if (!portfolio_historico?.length || portfolio_historico.length < 5) return null;

  // Usa twrIndex quando disponível (imune a aportes/resgates) com fallback para valor
  const vals = portfolio_historico.map(h => (Number.isFinite(Number(h.twrIndex)) && Number(h.twrIndex) > 0 ? Number(h.twrIndex) : Number(h.valor) || 0));
  const returns = [];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i-1] > 0) returns.push((vals[i]-vals[i-1])/vals[i-1]);
  }
  if (returns.length < 4) return null;

  const mean = returns.reduce((a,b)=>a+b,0) / returns.length;
  const variance = returns.reduce((s,r)=>s+Math.pow(r-mean,2),0) / returns.length;
  const dailyVol = Math.sqrt(variance);

  // VaR 95% (z=1.645), escalado para 30 dias e limitado a 100% do capital (perda máxima física)
  const z = 1.645;
  const var30dPct = Math.min(1, z * dailyVol * Math.sqrt(30));
  const var30dEur = Math.min(totalCurrent, totalCurrent * var30dPct);

  return {
    dailyVol: +(dailyVol*100).toFixed(2),
    var30dPct: +(var30dPct*100).toFixed(2),
    var30dEur: Math.round(var30dEur),
    confidence: 95,
  };
}

// ── TEMPO DE RECUPERAÇÃO HISTÓRICO ────────────────────────────────────────────
// Quantos dias o portfólio demorou a recuperar do seu maior drawdown histórico
export function calcRecoveryTime(portfolio_historico) {
  if (!portfolio_historico?.length || portfolio_historico.length < 3) return null;

  const vals = portfolio_historico.map(h => h.valor);
  let peak = vals[0], peakIdx = 0, troughIdx = 0, maxDD = 0;

  for (let i = 1; i < vals.length; i++) {
    if (vals[i] > peak) { peak = vals[i]; peakIdx = i; }
    const dd = peak > 0 ? (vals[i]-peak)/peak : 0;
    if (dd < maxDD) { maxDD = dd; troughIdx = i; }
  }

  // A partir do trough, encontrar o primeiro ponto que recupera ao peak anterior
  const peakVal = vals[peakIdx];
  let recoveryIdx = null;
  for (let i = troughIdx+1; i < vals.length; i++) {
    if (vals[i] >= peakVal) { recoveryIdx = i; break; }
  }

  const troughDate = portfolio_historico[troughIdx]?.data;
  const peakDate = portfolio_historico[peakIdx]?.data;
  const recoveryDate = recoveryIdx != null ? portfolio_historico[recoveryIdx]?.data : null;

  const daysToRecover = recoveryDate
    ? Math.round((new Date(recoveryDate) - new Date(troughDate)) / 86400000)
    : null;

  const daysSinceTrough = !recoveryDate
    ? Math.round((new Date(portfolio_historico[portfolio_historico.length-1].data) - new Date(troughDate)) / 86400000)
    : null;

  return {
    maxDDPct: +(maxDD*100).toFixed(2),
    peakDate, troughDate, recoveryDate,
    daysToRecover,
    daysSinceTrough,
    stillRecovering: !recoveryDate && vals[vals.length-1] < peakVal,
  };
}

// ── CORRELAÇÃO CRYPTO-A-CRYPTO ────────────────────────────────────────────────
// Usa as variações 24h (change24) como proxy de movimento conjunto
// Numa janela maior seria ideal, mas com os dados disponíveis usamos uma
// matriz de "co-movimento" simplificada baseada na direção e magnitude do change24
export function calcCorrelationMatrix(portfolio_posicoes) {
  const cryptos = (portfolio_posicoes || []).filter(p => p.categoria === "Crypto" && p.change24 != null);
  if (cryptos.length < 2) return null;

  // Sem histórico diário por activo, aproximamos correlação usando sinal e magnitude
  // do change24 — ativos que sobem/caem juntos com magnitude semelhante = correlação alta
  const matrix = cryptos.map(a => ({
    nome: a.nome,
    correlations: cryptos.map(b => {
      if (a.nome === b.nome) return 1;
      const sameDirection = (a.change24 >= 0) === (b.change24 >= 0);
      const magDiff = Math.abs(Math.abs(a.change24) - Math.abs(b.change24));
      // Score simplificado: mesma direção e magnitude parecida = alta correlação
      let corr = sameDirection ? 1 - Math.min(magDiff / 20, 0.8) : -1 + Math.min(magDiff / 20, 0.8);
      return +corr.toFixed(2);
    }),
  }));

  // Correlação média do portfólio (excluindo diagonal)
  let sum = 0, count = 0;
  matrix.forEach((row, i) => row.correlations.forEach((c, j) => {
    if (i !== j) { sum += c; count++; }
  }));
  const avgCorrelation = count > 0 ? sum / count : 0;

  const diversificationIllusion = avgCorrelation > 0.6;

  return {
    matrix, names: cryptos.map(c => c.nome),
    avgCorrelation: +avgCorrelation.toFixed(2),
    diversificationIllusion,
  };
}

// ── FIRE CONTRIBUTION SCORE POR ATIVO ────────────────────────────────────────
// Quanto cada posição ajudou ou atrasou o FIRE, comparado a estar em ETF S&P500
export function calcFIREContribution(portfolio_posicoes, sp_ret, fire_n1) {
  if (!portfolio_posicoes?.length) return null;

  const monthsHeld = 14; // aproximação: tempo médio desde entrada
  const etfReturn = Math.pow(1 + sp_ret, monthsHeld/12) - 1;

  return portfolio_posicoes.map(p => {
    const invested = p.precoMedio * p.quantidade;
    const current  = p.precoActual * p.quantidade;
    const pl       = current - invested;

    // Valor hipotético se tivesse ficado em ETF desde a entrada
    const etfHypothetical = invested * (1 + etfReturn);
    const fireContribution = current - etfHypothetical; // €
    const fireMonthsImpact = fire_n1 > 0
      ? (fireContribution / fire_n1) * 417 // proporção do plano total em meses
      : 0;

    return {
      nome: p.nome, ticker: p.ticker, categoria: p.categoria,
      invested, current, pl,
      etfHypothetical,
      fireContribution,
      fireMonthsImpact: +fireMonthsImpact.toFixed(1),
      isHelping: fireContribution >= 0,
    };
  }).sort((a,b) => a.fireContribution - b.fireContribution); // piores primeiro
}

// ── CORE vs SATÉLITE ──────────────────────────────────────────────────────────
// Classifica o portfólio entre "Core" (ETF, caminho FIRE) e "Satélite" (especulativo)
export function calcCoreVsSatellite(portfolio_posicoes) {
  if (!portfolio_posicoes?.length) return null;

  const CORE_CATS = ["ETF", "Acoes"];
  let coreVal = 0, satelliteVal = 0;

  portfolio_posicoes.forEach(p => {
    const val = p.precoActual * p.quantidade;
    if (CORE_CATS.includes(p.categoria)) coreVal += val;
    else satelliteVal += val;
  });

  const total = coreVal + satelliteVal;
  const satellitePct = total > 0 ? (satelliteVal/total)*100 : 0;
  const corePct = total > 0 ? (coreVal/total)*100 : 0;

  // Regra clássica: satélite não devia exceder 20-30%
  const RECOMMENDED_MAX_SATELLITE = 30;
  const isOverSatellite = satellitePct > RECOMMENDED_MAX_SATELLITE;
  const excessPct = isOverSatellite ? satellitePct - RECOMMENDED_MAX_SATELLITE : 0;
  const excessEur = total * (excessPct/100);

  return {
    coreVal, satelliteVal, total,
    corePct: +corePct.toFixed(1),
    satellitePct: +satellitePct.toFixed(1),
    isOverSatellite,
    excessPct: +excessPct.toFixed(1),
    excessEur: Math.round(excessEur),
    recommendedMax: RECOMMENDED_MAX_SATELLITE,
  };
}

// ── POSIÇÃO A PARTIR DE TRANSAÇÕES ─────────────────────────────────────────
// Deriva quantidade e preço médio ponderado a partir do histórico de compras/vendas.
// Vendas reduzem a quantidade mantendo o custo médio das unidades restantes.
// ── Simulação de Monte Carlo para a data FIRE (#66) ─────────────────────────
// Gera N trajetórias aleatórias de retorno mensal do S&P500 (distribuição
// normal via transformação Box-Muller, sem dependências externas), aplicadas
// ao mesmo calendário de aportes já calculado pelo plano determinístico.
// Só o S&P500 é tratado como estocástico — FM/Carro/Casa são poupança pura,
// sem risco de mercado no modelo actual, por isso mantêm-se determinísticos.
// Devolve a probabilidade de atingir o FIRE number dentro do horizonte do
// plano (primeira passagem) e os meses dos percentis 10/50/90 calculados sobre
// TODAS as simulações (trajectórias que não concluem contam como "infinito").
//
// v2 — robustez:
//  · PRNG com semente (mulberry32): resultados reproduzíveis e comparações
//    entre cenários com os mesmos choques (sem ruído amostral entre cenários).
//  · Retornos lognormais (nunca abaixo de -100%), com dois modos:
//      "aritmetico": sp_ret é o retorno médio esperado (mediana composta menor)
//      "cagr":       sp_ret é o crescimento composto (mediana = plano)
//  · Intervalo de confiança 95% (Wilson) da probabilidade.
//  · Probabilidade "no fim do horizonte" (sem primeira passagem) e distribuição
//    do património final.
//  · fatorAporte (stress de aportes) e inflacaoAnual (alvo em euros nominais).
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

// Impacto fiscal (estimativa): FIFO por posição, aplicando a exclusão por
// detenção (ações/ETF, Lei 31/2024: 0/10/20/30% de exclusão a 2/5/8 anos) ou
// a isenção a 365 dias (cripto). NÃO é aconselhamento fiscal — não trata
// englobamento obrigatório (>último escalão + <365 dias), perdas de anos
// anteriores, nem casos especiais (herança, fracionamento).
const DIA_MS = 24 * 60 * 60 * 1000;
function diasEntreDatas(d1, d2) { return Math.round((new Date(d2) - new Date(d1)) / DIA_MS); }

const STABLECOINS_FISCAL = ["USDC", "USDT", "DAI", "TUSD", "FDUSD", "EURC", "PYUSD"];
function regimeFiscalCategoria(pos) {
  const base = String(pos.ticker || "").split("-")[0].toUpperCase();
  return (pos.categoria === "Crypto" || STABLECOINS_FISCAL.includes(base)) ? "Crypto" : pos.categoria;
}

function taxaEfetivaFiscal(categoria, dias) {
  if (categoria === "Crypto") return dias >= 365 ? 0 : 0.28;
  const anos = dias / 365;
  if (anos >= 8) return 0.196;
  if (anos >= 5) return 0.224;
  if (anos > 2) return 0.252;
  return 0.28;
}

export function calcImpactoFiscal(portfolio_posicoes, ano) {
  const vendasDoAno = [];
  let totalGanho = 0, totalImposto = 0, trocasIgnoradas = 0;

  (portfolio_posicoes || []).forEach(pos => {
    const txs = [...(pos.transacoes || [])].sort((a,b) => (a.data||"").localeCompare(b.data||""));
    let lotes = [];
    txs.forEach(t => {
      const q = Number(t.quantidade) || 0, p = Number(t.preco) || 0;
      if (t.tipo === "compra") {
        lotes.push({ data: t.data, quantidade: q, custoUnitario: p, inicial: /migra/i.test(String(t.nota || "")) });
      } else if (t.tipo === "ajuste") {
        if (q > 0) {
          lotes.push({ data: t.data, quantidade: q, custoUnitario: 0 });
        } else if (lotes.length) {
          let falta = -q;
          for (let i = lotes.length - 1; i >= 0 && falta > 0; i--) {
            const consumo = Math.min(lotes[i].quantidade, falta);
            lotes[i].quantidade -= consumo;
            falta -= consumo;
          }
          lotes = lotes.filter(l => l.quantidade > 1e-9);
        }
      } else if (t.tipo === "venda") {
        let restante = q;
        const lotesConsumidos = [];
        while (restante > 1e-9 && lotes.length) {
          const lote = lotes[0];
          const consumo = Math.min(lote.quantidade, restante);
          const dias = diasEntreDatas(lote.data, t.data);
          const ganho = (p - lote.custoUnitario) * consumo;
          const taxa = taxaEfetivaFiscal(regimeFiscalCategoria(pos), dias);
          const imposto = Math.max(0, ganho) * taxa;
          lotesConsumidos.push({ dataLote: lote.data, quantidade: consumo, custoUnitario: lote.custoUnitario, dias, taxa, ganho, imposto, inicial: !!lote.inicial });
          lote.quantidade -= consumo;
          restante -= consumo;
          if (lote.quantidade <= 1e-9) lotes.shift();
        }
        const ehTroca = /troca/i.test(String(t.nota || ""));
        if (ehTroca && (t.data || "").slice(0,4) === String(ano)) trocasIgnoradas++;
        if (!ehTroca && (t.data || "").slice(0,4) === String(ano)) {
          const ganhoTotal = lotesConsumidos.reduce((s,l)=>s+l.ganho, 0);
          const impostoTotal = lotesConsumidos.reduce((s,l)=>s+l.imposto, 0);
          vendasDoAno.push({ pos: pos.nome, ticker: pos.ticker, data: t.data, quantidade: q, preco: p, lotesConsumidos, ganhoTotal, impostoTotal });
          totalGanho += ganhoTotal;
          totalImposto += impostoTotal;
        }
      }
    });
  });

  return { ano, vendasDoAno, totalGanho, totalImposto, trocasIgnoradas, taxaEfetivaMedia: totalGanho > 0 ? totalImposto / totalGanho : 0 };
}

// Solver: encontra o fatorAporte que dá a probabilidade-alvo, por bisecção.
// Com a MESMA semente em todas as avaliações, a probabilidade é monótona não-
// decrescente em fatorAporte (mais aporte nunca atrasa uma trajectória), por
// isso a bisecção converge sem ruído amostral entre iterações.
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

export function calcPosicaoFromTransacoes(transacoes) {
  if (!transacoes?.length) return { quantidade: 0, precoMedio: 0 };
  const ordenadas = [...transacoes].sort((a, b) => (a.data || "").localeCompare(b.data || ""));
  let qtd = 0, custoTotal = 0;
  ordenadas.forEach(t => {
    const q = Number(t.quantidade) || 0;
    const p = Number(t.preco) || 0;
    if (t.tipo === "venda") {
      const custoMedioAtual = qtd > 0 ? custoTotal / qtd : 0;
      qtd = Math.max(0, qtd - q);
      custoTotal = Math.max(0, custoTotal - custoMedioAtual * q);
    } else if (t.tipo === "ajuste") {
      // Correção de quantidade (arredondamentos, fees em espécie, dust) — não
      // é uma compra/venda real, por isso não mexe no custo total investido.
      // "quantidade" aqui é um delta com sinal (pode ser negativo).
      qtd = Math.max(0, qtd + q);
    } else if (t.tipo === "dividendo" || t.tipo === "dividend") {
      // Dividendos são rendimentos de capitais (Cat. E) e não alteram quantidade nem custo de aquisição.
    } else {
      qtd += q;
      custoTotal += q * p;
    }
  });
  return { quantidade: qtd, precoMedio: qtd > 0 ? custoTotal / qtd : 0 };
}

// ── MAIS-VALIAS REALIZADAS (para IRS) ──────────────────────────────────────
// Percorre as transações de cada ativo cronologicamente, mantendo o custo médio,
// e regista o ganho/perda de cada venda ocorrida no ano indicado.
export function calcMaisValiasRealizadas(portfolio_posicoes, ano) {
  const resultado = [];
  (portfolio_posicoes || []).forEach(pos => {
    const txs = [...(pos.transacoes || [])].sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    let qtd = 0, custoTotal = 0;
    txs.forEach(t => {
      const q = Number(t.quantidade) || 0;
      const p = Number(t.preco) || 0;
      if (t.tipo === "venda") {
        const custoMedio = qtd > 0 ? custoTotal / qtd : 0;
        const ganho = (p - custoMedio) * q;
        // Trocas crypto-to-crypto (ex: USDC/EURC trocado por Bitcoin ou outro ativo)
        // não constituem facto tributário de alienação onerosa em sede de IRS português
        const isTrocaCrypto = (t.nota || "").toLowerCase().startsWith("troca");
        if ((t.data || "").slice(0, 4) === String(ano) && !isTrocaCrypto) {
          resultado.push({ data: t.data, nome: pos.nome, ticker: pos.ticker, quantidade: q, custoMedio, precoVenda: p, ganho });
        }
        qtd = Math.max(0, qtd - q);
        custoTotal = Math.max(0, custoTotal - custoMedio * q);
      } else if (t.tipo === "ajuste") {
        qtd = Math.max(0, qtd + q);
      } else {
        qtd += q;
        custoTotal += q * p;
      }
    });
  });
  return resultado.sort((a, b) => (a.data || "").localeCompare(b.data || ""));
}

// ── REBALANCEAMENTO SUGERIDO ───────────────────────────────────────────────
// Compara alocação atual por categoria com alvos definidos pelo utilizador
// e calcula quanto comprar/vender de cada categoria para bater o alvo.
export function calcRebalanceamento(portfolio_posicoes, alvos) {
  if (!portfolio_posicoes?.length || !alvos) return null;

  const total = portfolio_posicoes.reduce((s, p) => s + p.precoActual * p.quantidade, 0);
  if (total <= 0) return null;

  const porCategoria = {};
  portfolio_posicoes.forEach(p => {
    const val = p.precoActual * p.quantidade;
    porCategoria[p.categoria] = (porCategoria[p.categoria] || 0) + val;
  });

  const categorias = [...new Set([...Object.keys(porCategoria), ...Object.keys(alvos)])];

  const linhas = categorias.map(cat => {
    const atualVal = porCategoria[cat] || 0;
    const atualPct = (atualVal / total) * 100;
    const alvoPct = Number(alvos[cat]) || 0;
    const alvoVal = total * (alvoPct / 100);
    const delta = alvoVal - atualVal;
    return {
      categoria: cat,
      atualVal, alvoVal, delta,
      atualPct: +atualPct.toFixed(1),
      alvoPct: +alvoPct.toFixed(1),
      deltaPct: +(alvoPct - atualPct).toFixed(1),
    };
  }).sort((a, b) => b.atualVal - a.atualVal);

  const somaAlvo = Object.values(alvos).reduce((s, v) => s + (Number(v) || 0), 0);

  return { total, linhas, somaAlvo: +somaAlvo.toFixed(1), somaAlvoValida: Math.abs(somaAlvo - 100) < 0.5 };
}

// ── BREAKEVEN PONDERADO PELO TEMPO ────────────────────────────────────────────
// Quantos meses, ao ritmo actual de aportes, até a posição total estar no verde
export function calcBreakevenTimeline(portfolio_posicoes, monthlyContribution) {
  if (!portfolio_posicoes?.length) return null;

  const totalInvested = portfolio_posicoes.reduce((s,p)=>s+p.precoMedio*p.quantidade,0);
  const totalCurrent  = portfolio_posicoes.reduce((s,p)=>s+p.precoActual*p.quantidade,0);
  const gap = totalInvested - totalCurrent; // quanto falta para break-even

  if (gap <= 0) return { alreadyPositive: true, gap: 0, monthsToBreakeven: 0 };
  if (!monthlyContribution || monthlyContribution <= 0) {
    return { alreadyPositive: false, gap: Math.round(gap), monthsToBreakeven: null };
  }

  // Assumindo que o aporte mensal entra a preço actual médio (sem valorização)
  const monthsToBreakeven = Math.ceil(gap / monthlyContribution);

  return {
    alreadyPositive: false,
    gap: Math.round(gap),
    monthsToBreakeven,
    totalInvested, totalCurrent,
  };
}

// ── SKEWNESS / DISTRIBUIÇÃO DE P&L ───────────────────────────────────────────
export function calcPLDistribution(portfolio_posicoes) {
  if (!portfolio_posicoes?.length) return null;

  const withPL = portfolio_posicoes.map(p => {
    const invested = p.precoMedio * p.quantidade;
    const current  = p.precoActual * p.quantidade;
    return { nome: p.nome, pl: current-invested, pct: invested>0?(current-invested)/invested*100:0, current };
  });

  const winners = withPL.filter(p => p.pl >= 0).sort((a,b)=>b.pl-a.pl);
  const losers  = withPL.filter(p => p.pl < 0).sort((a,b)=>a.pl-b.pl);

  const totalWinnersPL = winners.reduce((s,p)=>s+p.pl,0);
  const totalLosersPL  = losers.reduce((s,p)=>s+p.pl,0);

  const topLosers  = losers.slice(0,3);
  const topWinners = winners.slice(0,3);
  const topLosersWeight = topLosers.reduce((s,p)=>s+Math.abs(p.pl),0);
  const topWinnersWeight = topWinners.reduce((s,p)=>s+p.pl,0);

  return {
    nWinners: winners.length, nLosers: losers.length,
    totalWinnersPL, totalLosersPL,
    topLosers, topWinners,
    // "A maior posição perdedora pesa mais que as N maiores ganhadoras juntas"
    worstOutweighsBest: losers.length>0 && winners.length>0 && Math.abs(losers[0].pl) > topWinnersWeight,
    worstLoser: losers[0] || null,
    bestWinner: winners[0] || null,
  };
}

// ── EFFICIENT FRONTIER SIMPLIFICADO ──────────────────────────────────────────
// 4 pontos: 100% ETF, 100% Crypto, 50/50, alocação actual
export function calcEfficientFrontier(portfolio_posicoes, portfolio_historico, sp_ret) {
  if (!portfolio_posicoes?.length) return null;

  let cryptoVal = 0;
  let etfVal = 0;
  let acoesVal = 0;
  let obrigVal = 0;
  let outroVal = 0;
  for (const p of portfolio_posicoes) {
    const v = Math.max(0, (Number(p.precoActual) || 0) * (Number(p.quantidade) || 0));
    const cat = String(p.classe || p.categoria || "Outro").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (cat.includes("crypto") || cat.includes("cripto")) cryptoVal += v;
    else if (cat.includes("etf")) etfVal += v;
    else if (cat.includes("acao") || cat.includes("acoes") || cat.includes("stock")) acoesVal += v;
    else if (cat.includes("obrig") || cat.includes("bond") || cat.includes("certific")) obrigVal += v;
    else outroVal += v;
  }
  const total = cryptoVal + etfVal + acoesVal + obrigVal + outroVal;
  const etfReturn = Number.isFinite(Number(sp_ret)) ? Number(sp_ret) : 0.08;

  // Volatilidade de referência por classe (não atribuir volatilidade de carteira 100% ETF à classe Crypto)
  const etfVol = 0.15;
  const acoesVol = 0.22;
  const obrigVol = 0.06;
  const outroVol = 0.12;
  let cryptoVol = 0.65;
  if (total > 0 && cryptoVal / total >= 0.7 && portfolio_historico?.length > 5) {
    const vals = portfolio_historico.map(h => (Number.isFinite(Number(h.twrIndex)) && Number(h.twrIndex) > 0 ? Number(h.twrIndex) : Number(h.valor) || 0));
    const returns = [];
    for (let i = 1; i < vals.length; i++) if (vals[i - 1] > 0) returns.push((vals[i] - vals[i - 1]) / vals[i - 1]);
    if (returns.length > 0) {
      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / returns.length;
      const calcVol = Math.sqrt(variance) * Math.sqrt(252);
      if (Number.isFinite(calcVol) && calcVol >= 0.35 && calcVol <= 1.5) cryptoVol = calcVol;
    }
  }

  const currentRisk = total > 0
    ? (cryptoVal * cryptoVol + etfVal * etfVol + acoesVal * acoesVol + obrigVal * obrigVol + outroVal * outroVol) / total
    : 0;
  const currentRet = total > 0
    ? (cryptoVal * 0.15 + etfVal * etfReturn + acoesVal * (etfReturn + 0.01) + obrigVal * 0.035 + outroVal * 0.04) / total
    : 0;

  const points = [
    { label: "100% ETF",    risk: etfVol,    return: etfReturn, color: "#b000ff" },
    { label: "100% Crypto", risk: cryptoVol, return: 0.15,      color: "#ff5500" },
    { label: "50/50",       risk: (etfVol + cryptoVol) / 2 * 0.85, return: (etfReturn + 0.15) / 2, color: "#fbbf24" },
    { label: "Atual",       risk: currentRisk, return: currentRet, color: "#00f5d4", isCurrent: true },
  ];

  return {
    points,
    cryptoPct: total > 0 ? (cryptoVal / total) * 100 : 0,
    etfPct: total > 0 ? (etfVal / total) * 100 : 0,
    acoesPct: total > 0 ? (acoesVal / total) * 100 : 0,
    obrigPct: total > 0 ? (obrigVal / total) * 100 : 0,
  };
}

// ── LIFESTYLE CREEP TRACKER ───────────────────────────────────────────────────
// Quando o salário sobe (regimes), as despesas sobem na mesma proporção?
// Compara a variação % do salário real médio entre os regimes com a variação
// % das despesas reais médias no mesmo período — revela se o aumento de vida
// está a "comer" o aumento de rendimento.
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

export * from "./pensoesPT.js";
