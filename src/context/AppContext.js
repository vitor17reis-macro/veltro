import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { makeTheme } from "../theme";
import {
  runPlan, runPlanWithRegimes, calcScore, getAlerts,
  calcFIREMetrics, calcFIREVelocity, calcCrossover, calcResilience,
  calcDespesasFIRECost, calcSavingsEfficiency, calcShadowPortfolio,
  calcMaxDrawdown, calcFIREDistribution, calcDespesasAnalysis, calcCoreVsSatellite, calcInflationAdjusted,
  calcLifestyleCreep, calcCategoryHeatmap, calcFIRESensitivity,
  calcFMProjectedRunway, calcPlanAccuracy, calcCashflowVolatility, calcRetirementComparison, calcSequenceRisk,
  calcRebalanceamento, setCurrencySymbol, setDateFormatPref, setBirthDatePref, setPlanStartPref, ff,
} from "../engine";
import { setPtPensionOverrides } from "../engine/pensoesPT";
import { normalizeAssetClass } from "../engine/portfolioStore";
import { planMonthToYearMonth } from "../utils/trackerSync";
import { computeAmortizationSlices } from "../../lib/amortization";


const DEFAULT_GOAL_LABELS = {
  fm:  { nome: "Fundo de Maneio", icon: "🛡️", ativo: true },
  car: { nome: "Poupança Veículo", icon: "🚗", ativo: true },
  cas: { nome: "Entrada Imóvel", icon: "🏡", ativo: true, modoDireto: false },
};

const DEFAULTS = {
  birthYear: 1995, birthMonth: 1,
  planStartYear: 2026, planStartMonth: 4,
  numFases: 4, usarAno2026: true,
  goalLabels: DEFAULT_GOAL_LABELS,
  extraGoals: [],
  f1_end_m: 0, f2_end_m: 0, f3_end_m: 0,
  sal: 1250, grow: 0.02, desp: 500, sp_pct: 0.1, sp_ret: 0.1,
  ppr_m: 0, ppr_ret: 0.02, crypto_m: 250, crypto_until_m: 9, crypto_ret: 0,
  fm_t: 15000, car_t: 10000, casa_v: 300000,
  fm_26: 0.2, fm_f1: 0.4, fm_f2: 0.2, fm_sub: 0.8,
  ca_f3: 0.15, cs_f3: 0.2, cs_f4: 0.35,
  fire_desp: 1200, fire_desp2: 800,
  fm_f2_thresh: 0.533, casa_obj_pct: 0.13,
  car_f1: 0.05, car_f2: 0.10, casa_f1: 0.05, casa_f2: 0.10,
  car_sub_hi: 0.60, car_sub_lo: 0.20, casa_sub_f4: 1.00, casa_sub_f3: 0.40,
};

// Campos que se acumulam (saldos), os restantes (sal_real, despesas, notas) ficam mensais
const ACCUM_FIELDS = ["sp", "fm", "car", "cas", "crypto"];
const WEB_STORAGE_KEY = "veltro_pro_saved_data";

async function loadPersistedData() {
  if (window.electronAPI && typeof window.electronAPI.loadData === "function") {
    return (await window.electronAPI.loadData()) || {};
  }
  try {
    const saved = window.localStorage?.getItem(WEB_STORAGE_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
}

async function persistData(merged) {
  if (window.electronAPI && typeof window.electronAPI.saveData === "function") {
    const res = await window.electronAPI.saveData(merged);
    if (res && res.ok === false) {
      throw new Error(res.error || "Falha ao guardar dados.");
    }
  } else {
    try {
      window.localStorage?.setItem(WEB_STORAGE_KEY, JSON.stringify(merged));
    } catch {}
  }
}

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  const [raw, setRaw] = useState(null);
  const [portfolioOverride, setPortfolioOverride] = useState(null);
  const [realDataOverride, setRealDataOverride] = useState(null);
  const [saveStatus, setSaveStatus] = useState(null); // null | "saving" | "saved" | "error"
  const [valoresEscondidos, setValoresEscondidos] = useState(false);
  const [inflationData, setInflationData] = useState(null);
  const [cashboardSummary, setCashboardSummary] = useState(null);
  const [budgetAlerts, setBudgetAlerts] = useState([]);

  const reloadCashboardSummary = useCallback(() => {
    if (window.electronAPI?.cashboardLoad) {
      return window.electronAPI.cashboardLoad()
        .then((d) => {
          setCashboardSummary(d || null);
          if (d?.categories && d?.transactions) {
            const currentYm = new Date().toISOString().slice(0, 7);
            const spentByCat = {};
            for (const t of d.transactions) {
              const catKey = t.category || t.category_id;
              if (t.type !== "expense" || !catKey) continue;
              if (t.is_amortized && Number(t.total_units) > 0) {
                try {
                  const slices = computeAmortizationSlices({
                    amount: Number(t.amount) || 0,
                    date: t.date || "",
                    amortizationStart: t.amortization_start || t.date || "",
                    totalUnits: Number(t.total_units),
                    unitType: t.unit_type || "months",
                  });
                  const hit = slices.find(s => s.monthKey === currentYm);
                  if (hit && hit.amount > 0) {
                    spentByCat[catKey] = (spentByCat[catKey] || 0) + hit.amount;
                  }
                } catch {}
              } else if ((t.date || "").startsWith(currentYm)) {
                spentByCat[catKey] = (spentByCat[catKey] || 0) + (Number(t.amount) || 0);
              }
            }
            const nextAlerts = [];
            for (const c of d.categories) {
              const limit = Number(c.budget ?? c.monthly_budget) || 0;
              if (limit <= 0) continue;
              const spent = spentByCat[c.id] || 0;
              const pct = Math.round((spent / limit) * 100);
              if (pct >= 100) {
                nextAlerts.push({ type: "danger", icon: "🚨", msg: `Orçamento ${c.name}: €${spent.toFixed(2)} / €${limit.toFixed(0)} (${pct}%)`, route: "/movimentos" });
              } else if (pct >= 80) {
                nextAlerts.push({ type: "warn", icon: "⚠️", msg: `Orçamento ${c.name} a ${pct}% (€${spent.toFixed(2)} / €${limit.toFixed(0)})`, route: "/movimentos" });
              }
            }
            setBudgetAlerts(nextAlerts);
          } else {
            setBudgetAlerts([]);
          }
          return d || null;
        })
        .catch(() => {
          setCashboardSummary(null);
          return null;
        });
    }
    return Promise.resolve(null);
  }, []);

  useEffect(() => {
    reloadCashboardSummary();
  }, [reloadCashboardSummary]);

  // Recarrega CashBoard SQLite em tempo real quando ocorrem mutações (despesas, contas, regras)
  useEffect(() => {
    if (!window.electronAPI?.onCashboardUpdated) return;
    const off = window.electronAPI.onCashboardUpdated(() => {
      reloadCashboardSummary();
    });
    return () => { if (typeof off === "function") off(); };
  }, [reloadCashboardSummary]);

  useEffect(() => {
    if (window.electronAPI?.getInflationData) {
      window.electronAPI.getInflationData()
        .then((d) => setInflationData(d || null))
        .catch(() => setInflationData(null));
    }
  }, []);

  useEffect(() => {
    loadPersistedData()
      .then((d) => setRaw(d || {}))
      .catch((err) => { console.error("Erro ao carregar:", err); setRaw({}); });
  }, []);

  // Recarrega os dados quando o processo principal avisa que algo mudou
  // fora da app (ex: "Atualizar Preços" disparado a partir da tray).
  useEffect(() => {
    if (!window.electronAPI?.onDataUpdated) return;
    const handler = () => {
      window.electronAPI.loadData?.()
        .then((d) => setRaw(d || {}))
        .catch(() => {});
    };
    const off = window.electronAPI.onDataUpdated(handler);
    return () => { if (typeof off === "function") off(); };
  }, []);

  const toggleValoresEscondidos = useCallback(() => setValoresEscondidos(v => !v), []);

  const computedCtx = useMemo(() => {
    if (!raw) return null;

    const cfg = { ...DEFAULTS, ...raw };
    const preferencias = { tema: "dark", themePreset: "obsidian", accentColor: "cyan", radiusStyle: "soft", slicerStyle: "pill", fontPreset: "editorial", cardStyle: "elevated", moeda: "EUR", formatoData: "DD/MM/AAAA", pinnedMetrics: [], densidade: "normal", ...(raw.preferencias || {}) };
    const T = makeTheme(preferencias.tema !== "light", preferencias.densidade === "compact", { preset: preferencias.themePreset, accent: preferencias.accentColor, radiusStyle: preferencias.radiusStyle, slicerStyle: preferencias.slicerStyle, fonte: preferencias.fonte, fontPreset: preferencias.fontPreset, cardStyle: preferencias.cardStyle });
    const MOEDA_SIMBOLOS = { EUR: "€", USD: "$", GBP: "£" };
    setCurrencySymbol(MOEDA_SIMBOLOS[preferencias.moeda] || "€");
    setDateFormatPref(preferencias.formatoData);
    setBirthDatePref(preferencias.birthYear || cfg.birthYear || 2001, preferencias.birthMonth || cfg.birthMonth || 8);
    setPtPensionOverrides(preferencias.ptPensionOverrides || null);
    setPlanStartPref(cfg.planStartYear || 2026, cfg.planStartMonth || 4);

    // ── Histórico de Estratégia (regimes) ──────────────────────────────────
    // paramHistory guarda blocos de parâmetros que entram em vigor a partir
    // de um certo mês do plano. Ex: salário sobe para €1500 a partir do mês 13.
    // Os meses anteriores ao regime mantêm os pressupostos antigos.
    const effectiveBirthYear = Number(preferencias.birthYear || cfg.birthYear || 2001);
    const effectiveHorizonAge = Math.max(67, Math.min(95, Number(preferencias.horizonAge || cfg.horizonAge || 85)));
    const effectiveSalGrowthAnchorYm = cfg.salGrowthAnchorYm || (Number(cfg.sal_novo) > 0 && cfg.sal_novo_inicio ? cfg.sal_novo_inicio : "");
    const paramHistory = raw.paramHistory || [];
    const regimes = paramHistory.length > 0
      ? paramHistory
          .slice()
          .sort((a, b) => (a.planMonthFrom||1) - (b.planMonthFrom||1))
          .map(r => ({
            ...DEFAULTS,
            planStartYear: cfg.planStartYear ?? DEFAULTS.planStartYear,
            planStartMonth: cfg.planStartMonth ?? DEFAULTS.planStartMonth,
            extraGoals: cfg.extraGoals ?? DEFAULTS.extraGoals,
            f1_end_m: cfg.f1_end_m ?? 0,
            f2_end_m: cfg.f2_end_m ?? 0,
            f3_end_m: cfg.f3_end_m ?? 0,
            sal_novo: cfg.sal_novo ?? 0,
            sal_novo_inicio: cfg.sal_novo_inicio ?? "",
            salGrowthAnchorYm: effectiveSalGrowthAnchorYm,
            sub_val: cfg.sub_val ?? 0,
            sub_mes_1: cfg.sub_mes_1 ?? 7,
            sub_mes_2: cfg.sub_mes_2 ?? 12,
            birthYear: effectiveBirthYear,
            horizonAge: effectiveHorizonAge,
            ...r.params,
            fromMonth: r.planMonthFrom || 1,
          }))
      : [{ ...DEFAULTS, ...cfg, salGrowthAnchorYm: effectiveSalGrowthAnchorYm, birthYear: effectiveBirthYear, horizonAge: effectiveHorizonAge, fromMonth: 1 }];

    const plan = regimes.length > 1
      ? runPlanWithRegimes(regimes)
      : runPlan(regimes[0]);

    // realData: aportes/valores mensais brutos (fonte de verdade = JSON + overrides locais)
    const realData = realDataOverride || raw.realData || {};
    const realKeys  = Object.keys(realData).map(Number).sort((a, b) => a - b);

    const nowDate = new Date();
    const curPlanMonth = plan?.monthly?.find(
      (m) => m.yr === nowDate.getFullYear() && m.mo === nowDate.getMonth() + 1
    );
    const sal   = curPlanMonth?.base_sal ?? cfg.sal;
    const desp  = cfg.desp;
    const fm_t  = cfg.fm_t;
    const car_t = cfg.car_t;
    const casa_v= cfg.casa_v;

    // ── Posições reais de mercado classificadas por classe real (ETF, Ações, Obrigações, Crypto) ──
    const portfolio_posicoes = portfolioOverride || raw.portfolio_posicoes || [];
    const getPosClass = (p) => normalizeAssetClass(p?.classe || p?.categoria);
    const sumPosMarket = (arr) => arr.reduce((sum, p) => sum + (Number(p.quantidade) || 0) * (Number(p.precoActual) || 0), 0);
    const sumPosInvested = (arr) => arr.reduce((sum, p) => sum + (Number(p.quantidade) || 0) * (Number(p.precoMedio) || 0), 0);

    const etfPositions = portfolio_posicoes.filter(p => getPosClass(p) === "ETF");
    const acoesPositions = portfolio_posicoes.filter(p => getPosClass(p) === "Acoes");
    const obrigacoesPositions = portfolio_posicoes.filter(p => getPosClass(p) === "Obrigacoes");
    const cryptoPositions = portfolio_posicoes.filter(p => getPosClass(p) === "Crypto");
    const otherNonCryptoPositions = portfolio_posicoes.filter(p => {
      const cls = getPosClass(p);
      return cls !== "ETF" && cls !== "Acoes" && cls !== "Obrigacoes" && cls !== "Crypto";
    });

    const sp500MarketValue = etfPositions.length > 0 ? sumPosMarket(etfPositions) : null;
    const sp500InvestedValue = sumPosInvested(etfPositions);
    const acoesMarketValue = sumPosMarket(acoesPositions);
    const acoesInvestedValue = sumPosInvested(acoesPositions);
    const obrigacoesMarketValue = sumPosMarket(obrigacoesPositions);
    const obrigacoesInvestedValue = sumPosInvested(obrigacoesPositions);
    const otherMarketValue = sumPosMarket(otherNonCryptoPositions);
    const otherInvestedValue = sumPosInvested(otherNonCryptoPositions);
    const tradExtraMarketValue = acoesMarketValue + obrigacoesMarketValue + otherMarketValue;
    const tradExtraInvestedValue = acoesInvestedValue + obrigacoesInvestedValue + otherInvestedValue;

    const hasCryptoPositions = cryptoPositions.length > 0;
    const cryptoMarketValue = sumPosMarket(cryptoPositions);
    const cryptoInvestedValue = sumPosInvested(cryptoPositions);
    const portfolioMarketTotal = (sp500MarketValue || 0) + tradExtraMarketValue + cryptoMarketValue;
    const portfolioInvestedTotal = sp500InvestedValue + tradExtraInvestedValue + cryptoInvestedValue;

    // ── Saldos acumulados (stock) a partir dos aportes mensais (flow) ─────────
    // O campo "sp" do último mês é substituído pelo valor de mercado real do ETF,
    // quando disponível no portfólio (em vez da soma simples de aportes).
    const accumRealData = computeInline(realData, realKeys, sp500MarketValue);

    // ── Widget na barra de menu do macOS (#37) ────────────────────────────────
    // Sempre que o património líquido acumulado muda, envia o valor formatado
    // para o processo principal do Electron, que o mostra na barra de menu.
    const lastKeyForTray = realKeys.length > 0 ? realKeys[realKeys.length - 1] : null;
    const prevKeyForTray = realKeys.length > 1 ? realKeys[realKeys.length - 2] : null;
    const nwMetas = lastKeyForTray != null
      ? (accumRealData[lastKeyForTray]?.fm ?? 0)
        + (accumRealData[lastKeyForTray]?.sp ?? 0)
        + (accumRealData[lastKeyForTray]?.car ?? 0)
        + (accumRealData[lastKeyForTray]?.cas ?? 0)
        + (accumRealData[lastKeyForTray]?.crypto ?? 0)
      : 0;
    const livreAcumulado = realKeys.reduce((s, k) => s + (Number(realData[k]?.livre) || 0), 0);
    const sqliteAccounts = cashboardSummary?.accounts || [];
    const sqliteTotalBalance = sqliteAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const sqliteLiquidBalance = sqliteAccounts
      .filter(a => a.type === "checking" || a.type === "cash")
      .reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const cashboardCryptoAccum = lastKeyForTray != null ? (accumRealData[lastKeyForTray]?.crypto ?? 0) : 0;
    const cryptoEffectiveMarket = hasCryptoPositions ? cryptoMarketValue : cashboardCryptoAccum;
    const nwMetasMarket = lastKeyForTray != null
      ? (accumRealData[lastKeyForTray]?.fm ?? 0)
        + (accumRealData[lastKeyForTray]?.sp ?? 0)
        + tradExtraMarketValue
        + (accumRealData[lastKeyForTray]?.car ?? 0)
        + (accumRealData[lastKeyForTray]?.cas ?? 0)
        + cryptoEffectiveMarket
      : tradExtraMarketValue + cryptoEffectiveMarket;
    const nwAtual = nwMetasMarket + (sqliteLiquidBalance > 0 ? sqliteLiquidBalance : Math.max(0, livreAcumulado));
    const nwPrevForTray = prevKeyForTray != null
      ? (accumRealData[prevKeyForTray]?.fm ?? 0)
        + (accumRealData[prevKeyForTray]?.sp ?? 0)
        + (accumRealData[prevKeyForTray]?.car ?? 0)
        + (accumRealData[prevKeyForTray]?.cas ?? 0)
        + (accumRealData[prevKeyForTray]?.crypto ?? 0)
      : null;
    const momPctForTray = (nwPrevForTray != null && nwPrevForTray > 0)
      ? ((nwAtual - nwPrevForTray) / nwPrevForTray) * 100
      : null;

    // ── Plano "Realista": histórico real + projeção futura ────────────────────
    // Ao contrário de `plan` (puramente teórico, usado para comparar real vs
    // plano nos alertas/scores), este parte do património real acumulado em
    // cada mês confirmado e só simula "no escuro" a partir do último mês real.
    const planRealista = regimes.length > 1
      ? runPlanWithRegimes(regimes, accumRealData)
      : runPlan(regimes[0], accumRealData);

    // ── Função de update: actualiza realData localmente (sessão) ──────────────
    const updateReal = (m, key, val) => {
      setRealDataOverride(prev => {
        const base = prev || raw.realData || {};
        return { ...base, [m]: { ...base[m], [key]: val } };
      });
    };

    // Persiste o realData actual (com overrides desta sessão) de volta ao ficheiro ou localStorage
    const saveRealData = async (dataOverride) => {
      setSaveStatus("saving");
      try {
        const dataToSave = dataOverride || realData;
        const current = await loadPersistedData();
        const base = (current && Object.keys(current).length > 0) ? current : raw;
        const merged = { ...base, realData: dataToSave };
        await persistData(merged);
        setRaw(merged);
        setRealDataOverride(null);
        if (window.electronAPI?.cashboardSaveNetWorthSnapshot && dataToSave) {
          const keys = Object.keys(dataToSave).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
          const lastM = keys[keys.length - 1];
          const row = lastM ? dataToSave[lastM] : null;
          if (row) {
            const ym = planMonthToYearMonth(lastM, cfg.planStartYear ?? 2026, cfg.planStartMonth ?? 4);
            const mo = Number(ym.slice(5, 7)) || 1;
            const PT_M = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
            const accs = cashboardSummary?.accounts || [];
            const ordemBal = Math.round(
              accs
                .filter((a) => (a.type ? (a.type === "checking" || a.type === "cash") : /ordem|cartão sa|cartao sa/i.test(a.name || "")))
                .reduce((s, a) => s + (Number(a.balance) || 0), 0),
            );
            const fmBal = Math.round(accs.filter(a => /maneio/i.test(a.name || "")).reduce((s, a) => s + (Number(a.balance) || 0), 0));
            const carBal = Math.round(accs.filter(a => /carro|ve[ií]culo/i.test(a.name || "")).reduce((s, a) => s + (Number(a.balance) || 0), 0));
            const casBal = Math.round(accs.filter(a => /casa|im[oó]vel/i.test(a.name || "")).reduce((s, a) => s + (Number(a.balance) || 0), 0));
            const tradVal = Math.round((sp500MarketValue || 0) + (tradExtraMarketValue || 0));
            const cryptoVal = Math.round(cryptoEffectiveMarket || 0);
            window.electronAPI.cashboardSaveNetWorthSnapshot({
              ym,
              label: PT_M[mo - 1] || ym,
              ordem: ordemBal,
              fm: fmBal,
              carro: carBal,
              casa: casBal,
              tradicional: tradVal,
              crypto: cryptoVal,
              total: ordemBal + fmBal + carBal + casBal + tradVal + cryptoVal,
            }).catch(() => {});
          }
        }
        setSaveStatus("saved");
      } catch (err) {
        console.error("Erro ao guardar realData:", err);
        setSaveStatus("error");
      } finally {
        setTimeout(() => setSaveStatus(null), 3000);
      }
    };

    // Persiste preferências de UI (tema, moeda, formato de data)
    const savePreferencias = async (novasPrefs) => {
      try {
        const current = await loadPersistedData();
        const base = (current && Object.keys(current).length > 0) ? current : raw;
        const merged = { ...base, preferencias: { ...preferencias, ...(base.preferencias || {}), ...novasPrefs } };
        await persistData(merged);
        setRaw(merged);
        return true;
      } catch (err) {
        console.error("Erro ao guardar preferências:", err);
        return false;
      }
    };

    // Grava as regras/parâmetros principais do plano (e opcionalmente preferências atómicas)
    const savePlanConfig = async (newParams, extraPrefs = null) => {
      setSaveStatus("saving");
      try {
        const current = await loadPersistedData();
        const base = (current && Object.keys(current).length > 0) ? current : raw;
        const updatedCfg = { ...cfg, ...newParams };
        // Se existir paramHistory com 1 regime base, atualiza também o regime ativo
        let updatedHistory = (base.paramHistory || []).slice();
        if (updatedHistory.length > 0) {
          const lastIdx = updatedHistory.length - 1;
          updatedHistory[lastIdx] = {
            ...updatedHistory[lastIdx],
            params: { ...(updatedHistory[lastIdx].params || {}), ...newParams },
          };
        }
        const merged = {
          ...base,
          ...updatedCfg,
          paramHistory: updatedHistory,
          ...(extraPrefs ? { preferencias: { ...preferencias, ...(base.preferencias || {}), ...extraPrefs } } : {}),
        };
        await persistData(merged);
        setRaw(merged);
        setSaveStatus("saved");
      } catch (err) {
        console.error("Erro ao guardar configuração do plano:", err);
        setSaveStatus("error");
      } finally {
        setTimeout(() => setSaveStatus(null), 3000);
      }
    };

    // Grava um novo regime de estratégia (ex: "salário sobe para €1500 a partir de Abril 2027")
    // Os meses anteriores ao novo regime mantêm-se com os pressupostos antigos.
    const saveNewRegime = async (fromMonth, newParams, label) => {
      setSaveStatus("saving");
      try {
        const current = await loadPersistedData();
        const base = (current && Object.keys(current).length > 0) ? current : raw;
        const existingHistory = (base.paramHistory || []).slice();
        // Fecha o regime anterior (se existir e for imediatamente anterior) — opcional, informativo
        const newEntry = {
          id: Date.now(),
          label: label || `regime desde mês ${fromMonth}`,
          dateFrom: new Date().toISOString().slice(0, 10),
          dateTo: null,
          planMonthFrom: fromMonth,
          planMonthTo: null,
          params: { ...cfg, ...newParams },
        };
        const updatedHistory = [...existingHistory, newEntry];
        const existingEventos = (base.eventos || []).slice();
        const updatedEventos = [...existingEventos, { mes: fromMonth, texto: newEntry.label }];
        const merged = { ...base, paramHistory: updatedHistory, eventos: updatedEventos };
        await persistData(merged);
        setRaw(merged);
        setSaveStatus("saved");
      } catch (err) {
        console.error("Erro ao guardar novo regime:", err);
        setSaveStatus("error");
      } finally {
        setTimeout(() => setSaveStatus(null), 3000);
      }
    };

    const healthScore = calcScore(accumRealData, plan, sal, desp);
    const alerts       = getAlerts(accumRealData, plan, fm_t, car_t, desp);

    const lastKey  = realKeys[realKeys.length - 1];
    const lastReal = lastKey != null ? realData[lastKey] : null;

    const yearlyData = plan.monthly.filter(r => r.mo === 12 || r.m === plan.monthly.length);

    // ── Métricas de elite ──────────────────────────────────────────────────────
    const fireMetrics   = calcFIREMetrics(accumRealData, plan, sal, desp);
    const fireProgressPctForTray = fireMetrics?.fireProgress != null ? fireMetrics.fireProgress * 100 : null;
    const fireVelocity  = calcFIREVelocity(accumRealData, plan);
    const crossover     = calcCrossover(plan, accumRealData, desp);
    const resilience    = calcResilience(accumRealData, plan, fm_t, car_t, desp, sal);
    const despesasFIRE  = calcDespesasFIRECost(realData, plan, desp);
    const savingsEff    = calcSavingsEfficiency(realData, plan, sal, desp);
    const despesasAnalysis = calcDespesasAnalysis(realData);
    const fireDistribution = calcFIREDistribution(cfg);
    const inflationAdjusted = calcInflationAdjusted(plan, inflationData); // dados reais Eurostat + projecção pela média histórica
    const lifestyleCreep = calcLifestyleCreep(realData, paramHistory);
    const categoryHeatmap = calcCategoryHeatmap(accumRealData, plan);
    const fireSensitivity = calcFIRESensitivity(regimes[regimes.length-1]);
    const fmProjectedRunway = calcFMProjectedRunway(accumRealData, fm_t);
    const planAccuracy = calcPlanAccuracy(accumRealData, plan);
    const cashflowVolatility = calcCashflowVolatility(realData);
    const retirementComparison = calcRetirementComparison(plan);
    const sequenceRisk = calcSequenceRisk(regimes[regimes.length-1]);

    const shadowPortfolio = calcShadowPortfolio(portfolio_posicoes, cfg.sp_ret);
    const coreSatellite   = calcCoreVsSatellite(portfolio_posicoes);
    const maxDrawdown     = calcMaxDrawdown(raw.portfolio_historico || []);

    const catsPort = [...new Set(portfolio_posicoes.map(p => getPosClass(p)).filter(Boolean))];
    const defaultAlvosPort = (() => {
      if (catsPort.length === 0) return {};
      if (catsPort.length === 1) return { [catsPort[0]]: 100 };
      const rawWeights = catsPort.map(c => [c, c === "ETF" ? 70 : c === "Crypto" ? 20 : +(100 / catsPort.length).toFixed(1)]);
      const sumW = rawWeights.reduce((acc, [, w]) => acc + w, 0) || 1;
      const normalized = rawWeights.map(([c, w]) => [c, +((w / sumW) * 100).toFixed(1)]);
      const diff = +(100 - normalized.reduce((acc, [, w]) => acc + w, 0)).toFixed(1);
      normalized[0][1] = +(normalized[0][1] + diff).toFixed(1);
      return Object.fromEntries(normalized);
    })();
    const v2Alvos = raw.portfolio_v2?.strategy?.alvosPorClasse;
    const prefAlvos = raw.preferencias?.alocacaoAlvo;
    const legacyAlvos = raw.portfolio_alvos;
    const hasKeys = (o) => o && typeof o === "object" && Object.keys(o).length > 0;
    const alvosAtivos = hasKeys(v2Alvos)
      ? v2Alvos
      : hasKeys(raw.alocacaoAlvo)
        ? raw.alocacaoAlvo
        : hasKeys(prefAlvos)
          ? prefAlvos
          : hasKeys(legacyAlvos)
            ? legacyAlvos
            : defaultAlvosPort;

    const saveAlocacaoAlvo = async (novosAlvos) => {
      if (!novosAlvos || typeof novosAlvos !== "object") return false;
      try {
        const current = await loadPersistedData();
        const base = (current && Object.keys(current).length > 0) ? current : raw;
        const nextV2 = base.portfolio_v2
          ? {
              ...base.portfolio_v2,
              strategy: {
                ...(base.portfolio_v2.strategy || {}),
                alvosPorClasse: { ...novosAlvos },
              },
            }
          : base.portfolio_v2;
        const nextPrefs = { ...(base.preferencias || {}) };
        delete nextPrefs.alocacaoAlvo;
        const merged = {
          ...base,
          alocacaoAlvo: { ...novosAlvos },
          preferencias: nextPrefs,
          ...(nextV2 ? { portfolio_v2: nextV2 } : {}),
        };
        await persistData(merged);
        setRaw(merged);
        return true;
      } catch (err) {
        console.error("Erro ao guardar alocacaoAlvo:", err);
        return false;
      }
    };
    const rebalanceamento = calcRebalanceamento(portfolio_posicoes, alvosAtivos);
    const rebalanceAlerts = rebalanceamento?.linhas
      ? rebalanceamento.linhas.filter(l => Math.abs(l.deltaPct) >= 5)
      : [];

    return {
      ...raw,
      rebalanceamento,
      rebalanceAlerts,
      birthYear: preferencias.birthYear || cfg.birthYear || 2001,
      birthMonth: preferencias.birthMonth || cfg.birthMonth || 8,
      planStartYear: cfg.planStartYear ?? 2026,
      planStartMonth: cfg.planStartMonth ?? 4,
      numFases: cfg.numFases ?? 4,
      usarAno2026: cfg.usarAno2026 ?? true,
      extraGoals: Array.isArray(cfg.extraGoals) ? cfg.extraGoals : [],
      f1_end_m: cfg.f1_end_m ?? 0,
      f2_end_m: cfg.f2_end_m ?? 0,
      f3_end_m: cfg.f3_end_m ?? 0,
      goalLabels: {
        fm:  { ...DEFAULT_GOAL_LABELS.fm,  ...(cfg.goalLabels?.fm  || {}), ativo: (cfg.fm_t ?? 15000) > 0 },
        car: { ...DEFAULT_GOAL_LABELS.car, ...(cfg.goalLabels?.car || {}), ativo: (cfg.car_t ?? 10000) > 0 },
        cas: { ...DEFAULT_GOAL_LABELS.cas, ...(cfg.goalLabels?.cas || {}), ativo: (cfg.casa_v ?? 300000) > 0 },
      },
      portfolio_posicoes,
      portfolio_v2: raw.portfolio_v2 || null,
      onPortfolioUpdate: setPortfolioOverride,
      T,
      plan,
      planRealista,
      nwAtual,
      nwMetas,
      nwMetasMarket,
      hasCryptoPositions,
      cryptoMarketValue,
      cryptoInvestedValue,
      cryptoEffectiveMarket,
      acoesMarketValue,
      acoesInvestedValue,
      obrigacoesMarketValue,
      obrigacoesInvestedValue,
      tradExtraMarketValue,
      tradExtraInvestedValue,
      sp500InvestedValue,
      alocacaoAlvo: alvosAtivos,
      saveAlocacaoAlvo,
      portfolioMarketTotal,
      portfolioInvestedTotal,
      livreAcumulado,
      sqliteTotalBalance,
      sqliteLiquidBalance,
      sqliteAccounts,
      savePlanConfig,
      crypto_until_m: cfg.crypto_until_m,
      crypto_ret: cfg.crypto_ret,
      refreshCashboardSummary: reloadCashboardSummary,
      cashboardSummary,
      momPctForTray,
      fireProgressPctForTray,
      realData,
      accumRealData,
      updateReal,
      saveRealData,
      toggleValoresEscondidos,
      preferencias,
      savePreferencias,
      saveNewRegime,
      paramHistory,
      regimes,
      currentRegimeCfg: cfg,
      cfg,
      planConfig: cfg,
      realKeys,
      sal, desp, fm_t, car_t, casa_v,
      healthScore,
      sp500MarketValue,
      alerts: (() => {
        const base = (alerts || []).map(a => ({ ...a, route: a.msg?.includes("Cashflow") ? "/tracker" : "/plano" }));
        const extra = [];
        // Alerta de concentração Crypto + Isenção IRS 365 dias
        const posList = portfolio_posicoes || [];
        const totalPort = posList.reduce((s, p) => s + (Number(p.quantidade) || 0) * (Number(p.precoActual) || Number(p.precoMedio) || 0), 0);
        const cryptoPort = posList.filter(p => p.categoria === "Crypto").reduce((s, p) => s + (Number(p.quantidade) || 0) * (Number(p.precoActual) || Number(p.precoMedio) || 0), 0);
        if (totalPort > 0 && (cryptoPort / totalPort) * 100 > 75) {
          extra.push({ type: "warn", icon: "⚖️", msg: `Concentração alta em Crypto (${((cryptoPort / totalPort) * 100).toFixed(0)}% da carteira)`, route: "/portfolio" });
        }
        // Lembrete de fecho de auditoria nos últimos 3 dias do mês
        const now = new Date();
        const totalDias = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        if (totalDias - now.getDate() <= 2) {
          extra.push({ type: "warn", icon: "📅", msg: "Últimos dias do mês — lembra-te de fechar a Auditoria Mensal", route: "/tracker" });
        }
        return [...base, ...budgetAlerts, ...extra];
      })(),
      lastReal,
      lastKey,
      yearlyData,
      // ── Métricas FIRE de elite ──────────────────────────────────────────────
      fireMetrics,
      fireVelocity,
      crossover,
      resilience,
      despesasFIRE,
      savingsEff,
      despesasAnalysis,
      fireDistribution,
      inflationAdjusted,
      lifestyleCreep,
      categoryHeatmap,
      fireSensitivity,
      fmProjectedRunway,
      planAccuracy,
      cashflowVolatility,
      retirementComparison,
      sequenceRisk,
      shadowPortfolio,
      coreSatellite,
      maxDrawdown,
      // params extra usados nas páginas
      fm_26: cfg.fm_26,
      fm_f1: cfg.fm_f1,
      fm_f2: cfg.fm_f2,
      fm_sub: cfg.fm_sub,
      ca_f3: cfg.ca_f3,
      cs_f3: cfg.cs_f3,
      cs_f4: cfg.cs_f4,
      fire_desp: cfg.fire_desp,
      fire_desp2: cfg.fire_desp2,
      grow: cfg.grow,
      sp_pct: cfg.sp_pct,
      sp_ret: cfg.sp_ret,
      crypto_m: cfg.crypto_m,
      fm_f2_thresh: cfg.fm_f2_thresh,
      casa_obj_pct: cfg.casa_obj_pct,
      car_f1: cfg.car_f1,
      car_f2: cfg.car_f2,
      casa_f1: cfg.casa_f1,
      casa_f2: cfg.casa_f2,
      car_sub_hi: cfg.car_sub_hi,
      car_sub_lo: cfg.car_sub_lo,
      casa_sub_f4: cfg.casa_sub_f4,
      casa_sub_f3: cfg.casa_sub_f3,
      reloadAppData: (newData) => {
        setPortfolioOverride(null);
        setRealDataOverride(null);
        if (newData) {
          setRaw(newData);
        } else if (window.electronAPI?.loadData) {
          window.electronAPI.loadData().then(d => setRaw(d || {})).catch(() => {});
        }
      },
    };
  }, [raw, portfolioOverride, realDataOverride, inflationData, cashboardSummary, budgetAlerts, reloadCashboardSummary, toggleValoresEscondidos]);

  const ctx = useMemo(() => (
    computedCtx ? { ...computedCtx, valoresEscondidos, saveStatus } : null
  ), [computedCtx, valoresEscondidos, saveStatus]);

  // ── Widget na barra de menu do macOS (#37) ──────────────────────────────────
  // Sempre que o património líquido acumulado muda, envia o valor formatado
  // para o processo principal do Electron, que o mostra na barra de menu.
  // IMPORTANTE: este useEffect tem de estar sempre acima de qualquer "return"
  // condicional (incluindo o "if (!ctx) return null;" logo a seguir), para
  // nunca violar a ordem de hooks entre renders.
  useEffect(() => {
    if (valoresEscondidos) {
      window.electronAPI?.updateTray?.({
        hidden: true,
        patrimonio: null,
        momPct: null,
        fireProgressPct: null,
      });
      return;
    }
    window.electronAPI?.updateTray?.({
      patrimonio: ff(ctx?.nwAtual ?? 0),
      momPct: ctx?.momPctForTray ?? null,
      fireProgressPct: ctx?.fireProgressPctForTray ?? null,
    });
  }, [ctx?.nwAtual, ctx?.momPctForTray, ctx?.fireProgressPctForTray, valoresEscondidos]);

  if (!ctx) return null;

  return (
    <AppContext.Provider value={ctx}>
      {children}
    </AppContext.Provider>
  );
};

// Helper puro: calcula saldos acumulados a partir de aportes mensais brutos
function computeInline(realData, realKeys, sp500MarketValue) {
  const accum = {};
  realKeys.forEach((k, i) => {
    accum[k] = { ...realData[k] };
    ACCUM_FIELDS.forEach(field => {
      const prevK = i > 0 ? realKeys[i-1] : null;
      const prev  = prevK != null ? (accum[prevK]?.[field] ?? 0) : 0;
      const cur   = realData[k]?.[field];
      accum[k][field] = prev + (cur ?? 0);
    });
  });
  // Sobrepor o "sp" do último mês com o valor de mercado real do ETF S&P500,
  // sempre que essa posição exista no portfólio (em vez da soma de aportes).
  if (sp500MarketValue != null && realKeys.length > 0) {
    const lastK = realKeys[realKeys.length - 1];
    if (accum[lastK]) {
      accum[lastK] = { ...accum[lastK], sp: sp500MarketValue };
    }
  }
  return accum;
}

export const useApp = () => useContext(AppContext);
