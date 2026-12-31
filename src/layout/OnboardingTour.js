import { useState, useEffect, useMemo, useRef } from "react";
import { withAlpha } from "../theme";
import { useApp } from "../context/AppContext";
import { runPlan } from "../engine";
import { STEP_TITLES } from "./onboarding/onboardingConstants";
import OnboardingStep1Profile from "./onboarding/OnboardingStep1Profile";
import OnboardingStep2Goals from "./onboarding/OnboardingStep2Goals";
import OnboardingStep3Invest from "./onboarding/OnboardingStep3Invest";
import OnboardingStep4Phases from "./onboarding/OnboardingStep4Phases";

export default function OnboardingTour() {
  const ctx = useApp();
  const { T, preferencias, savePreferencias, savePlanConfig, realKeys } = ctx;

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0); // 0..3
  const [saving, setSaving] = useState(false);

  // Passo 1: Identidade, Idade, Início do Plano & Rendimento
  const [nome, setNome] = useState(preferencias?.nomeUtilizador || "");
  const [birthYear, setBirthYear] = useState(preferencias?.birthYear || ctx.birthYear || 2001);
  const [birthMonth, setBirthMonth] = useState(preferencias?.birthMonth || ctx.birthMonth || 8);
  const [planStartYear, setPlanStartYear] = useState(() => (
    ctx.realKeys?.length > 0 || preferencias?.onboardingConcluido
      ? (ctx.planStartYear ?? 2026)
      : new Date().getFullYear()
  ));
  const [planStartMonth, setPlanStartMonth] = useState(() => (
    ctx.realKeys?.length > 0 || preferencias?.onboardingConcluido
      ? (ctx.planStartMonth ?? 4)
      : (new Date().getMonth() + 1)
  ));
  const [idadeInicioSS, setIdadeInicioSS] = useState(preferencias?.pensoesPT?.idadeInicio ?? 22);
  const [sal, setSal] = useState(ctx.sal ?? 1250);
  const [grow, setGrow] = useState(ctx.grow ?? 0.02);
  const [desp, setDesp] = useState(ctx.desp ?? 500);

  // Passo 2: Objetivos Dinâmicos (3 Principais + Objetivos Extra Ilimitados)
  const [goalLabels, setGoalLabels] = useState(() => ({
    fm:  { nome: ctx.goalLabels?.fm?.nome  || "Fundo de Maneio",  icon: ctx.goalLabels?.fm?.icon  || "🛡️", ativo: (ctx.fm_t ?? 15000) > 0 },
    car: { nome: ctx.goalLabels?.car?.nome || "Poupança Veículo", icon: ctx.goalLabels?.car?.icon || "🚗", ativo: (ctx.car_t ?? 10000) > 0 },
    cas: { nome: ctx.goalLabels?.cas?.nome || "Entrada Imóvel",   icon: ctx.goalLabels?.cas?.icon || "🏡", ativo: (ctx.casa_v ?? 300000) > 0, modoDireto: !!ctx.goalLabels?.cas?.modoDireto },
  }));
  const [extraGoals, setExtraGoals] = useState(() => Array.isArray(ctx.extraGoals) ? ctx.extraGoals : []);

  const [fm_t, setFmT] = useState(ctx.fm_t ?? 15000);
  const [fm_f2_thresh, setFmF2Thresh] = useState(ctx.fm_f2_thresh ?? 0.533);
  const [fm_sub, setFmSub] = useState(ctx.fm_sub ?? 0.80);
  const [car_t, setCarT] = useState(ctx.car_t ?? 10000);
  const [casa_v, setCasaV] = useState(ctx.casa_v ?? 300000);
  const [casa_obj_pct, setCasaObjPct] = useState(ctx.casa_obj_pct ?? 0.13);
  const [fire_desp, setFireDesp] = useState(ctx.fire_desp ?? 1200);
  const [fire_desp2, setFireDesp2] = useState(ctx.fire_desp2 ?? 800);

  // Passo 3: Mercados (Pergunta explícita Sim/Não + Configurações S&P 500 & Cripto)
  const [sp_pct, setSpPct] = useState(ctx.sp_pct ?? 0.10);
  const [sp_ret, setSpRet] = useState(ctx.sp_ret ?? 0.10);
  const [investEtf, setInvestEtf] = useState((ctx.sp_pct ?? 0.10) > 0);
  const [crypto_m, setCryptoM] = useState(ctx.crypto_m ?? 250);
  const [crypto_until_m, setCryptoUntilM] = useState(ctx.crypto_until_m ?? 9);
  const [crypto_ret, setCryptoRet] = useState(ctx.crypto_ret ?? 0);
  const [investCrypto, setInvestCrypto] = useState((ctx.crypto_m ?? 250) > 0 && (ctx.crypto_until_m ?? 9) > 0);

  // Passo 4: Número de Fases (1 a 4), Gatilhos de Transição & Alocação por Fase
  const [numFases, setNumFases] = useState(ctx.numFases ?? 4);
  const [usarAno2026, setUsarAno2026] = useState(ctx.usarAno2026 ?? true);
  const [f1_end_m, setF1EndM] = useState(ctx.f1_end_m ?? 0);
  const [f2_end_m, setF2EndM] = useState(ctx.f2_end_m ?? 0);
  const [f3_end_m, setF3EndM] = useState(ctx.f3_end_m ?? 0);
  const [fm_26, setFm26] = useState(ctx.fm_26 ?? 0.20);
  const [fm_f1, setFmF1] = useState(ctx.fm_f1 ?? 0.40);
  const [car_f1, setCarF1] = useState(ctx.car_f1 ?? 0.05);
  const [casa_f1, setCasaF1] = useState(ctx.casa_f1 ?? 0.05);
  const [fm_f2, setFmF2] = useState(ctx.fm_f2 ?? 0.20);
  const [car_f2, setCarF2] = useState(ctx.car_f2 ?? 0.10);
  const [casa_f2, setCasaF2] = useState(ctx.casa_f2 ?? 0.10);
  const [ca_f3, setCaF3] = useState(ctx.ca_f3 ?? 0.15);
  const [cs_f3, setCsF3] = useState(ctx.cs_f3 ?? 0.20);
  const [car_sub_lo, setCarSubLo] = useState(ctx.car_sub_lo ?? 0.20);
  const [casa_sub_f3, setCasaSubF3] = useState(ctx.casa_sub_f3 ?? 0.40);
  const [cs_f4, setCsF4] = useState(ctx.cs_f4 ?? 0.35);
  const [car_sub_hi, setCarSubHi] = useState(ctx.car_sub_hi ?? 0.60);
  const [casa_sub_f4, setCasaSubF4] = useState(ctx.casa_sub_f4 ?? 1.00);

  const autoOpenedRef = useRef(false);

  useEffect(() => {
    const isFreshUser = !preferencias?.onboardingConcluido && (!realKeys || realKeys.length === 0);
    if (isFreshUser && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setOpen(true);
    }
  }, [preferencias?.onboardingConcluido, realKeys]);

  useEffect(() => {
    const handler = () => {
      setNome(preferencias?.nomeUtilizador || "");
      setBirthYear(preferencias?.birthYear || ctx.birthYear || 2001);
      setBirthMonth(preferencias?.birthMonth || ctx.birthMonth || 8);
      setPlanStartYear(ctx.planStartYear ?? 2026);
      setPlanStartMonth(ctx.planStartMonth ?? 4);
      setIdadeInicioSS(preferencias?.pensoesPT?.idadeInicio ?? 22);
      setSal(ctx.sal ?? 1250);
      setGrow(ctx.grow ?? 0.02);
      setDesp(ctx.desp ?? 500);
      setGoalLabels({
        fm:  { nome: ctx.goalLabels?.fm?.nome  || "Fundo de Maneio",  icon: ctx.goalLabels?.fm?.icon  || "🛡️", ativo: (ctx.fm_t ?? 15000) > 0 },
        car: { nome: ctx.goalLabels?.car?.nome || "Poupança Veículo", icon: ctx.goalLabels?.car?.icon || "🚗", ativo: (ctx.car_t ?? 10000) > 0 },
        cas: { nome: ctx.goalLabels?.cas?.nome || "Entrada Imóvel",   icon: ctx.goalLabels?.cas?.icon || "🏡", ativo: (ctx.casa_v ?? 300000) > 0, modoDireto: !!ctx.goalLabels?.cas?.modoDireto },
      });
      setExtraGoals(Array.isArray(ctx.extraGoals) ? ctx.extraGoals : []);
      setFmT(ctx.fm_t ?? 15000);
      setFmF2Thresh(ctx.fm_f2_thresh ?? 0.533);
      setFmSub(ctx.fm_sub ?? 0.80);
      setCarT(ctx.car_t ?? 10000);
      setCasaV(ctx.casa_v ?? 300000);
      setCasaObjPct(ctx.casa_obj_pct ?? 0.13);
      setFireDesp(ctx.fire_desp ?? 1200);
      setFireDesp2(ctx.fire_desp2 ?? 800);
      setSpPct(ctx.sp_pct ?? 0.10);
      setSpRet(ctx.sp_ret ?? 0.10);
      setInvestEtf((ctx.sp_pct ?? 0.10) > 0);
      setCryptoM(ctx.crypto_m ?? 250);
      setCryptoUntilM(ctx.crypto_until_m ?? 9);
      setCryptoRet(ctx.crypto_ret ?? 0);
      setInvestCrypto((ctx.crypto_m ?? 250) > 0 && (ctx.crypto_until_m ?? 9) > 0);
      setNumFases(ctx.numFases ?? 4);
      setUsarAno2026(ctx.usarAno2026 ?? true);
      setF1EndM(ctx.f1_end_m ?? 0);
      setF2EndM(ctx.f2_end_m ?? 0);
      setF3EndM(ctx.f3_end_m ?? 0);
      setFm26(ctx.fm_26 ?? 0.20);
      setFmF1(ctx.fm_f1 ?? 0.40);
      setCarF1(ctx.car_f1 ?? 0.05);
      setCasaF1(ctx.casa_f1 ?? 0.05);
      setFmF2(ctx.fm_f2 ?? 0.20);
      setCarF2(ctx.car_f2 ?? 0.10);
      setCasaF2(ctx.casa_f2 ?? 0.10);
      setCaF3(ctx.ca_f3 ?? 0.15);
      setCsF3(ctx.cs_f3 ?? 0.20);
      setCarSubLo(ctx.car_sub_lo ?? 0.20);
      setCasaSubF3(ctx.casa_sub_f3 ?? 0.40);
      setCsF4(ctx.cs_f4 ?? 0.35);
      setCarSubHi(ctx.car_sub_hi ?? 0.60);
      setCasaSubF4(ctx.casa_sub_f4 ?? 1.00);
      setStep(0);
      setOpen(true);
    };
    window.addEventListener("show-onboarding", handler);
    return () => window.removeEventListener("show-onboarding", handler);
  }, [ctx, preferencias]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        autoOpenedRef.current = true;
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const idadeAtualCalc = useMemo(() => {
    const now = new Date();
    const yr = now.getFullYear();
    const mo = now.getMonth() + 1;
    return yr - Number(birthYear) - (mo < Number(birthMonth) ? 1 : 0);
  }, [birthYear, birthMonth]);

  const effectiveFmT = goalLabels.fm.ativo ? fm_t : 0;
  const effectiveCarT = goalLabels.car.ativo ? car_t : 0;
  const effectiveCasaV = goalLabels.cas.ativo ? casa_v : 0;
  const effectiveCasaPct = goalLabels.cas.modoDireto ? 1 : casa_obj_pct;

  const effectiveEtfPct = investEtf ? sp_pct : 0;
  const effectiveCryptoM = investCrypto ? crypto_m : 0;
  const effectiveCryptoUntil = investCrypto ? crypto_until_m : 0;

  const previewPlan = useMemo(() => runPlan({
    sal, grow, desp, sp_pct: effectiveEtfPct, sp_ret,
    crypto_m: effectiveCryptoM, crypto_until_m: effectiveCryptoUntil, crypto_ret,
    numFases, usarAno2026,
    planStartYear: Number(planStartYear), planStartMonth: Number(planStartMonth),
    f1_end_m: Number(f1_end_m), f2_end_m: Number(f2_end_m), f3_end_m: Number(f3_end_m),
    extraGoals,
    fm_t: effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub,
    car_t: effectiveCarT, ca_f3,
    casa_v: effectiveCasaV, cs_f3, cs_f4,
    fire_desp, fire_desp2, fm_f2_thresh, casa_obj_pct: effectiveCasaPct,
    car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
    ppr_m: 0, ppr_ret: 0.02,
  }), [
    sal, grow, desp, effectiveEtfPct, sp_ret, effectiveCryptoM, effectiveCryptoUntil, crypto_ret,
    numFases, usarAno2026, planStartYear, planStartMonth, f1_end_m, f2_end_m, f3_end_m, extraGoals,
    effectiveFmT, fm_26, fm_f1, fm_f2, fm_sub, effectiveCarT, ca_f3, effectiveCasaV, cs_f3, cs_f4,
    fire_desp, fire_desp2, fm_f2_thresh, effectiveCasaPct,
    car_f1, car_f2, casa_f1, casa_f2, car_sub_hi, car_sub_lo, casa_sub_f4, casa_sub_f3,
  ]);

  if (!open) return null;

  const toggleGoal = (slot, activate) => {
    setGoalLabels(prev => ({ ...prev, [slot]: { ...prev[slot], ativo: activate } }));
    if (slot === "fm") {
      if (!activate) { setFmT(0); setFmF1(0); setFmF2(0); setFm26(0); }
      else if (fm_t === 0) { setFmT(10000); setFmF1(0.30); }
    } else if (slot === "car") {
      if (!activate) { setCarT(0); setCarF1(0); setCarF2(0); setCaF3(0); }
      else if (car_t === 0) { setCarT(5000); setCarF1(0.10); setCaF3(0.20); }
    } else if (slot === "cas") {
      if (!activate) { setCasaV(0); setCasaF1(0); setCasaF2(0); setCsF3(0); setCsF4(0); }
      else if (casa_v === 0) { setCasaV(15000); setGoalLabels(p => ({ ...p, cas: { ...p.cas, ativo: true, modoDireto: true } })); setCasaF1(0.10); setCsF4(0.30); }
    }
  };

  const applyTemplateToSlot = (slot, tpl) => {
    if (slot === "fm") {
      setGoalLabels(p => ({ ...p, fm: { ...p.fm, nome: tpl.nome, icon: tpl.icon, ativo: true } }));
      setFmT(tpl.valor);
    } else if (slot === "car") {
      setGoalLabels(p => ({ ...p, car: { ...p.car, nome: tpl.nome, icon: tpl.icon, ativo: true } }));
      setCarT(tpl.valor);
    } else if (slot === "cas") {
      const isHouse = tpl.nome.toLowerCase().includes("imóvel") || tpl.nome.toLowerCase().includes("casa");
      setGoalLabels(p => ({ ...p, cas: { ...p.cas, nome: tpl.nome, icon: tpl.icon, ativo: true, modoDireto: !isHouse } }));
      if (isHouse) { setCasaV(300000); setCasaObjPct(0.13); }
      else { setCasaV(tpl.valor); setCasaObjPct(1); }
    }
  };

  const handleAddNextInactiveSlot = (tpl) => {
    if (!goalLabels.fm.ativo) applyTemplateToSlot("fm", tpl);
    else if (!goalLabels.car.ativo) applyTemplateToSlot("car", tpl);
    else if (!goalLabels.cas.ativo) applyTemplateToSlot("cas", tpl);
  };

  const addExtraGoal = (tpl = null) => {
    const basePct = 0.05;
    setExtraGoals(prev => [
      ...prev,
      {
        id: `extra_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        icon: tpl?.icon || "🎯",
        nome: tpl?.nome || `Objetivo Extra #${prev.length + 1}`,
        alvo: tpl?.valor || 3000,
        pctMensal: basePct,
        pctF1: basePct,
        pctF2: basePct,
        pctF3: basePct,
        pctF4: basePct,
      },
    ]);
  };
  const updateExtraGoal = (id, patch) => {
    setExtraGoals(prev => prev.map(g => {
      if (g.id !== id) return g;
      if (patch.pctMensal !== undefined) {
        return {
          ...g,
          ...patch,
          pctF1: patch.pctMensal,
          pctF2: patch.pctMensal,
          pctF3: patch.pctMensal,
          pctF4: patch.pctMensal,
        };
      }
      return { ...g, ...patch };
    }));
  };
  const extraPctFor = (g, faseNum) => Number(g?.[`pctF${faseNum}`] ?? g?.pctMensal ?? 0);
  const removeExtraGoal = (id) => {
    setExtraGoals(prev => prev.filter(g => g.id !== id));
  };

  const applyPreset = (type) => {
    if (type === "simples1fase") {
      setNumFases(1); setUsarAno2026(false);
      setF1EndM(0); setF2EndM(0); setF3EndM(0);
      setInvestEtf(true); setSpPct(0.20);
      setInvestCrypto(false); setCryptoM(0); setCryptoUntilM(0);
      setGoalLabels({
        fm:  { nome: "Fundo de Emergência", icon: "🛡️", ativo: true },
        car: { nome: "Grande Viagem", icon: "✈️", ativo: true },
        cas: { nome: "Entrada Imóvel", icon: "🏡", ativo: false, modoDireto: true },
      });
      setFmT(6000); setFmF1(0.20);
      setCarT(3500); setCarF1(0.10);
      setCasaV(0); setCasaF1(0);
    } else if (type === "veltro") {
      setNumFases(4); setUsarAno2026(planStartYear === 2026 && planStartMonth === 4);
      setF1EndM(0); setF2EndM(0); setF3EndM(0);
      setInvestEtf(true); setSpPct(0.10); setSpRet(0.10);
      setInvestCrypto(true); setCryptoM(250); setCryptoUntilM(9); setCryptoRet(0);
      setGoalLabels({
        fm:  { nome: "Fundo de Maneio", icon: "🛡️", ativo: true },
        car: { nome: "Poupança Veículo", icon: "🚗", ativo: true },
        cas: { nome: "Entrada Imóvel", icon: "🏡", ativo: true, modoDireto: false },
      });
      setFmT(15000); setCarT(10000); setCasaV(300000); setCasaObjPct(0.13);
      setFm26(0.20); setFmF1(0.40); setFmF2(0.20); setFmSub(0.80);
      setCaF3(0.15); setCsF3(0.20); setCsF4(0.35);
    } else if (type === "fire_puro") {
      setNumFases(1); setUsarAno2026(false);
      setF1EndM(0); setF2EndM(0); setF3EndM(0);
      setInvestEtf(true); setSpPct(0.35); setSpRet(0.10);
      setInvestCrypto(true); setCryptoM(100); setCryptoUntilM(24);
      setGoalLabels({
        fm:  { nome: "Colchão de Liquidez", icon: "🛡️", ativo: true },
        car: { nome: "Poupança Veículo", icon: "🚗", ativo: false },
        cas: { nome: "Entrada Imóvel", icon: "🏡", ativo: false, modoDireto: false },
      });
      setFmT(8000); setFmF1(0.15);
      setCarT(0); setCarF1(0);
      setCasaV(0); setCasaF1(0);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    autoOpenedRef.current = true;
    try {
      const nextPrefs = {
        onboardingConcluido: true,
        nomeUtilizador: nome,
        birthYear: Number(birthYear),
        birthMonth: Number(birthMonth),
        pensoesPT: {
          ...(preferencias?.pensoesPT || {}),
          idadeAtual: Math.max(18, idadeAtualCalc),
          idadeInicio: Math.min(Number(idadeInicioSS), Math.max(18, idadeAtualCalc)),
          salarioBruto: Math.round(Number(sal) * 1.25),
        },
      };
      if (savePlanConfig) {
        await savePlanConfig({
          birthYear: Number(birthYear),
          birthMonth: Number(birthMonth),
          planStartYear: Number(planStartYear),
          planStartMonth: Number(planStartMonth),
          numFases: Number(numFases),
          usarAno2026: Boolean(usarAno2026),
          f1_end_m: Number(f1_end_m),
          f2_end_m: Number(f2_end_m),
          f3_end_m: Number(f3_end_m),
          goalLabels,
          extraGoals,
          sal: Number(sal),
          grow: Number(grow),
          desp: Number(desp),
          sp_pct: Number(effectiveEtfPct),
          sp_ret: Number(sp_ret),
          crypto_m: Number(effectiveCryptoM),
          crypto_until_m: Number(effectiveCryptoUntil),
          crypto_ret: Number(crypto_ret),
          fm_t: Number(effectiveFmT),
          fm_26: Number(fm_26),
          fm_f1: Number(fm_f1),
          fm_f2: Number(fm_f2),
          fm_sub: Number(fm_sub),
          car_t: Number(effectiveCarT),
          ca_f3: Number(ca_f3),
          casa_v: Number(effectiveCasaV),
          cs_f3: Number(cs_f3),
          cs_f4: Number(cs_f4),
          fire_desp: Number(fire_desp),
          fire_desp2: Number(fire_desp2),
          fm_f2_thresh: Number(fm_f2_thresh),
          casa_obj_pct: Number(effectiveCasaPct),
          car_f1: Number(car_f1),
          car_f2: Number(car_f2),
          casa_f1: Number(casa_f1),
          casa_f2: Number(casa_f2),
          car_sub_hi: Number(car_sub_hi),
          car_sub_lo: Number(car_sub_lo),
          casa_sub_f4: Number(casa_sub_f4),
          casa_sub_f3: Number(casa_sub_f3),
        }, nextPrefs);
      } else if (savePreferencias) {
        await savePreferencias(nextPrefs);
      }
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const hasInactiveSlot = !goalLabels.fm.ativo || !goalLabels.car.ativo || !goalLabels.cas.ativo;

  return (
    <div className="veltro-modal-backdrop" style={{
      position: "fixed", inset: 0, background: T.backdrop || "var(--v-backdrop)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 5500, backdropFilter: "blur(8px)", padding: 20,
    }}>
      <div role="dialog" aria-modal="true" aria-label="Criador de Plano Personalizado" className="veltro-modal-panel" style={{
        background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: T.radiusLg || 24,
        padding: 28, width: "min(920px, 95vw)", maxHeight: "92vh", overflowY: "auto",
        display: "flex", flexDirection: "column", gap: 20, boxShadow: T.shadowHover || "var(--v-shadow-hover)",
      }}>
        {/* TOPO DO ASSISTENTE */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: `1px solid ${T.border}`, paddingBottom: 14 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.12em" }}>
              🧙 Criador de Plano Personalizado · Veltro Pro
            </div>
            <div className="font-syne" style={{ fontSize: 21, fontWeight: 900, color: T.text, marginTop: 4 }}>
              {STEP_TITLES[step]}
            </div>
          </div>
          <button type="button"
            onClick={() => { autoOpenedRef.current = true; setOpen(false); savePreferencias?.({ onboardingConcluido: true }); }}
            style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, padding: "6px 12px", fontSize: 11, cursor: "pointer" }}
          >
            ✕ Fechar
          </button>
        </div>

        {/* BARRA DE PROGRESSO DE PASSOS */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {STEP_TITLES.map((t, idx) => (
            <button type="button"
              key={idx}
              onClick={() => setStep(idx)}
              style={{
                padding: "8px 10px", borderRadius: 8, cursor: "pointer", textAlign: "left",
                background: step === idx ? withAlpha(T.cyan, 10) : T.bgInput,
                border: `1px solid ${step === idx ? T.cyan : idx < step ? withAlpha(T.green, 31) : T.border}`,
                color: step === idx ? T.cyan : idx < step ? T.green : T.textMuted,
                fontSize: 10, fontWeight: 800,
              }}
            >
              {t}
            </button>
          ))}
        </div>

        {step === 0 && (
          <OnboardingStep1Profile
            T={T}
            applyPreset={applyPreset}
            nome={nome}
            setNome={setNome}
            birthYear={birthYear}
            setBirthYear={setBirthYear}
            birthMonth={birthMonth}
            setBirthMonth={setBirthMonth}
            idadeAtualCalc={idadeAtualCalc}
            previewPlan={previewPlan}
            planStartYear={planStartYear}
            setPlanStartYear={setPlanStartYear}
            planStartMonth={planStartMonth}
            setPlanStartMonth={setPlanStartMonth}
            idadeInicioSS={idadeInicioSS}
            setIdadeInicioSS={setIdadeInicioSS}
            sal={sal}
            setSal={setSal}
            grow={grow}
            setGrow={setGrow}
            desp={desp}
            setDesp={setDesp}
          />
        )}

        {step === 1 && (
          <OnboardingStep2Goals
            T={T}
            hasInactiveSlot={hasInactiveSlot}
            handleAddNextInactiveSlot={handleAddNextInactiveSlot}
            goalLabels={goalLabels}
            setGoalLabels={setGoalLabels}
            toggleGoal={toggleGoal}
            applyTemplateToSlot={applyTemplateToSlot}
            fm_t={fm_t}
            setFmT={setFmT}
            car_t={car_t}
            setCarT={setCarT}
            casa_v={casa_v}
            setCasaV={setCasaV}
            casa_obj_pct={casa_obj_pct}
            setCasaObjPct={setCasaObjPct}
            extraGoals={extraGoals}
            addExtraGoal={addExtraGoal}
            updateExtraGoal={updateExtraGoal}
            removeExtraGoal={removeExtraGoal}
            sal={sal}
            fire_desp={fire_desp}
            setFireDesp={setFireDesp}
            fire_desp2={fire_desp2}
            setFireDesp2={setFireDesp2}
          />
        )}

        {step === 2 && (
          <OnboardingStep3Invest
            T={T}
            sal={sal}
            planStartYear={planStartYear}
            planStartMonth={planStartMonth}
            investEtf={investEtf}
            setInvestEtf={setInvestEtf}
            sp_pct={sp_pct}
            setSpPct={setSpPct}
            sp_ret={sp_ret}
            setSpRet={setSpRet}
            investCrypto={investCrypto}
            setInvestCrypto={setInvestCrypto}
            crypto_m={crypto_m}
            setCryptoM={setCryptoM}
            crypto_until_m={crypto_until_m}
            setCryptoUntilM={setCryptoUntilM}
            crypto_ret={crypto_ret}
            setCryptoRet={setCryptoRet}
          />
        )}

        {step === 3 && (
          <OnboardingStep4Phases
            T={T}
            numFases={numFases}
            setNumFases={setNumFases}
            goalLabels={goalLabels}
            extraGoals={extraGoals}
            extraPctFor={extraPctFor}
            updateExtraGoal={updateExtraGoal}
            effectiveFmT={effectiveFmT}
            effectiveCarT={effectiveCarT}
            effectiveEtfPct={effectiveEtfPct}
            setInvestEtf={setInvestEtf}
            setSpPct={setSpPct}
            sal={sal}
            desp={desp}
            planStartYear={planStartYear}
            planStartMonth={planStartMonth}
            previewPlan={previewPlan}
            fm_f1={fm_f1}
            setFmF1={setFmF1}
            car_f1={car_f1}
            setCarF1={setCarF1}
            casa_f1={casa_f1}
            setCasaF1={setCasaF1}
            f1_end_m={f1_end_m}
            setF1EndM={setF1EndM}
            fm_f2_thresh={fm_f2_thresh}
            setFmF2Thresh={setFmF2Thresh}
            fm_f2={fm_f2}
            setFmF2={setFmF2}
            car_f2={car_f2}
            setCarF2={setCarF2}
            ca_f3={ca_f3}
            setCaF3={setCaF3}
            cs_f3={cs_f3}
            setCsF3={setCsF3}
            cs_f4={cs_f4}
            setCsF4={setCsF4}
            casa_f2={casa_f2}
            setCasaF2={setCasaF2}
            f2_end_m={f2_end_m}
            setF2EndM={setF2EndM}
            fm_sub={fm_sub}
            setFmSub={setFmSub}
            f3_end_m={f3_end_m}
            setF3EndM={setF3EndM}
            car_sub_hi={car_sub_hi}
            setCarSubHi={setCarSubHi}
            casa_sub_f4={casa_sub_f4}
            setCasaSubF4={setCasaSubF4}
          />
        )}

        {/* BOTÕES DE NAVEGAÇÃO DO WIZARD */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 12, borderTop: `1px solid ${T.border}` }}>
          <button type="button"
            onClick={() => { autoOpenedRef.current = true; setOpen(false); savePreferencias?.({ onboardingConcluido: true }); }}
            style={{ background: "transparent", border: "none", color: T.textMuted, fontSize: 11, cursor: "pointer", textTransform: "uppercase" }}
          >
            Saltar Assistente
          </button>

          <div style={{ display: "flex", gap: 10 }}>
            {step > 0 && (
              <button
                type="button"
                aria-label="Voltar ao passo anterior"
                onClick={() => setStep(s => s - 1)}
                style={{ padding: "10px 20px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}
              >
                ◀ Anterior
              </button>
            )}
            {step < 3 ? (
              <button
                type="button"
                aria-label="Avançar para o passo seguinte"
                onClick={() => setStep(s => s + 1)}
                style={{ padding: "10px 24px", fontSize: 11, fontWeight: 800, textTransform: "uppercase", background: T.text, color: T.bg, border: "none", borderRadius: 10, cursor: "pointer" }}
              >
                Seguinte ▶
              </button>
            ) : (
              <button
                type="button"
                aria-label="Guardar e concluir configuração do plano"
                onClick={handleSaveAll}
                disabled={saving}
                style={{ padding: "10px 26px", fontSize: 12, fontWeight: 900, textTransform: "uppercase", background: T.cyan, color: T.onAccent || "var(--v-on-accent)", border: "none", borderRadius: 10, cursor: "pointer" }}
              >
                {saving ? "A guardar…" : "🚀 Guardar o Meu Plano & Concluir"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
