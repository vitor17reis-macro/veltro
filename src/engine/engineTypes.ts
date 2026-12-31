export type BucketKey = "sp" | "fm" | "car" | "cas";

// Tipos partilhados do Motor Financeiro & Fiscal PT — Veltro Pro

// ── src/engine/planEngine.ts ──
export interface ReallocateSplit {
  fm?: number;
  sp?: number;
  cas?: number;
  car?: number;
}

export interface CompletedGoalConfig {
  ym?: string;
  fundedBy?: string[];
  residualByBucket?: Record<string, number>;
  reallocateTo?: string | null;
  reallocateByPhase?: Record<string, string>;
  reallocateSplitByPhase?: Record<string, ReallocateSplit>;
}

export interface ExtraGoalConfig {
  id: string;
  nome?: string;
  alvo: number | string;
  init?: number | string;
  pctMensal?: number | string;
  pctF1?: number | string;
  pctF2?: number | string;
  pctF3?: number | string;
  pctF4?: number | string;
  [key: string]: string | number | boolean | null | undefined;
}

export interface PlanConfig {
  sal: number;
  grow: number;
  desp: number;
  sp_pct: number;
  sp_ret: number;
  crypto_m: number;
  crypto_until_m?: number;
  crypto_ret?: number;
  numFases?: number;
  usarAno2026?: boolean;
  fm_t: number;
  fm_26: number;
  fm_f1: number;
  fm_f2: number;
  fm_sub: number;
  car_t: number;
  ca_f3: number;
  casa_v: number;
  cs_f3: number;
  cs_f4: number;
  fire_desp: number;
  fire_desp2: number;
  fm_f2_thresh?: number;
  casa_obj_pct?: number;
  car_f1?: number;
  car_f2?: number;
  casa_f1?: number;
  casa_f2?: number;
  car_sub_hi?: number;
  car_sub_lo?: number;
  casa_sub_f4?: number;
  casa_sub_f3?: number;
  extraGoals?: ExtraGoalConfig[];
  planStartYear?: number;
  planStartMonth?: number;
  f1_end_m?: number;
  f2_end_m?: number;
  f3_end_m?: number;
  sal_novo?: number;
  sal_novo_inicio?: string;
  salGrowthAnchorYm?: string;
  sub_val?: number;
  sub_mes_1?: number;
  sub_mes_2?: number;
  birthYear?: number;
  horizonAge?: number;
  completedGoals?: Record<string, CompletedGoalConfig> | null;
  grow_f1?: number | string | null;
  grow_f2?: number | string | null;
  grow_f3?: number | string | null;
  grow_f4?: number | string | null;
  [key: string]: unknown;
}

export interface RegimeConfig extends PlanConfig {
  fromMonth: number;
}

export interface RealOverrideRow {
  fm?: number | null;
  car?: number | null;
  cas?: number | null;
  sp?: number | null;
  crypto?: number | null;
  sal_real?: number | null;
  livre?: number | null;
}

export interface CompletedGoalEvent {
  key: string;
  ym: string;
  fundedBy: string[];
  drained: Record<string, number>;
  reallocateTo: string | null;
}

export interface PlanMonthlyRow {
  m: number;
  mo: number;
  yr: number;
  isSub: boolean;
  is26: boolean;
  fase: number;
  fm: number;
  car: number;
  cas: number;
  sp: number;
  crypto: number;
  livre: number;
  sal: number;
  base_sal: number;
  rich: number;
  save_rate: number;
  label: string;
  afm: number;
  acar: number;
  acas: number;
  asp: number;
  acrp: number;
  aextra: number;
  extraTotal: number;
  total_saved: number;
  desp: number;
  completedEvents?: CompletedGoalEvent[] | null;
  faseDrop?: { from: number; to: number } | null;
  regimeIndex?: number;
}

export interface MilestoneInfo {
  date: string;
  age: number | null;
  m: number | undefined;
}

export interface ExtraGoalMilestone extends ExtraGoalConfig {
  m: number | null;
  date: string;
  age: number | null;
}

export interface PlanMilestones {
  f2entry: MilestoneInfo;
  fm: MilestoneInfo;
  car: MilestoneInfo;
  cas: MilestoneInfo;
  f4: MilestoneInfo;
  fc: MilestoneInfo;
  fnc: MilestoneInfo;
  extraGoals: ExtraGoalMilestone[];
}

export interface PlanResult {
  monthly: PlanMonthlyRow[];
  cs_obj: number;
  fire_n1: number;
  fire_n2: number;
  ms: PlanMilestones;
  final: PlanMonthlyRow;
  regimesApplied?: RegimeConfig[];
}

export interface ScenarioResult {
  name: string;
  color: string;
  cfg: Partial<PlanConfig>;
  plan: PlanResult;
  yr10: PlanMonthlyRow | undefined;
  yr20: PlanMonthlyRow | undefined;
  final: PlanMonthlyRow;
  fireAge: number | null;
  richFinal: number;
  spFinal: number;
}

export interface FireDistributionItem {
  name: string;
  p: string;
  color: string;
  cfg: Partial<PlanConfig>;
  fireDate: string;
  fireAge: number | null;
  fireM: number | null;
  fireCasaDate: string;
  fireCasaAge: number | null;
  richFinal: number;
  spFinal: number;
}

export interface InflationDataInput {
  projectionRate?: number;
  byYear?: Record<string, number>;
  lastYear?: number | null;
  source?: string | null;
}

export interface InflationYearlyPoint {
  m: number;
  yr: number;
  age: number;
  nominalRich: number;
  realRich: number;
  nominalSp: number;
  realSp: number;
  isProjected: boolean;
}

export interface InflationAdjustedResult {
  inflationRate: number;
  projectionRate: number;
  lastRealYear: number | null;
  hasRealData: boolean;
  source: string | null;
  yearlySeries: InflationYearlyPoint[];
  finalNominalRich: number;
  finalRealRich: number;
  purchasingPowerLoss: number;
  fireN1Real: number;
  fireN2Real: number;
  fireN1NominalAtEnd: number;
  fireN2NominalAtEnd: number;
}

export interface RetirementComparisonResult {
  portugalAvgAge: number;
  fireAge: number;
  fireCasaAge: number | null;
  yearsGainedNoHouse: number;
  yearsGainedWithHouse: number | null;
}

export interface SequenceRiskOptions {
  plan?: PlanResult | null;
  realKeys?: Array<number | string>;
  accumRealData?: Record<number, { sp?: number | null }>;
  horizonteMeses?: number | null;
  spInicialOverride?: number | null;
  inflacaoAnual?: number;
}

export interface SequenceRiskResult {
  spNoShock: number;
  spEarlyShock: number;
  spLateShock: number;
  spNoShockReal?: number;
  spEarlyShockReal?: number;
  spLateShockReal?: number;
  earlyShockImpact: number;
  lateShockImpact: number;
  earlyShockPct: number | null;
  lateShockPct: number | null;
  horizonteMeses?: number;
  horizonteAno?: number | null;
  horizonteIdade?: number;
  spInicial?: number;
  deflatorFim?: number;
}

// ── src/engine/pensoesPT.ts ──
export interface PtPensionConstants {
  IAS_2026: number;
  FS_2026: number;
  FS_2027: number;
  IDADE_NORMAL_2026_ANOS: number;
  IDADE_NORMAL_2027_ANOS: number;
  IDADE_NORMAL_2028_ANOS: number;
  MESES_POR_ANO_PENSAO: number;
  TSU_TRABALHADOR: number;
  TSU_ENTIDADE: number;
  TSU_TOTAL: number;
  AGEING_REPORT_2050_REPLACEMENT: number;
  AGEING_REPORT_BASELINE_REPLACEMENT: number;
}

export interface PtPensionOverrides {
  IAS_2026?: number;
  FS_2026?: number;
  IDADE_NORMAL_2027_ANOS?: number;
}

export interface IasBracket {
  id: string;
  label: string;
  minMult: number;
  maxMult: number;
  rate: number;
}

export interface EscalaoParcela {
  id: string;
  label: string;
  minMult?: number;
  maxMult?: number;
  minVal?: number;
  maxVal?: number | null;
  rate: number;
  parcelaEuros: number;
  pensaoParcela: number;
}

export interface ParcelasEstatutariasResult {
  elegivel: boolean;
  regra?: string;
  nEfetivo: number;
  taxaGlobalEfetiva: number;
  pensaoBaseMensal: number;
  escaloes: EscalaoParcela[];
}

export interface CarreiraPoint {
  idade: number;
  salarioMensalReal: number;
  salarioRevalorizado: number;
  tsuAnualTotal: number;
}

export interface SimularCarreiraRealResult {
  anosTotais: number;
  anosPassados: number;
  anosFuturos: number;
  anosAos60: number;
  rrMensal: number;
  ultimoSalarioReal: number;
  totalTSUTrabalhador: number;
  totalTSUTotal: number;
  series: CarreiraPoint[];
}

export interface SimularPensaoParams {
  idadeAtual?: number;
  idadeInicioDescontos?: number;
  idadeReforma?: number;
  salarioBrutoMensal?: number;
  crescSalReal?: number;
  inflacaoAnual?: number;
  retornoRealCarteira?: number;
  capitalAtualComplementar?: number;
  aporteMensalAtual?: number;
  swrAnual?: number;
  taxaSubstituicaoAlvoLiquida?: number;
  aplicarFatorSustentabilidade?: boolean;
  fatorSustentabilidade?: number;
  cenarioAgeingReport?: boolean;
  compressaoAgeingFator?: number;
  anosNaReforma?: number;
  ias?: number;
}

export interface TrajetoCarteiraPoint {
  idade: number;
  capitalCarteira: number;
  capitalAlvo: number;
  tsuAcumuladaCapitalizada: number;
}

export interface CurvaIdadePoint {
  idade: string;
  idadeNum: number;
  ultimoSalario: number;
  pensaoLegal: number;
  pensaoAgeing: number;
  pensaoComCarteira: number;
  pensaoLegal12: number;
  pensaoAgeing12: number;
  pensaoComCarteira12: number;
}

export interface SimularPensaoResult {
  carreira: SimularCarreiraRealResult;
  idadeNormal: number;
  idadePessoal: number;
  elegivelFlexibilizacao: boolean;
  elegivelNaIdade: boolean;
  base: ParcelasEstatutariasResult;
  mesesAntecipacao: number;
  mesesAdiamento: number;
  fatorAjusteIdade: number;
  fsAplicado: number;
  pensaoLegalBruta14: number;
  pensaoAgeingBruta14: number;
  pensaoEfetivaBruta14: number;
  pensaoLegal12: number;
  pensaoAgeing12: number;
  pensaoEfetiva12: number;
  pensaoEfetivaLiquida12: number;
  ultimoSal12: number;
  ultimoSalLiquido12: number;
  taxaSubstituicaoBruta: number;
  taxaSubstituicaoBrutaLegal: number;
  taxaSubstituicaoBrutaAgeing: number;
  taxaSubstituicaoLiquida: number;
  rendimentoAlvoLiquido12: number;
  fossoMensal12: number;
  capitalNecessario: number;
  capitalProjetadoNaReforma: number;
  rendaComplementarProjetada12: number;
  excessoOuDeficeCapital: number;
  aporteTotalNecessarioMes: number;
  esforcoAdicionalMes: number;
  tirTotalPAYG: number | null;
  tirTrabPAYG: number | null;
  trajetoCarteira: TrajetoCarteiraPoint[];
  curvaIdades: CurvaIdadePoint[];
}

export interface FireBridgeParams {
  idadeAtual?: number;
  idadeFIRE?: number;
  idadeSegSocial?: number;
  despesaMensalAlvo?: number;
  pensaoLiquidaMensal12?: number;
  capitalNoFIRE?: number;
  retornoReal?: number;
  estrategiaSWR?: "bengen" | "guyton" | "vpw" | string;
  taxaSWRBase?: number;
  anosHorizonteTotal?: number;
  fracaoMaisValia?: number;
  taxaIRS?: number;
}

export interface FireBridgeTrajectoryPoint {
  ano: number;
  idade: number;
  fase: string;
  saldoInicial: number;
  rendimentoCarteira: number;
  levantamentoBruto: number;
  impostoEstimado: number;
  levantamentoLiquido: number;
  pensaoSegSocialLiquida: number;
  rendimentoTotalLiquido: number;
  swrEfetivo: number;
}

export interface FireBridgeResult {
  anosPonte: number;
  despesaAnualLiquida: number;
  despesaAnualBrutaFase1: number;
  despesaAnualBrutaFase2: number;
  capitalPuroPonte: number;
  capitalNoFIRE: number;
  saldoPrevistoInicioSS: number;
  swrFase1: number;
  swrFase2: number;
  alivioSWR: number;
  fatorGrossUp: number;
  taxaIRSEfetiva: number;
  poupançaFiscalAnual: number;
  capitalEsgotadoIdade: number | null;
  sucessoAteAos90: boolean;
  trajeto: FireBridgeTrajectoryPoint[];
}

export interface UnifiedFireAssumptionsInput {
  cfg?: Partial<PlanConfig>;
  activePlan?: PlanResult | null;
  accumRealData?: Record<number, { sp?: number | null }>;
  realKeys?: Array<number | string>;
  portfolioMarketTotal?: number;
  sp500MarketValue?: number;
  inflationAdjusted?: InflationAdjustedResult | null;
  preferencias?: { birthYear?: number | string | null };
  horizonteModo?: "reforma" | "fire" | string;
}

export interface UnifiedFireAssumptionsResult {
  idadeAtual: number;
  idadeReformaLegal: number;
  idadeFirePlano: number;
  mesFirePlano: number | null;
  ultimoMesReal: number;
  horizonteModo: string;
  horizonteMeses: number;
  mesesFuturos: number;
  anosFuturos: number;
  horizonteAno: number;
  horizonteIdade: number;
  capitalAtual: number;
  origemCapital: string;
  aporteMensalPlano: number;
  retornoNominalAnual: number;
  inflacaoAnual: number;
  retornoRealAnual: number;
  crescSalRealAnual: number;
  salarioLiquidoPlano: number;
  salarioBrutoEstimado: number;
  despesaMensalFire: number;
  alvoFireReal: number;
  alvoFireComCasaReal: number;
  alvoFireNominalHorizonte: number;
  deflatorHorizonte: number;
  spPlanoHorizonteNominal: number;
  spPlanoHorizonteReal: number;
  richPlanoHorizonteNominal: number;
  richPlanoHorizonteReal: number;
  origemDados: Array<{ id: string; campo: string; valor: number | string; formato: string; origem: string }>;
}

// ── src/engine/fireMetrics.ts ──
export interface RealMonthRecord {
  sp?: number | null;
  fm?: number | null;
  car?: number | null;
  cas?: number | null;
  livre?: number | null;
  sal_real?: number | null;
  desp_real?: number | null;
  d_renda?: number | null;
  d_alimentacao?: number | null;
  d_transporte?: number | null;
  d_saude?: number | null;
  d_lazer?: number | null;
  d_outros?: number | null;
  [key: string]: number | string | null | undefined;
}

export type RealDataMap = Record<number, RealMonthRecord>;

export interface ScoreBreakdownItem {
  label: string;
  pts: number;
  max: number;
  pct: number;
  status: "on-track" | "watch" | "lagging";
}

export interface ScoreResult {
  score: number;
  bd: ScoreBreakdownItem[];
  fireGrade: { label: string; color: string };
  nMonths: number;
  streak: number;
}

export interface FireMetricsResult {
  nMonths: number;
  avgSavingsRate: number | null;
  fireProgress: number | null;
  fireProgressCasa: number | null;
  mesesAteFirePlano: number | null;
  richReal: number;
  richDelta: number | null;
  richDeltaPct: number | null;
  lastM: number;
  annualizedWarning: string | null;
}

export interface FireVelocityPoint {
  m: number;
  label: string;
  velocity: number;
  richDelta: number;
}

export interface FireVelocityResult {
  velocities: FireVelocityPoint[];
  currentVelocity: number;
  acceleration: number | null;
  mesesEstimados: number | null;
  trend: "neutral" | "accelerating" | "decelerating" | "stable";
}

export interface CrossoverResult {
  crossoverRow: PlanMonthlyRow | undefined;
  crossoverDate: string;
  crossoverAge: number | null;
  crossoverPct: number;
  currentPassive: number;
  desp: number;
  realPoints: Array<{ m: number; label: string; rich: number; passive: number; desp: number }>;
  planSeries: Array<{ label: string; passive: number; desp: number; rich: number }>;
}

export interface ResilienceResult {
  score: number;
  grade: { label: string; color: string };
  employmentShock: number;
  marketShockMonths: number | null;
  expenseShockRunway: number;
  fm: number;
  rich: number;
}

export interface DespesaFireCostItem {
  k: string;
  l: string;
  avg: number;
  fireCost: number;
  firePct: number;
  fireDays: number;
}

export interface SavingsEfficiencyResult {
  realRate: number;
  neededRate: number;
  efficiency: number | null;
  margin: number;
  fireImpact: number | null;
  status: "unknown" | "excellent" | "on-track" | "watch" | "critical";
}

export interface DespesaCategoryAnalysis {
  k: string;
  l: string;
  color: string;
  vals: number[];
  avg: number;
  last: number;
  max: number;
  min: number;
  std: number;
  isAnomaly: boolean;
  anomalyFactor: number;
  trend: number;
}

export interface DespesasAnalysisResult {
  categories: DespesaCategoryAnalysis[];
  totalByMonth: Array<{ label: string; total: number }>;
  keys: number[];
}

export interface MonteCarloOptions {
  nSims?: number;
  volatilidadeAnual?: number;
  modoRetorno?: "aritmetico" | "cagr" | string;
  fatorAporte?: number;
  inflacaoAnual?: number;
  seed?: number;
  horizonteMeses?: number | null;
  spInicialOverride?: number | null;
}

export interface MonteCarloPercentile {
  m: number | null;
  age: number | null;
  date: string | null;
}

export interface MonteCarloResult {
  nSims: number;
  seed: number;
  probabilidade: number;
  ic95: [number, number];
  probFinal: number;
  p10: MonteCarloPercentile;
  p50: MonteCarloPercentile;
  p90: MonteCarloPercentile;
  patrimonioFinal: { p10: number; p50: number; p90: number };
  patrimonioFinalReal: { p10: number; p50: number; p90: number };
  alvoFinal: number;
  alvoFinalReal: number;
  horizonteMeses: number;
  horizonteAno: number | null;
  horizonteIdade: number;
  spInicial: number;
  deflatorFim: number;
  volatilidadeAnual: number;
  modoRetorno: string;
  fatorAporte: number;
  inflacaoAnual: number;
}

export interface CoastFireDateInfo {
  m: number;
  idade: number;
  data: string;
}

export interface CoastFireResult {
  spAtual: number;
  coastAtual: number;
  jaAtingiu: boolean;
  semAlvoNoPlano: boolean;
  mesAlvo: number;
  atrasoFaceAoPlano: number;
  dataAlvo: CoastFireDateInfo | null;
  mesCoast: CoastFireDateInfo | null;
  faltaEmEuros: number;
}

export interface RecuperarAtrasoResult {
  jaAtingido: boolean;
  mesAlvo: number;
  mesesRestantes: number;
  spBase?: number;
  extraPorMes: number | null;
  prazoEsgotado: boolean;
}

export interface FatorAporteOptions extends MonteCarloOptions {
  fatorMin?: number;
  fatorMax?: number;
  iteracoes?: number;
}

export interface MonteCarloSensibilidadeRow {
  vol: number;
  aritmetico: { prob: number; p50: string | null } | null;
  cagr: { prob: number; p50: string | null } | null;
}

export interface ParamHistoryEntry {
  planMonthFrom?: number;
  label?: string;
}

export interface LifestyleCreepSegment {
  label: string;
  fromMonth: number;
  avgSal: number;
  avgDesp: number;
  nMonths: number;
}

export interface LifestyleCreepComparison {
  from: string;
  to: string;
  salChangePct: number;
  despChangePct: number;
  creepRatio: number | null;
  isCreeping: boolean;
}

export interface CategoryHeatmapResult {
  rows: Array<{
    k: BucketKey;
    l: string;
    cells: Array<{ m: number; label: string; pct: number | null }>;
  }>;
  months: Array<{ m: number; label: string }>;
}

export interface FireSensitivityRow {
  deltaPp: number;
  sp_pct: number;
  fireM: number | null;
  fireDate: string;
  monthsDiff: number | null;
}

export interface FmProjectedRunwayResult {
  alreadyReached: boolean;
  monthsToTarget: number | null;
  avgMonthlyGrowth: number;
  stalled?: boolean;
}

export interface TargetProjectionResult {
  alreadyReached: boolean;
  monthsToTarget: number | null;
  avgMonthlyGrowth: number;
  stalled?: boolean;
  currentValue: number;
  targetMonth?: number;
}

export interface PlanAccuracyResult {
  rows: Array<{ k: BucketKey; l: string; within5: number; total: number; accuracyPct: number | null }>;
  overallAccuracy: number;
}

export interface CashflowVolatilityResult {
  avg: number;
  stdDev: number;
  coefficientOfVariation: number | null;
  grade: "unknown" | "stable" | "moderate" | "volatile";
  nMonths: number;
}

export interface PlanAlert {
  type: "warn" | "danger" | "success" | "fire";
  icon: string;
  msg: string;
}
