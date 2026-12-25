import test from "node:test";
import assert from "node:assert/strict";
import {
  PT_PENSION_CONSTANTS,
  calcIdadePessoalReforma,
  getBonificacaoMensal,
  calcParcelasEstatutarias,
  simularPensaoPortugal,
  calcFireBridgeSimulation,
  estimarTaxaEfetivaIRS,
  buildUnifiedFireAssumptions,
} from "../src/engine/pensoesPT.js";
import { runPlan, calcMonteCarloFIRE, calcSequenceRisk } from "../src/engine/index.js";

test("calcIdadePessoalReforma reduz 4 meses por ano acima de 40 com minimo de 60", () => {
  const normal = PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS;
  assert.equal(calcIdadePessoalReforma({ idadeNormalAnos: normal, anosCarreiraAos60: 38 }), normal);
  const com43 = calcIdadePessoalReforma({ idadeNormalAnos: normal, anosCarreiraAos60: 43 });
  assert.ok(Math.abs(com43 - (normal - 1)) < 1e-9);
  assert.equal(calcIdadePessoalReforma({ idadeNormalAnos: normal, anosCarreiraAos60: 65 }), 60);
});

test("getBonificacaoMensal aplica escaloes do Art. 37 e Anexo II", () => {
  assert.equal(getBonificacaoMensal(14), 0);
  assert.equal(getBonificacaoMensal(20), 0.0033);
  assert.equal(getBonificacaoMensal(30), 0.0050);
  assert.equal(getBonificacaoMensal(37), 0.0065);
  assert.equal(getBonificacaoMensal(42), 0.0100);
});

test("calcParcelasEstatutarias aplica regras <15, <=20 e >=21 anos com teto 40", () => {
  const inel = calcParcelasEstatutarias({ rrMensal: 1500, anosCarreira: 14 });
  assert.equal(inel.elegivel, false);
  assert.equal(inel.pensaoBaseMensal, 0);

  const flat18 = calcParcelasEstatutarias({ rrMensal: 1500, anosCarreira: 18 });
  assert.equal(flat18.elegivel, true);
  assert.equal(flat18.pensaoBaseMensal, 540); // 36% de 1500

  const prog45 = calcParcelasEstatutarias({ rrMensal: 1500, anosCarreira: 45 });
  assert.equal(prog45.elegivel, true);
  assert.equal(prog45.nEfetivo, 40);
  assert.ok(prog45.pensaoBaseMensal > 1300 && prog45.pensaoBaseMensal < 1400);
});

test("simularPensaoPortugal calcula antecipacao com FS, Ageing Report e esforco complementar", () => {
  const normal = simularPensaoPortugal({
    idadeAtual: 30,
    idadeInicioDescontos: 23,
    idadeReforma: PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS,
    salarioBrutoMensal: 2000,
    aplicarFatorSustentabilidade: true,
    cenarioAgeingReport: false,
  });
  assert.equal(normal.fsAplicado, 1);
  assert.ok(normal.pensaoLegalBruta14 > 0);
  assert.ok(normal.tirTotalPAYG !== null);

  const antecipada = simularPensaoPortugal({
    idadeAtual: 30,
    idadeInicioDescontos: 23,
    idadeReforma: 64,
    salarioBrutoMensal: 2000,
    aplicarFatorSustentabilidade: true,
    cenarioAgeingReport: false,
  });
  assert.equal(antecipada.fsAplicado, PT_PENSION_CONSTANTS.FS_2026);
  assert.ok(antecipada.pensaoLegalBruta14 < normal.pensaoLegalBruta14);

  const ageing = simularPensaoPortugal({
    idadeAtual: 30,
    idadeInicioDescontos: 23,
    idadeReforma: PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS,
    salarioBrutoMensal: 2000,
    cenarioAgeingReport: true,
  });
  assert.ok(ageing.pensaoEfetivaBruta14 < normal.pensaoEfetivaBruta14);
  assert.ok(ageing.fossoMensal12 >= normal.fossoMensal12);
});

test("calcFireBridgeSimulation calcula transicao FIRE Bridge e alivio de SWR com Seg Social e IRS", () => {
  const bridge = calcFireBridgeSimulation({
    idadeAtual: 26,
    idadeFIRE: 45,
    idadeSegSocial: 66.75,
    despesaMensalAlvo: 1500,
    pensaoLiquidaMensal12: 1000,
    capitalNoFIRE: 450000,
    retornoReal: 0.05,
    estrategiaSWR: "bengen",
    taxaIRS: 0.196,
  });

  assert.ok(bridge.anosPonte > 20);
  assert.ok(bridge.capitalPuroPonte > 0);
  assert.ok(bridge.despesaAnualBrutaFase1 > bridge.despesaAnualLiquida);
  assert.ok(bridge.despesaAnualBrutaFase2 < bridge.despesaAnualBrutaFase1);
  assert.ok(bridge.swrFase1 > bridge.swrFase2);
  assert.ok(bridge.alivioSWR > 0);
  assert.equal(bridge.trajeto.length, 46);

  // Teste Guyton-Klinger e VPW
  const guyton = calcFireBridgeSimulation({
    idadeFIRE: 45,
    idadeSegSocial: 67,
    capitalNoFIRE: 300000,
    estrategiaSWR: "guyton",
  });
  assert.ok(guyton.trajeto.length > 0);

  const vpw = calcFireBridgeSimulation({
    idadeFIRE: 45,
    idadeSegSocial: 67,
    capitalNoFIRE: 300000,
    estrategiaSWR: "vpw",
  });
  assert.ok(vpw.trajeto.length > 0);
});


test("flexibilizacao com >= 40 anos aos 60 fica isenta de Fator de Sustentabilidade", () => {
  const flex = simularPensaoPortugal({
    idadeAtual: 30,
    idadeInicioDescontos: 19,
    idadeReforma: 62,
    salarioBrutoMensal: 2000,
    aplicarFatorSustentabilidade: true,
    cenarioAgeingReport: false,
  });
  assert.equal(flex.elegivelFlexibilizacao, true);
  assert.equal(flex.elegivelNaIdade, true);
  assert.equal(flex.fsAplicado, 1);
});

test("estimarTaxaEfetivaIRS e progressiva e monotona sem degraus bruscos (OE 2026)", () => {
  assert.equal(estimarTaxaEfetivaIRS(900), 0);
  const t1500 = estimarTaxaEfetivaIRS(1500);
  const t2500 = estimarTaxaEfetivaIRS(2500);
  const t5000 = estimarTaxaEfetivaIRS(5000);
  assert.ok(t1500 > 0 && t1500 < t2500 && t2500 < t5000 && t5000 < 0.48);
});

test("calcFireBridgeSimulation preserva identidade contabilistica anual e VPW actuarial", () => {
  const sim = calcFireBridgeSimulation({
    idadeAtual: 30,
    idadeFIRE: 45,
    idadeSegSocial: 67,
    despesaMensalAlvo: 1800,
    pensaoLiquidaMensal12: 1100,
    capitalNoFIRE: 600000,
    retornoReal: 0.05,
    estrategiaSWR: "vpw",
    taxaIRS: 0.196,
  });
  const y0 = sim.trajeto[0];
  const y1 = sim.trajeto[1];
  const expectedNext = Math.max(0, y0.saldoInicial - y0.levantamentoBruto + y0.rendimentoCarteira);
  assert.ok(Math.abs(y1.saldoInicial - expectedNext) < 1.5);
  assert.ok(sim.curvaIdades === undefined && sim.capitalNoFIRE === 600000);
});


test("Edge cases Pensões PT: carreira curta (<15a), reforma antecipada extrema e SWR zero/baixo sem NaN", () => {
  const shortCareer = simularPensaoPortugal({
    idadeAtual: 55,
    idadeInicioDescontos: 48,
    idadeReforma: 60,
    salarioBrutoMensal: 1400,
    swrAnual: 0,
    capitalAtualComplementar: 20000,
    aporteMensalAtual: 200,
  });
  for (const k of ["pensaoEfetivaBruta14", "pensaoEfetiva12", "fossoMensal12", "capitalNecessario", "esforcoAdicionalMes"]) {
    assert.ok(Number.isFinite(shortCareer[k]), `${k} deve ser finito em carreira curta + SWR 0`);
  }

  const lowSwr = simularPensaoPortugal({
    idadeAtual: 25,
    idadeInicioDescontos: 22,
    idadeReforma: 60,
    salarioBrutoMensal: 2000,
    swrAnual: 0.005,
    capitalAtualComplementar: 10000,
    aporteMensalAtual: 300,
  });
  assert.ok(Number.isFinite(lowSwr.capitalNecessario) && lowSwr.capitalNecessario >= 0);

  const extremeBridge = calcFireBridgeSimulation({
    idadeFIRE: 35,
    idadeSS: 67,
    capitalNoFIRE: 350000,
    despesaMensalLiquida: 1400,
    pensaoMensalLiquida12: 750,
    retornoRealCarteira: 0.04,
    estrategia: "guyton",
    taxaIRS: 0.196,
    anosHorizonteTotal: 55,
  });
  assert.ok(Array.isArray(extremeBridge.trajeto) && extremeBridge.trajeto.length >= 50);
  assert.ok(extremeBridge.trajeto.every(r => Number.isFinite(r.saldoInicial) && Number.isFinite(r.levantamentoBruto)));
});


test("Single Source of Truth (SSOT): buildUnifiedFireAssumptions alinha Plano, Monte Carlo e Sequence Risk no mesmo horizonte e base", () => {
  const cfg = {
    sal: 1600,
    desp: 900,
    sp_pct: 0.25,
    sp_ret: 0.08,
    grow: 0.02,
    fire_desp: 1500,
    fire_desp2: 1200,
    fm_t: 6000,
    car_t: 15000,
    house_t: 40000,
  };
  const plan = runPlan(cfg);
  const ssot = buildUnifiedFireAssumptions({
    cfg,
    activePlan: plan,
    accumRealData: {},
    realKeys: [],
    portfolioMarketTotal: 12000,
    sp500MarketValue: 10000,
    inflationAdjusted: { projectionRate: 0.023, source: "Eurostat HICP" },
    preferencias: { birthYear: new Date().getFullYear() - 28 },
    horizonteModo: "reforma",
  });

  // 1. Capital e taxa real Fisher exatos
  assert.equal(ssot.capitalAtual, 12000);
  const expectedFisher = (1 + 0.08) / (1 + 0.023) - 1;
  assert.ok(Math.abs(ssot.retornoRealAnual - expectedFisher) < 1e-9);
  assert.ok(ssot.horizonteIdade <= 68 && ssot.horizonteIdade >= 60, "Horizonte de reforma realista (~67a)");

  // 2. Monte Carlo (Mediana = CAGR, vol = 0) e Sequence Risk (Sem crash) convergem ao cêntimo no mesmo horizonte
  const mcZeroVol = calcMonteCarloFIRE(plan, cfg, {}, [], {
    nSims: 50,
    volatilidadeAnual: 0.0001,
    modoRetorno: "cagr",
    inflacaoAnual: ssot.inflacaoAnual,
    horizonteMeses: ssot.horizonteMeses,
    spInicialOverride: ssot.capitalAtual,
    seed: 42,
  });
  const seq = calcSequenceRisk(cfg, {
    plan,
    accumRealData: {},
    realKeys: [],
    horizonteMeses: ssot.horizonteMeses,
    spInicialOverride: ssot.capitalAtual,
    inflacaoAnual: ssot.inflacaoAnual,
  });

  assert.equal(mcZeroVol.horizonteMeses, seq.horizonteMeses);
  assert.equal(mcZeroVol.horizonteAno, seq.horizonteAno);
  // P50 quase-determinístico deve coincidir com spNoShock dentro de <0.5%
  const relDiffNom = Math.abs(mcZeroVol.patrimonioFinal.p50 - seq.spNoShock) / seq.spNoShock;
  const relDiffReal = Math.abs(mcZeroVol.patrimonioFinalReal.p50 - seq.spNoShockReal) / seq.spNoShockReal;
  assert.ok(relDiffNom < 0.005, `Nominal P50 (${mcZeroVol.patrimonioFinal.p50}) vs Sem Crash (${seq.spNoShock})`);
  assert.ok(relDiffReal < 0.005, `Real P50 (${mcZeroVol.patrimonioFinalReal.p50}) vs Sem Crash Real (${seq.spNoShockReal})`);

  // 3. Deflator coerente: Nominal / Real == deflatorHorizonte
  const ratioMc = mcZeroVol.patrimonioFinal.p50 / mcZeroVol.patrimonioFinalReal.p50;
  const ratioSeq = seq.spNoShock / seq.spNoShockReal;
  assert.ok(Math.abs(ratioMc - ssot.deflatorHorizonte) < 1e-6);
  assert.ok(Math.abs(ratioSeq - ssot.deflatorHorizonte) < 1e-6);
  assert.ok(ssot.origemDados.length >= 6);
});
