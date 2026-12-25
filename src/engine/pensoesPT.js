/**
 * Motor Actuarial & Legal — Simulador do Sistema de Pensões em Portugal
 *
 * Referências legais e macroeconómicas:
 * - Decreto-Lei n.º 187/2007, de 10 de maio (Regime Geral de Segurança Social):
 *   - Art. 28.º–29.º: Remuneração de Referência (carreira contributiva completa)
 *   - Art. 30.º: Taxa anual de 2,00% para carreiras <= 20 anos (mín. 30%, máx. 80%)
 *   - Art. 31.º & Anexo I: Escalões marginais indexados ao IAS para carreiras >= 21 anos (máx. 40 anos)
 *   - Art. 35.º: Fator de Sustentabilidade (FS = 0,8237 em 2026)
 *   - Art. 36.º: Penalização por antecipação (0,50%/mês face à idade pessoal)
 *   - Art. 37.º & Anexo II: Bonificação por adiamento (0,33% a 1,00%/mês até aos 70 anos, teto 92% RR)
 * - Portaria n.º 480-A/2025/1: IAS 2026 = 537,13 €
 * - Idade normal de acesso à pensão: 66a 9m (2026) / 66a 11m (2027+)
 * - Comissão Europeia — 2024 Ageing Report (compressão projetada da taxa de substituição até ~38,5% em 2050)
 */

export const PT_PENSION_CONSTANTS = {
  IAS_2026: 537.13,
  FS_2026: 0.8237,
  FS_2027: 0.8196, // Portaria n.º 583/2026/1
  IDADE_NORMAL_2026_ANOS: 66 + 9 / 12,
  IDADE_NORMAL_2027_ANOS: 66 + 11 / 12, // Portaria n.º 476/2025/1
  IDADE_NORMAL_2028_ANOS: 67, // Portaria n.º 583/2026/1
  MESES_POR_ANO_PENSAO: 14,
  TSU_TRABALHADOR: 0.11,
  TSU_ENTIDADE: 0.2375,
  TSU_TOTAL: 0.3475,
  AGEING_REPORT_2050_REPLACEMENT: 0.385,
  AGEING_REPORT_BASELINE_REPLACEMENT: 0.70,
};

export const DEFAULT_PT_PENSION_CONSTANTS = { ...PT_PENSION_CONSTANTS };

export function setPtPensionOverrides(overrides) {
  Object.assign(PT_PENSION_CONSTANTS, DEFAULT_PT_PENSION_CONSTANTS);
  if (!overrides || typeof overrides !== "object") return;
  if (Number(overrides.IAS_2026) > 0) PT_PENSION_CONSTANTS.IAS_2026 = Number(overrides.IAS_2026);
  if (Number(overrides.FS_2026) > 0 && Number(overrides.FS_2026) <= 1) PT_PENSION_CONSTANTS.FS_2026 = Number(overrides.FS_2026);
  if (Number(overrides.IDADE_NORMAL_2027_ANOS) >= 60 && Number(overrides.IDADE_NORMAL_2027_ANOS) <= 75) {
    PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS = Number(overrides.IDADE_NORMAL_2027_ANOS);
  }
}

export const IAS_BRACKETS = [
  { id: "b1", label: "≤ 1,1 × IAS",     minMult: 0,   maxMult: 1.1,      rate: 0.0230 },
  { id: "b2", label: "1,1 – 2 × IAS",   minMult: 1.1, maxMult: 2.0,      rate: 0.0225 },
  { id: "b3", label: "2 – 4 × IAS",     minMult: 2.0, maxMult: 4.0,      rate: 0.0220 },
  { id: "b4", label: "4 – 8 × IAS",     minMult: 4.0, maxMult: 8.0,      rate: 0.0210 },
  { id: "b5", label: "> 8 × IAS",       minMult: 8.0, maxMult: Infinity, rate: 0.0200 },
];

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

/**
 * Calcula a idade pessoal de reforma (Regime de Flexibilização, Art. 21.º/36.º DL 187/2007).
 * A partir dos 60 anos com >= 40 anos de carreira aos 60, reduz 4 meses por cada ano completo acima de 40.
 * Simplificação fiel ao regime: usa a carreira projetada aos 60 anos ou à data da reforma.
 */
export function calcIdadePessoalReforma({
  idadeNormalAnos = PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS,
  anosCarreiraAos60 = 0,
}) {
  if (anosCarreiraAos60 < 40) return idadeNormalAnos;
  const anosExtra = Math.floor(anosCarreiraAos60 - 40);
  const reducaoAnos = (anosExtra * 4) / 12;
  return Math.max(60, idadeNormalAnos - reducaoAnos);
}

/**
 * Taxa mensal de bonificação por adiamento (Art. 37.º e Anexo II do DL 187/2007).
 */
export function getBonificacaoMensal(anosCarreira) {
  if (anosCarreira >= 40) return 0.0100;
  if (anosCarreira >= 35) return 0.0065;
  if (anosCarreira >= 25) return 0.0050;
  if (anosCarreira >= 15) return 0.0033;
  return 0;
}

/**
 * Decompõe a Remuneração de Referência (RR) pelas parcelas marginais indexadas ao IAS (Art. 31.º DL 187/2007).
 * Retorna o detalhe por escalão e a pensão estatutária base mensal (14 meses/ano, em termos reais).
 */
export function calcParcelasEstatutarias({ rrMensal, anosCarreira, ias = PT_PENSION_CONSTANTS.IAS_2026 }) {
  const N = Math.max(0, Math.floor(anosCarreira));
  if (N < 15 || rrMensal <= 0) {
    return {
      elegivel: false,
      nEfetivo: N,
      taxaGlobalEfetiva: 0,
      pensaoBaseMensal: 0,
      escaloes: IAS_BRACKETS.map((b) => ({ ...b, parcelaEuros: 0, pensaoParcela: 0 })),
    };
  }

  // Carreira <= 20 anos: Art. 30.º (2% por ano, mínimo 30%, máximo 80%)
  if (N <= 20) {
    const taxaGlobal = Math.min(0.80, Math.max(0.30, 0.02 * N));
    const pensaoBaseMensal = rrMensal * taxaGlobal;
    return {
      elegivel: true,
      regra: "Art. 30.º (≤ 20 anos)",
      nEfetivo: N,
      taxaGlobalEfetiva: taxaGlobal,
      pensaoBaseMensal: round2(pensaoBaseMensal),
      escaloes: [
        {
          id: "flat",
          label: `Taxa uniforme (${(taxaGlobal * 100).toFixed(1)}%)`,
          rate: taxaGlobal / N,
          parcelaEuros: round2(rrMensal),
          pensaoParcela: round2(pensaoBaseMensal),
        },
      ],
    };
  }

  // Carreira >= 21 anos: Art. 31.º (teto de 40 anos de carreira para cálculo base)
  const nEfetivo = Math.min(40, N);
  let somaParcelas = 0;
  const escaloes = IAS_BRACKETS.map((b) => {
    const minVal = b.minMult * ias;
    const maxVal = b.maxMult === Infinity ? Infinity : b.maxMult * ias;
    const parcelaEuros = Math.max(0, Math.min(rrMensal, maxVal) - minVal);
    const pensaoParcela = parcelaEuros * b.rate * nEfetivo;
    somaParcelas += pensaoParcela;
    return {
      ...b,
      minVal: round2(minVal),
      maxVal: maxVal === Infinity ? null : round2(maxVal),
      parcelaEuros: round2(parcelaEuros),
      pensaoParcela: round2(pensaoParcela),
    };
  });

  // Garantia de 30% mínimo e teto base (80% salvo bonificações)
  const taxaGlobalEfetiva = rrMensal > 0 ? somaParcelas / rrMensal : 0;
  return {
    elegivel: true,
    regra: "Art. 31.º (≥ 21 anos · escalões IAS)",
    nEfetivo,
    taxaGlobalEfetiva,
    pensaoBaseMensal: round2(somaParcelas),
    escaloes,
  };
}

/**
 * Simula a carreira contributiva em valores REAIS (a preços de hoje, ajustados da inflação).
 * Na fórmula portuguesa, os salários passados são revalorizados pelo IPC (com eventual parcela real).
 * Assumimos que os salários anteriores ao ano atual evoluíram até ao salário atual e que os futuros
 * crescem à taxa real anual `crescSalReal` até à reforma.
 */
export function simularCarreiraReal({
  idadeAtual,
  idadeInicioDescontos,
  idadeReforma,
  salarioBrutoMensal,
  crescSalReal = 0.015,
  inflacaoAnual = 0.022,
  taxaRevalorizacaoPassado = 0.98, // ligeira perda real de revalorização histórica (IPC capped)
}) {
  const idadeIni = Math.min(idadeInicioDescontos, idadeAtual);
  const anosTotais = Math.max(0, Math.round(idadeReforma - idadeIni));
  const anosPassados = Math.max(0, Math.round(idadeAtual - idadeIni));
  const anosFuturos = Math.max(0, Math.round(idadeReforma - idadeAtual));

  const series = [];
  let somaSalariosReais = 0;
  let totalTSUTrabalhador = 0;
  let totalTSUTotal = 0;

  // Histórico passado estimado (retro-projeção real até hoje)
  for (let i = anosPassados; i >= 1; i--) {
    const salAno = salarioBrutoMensal / Math.pow(1 + crescSalReal, i);
    const salRevalorizado = salAno * Math.pow(taxaRevalorizacaoPassado, Math.min(i, 20));
    somaSalariosReais += salRevalorizado;
    const tsuTrab = salAno * 14 * PT_PENSION_CONSTANTS.TSU_TRABALHADOR;
    const tsuTot = salAno * 14 * PT_PENSION_CONSTANTS.TSU_TOTAL;
    totalTSUTrabalhador += tsuTrab;
    totalTSUTotal += tsuTot;
    series.push({
      idade: idadeAtual - i,
      salarioMensalReal: round2(salAno),
      salarioRevalorizado: round2(salRevalorizado),
      tsuAnualTotal: round2(tsuTot),
    });
  }

  // Futuro desde hoje até reforma - 1
  let ultimoSalarioReal = salarioBrutoMensal;
  for (let j = 0; j < anosFuturos; j++) {
    const salAno = salarioBrutoMensal * Math.pow(1 + crescSalReal, j);
    ultimoSalarioReal = salAno;
    // Revalorização futura: em regimes de inflação > 2%, pode haver ligeira erosão real (~0.3%/ano se IPC capado)
    const fatorErosao = Math.max(0, inflacaoAnual - 0.02) * 0.25;
    const anosAteReforma = anosFuturos - j;
    const salRevalorizado = salAno * Math.pow(1 - fatorErosao, anosAteReforma);
    somaSalariosReais += salRevalorizado;
    const tsuTrab = salAno * 14 * PT_PENSION_CONSTANTS.TSU_TRABALHADOR;
    const tsuTot = salAno * 14 * PT_PENSION_CONSTANTS.TSU_TOTAL;
    totalTSUTrabalhador += tsuTrab;
    totalTSUTotal += tsuTot;
    series.push({
      idade: idadeAtual + j,
      salarioMensalReal: round2(salAno),
      salarioRevalorizado: round2(salRevalorizado),
      tsuAnualTotal: round2(tsuTot),
    });
  }

  // Art. 29.º DL 187/2007: média dos melhores 40 anos de remunerações revalorizadas (quando carreira > 40 anos)
  const melhores40 = series
    .map((s) => s.salarioRevalorizado)
    .sort((a, b) => b - a)
    .slice(0, 40);
  const rrMensal = melhores40.length > 0
    ? melhores40.reduce((acc, v) => acc + v, 0) / melhores40.length
    : 0;
  const anosAos60 = Math.max(0, 60 - idadeIni);

  return {
    anosTotais,
    anosPassados,
    anosFuturos,
    anosAos60,
    rrMensal: round2(rrMensal),
    ultimoSalarioReal: round2(ultimoSalarioReal),
    totalTSUTrabalhador: round2(totalTSUTrabalhador),
    totalTSUTotal: round2(totalTSUTotal),
    series,
  };
}

/**
 * Estima IRS + TSU simplificados em Portugal para comparar rendimento líquido ativo vs. pensão líquida.
 * (No ativo incide 11% TSU + IRS efetivo estimado; na pensão não incide TSU.)
 */
// Escalões marginais progressivos IRS Portugal (OE 2026, Art. 68.º CIRS) + dedução específica 8,54 × IAS
export function estimarTaxaEfetivaIRS(rendimentoMensal14x) {
  const anual = Math.max(0, Number(rendimentoMensal14x) || 0) * 14;
  if (anual <= 12880) return 0; // Mínimo de existência 2026
  const dedEsp = 8.54 * PT_PENSION_CONSTANTS.IAS_2026; // 4 587,09 € em 2026 (Cat. A / Cat. H)
  const coletavel = Math.max(0, anual - dedEsp);
  const escaloes = [
    [8342, 0.125],
    [12587, 0.157],
    [17838, 0.212],
    [23089, 0.241],
    [29397, 0.311],
    [43090, 0.349],
    [46566, 0.431],
    [86634, 0.446],
    [Infinity, 0.48],
  ];
  let imposto = 0;
  let prev = 0;
  for (const [lim, taxa] of escaloes) {
    if (coletavel <= prev) break;
    const parcela = Math.min(coletavel, lim) - prev;
    imposto += parcela * taxa;
    prev = lim;
  }
  return anual > 0 ? Math.min(0.48, Math.max(0, imposto / anual)) : 0;
}

/**
 * Calcula a TIR real aproximada (por bisseção) de um fluxo de contribuições anuais vs. pensão recebida.
 */
export function calcTIRImplicitaPAYG({ seriesCarreira, pensaoAnualReal, anosNaReforma = 20, usarTSUTotal = true }) {
  if (!seriesCarreira.length || pensaoAnualReal <= 0) return null;
  const nCarreira = seriesCarreira.length;
  const npv = (r) => {
    let val = 0;
    for (let i = 0; i < nCarreira; i++) {
      const contrib = usarTSUTotal
        ? seriesCarreira[i].tsuAnualTotal
        : seriesCarreira[i].tsuAnualTotal * (PT_PENSION_CONSTANTS.TSU_TRABALHADOR / PT_PENSION_CONSTANTS.TSU_TOTAL);
      val -= contrib / Math.pow(1 + r, i + 0.5);
    }
    for (let k = 0; k < anosNaReforma; k++) {
      val += pensaoAnualReal / Math.pow(1 + r, nCarreira + k + 0.5);
    }
    return val;
  };

  let lo = -0.15;
  let hi = 0.25;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let iter = 0; iter < 60; iter++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Simulação completa para um conjunto de parâmetros do utilizador.
 */
export function simularPensaoPortugal(params) {
  const {
    idadeAtual = 28,
    idadeInicioDescontos = 23,
    idadeReforma = 66 + 11 / 12,
    salarioBrutoMensal = 1600,
    crescSalReal = 0.015,
    inflacaoAnual = 0.022,
    retornoRealCarteira = 0.055, // ex: 7.7% nominal - 2.2% inflação
    capitalAtualComplementar = 10000,
    aporteMensalAtual = 250,
    swrAnual = 0.04,
    taxaSubstituicaoAlvoLiquida = 0.85, // meta: manter 85% do último poder de compra líquido
    aplicarFatorSustentabilidade = true,
    fatorSustentabilidade = PT_PENSION_CONSTANTS.FS_2026,
    cenarioAgeingReport = false, // aplica compressão estrutural Ageing Report 2050 (~38.5%/70%)
    compressaoAgeingFator = PT_PENSION_CONSTANTS.AGEING_REPORT_2050_REPLACEMENT / PT_PENSION_CONSTANTS.AGEING_REPORT_BASELINE_REPLACEMENT,
    anosNaReforma = 20,
    ias = PT_PENSION_CONSTANTS.IAS_2026,
  } = params;

  const idadeNormal = PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS;
  const carreira = simularCarreiraReal({
    idadeAtual,
    idadeInicioDescontos,
    idadeReforma,
    salarioBrutoMensal,
    crescSalReal,
    inflacaoAnual,
  });

  const idadePessoal = calcIdadePessoalReforma({
    idadeNormalAnos: idadeNormal,
    anosCarreiraAos60: carreira.anosAos60,
  });

  const base = calcParcelasEstatutarias({
    rrMensal: carreira.rrMensal,
    anosCarreira: carreira.anosTotais,
    ias,
  });

  // Elegibilidade para flexibilização (60 anos + >= 40 anos de descontos aos 60 -> isento de FS)
  const elegivelFlexibilizacao = carreira.anosAos60 >= 40;
  const elegivelNaIdade = base.elegivel && (idadeReforma >= idadePessoal || (idadeReforma >= 60 && elegivelFlexibilizacao));

  // Penalização por antecipação ou bonificação por adiamento
  const diffMeses = Math.round((idadeReforma - idadePessoal) * 12);
  let fatorAjusteIdade = 1;
  let mesesAntecipacao = 0;
  let mesesAdiamento = 0;
  let fsAplicado = 1;

  if (!base.elegivel) {
    fatorAjusteIdade = 0;
  } else if (diffMeses < 0) {
    mesesAntecipacao = Math.abs(diffMeses);
    // 0.5% por mês de antecipação face à idade pessoal (Art. 36.º)
    fatorAjusteIdade = Math.max(0.2, 1 - 0.005 * mesesAntecipacao);
    // Regime de flexibilização (60a + >=40a aos 60) está ISENTO do Fator de Sustentabilidade
    if (aplicarFatorSustentabilidade && !elegivelFlexibilizacao) {
      fsAplicado = fatorSustentabilidade;
    }
  } else if (diffMeses > 0) {
    // Adiamento além da idade pessoal/normal (Art. 37.º, até aos 70 anos)
    const idadeBaseBonif = Math.min(idadePessoal, idadeNormal);
    const idadeTetoBonif = Math.min(idadeReforma, 70);
    mesesAdiamento = Math.max(0, Math.round((idadeTetoBonif - idadeBaseBonif) * 12));
    const taxaBonif = getBonificacaoMensal(carreira.anosTotais);
    fatorAjusteIdade = 1 + taxaBonif * mesesAdiamento;
  }

  let pensaoLegalBruta14 = base.pensaoBaseMensal * fatorAjusteIdade * fsAplicado;
  // Teto máximo de bonificação Art. 37.º n.º 5: 92% da RR
  if (mesesAdiamento > 0 && carreira.rrMensal > 0) {
    pensaoLegalBruta14 = Math.min(pensaoLegalBruta14, carreira.rrMensal * 0.92);
  }
  pensaoLegalBruta14 = round2(pensaoLegalBruta14);

  const pensaoAgeingBruta14 = round2(pensaoLegalBruta14 * compressaoAgeingFator);
  const pensaoEfetivaBruta14 = cenarioAgeingReport ? pensaoAgeingBruta14 : pensaoLegalBruta14;

  // Equivalente a 12 meses para comparação com orçamento mensal habitual
  const pensaoLegal12 = round2((pensaoLegalBruta14 * 14) / 12);
  const pensaoAgeing12 = round2((pensaoAgeingBruta14 * 14) / 12);
  const pensaoEfetiva12 = round2((pensaoEfetivaBruta14 * 14) / 12);
  const ultimoSal12 = round2((carreira.ultimoSalarioReal * 14) / 12);

  // Comparação Líquida (Ativo paga 11% TSU + IRS; Pensionista paga apenas IRS)
  const irsAtivo = estimarTaxaEfetivaIRS(carreira.ultimoSalarioReal);
  const ultimoSalLiquido12 = round2(ultimoSal12 * (1 - PT_PENSION_CONSTANTS.TSU_TRABALHADOR - irsAtivo));

  const irsPensao = estimarTaxaEfetivaIRS(pensaoEfetivaBruta14);
  const pensaoEfetivaLiquida12 = round2(pensaoEfetiva12 * (1 - irsPensao));

  const taxaSubstituicaoBruta = carreira.ultimoSalarioReal > 0 ? pensaoEfetivaBruta14 / carreira.ultimoSalarioReal : 0;
  const taxaSubstituicaoBrutaLegal = carreira.ultimoSalarioReal > 0 ? pensaoLegalBruta14 / carreira.ultimoSalarioReal : 0;
  const taxaSubstituicaoBrutaAgeing = carreira.ultimoSalarioReal > 0 ? pensaoAgeingBruta14 / carreira.ultimoSalarioReal : 0;
  const taxaSubstituicaoLiquida = ultimoSalLiquido12 > 0 ? pensaoEfetivaLiquida12 / ultimoSalLiquido12 : 0;

  // Pilar Complementar (Capitalização ETFs / PPR)
  const rendimentoAlvoLiquido12 = round2(ultimoSalLiquido12 * taxaSubstituicaoAlvoLiquida);
  const fossoMensal12 = Math.max(0, round2(rendimentoAlvoLiquido12 - pensaoEfetivaLiquida12));
  const capitalNecessario = swrAnual > 0 ? round2((fossoMensal12 * 12) / swrAnual) : 0;

  // Projeção da carteira complementar até à idade de reforma (em termos reais)
  const mesesAteReforma = Math.max(0, Math.round((idadeReforma - idadeAtual) * 12));
  const safeRetReal = Math.max(-0.9999, Number(retornoRealCarteira) || 0);
  const rMensal = Math.pow(1 + safeRetReal, 1 / 12) - 1;

  let capAtualProj = capitalAtualComplementar;
  const trajetoCarteira = [];
  let tsuCapitalizadoEquiv = 0;

  for (let ano = 0; ano <= Math.max(0, Math.round(idadeReforma - idadeAtual)); ano++) {
    const idade = idadeAtual + ano;
    trajetoCarteira.push({
      idade,
      capitalCarteira: round2(capAtualProj),
      capitalAlvo: capitalNecessario,
      tsuAcumuladaCapitalizada: round2(tsuCapitalizadoEquiv),
    });
    if (ano < Math.round(idadeReforma - idadeAtual)) {
      for (let m = 0; m < 12; m++) {
        capAtualProj = capAtualProj * (1 + rMensal) + aporteMensalAtual;
      }
      const salAno = salarioBrutoMensal * Math.pow(1 + crescSalReal, ano);
      const tsuMes = (salAno * 14 * PT_PENSION_CONSTANTS.TSU_TOTAL) / 12;
      for (let m = 0; m < 12; m++) {
        tsuCapitalizadoEquiv = tsuCapitalizadoEquiv * (1 + rMensal) + tsuMes;
      }
    }
  }

  const capitalProjetadoNaReforma = round2(capAtualProj);
  const rendaComplementarProjetada12 = round2((capitalProjetadoNaReforma * swrAnual) / 12);
  const excessoOuDeficeCapital = round2(capitalProjetadoNaReforma - capitalNecessario);

  // Esforço mensal adicional necessário hoje (PMT) para fechar o capitalNecessario
  let aporteTotalNecessarioMes = 0;
  if (mesesAteReforma > 0 && capitalNecessario > 0) {
    const fvCapitalAtual = capitalAtualComplementar * Math.pow(1 + rMensal, mesesAteReforma);
    const faltaFV = Math.max(0, capitalNecessario - fvCapitalAtual);
    if (rMensal > 0) {
      aporteTotalNecessarioMes = (faltaFV * rMensal) / (Math.pow(1 + rMensal, mesesAteReforma) - 1);
    } else {
      aporteTotalNecessarioMes = faltaFV / mesesAteReforma;
    }
  }
  aporteTotalNecessarioMes = round2(aporteTotalNecessarioMes);
  const esforcoAdicionalMes = Math.max(0, round2(aporteTotalNecessarioMes - aporteMensalAtual));

  // TIR implícita PAYG (TSU total 34,75% e TSU trabalhador 11%)
  const tirTotalPAYG = calcTIRImplicitaPAYG({
    seriesCarreira: carreira.series,
    pensaoAnualReal: pensaoEfetivaBruta14 * 14,
    anosNaReforma,
    usarTSUTotal: true,
  });
  const tirTrabPAYG = calcTIRImplicitaPAYG({
    seriesCarreira: carreira.series,
    pensaoAnualReal: pensaoEfetivaBruta14 * 14,
    anosNaReforma,
    usarTSUTotal: false,
  });

  // Curva comparativa por idade de reforma (60 a 70 anos)
  const curvaIdades = [];
  for (let age = 60; age <= 70; age++) {
    const cAge = simularCarreiraReal({
      idadeAtual,
      idadeInicioDescontos,
      idadeReforma: age,
      salarioBrutoMensal,
      crescSalReal,
      inflacaoAnual,
    });
    const bAge = calcParcelasEstatutarias({ rrMensal: cAge.rrMensal, anosCarreira: cAge.anosTotais, ias });
    const dM = Math.round((age - idadePessoal) * 12);
    let fAge = 1;
    let fsA = 1;
    const idadeBaseBonifAge = Math.min(idadePessoal, idadeNormal);
    if (!bAge.elegivel) fAge = 0;
    else if (dM < 0) {
      fAge = Math.max(0.2, 1 - 0.005 * Math.abs(dM));
      if (aplicarFatorSustentabilidade && !elegivelFlexibilizacao) fsA = fatorSustentabilidade;
    } else if (dM > 0) {
      fAge = 1 + getBonificacaoMensal(cAge.anosTotais) * Math.max(0, Math.round((Math.min(age, 70) - idadeBaseBonifAge) * 12));
    }
    let pLegal = bAge.pensaoBaseMensal * fAge * fsA;
    if (dM > 0 && cAge.rrMensal > 0) pLegal = Math.min(pLegal, cAge.rrMensal * 0.92);
    const pAgeing = pLegal * compressaoAgeingFator;
    // Capital complementar acumulado exatamente até esta idade `age`
    const mesesAteAge = Math.max(0, Math.round((age - idadeAtual) * 12));
    const capAge = mesesAteAge > 0
      ? capitalAtualComplementar * Math.pow(1 + rMensal, mesesAteAge) +
        (rMensal > 0
          ? aporteMensalAtual * ((Math.pow(1 + rMensal, mesesAteAge) - 1) / rMensal)
          : aporteMensalAtual * mesesAteAge)
      : capitalAtualComplementar;
    const rendaCarteira14 = ((capAge * swrAnual) / 14);
    const rendaCarteira12 = ((capAge * swrAnual) / 12);
    const pLegal12 = (pLegal * 14) / 12;
    const pAgeing12 = (pAgeing * 14) / 12;
    curvaIdades.push({
      idade: `${age}a`,
      idadeNum: age,
      ultimoSalario: round2(cAge.ultimoSalarioReal),
      pensaoLegal: round2(pLegal),
      pensaoAgeing: round2(pAgeing),
      pensaoComCarteira: round2((cenarioAgeingReport ? pAgeing : pLegal) + rendaCarteira14),
      pensaoLegal12: round2(pLegal12),
      pensaoAgeing12: round2(pAgeing12),
      pensaoComCarteira12: round2((cenarioAgeingReport ? pAgeing12 : pLegal12) + rendaCarteira12),
    });
  }

  return {
    carreira,
    idadeNormal,
    idadePessoal,
    elegivelFlexibilizacao,
    elegivelNaIdade,
    base,
    mesesAntecipacao,
    mesesAdiamento,
    fatorAjusteIdade,
    fsAplicado,
    pensaoLegalBruta14,
    pensaoAgeingBruta14,
    pensaoEfetivaBruta14,
    pensaoLegal12,
    pensaoAgeing12,
    pensaoEfetiva12,
    pensaoEfetivaLiquida12,
    ultimoSal12,
    ultimoSalLiquido12,
    taxaSubstituicaoBruta,
    taxaSubstituicaoBrutaLegal,
    taxaSubstituicaoBrutaAgeing,
    taxaSubstituicaoLiquida,
    rendimentoAlvoLiquido12,
    fossoMensal12,
    capitalNecessario,
    capitalProjetadoNaReforma,
    rendaComplementarProjetada12,
    excessoOuDeficeCapital,
    aporteTotalNecessarioMes,
    esforcoAdicionalMes,
    tirTotalPAYG,
    tirTrabPAYG,
    trajetoCarteira,
    curvaIdades,
  };
}

/**
 * ── Simulação FIRE Bridge & SWR Dinâmico com Impacto Fiscal (Lei 31/2024) ──
 * Modela o período de transição entre a idade FIRE antecipada e o início da
 * pensão de velhice da Segurança Social (idade pessoal / normal).
 *
 * @param {Object} params
 * @param {number} params.idadeAtual
 * @param {number} params.idadeFIRE Idade estimada do FIRE (ex: 45)
 * @param {number} params.idadeSegSocial Idade início pensão pública (ex: 66.9)
 * @param {number} params.despesaMensalAlvo Despesa desejada no FIRE (em euros de hoje)
 * @param {number} params.pensaoLiquidaMensal12 Pensão mensal líquida da SS (equiv. 12m)
 * @param {number} params.capitalNoFIRE Capital acumulado previsto ao atingir o FIRE
 * @param {number} params.retornoReal Retorno real anual da carteira (ex: 0.05)
 * @param {string} params.estrategiaSWR "bengen" (fixa 4%) | "guyton" (guardrails) | "vpw" (amortização com ponte)
 * @param {number} params.taxaSWRBase SWR base (ex: 0.04)
 * @param {number} params.anosHorizonteTotal Anos de vida total pós-FIRE (ex: 45 -> até aos 90 anos)
 * @param {number} params.fracaoMaisValia Fração do levantamento que é mais-valia tributável (ex: 0.60)
 * @param {number} params.taxaIRS Taxa efetiva de IRS sobre mais-valias (Lei 31/2024: 0.196 para >= 8 anos)
 */
export function calcFireBridgeSimulation({
  idadeAtual = 26,
  idadeFIRE = 45,
  idadeSegSocial = 66.75,
  despesaMensalAlvo = 1500,
  pensaoLiquidaMensal12 = 1000,
  capitalNoFIRE = 450000,
  retornoReal = 0.05,
  estrategiaSWR = "bengen",
  taxaSWRBase = 0.04,
  anosHorizonteTotal = 45,
  fracaoMaisValia = 0.60,
  taxaIRS = 0.196,
}) {
  const anosPonte = Math.max(0, round2(idadeSegSocial - idadeFIRE));
  const despesaMensalSafe = Math.max(0, Number(despesaMensalAlvo) || 0);
  const fracaoSafe = Math.max(0, Math.min(1, Number(fracaoMaisValia) || 0));
  const irsSafe = Math.max(0, Math.min(0.95, Number(taxaIRS) || 0));
  const despesaAnualLiquida = despesaMensalSafe * 12;

  // Gross-up fiscal: para ter 1€ líquido após IRS sobre a fração de mais-valia:
  // Liquido = Bruto * (1 - fracaoSafe * irsSafe)
  const fatorImposto = 1 - (fracaoSafe * irsSafe);
  const fatorGrossUp = fatorImposto > 0 ? 1 / fatorImposto : 1;
  const despesaAnualBrutaFase1 = round2(despesaAnualLiquida * fatorGrossUp);

  // Fase 2: Quando a pensão da Seg. Social entra, a carteira só precisa cobrir o fosso:
  const fossoAnualLiquidoFase2 = Math.max(0, despesaAnualLiquida - (pensaoLiquidaMensal12 * 12));
  const despesaAnualBrutaFase2 = round2(fossoAnualLiquidoFase2 * fatorGrossUp);

  // Capital puro da ponte (se consumido integralmente como anuidade com juros reais):
  const r = retornoReal;
  let capitalPuroPonte = 0;
  if (anosPonte > 0) {
    if (Math.abs(r) < 0.0001) {
      capitalPuroPonte = despesaAnualBrutaFase1 * anosPonte;
    } else {
      capitalPuroPonte = despesaAnualBrutaFase1 * (1 - Math.pow(1 + r, -anosPonte)) / r;
    }
  }
  capitalPuroPonte = round2(capitalPuroPonte);

  // Simulação ano a ano da trajetória do património e do levantamento
  const anosSimulados = Math.max(1, Math.round(anosHorizonteTotal));
  const trajeto = [];
  let saldo = capitalNoFIRE;
  let levantamentoAnualBruto = despesaAnualBrutaFase1;
  let capitalEsgotadoIdade = null;

  for (let ano = 0; ano <= anosSimulados; ano++) {
    const idade = round2(idadeFIRE + ano);
    const emFasePonte = idade < idadeSegSocial;
    const pensaoAnoLiquida = emFasePonte ? 0 : (pensaoLiquidaMensal12 * 12);

    let levantamentoAno = 0;
    if (saldo > 0) {
      if (estrategiaSWR === "guyton") {
        // Guardrails Guyton-Klinger simplificados:
        // Se a taxa de levantamento corrente subir >20% da base, reduz o levantamento em 10%
        // Se descer >20%, permite aumentar 10%
        const swrCorrente = saldo > 0 ? levantamentoAnualBruto / saldo : 1;
        if (swrCorrente > taxaSWRBase * 1.20) {
          levantamentoAnualBruto *= 0.90;
        } else if (swrCorrente < taxaSWRBase * 0.80) {
          levantamentoAnualBruto *= 1.10;
        }
        levantamentoAno = emFasePonte ? levantamentoAnualBruto : Math.min(levantamentoAnualBruto, despesaAnualBrutaFase2);
      } else if (estrategiaSWR === "vpw") {
        // Variable Percentage Withdrawal actuarial (fórmula PMT exata de anuidade)
        const anosRestantes = Math.max(1, anosSimulados - ano + 1);
        const taxaVPW = Math.abs(r) < 1e-6
          ? (1 / anosRestantes)
          : Math.max(0, r / (1 - Math.pow(1 + r, -anosRestantes)));
        const alvoNecessario = emFasePonte ? despesaAnualBrutaFase1 : despesaAnualBrutaFase2;
        levantamentoAno = Math.min(saldo * taxaVPW, alvoNecessario * 1.2);
      } else {
        // Bengen clássico: Fase 1 cobre despesa total; Fase 2 apenas o fosso residual
        levantamentoAno = emFasePonte ? despesaAnualBrutaFase1 : despesaAnualBrutaFase2;
      }
    }

    const swrEfetivo = saldo > 0 ? round2((levantamentoAno / saldo) * 100) : 0;
    const impostoEstimadoAno = round2(levantamentoAno * fracaoSafe * irsSafe);
    const levantamentoLiquido = round2(levantamentoAno - impostoEstimadoAno);

    trajeto.push({
      ano,
      idade,
      fase: emFasePonte ? "Ponte FIRE" : "FIRE + Seg. Social",
      saldoInicial: round2(saldo),
      rendimentoCarteira: round2(Math.max(0, saldo - levantamentoAno) * r),
      levantamentoBruto: round2(levantamentoAno),
      impostoEstimado: impostoEstimadoAno,
      levantamentoLiquido,
      pensaoSegSocialLiquida: round2(pensaoAnoLiquida),
      rendimentoTotalLiquido: round2(levantamentoLiquido + pensaoAnoLiquida),
      swrEfetivo,
    });

    saldo = Math.max(0, (saldo - levantamentoAno) * (1 + r));
    if (saldo === 0 && capitalEsgotadoIdade === null && ano > 0) {
      capitalEsgotadoIdade = idade;
    }
  }

  // Taxa de esforço da carteira na Fase 1 vs Fase 2
  const swrFase1 = capitalNoFIRE > 0 ? round2((despesaAnualBrutaFase1 / capitalNoFIRE) * 100) : 0;
  const saldoPrevistoInicioSS = trajeto.find(t => t.idade >= idadeSegSocial)?.saldoInicial || 0;
  const swrFase2 = saldoPrevistoInicioSS > 0 ? round2((despesaAnualBrutaFase2 / saldoPrevistoInicioSS) * 100) : 0;
  const alivioSWR = round2(swrFase1 - swrFase2);

  return {
    anosPonte,
    despesaAnualLiquida,
    despesaAnualBrutaFase1,
    despesaAnualBrutaFase2,
    capitalPuroPonte,
    capitalNoFIRE,
    saldoPrevistoInicioSS: round2(saldoPrevistoInicioSS),
    swrFase1,
    swrFase2,
    alivioSWR,
    fatorGrossUp: round2(fatorGrossUp),
    taxaIRSEfetiva: round2(irsSafe * 100),
    poupançaFiscalAnual: round2((despesaAnualLiquida / (1 - fracaoSafe * 0.28)) - (despesaAnualLiquida * fatorGrossUp)),
    capitalEsgotadoIdade,
    sucessoAteAos90: capitalEsgotadoIdade === null || capitalEsgotadoIdade >= (idadeFIRE + anosHorizonteTotal),
    trajeto,
  };
}



/**
 * Single Source of Truth (SSOT) para Reforma & FIRE.
 * Liga diretamente o plano financeiro ativo ("O Meu Plano"), o património investido real,
 * e os pressupostos de inflação/retorno para garantir coerência numérica total entre:
 *  - Rota FIRE
 *  - Monte Carlo
 *  - Risco de Crash (Sequence of Returns)
 *  - Poder de Compra Real vs. Nominal
 *  - FIRE Bridge & SWR
 *  - Pensão Seg. Social PT
 */
export function buildUnifiedFireAssumptions({
  cfg = {},
  activePlan = null,
  accumRealData = {},
  realKeys = [],
  portfolioMarketTotal = 0,
  sp500MarketValue = 0,
  inflationAdjusted = null,
  preferencias = {},
  horizonteModo = "reforma", // "reforma" (67a) | "fire" (data FIRE do plano)
} = {}) {
  const safeN = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, safeN(v, lo)));

  const nowYear = new Date().getFullYear();
  const birthYear = safeN(preferencias?.birthYear, nowYear - 30);
  const idadeAtual = clampN(nowYear - birthYear, 18, 65);
  const idadeReformaLegal = Math.round(PT_PENSION_CONSTANTS.IDADE_NORMAL_2027_ANOS);

  const meses = Array.isArray(activePlan?.monthly) ? activePlan.monthly : [];
  const totalMesesPlano = meses.length;

  // Último mês real confirmado
  const ks = (realKeys || []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  const ksValidas = ks.filter(k => accumRealData?.[k]?.sp != null);
  const ultimoMesReal = ksValidas.length ? ksValidas[ksValidas.length - 1] : 0;

  // Capital investido atual (única fonte de verdade)
  const pTotal = safeN(portfolioMarketTotal, 0);
  const spTotal = safeN(sp500MarketValue, 0);
  const lastRealSp = ultimoMesReal > 0 ? safeN(accumRealData[ultimoMesReal]?.sp, 0) : 0;
  let capitalAtual = 0;
  let origemCapital = "O Meu Plano (mês 1)";
  if (pTotal > 0) {
    capitalAtual = pTotal;
    origemCapital = "Portfólio Real (valor de mercado)";
  } else if (spTotal > 0) {
    capitalAtual = spTotal;
    origemCapital = "Posição S&P 500 Real";
  } else if (lastRealSp > 0) {
    capitalAtual = lastRealSp;
    origemCapital = "Auditoria Mensal (último mês confirmado)";
  } else if (meses.length > 0) {
    capitalAtual = safeN(meses[0]?.sp, 0);
  }

  // Aporte mensal projetado (média dos próximos 12 meses de O Meu Plano)
  let aporteMensalPlano = Math.round(safeN(cfg?.sal, 1500) * safeN(cfg?.sp_pct, 0.15));
  if (meses.length > 0) {
    const startIdx = Math.min(ultimoMesReal, Math.max(0, meses.length - 1));
    const slice = meses.slice(startIdx, Math.min(meses.length, startIdx + 12));
    if (slice.length > 0) {
      const avgAsp = slice.reduce((acc, r) => acc + safeN(r?.asp, 0), 0) / slice.length;
      if (avgAsp > 0) aporteMensalPlano = Math.round(avgAsp);
    }
  }

  // Taxas nominais, inflação e retorno real (equação exata de Fisher)
  const retornoNominalAnual = clampN(cfg?.sp_ret ?? 0.08, 0.01, 0.18);
  const inflacaoAnual = clampN(inflationAdjusted?.projectionRate ?? 0.023, 0, 0.08);
  const retornoRealAnual = Math.max(0.005, (1 + retornoNominalAnual) / (1 + inflacaoAnual) - 1);
  const crescSalRealAnual = clampN(cfg?.grow ?? 0.02, 0, 0.08);
  const salarioLiquidoPlano = Math.max(500, safeN(cfg?.sal, 1500));
  const salarioBrutoEstimado = clampN(Math.round((salarioLiquidoPlano / 0.76) / 50) * 50, 870, 15000);
  const despesaMensalFire = clampN(cfg?.fire_desp ?? cfg?.desp ?? 1500, 400, 10000);

  // Alvo FIRE (Preços de Hoje — real)
  const alvoFireReal = Math.max(1000, safeN(activePlan?.fire_n1, despesaMensalFire * 12 * 25));
  const alvoFireComCasaReal = Math.max(1000, safeN(activePlan?.fire_n2, safeN(cfg?.fire_desp2, despesaMensalFire * 0.8) * 12 * 25));

  // Idade e mês FIRE do plano
  const mesFirePlano = activePlan?.ms?.fnc?.m ?? null;
  const idadeFirePlano = activePlan?.ms?.fnc?.age ?? Math.min(idadeReformaLegal, idadeAtual + 25);

  // Horizonte de avaliação unificado (evita compounding absurdo até aos 85 anos / 2086!)
  const mesesAteReforma = Math.max(60, Math.round((idadeReformaLegal - idadeAtual) * 12));
  let horizonteMeses = totalMesesPlano > 0 ? Math.min(totalMesesPlano, ultimoMesReal + mesesAteReforma) : mesesAteReforma;
  if (horizonteModo === "fire" && mesFirePlano != null && mesFirePlano > ultimoMesReal + 12) {
    horizonteMeses = Math.min(totalMesesPlano || mesFirePlano, mesFirePlano);
  }
  horizonteMeses = Math.max(ultimoMesReal + 12, horizonteMeses);
  if (totalMesesPlano > 0) horizonteMeses = Math.min(totalMesesPlano, horizonteMeses);

  const mesesFuturos = Math.max(1, horizonteMeses - ultimoMesReal);
  const anosFuturos = mesesFuturos / 12;
  const deflatorHorizonte = Math.pow(1 + inflacaoAnual, anosFuturos);

  const rowHorizonte = totalMesesPlano > 0 ? meses[Math.min(totalMesesPlano - 1, Math.max(0, horizonteMeses - 1))] : null;
  const horizonteAno = rowHorizonte?.yr ?? (nowYear + Math.round(anosFuturos));
  const horizonteIdade = Math.round(idadeAtual + anosFuturos);

  const alvoFireNominalHorizonte = alvoFireReal * deflatorHorizonte;
  const spPlanoHorizonteNominal = safeN(rowHorizonte?.sp, 0);
  const spPlanoHorizonteReal = spPlanoHorizonteNominal / deflatorHorizonte;
  const richPlanoHorizonteNominal = safeN(rowHorizonte?.rich, spPlanoHorizonteNominal);
  const richPlanoHorizonteReal = richPlanoHorizonteNominal / deflatorHorizonte;

  const origemDados = [
    { id: "capital", campo: "Capital Investido Atual", valor: capitalAtual, formato: "eur", origem: origemCapital },
    { id: "aporte", campo: "Aporte Mensal (Média 12m)", valor: aporteMensalPlano, formato: "eurMes", origem: "O Meu Plano (fases ativas)" },
    { id: "retornoNom", campo: "Retorno Nominal Anual", valor: retornoNominalAnual * 100, formato: "pct", origem: "O Meu Plano (S&P 500)" },
    { id: "inflacao", campo: "Inflação Anual Projetada", valor: inflacaoAnual * 100, formato: "pct", origem: inflationAdjusted?.source || "Eurostat / Pressuposto PT" },
    { id: "retornoReal", campo: "Retorno Real Anual (Fisher)", valor: retornoRealAnual * 100, formato: "pct", origem: "(1 + Nominal) / (1 + Inflação) − 1" },
    { id: "alvoFire", campo: "Alvo FIRE (Preços de Hoje)", valor: alvoFireReal, formato: "eur", origem: `O Meu Plano (${Math.round(despesaMensalFire)} €/mês × 12 × 25)` },
    { id: "horizonte", campo: "Horizonte de Avaliação", valor: `${horizonteAno} (${horizonteIdade} anos)`, formato: "text", origem: horizonteModo === "fire" ? "Data FIRE prevista no Plano" : `Idade legal de reforma PT (${idadeReformaLegal}a)` },
  ];

  return {
    idadeAtual,
    idadeReformaLegal,
    idadeFirePlano,
    mesFirePlano,
    ultimoMesReal,
    horizonteModo,
    horizonteMeses,
    mesesFuturos,
    anosFuturos,
    horizonteAno,
    horizonteIdade,
    capitalAtual,
    origemCapital,
    aporteMensalPlano,
    retornoNominalAnual,
    inflacaoAnual,
    retornoRealAnual,
    crescSalRealAnual,
    salarioLiquidoPlano,
    salarioBrutoEstimado,
    despesaMensalFire,
    alvoFireReal,
    alvoFireComCasaReal,
    alvoFireNominalHorizonte,
    deflatorHorizonte,
    spPlanoHorizonteNominal,
    spPlanoHorizonteReal,
    richPlanoHorizonteNominal,
    richPlanoHorizonteReal,
    origemDados,
  };
}
