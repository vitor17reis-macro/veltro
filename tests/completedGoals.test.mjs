import test from "node:test";
import assert from "node:assert/strict";
import { runPlan } from "../src/engine/index.js";

const BASE_MOCK_CFG = {
  sal: 1500,
  grow: 0.02,
  desp: 600,
  sp_pct: 0.10,
  sp_ret: 0.07,
  crypto_m: 0,
  crypto_until_m: 0,
  crypto_ret: 0,
  numFases: 4,
  usarAno2026: false,
  planStartYear: 2026,
  planStartMonth: 4,
  fm_t: 9000,
  fm_26: 0.40,
  fm_f1: 0.40,
  fm_f2: 0.25,
  fm_sub: 0.50,
  fm_f2_thresh: 0.50, // entra na Fase 2 aos €4.500
  car_t: 10000,
  car_f1: 0.05,
  car_f2: 0.10,
  ca_f3: 0.30,
  casa_v: 200000,
  casa_obj_pct: 0.10,
  casa_f1: 0.05,
  casa_f2: 0.10,
  cs_f3: 0.10,
  cs_f4: 0.40,
  fire_desp: 1500,
  fire_desp2: 1200,
};

test("conclusao antecipada do carro em 2027-07 zera FM+Carro+Casa, preserva S&P e volta à Fase 1", () => {
  const basePlan = runPlan(BASE_MOCK_CFG);
  const jul27Base = basePlan.monthly.find(r => r.yr === 2027 && r.mo === 7);
  assert.ok(jul27Base, "Deve existir o mês 2027-07");
  assert.equal(jul27Base.fase, 2, "Antes do resgate, em 2027-07 o plano fictício já deve estar na Fase 2");

  const resPlan = runPlan({
    ...BASE_MOCK_CFG,
    completedGoals: {
      car: { ym: "2027-07", fundedBy: ["fm", "car", "cas"], reallocateTo: "fm" },
    },
  });

  const jul27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 7);
  const aug27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 8);
  const sep27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 9);

  // Evento registado em julho/2027
  assert.ok(Array.isArray(jul27.completedEvents) && jul27.completedEvents.length === 1);
  assert.equal(jul27.completedEvents[0].key, "car");
  assert.ok(jul27.completedEvents[0].drained.fm > 0);
  assert.ok(jul27.completedEvents[0].drained.car > 0);
  assert.ok(jul27.completedEvents[0].drained.cas > 0);

  // Saldos drenados a zero, S&P intacto
  assert.equal(jul27.fm, 0);
  assert.equal(jul27.car, 0);
  assert.equal(jul27.cas, 0);
  assert.ok(jul27.sp > 0, "S&P 500 não deve ser zerado");

  // Regressão automática para Fase 1 em agosto/2027
  assert.equal(aug27.fase, 1, "Ao zerar FM, deve voltar à Fase 1 em agosto/2027");
  assert.deepEqual(aug27.faseDrop, { from: 2, to: 1 });

  // Carro deixa de receber aportes e o % é realocado para FM
  assert.equal(aug27.acar, 0, "Objetivo carro concluído não deve receber aportes em agosto/2027");
  assert.equal(sep27.acar, 0, "Objetivo carro concluído não deve receber aportes em setembro/2027");
  assert.ok(aug27.afm > aug27.base_sal * BASE_MOCK_CFG.fm_f1, "FM deve receber o % extra libertado pelo carro");
  assert.ok(aug27.fm > 0, "FM deve começar logo a reconstruir em agosto/2027");
});

test("realocacao por fase permite escolher destino diferente ou Livre (none)", () => {
  const resPlan = runPlan({
    ...BASE_MOCK_CFG,
    completedGoals: {
      car: {
        ym: "2027-07",
        fundedBy: ["fm", "car", "cas"],
        reallocateByPhase: { F1: "none", F2: "sp", F3: "cas", F4: "sp" },
      },
    },
  });

  const aug27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 8);
  assert.equal(aug27.fase, 1, "Volta à Fase 1 após drenar FM");
  assert.equal(aug27.acar, 0, "Carro fica a 0");
  // Em F1 o destino é 'none' (Livre), logo não aumenta afm nem asp
  assert.equal(Math.round(aug27.afm), Math.round(aug27.base_sal * BASE_MOCK_CFG.fm_f1));
  assert.equal(Math.round(aug27.asp), Math.round(aug27.base_sal * BASE_MOCK_CFG.sp_pct));
});

test("reallocateSplitByPhase divide o % libertado por varios destinos e deixa o resto Livre", () => {
  const resPlan = runPlan({
    ...BASE_MOCK_CFG,
    completedGoals: {
      car: {
        ym: "2027-07",
        fundedBy: ["fm", "car", "cas"],
        reallocateSplitByPhase: {
          F1: { fm: 50, sp: 30, cas: 0, car: 0 }, // 20% fica Livre
          F2: { fm: 0, sp: 100, cas: 0, car: 0 },
        },
      },
    },
  });

  const aug27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 8);
  const freed = aug27.base_sal * BASE_MOCK_CFG.car_f1;
  assert.equal(aug27.fase, 1);
  assert.equal(aug27.acar, 0);
  assert.ok(Math.abs(aug27.afm - (aug27.base_sal * BASE_MOCK_CFG.fm_f1 + freed * 0.50)) < 0.01);
  assert.ok(Math.abs(aug27.asp - (aug27.base_sal * BASE_MOCK_CFG.sp_pct + freed * 0.30)) < 0.01);
});

test("residualByBucket permite manter saldo residual (ex.: 500€ no FM)", () => {
  const resPlan = runPlan({
    ...BASE_MOCK_CFG,
    completedGoals: {
      car: {
        ym: "2027-07",
        fundedBy: ["fm", "car", "cas"],
        residualByBucket: { fm: 500 },
        reallocateSplitByPhase: { F1: { fm: 100, sp: 0, cas: 0, car: 0 } },
      },
    },
  });

  const jul27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 7);
  assert.equal(jul27.fm, 500, "FM deve manter exatamente 500€ de saldo residual");
  assert.equal(jul27.car, 0);
  assert.equal(jul27.cas, 0);
  assert.ok(jul27.completedEvents[0].drained.fm > 0);
});

test("realocacao para sp aumenta aporte mensal em S&P 500 apos conclusao", () => {
  const resPlan = runPlan({
    ...BASE_MOCK_CFG,
    completedGoals: {
      car: { ym: "2027-07", fundedBy: ["car"], reallocateTo: "sp" },
    },
  });

  const aug27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 8);
  assert.equal(aug27.acar, 0);
  assert.ok(
    aug27.asp > aug27.base_sal * BASE_MOCK_CFG.sp_pct,
    "S&P 500 deve receber o % libertado pelo carro"
  );
  // Como o FM não foi drenado, mantém-se na Fase 2
  assert.equal(aug27.fase, 2);
  assert.equal(aug27.faseDrop, null);
});

test("conclusao com fundedBy: [] nao zera saldos artificialmente, bloqueia subsidios no objetivo concluido e permite avancar de fase", () => {
  const resPlan = runPlan({
    ...BASE_MOCK_CFG,
    completedGoals: {
      car: {
        ym: "2027-07",
        fundedBy: [],
        residualByBucket: {},
        reallocateSplitByPhase: { F2: { fm: 0, sp: 100, cas: 0, car: 0 } },
      },
    },
  });
  const jul27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 7);
  const dec27 = resPlan.monthly.find(r => r.yr === 2027 && r.mo === 12);
  assert.ok(jul27.fm > 0, "FM nao deve ser zerado quando fundedBy e []");
  assert.ok(jul27.cas > 0, "Casa nao deve ser zerada quando fundedBy e []");
  assert.equal(dec27.acar, 0, "Mes de subsidio (Dez) nao deve adicionar aporte ao carro ja concluido");
  const afterFmFull = resPlan.monthly.find(r => r.yr >= 2028 && r.fm >= BASE_MOCK_CFG.fm_t);
  assert.ok(afterFmFull, "FM deve eventualmente atingir a meta");
  const nextMonth = resPlan.monthly.find(r => r.m === afterFmFull.m + 1);
  assert.equal(nextMonth.fase, 4, "Com FM completo e Carro concluido antecipadamente, deve avancar para Fase 4");
});

test("conclusao antecipada de extraGoal trava aportes e realoca % libertado para S&P 500", () => {
  const extraGoals = [
    { id: "viagem_e2e", nome: "Viagem", alvo: 10000, init: 0, pctMensal: 0.10 },
  ];
  const basePlan = runPlan({ ...BASE_MOCK_CFG, extraGoals });
  const donePlan = runPlan({
    ...BASE_MOCK_CFG,
    extraGoals,
    completedGoals: {
      viagem_e2e: {
        ym: "2027-07",
        fundedBy: [],
        reallocateSplitByPhase: {
          F1: { fm: 0, sp: 100, cas: 0, car: 0 },
          F2: { fm: 0, sp: 100, cas: 0, car: 0 },
          F3: { fm: 0, sp: 100, cas: 0, car: 0 },
          F4: { fm: 0, sp: 100, cas: 0, car: 0 },
        },
      },
    },
  });
  const jul27 = donePlan.monthly.find(r => r.yr === 2027 && r.mo === 7);
  const aug27Base = basePlan.monthly.find(r => r.yr === 2027 && r.mo === 8);
  const aug27Done = donePlan.monthly.find(r => r.yr === 2027 && r.mo === 8);
  assert.ok(jul27.completedEvents?.some(e => e.key === "viagem_e2e"));
  assert.equal(aug27Done.aextra, 0);
  assert.ok(aug27Done.asp > aug27Base.asp);
});
