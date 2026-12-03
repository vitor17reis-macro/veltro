import test from "node:test";
import assert from "node:assert/strict";
import {
  PT_PENSION_CONSTANTS,
  calcIdadePessoalReforma,
  getBonificacaoMensal,
  calcParcelasEstatutarias,
  simularPensaoPortugal,
  calcFireBridgeSimulation,
} from "../src/engine/pensoesPT.js";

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

