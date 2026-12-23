import { useState, useEffect, useMemo, useRef } from "react";
import { useApp } from "../context/AppContext";
import { ff, fmt, pp, mLabel, runPlan, MO } from "../engine";
import { Slider } from "../components/ui";

const GOAL_TEMPLATES = [
  { icon: "🛡️", nome: "Fundo de Emergência", valor: 10000 },
  { icon: "🚗", nome: "Poupança Veículo", valor: 10000 },
  { icon: "✈️", nome: "Grande Viagem", valor: 3500 },
  { icon: "🎓", nome: "Mestrado / Formação", valor: 5000 },
  { icon: "💍", nome: "Casamento", valor: 12000 },
  { icon: "🏡", nome: "Entrada Imóvel", valor: 39000 },
  { icon: "💼", nome: "Negócio Próprio", valor: 15000 },
  { icon: "💻", nome: "Equipamento / Tech", valor: 2500 },
];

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

  const STEP_TITLES = [
    "1. Perfil, Idade & Rendimento",
    "2. Os Teus Objetivos (Adicionar/Remover)",
    "3. Investimentos (S&P 500 & Cripto)",
    "4. Nº de Fases (1 a 4) & Simulação",
  ];

  const hasInactiveSlot = !goalLabels.fm.ativo || !goalLabels.car.ativo || !goalLabels.cas.ativo;

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 5500, backdropFilter: "blur(8px)", padding: 20,
    }}>
      <div style={{
        background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 24,
        padding: 30, width: "min(920px, 95vw)", maxHeight: "92vh", overflowY: "auto",
        display: "flex", flexDirection: "column", gap: 20, boxShadow: "0 20px 60px rgba(0,0,0,0.85)",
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
          <button
            onClick={() => { autoOpenedRef.current = true; setOpen(false); savePreferencias?.({ onboardingConcluido: true }); }}
            style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.textMuted, borderRadius: 8, padding: "6px 12px", fontSize: 11, cursor: "pointer" }}
          >
            ✕ Fechar
          </button>
        </div>

        {/* BARRA DE PROGRESSO DE PASSOS */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {STEP_TITLES.map((t, idx) => (
            <button
              key={idx}
              onClick={() => setStep(idx)}
              style={{
                padding: "8px 10px", borderRadius: 8, cursor: "pointer", textAlign: "left",
                background: step === idx ? `${T.cyan}18` : T.bgInput,
                border: `1px solid ${step === idx ? T.cyan : idx < step ? `${T.green}50` : T.border}`,
                color: step === idx ? T.cyan : idx < step ? T.green : T.textMuted,
                fontSize: 10, fontWeight: 800,
              }}
            >
              {t}
            </button>
          ))}
        </div>

        {/* ── PASSO 1: PERFIL PESSOAL, IDADE & RENDIMENTO ───────────────── */}
        {step === 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Templates de Arranque Rápido */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              <button onClick={() => applyPreset("simples1fase")} style={{ padding: 12, borderRadius: 12, background: T.bgInput, border: `1px solid ${T.border}`, color: T.text, cursor: "pointer", textAlign: "left" }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan }}>✨ Modelo 1 Fase Simples (Ex: Viagem + ETF)</div>
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 3 }}>Sem fases complexas: poupas todos os meses para os teus objetivos e S&P 500</div>
              </button>
              <button onClick={() => applyPreset("fire_puro")} style={{ padding: 12, borderRadius: 12, background: T.bgInput, border: `1px solid ${T.border}`, color: T.text, cursor: "pointer", textAlign: "left" }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.violet }}>🔥 Modelo Minimalista (Só Emergência + FIRE)</div>
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 3 }}>1 Fase · Sem meta de carro nem casa · Foco total em liberdade financeira</div>
              </button>
              <button onClick={() => applyPreset("veltro")} style={{ padding: 12, borderRadius: 12, background: T.bgInput, border: `1px solid ${T.green}60`, color: T.text, cursor: "pointer", textAlign: "left" }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.green }}>📐 Modelo Progressivo 4 Fases (Veltro)</div>
                <div style={{ fontSize: 10, color: T.textSub, marginTop: 3 }}>Fundo Maneio → Veículo → Entrada Imóvel → Acumulação S&P 500</div>
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              <div style={{ background: T.bgInput, borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase" }}>
                  👤 Dados Pessoais & Idade
                </div>
                <div>
                  <div style={{ fontSize: 10, color: T.textSub, marginBottom: 4 }}>Nome (Opcional)</div>
                  <input
                    type="text"
                    value={nome}
                    onChange={e => setNome(e.target.value)}
                    placeholder="Ex.: Ana Ferreira"
                    style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.text, fontSize: 12 }}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 10, color: T.textSub, marginBottom: 4 }}>Ano de Nascimento</div>
                    <input
                      type="number" min={1950} max={2015} value={birthYear}
                      onChange={e => setBirthYear(Number(e.target.value))}
                      style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.cyan, fontSize: 14, fontWeight: 800 }}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: T.textSub, marginBottom: 4 }}>Mês de Nascimento</div>
                    <select
                      value={birthMonth}
                      onChange={e => setBirthMonth(Number(e.target.value))}
                      style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.text, fontSize: 12, fontWeight: 700 }}
                    >
                      {MO.map((mName, idx) => <option key={idx + 1} value={idx + 1}>{idx + 1} — {mName}</option>)}
                    </select>
                  </div>
                </div>

                <div style={{ background: `${T.cyan}10`, border: `1px solid ${T.cyan}30`, borderRadius: 10, padding: "8px 12px", fontSize: 11, color: T.text }}>
                  🎂 Idade atual: <strong style={{ color: T.cyan }}>{idadeAtualCalc} anos</strong> · Projeção até <strong>{previewPlan.final?.yr || planStartYear + 34}</strong> (aos <strong>{idadeAtualCalc + 34} anos</strong>).
                </div>

                <div style={{ borderTop: `1px solid ${T.border}`, paddingTop: 10 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: T.textSub, textTransform: "uppercase", marginBottom: 6 }}>
                    📅 Mês de Início do Plano (Mês #1 = {mLabel(1, planStartYear, planStartMonth)})
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <select
                      value={planStartMonth}
                      onChange={e => setPlanStartMonth(Number(e.target.value))}
                      style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", color: T.text, fontSize: 12, fontWeight: 700 }}
                    >
                      {MO.map((mName, idx) => <option key={idx + 1} value={idx + 1}>{idx + 1} — {mName}</option>)}
                    </select>
                    <input
                      type="number" min={2020} max={2040} value={planStartYear}
                      onChange={e => setPlanStartYear(Number(e.target.value))}
                      style={{ width: "100%", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", color: T.cyan, fontSize: 13, fontWeight: 800 }}
                    />
                  </div>
                </div>

                <Slider
                  label="Idade de Início de Descontos (Segurança Social)"
                  value={idadeInicioSS}
                  min={16}
                  max={Math.max(18, idadeAtualCalc)}
                  step={1}
                  onChange={setIdadeInicioSS}
                  fmtFn={v => `${v} anos`}
                  color={T.violet}
                />
              </div>

              <div style={{ background: T.bgInput, borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.green, textTransform: "uppercase" }}>
                  💰 Rendimento Mensal & Custos Fixos
                </div>
                <Slider label="Salário Líquido Base Mensal" value={sal} min={600} max={8000} step={25} onChange={setSal} fmtFn={ff} color={T.green} />
                <Slider label="Crescimento Salarial Esperado / Ano" value={grow} min={0} max={0.10} step={0.005} onChange={setGrow} fmtFn={pp} color={T.cyan} />
                <Slider label="Despesas Operacionais Mensais (Orçamento)" value={desp} min={250} max={4000} step={25} onChange={setDesp} fmtFn={ff} color={T.rose} />

                <div style={{ background: T.bgCard, borderRadius: 10, padding: 12, fontSize: 11, color: T.textSub }}>
                  Capacidade de Poupança Mensal:{" "}
                  <strong style={{ color: sal - desp > 0 ? T.green : T.rose }}>
                    {ff(Math.max(0, sal - desp))}/mês ({sal > 0 ? Math.round(((sal - desp) / sal) * 100) : 0}% do salário)
                  </strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── PASSO 2: GESTOR DINÂMICO DE OBJETIVOS (ADICIONAR / REMOVER / RENOMEAR) ── */}
        {step === 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ background: T.bgInput, borderRadius: 12, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.text }}>
                  ✨ Personaliza os Teus Objetivos (Ou remove todos se quiseres apenas investir em S&P 500 / Cripto)
                </div>
                <div style={{ fontSize: 10, color: T.textSub }}>
                  Podes mudar o nome para "Viagem ao Japão", "Casamento", "Mestrado" ou desativar qualquer objetivo com 1 clique.
                </div>
              </div>
              {hasInactiveSlot && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {GOAL_TEMPLATES.slice(2, 7).map((tpl, i) => (
                    <button
                      key={i}
                      onClick={() => handleAddNextInactiveSlot(tpl)}
                      style={{ background: `${T.cyan}14`, border: `1px solid ${T.cyan}50`, color: T.cyan, borderRadius: 8, padding: "5px 10px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
                    >
                      + {tpl.icon} {tpl.nome}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
              {/* SLOT 1 (FM / Emergência ou Custom) */}
              <div style={{ background: T.bgInput, border: `1px solid ${goalLabels.fm.ativo ? T.cyan + "50" : T.border}`, borderRadius: 14, padding: 16, opacity: goalLabels.fm.ativo ? 1 : 0.6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase" }}>Objetivo #1 (Prioritário)</span>
                  <button
                    onClick={() => toggleGoal("fm", !goalLabels.fm.ativo)}
                    style={{ background: "transparent", border: `1px solid ${goalLabels.fm.ativo ? T.rose : T.green}`, color: goalLabels.fm.ativo ? T.rose : T.green, borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
                  >
                    {goalLabels.fm.ativo ? "✕ Remover" : "+ Ativar"}
                  </button>
                </div>
                {goalLabels.fm.ativo ? (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "46px 1fr", gap: 6, marginBottom: 10 }}>
                      <input value={goalLabels.fm.icon} onChange={e => setGoalLabels(p => ({ ...p, fm: { ...p.fm, icon: e.target.value } }))} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, textAlign: "center", fontSize: 15, color: T.text }} />
                      <input value={goalLabels.fm.nome} onChange={e => setGoalLabels(p => ({ ...p, fm: { ...p.fm, nome: e.target.value } }))} placeholder="Nome do objetivo" style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 700, color: T.text }} />
                    </div>
                    <Slider label="Valor Alvo (€)" value={fm_t} min={500} max={40000} step={500} onChange={setFmT} fmtFn={ff} color={T.cyan} />
                  </>
                ) : (
                  <div style={{ fontSize: 11, color: T.textMuted, padding: "20px 0", textAlign: "center" }}>Objetivo desativado. Clica em "+ Ativar" se quiseres criar uma reserva prioritária.</div>
                )}
              </div>

              {/* SLOT 2 (Carro / Viagem / Curso / Custom) */}
              <div style={{ background: T.bgInput, border: `1px solid ${goalLabels.car.ativo ? T.amber + "50" : T.border}`, borderRadius: 14, padding: 16, opacity: goalLabels.car.ativo ? 1 : 0.6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, color: T.amber, textTransform: "uppercase" }}>Objetivo #2 (Ex: Viagem / Carro)</span>
                  <button
                    onClick={() => toggleGoal("car", !goalLabels.car.ativo)}
                    style={{ background: "transparent", border: `1px solid ${goalLabels.car.ativo ? T.rose : T.green}`, color: goalLabels.car.ativo ? T.rose : T.green, borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
                  >
                    {goalLabels.car.ativo ? "✕ Remover" : "+ Adicionar"}
                  </button>
                </div>
                {goalLabels.car.ativo ? (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "46px 1fr", gap: 6, marginBottom: 8 }}>
                      <input value={goalLabels.car.icon} onChange={e => setGoalLabels(p => ({ ...p, car: { ...p.car, icon: e.target.value } }))} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, textAlign: "center", fontSize: 15, color: T.text }} />
                      <input value={goalLabels.car.nome} onChange={e => setGoalLabels(p => ({ ...p, car: { ...p.car, nome: e.target.value } }))} placeholder="Ex: Viagem ao Japão" style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 700, color: T.text }} />
                    </div>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 10 }}>
                      {GOAL_TEMPLATES.slice(1, 5).map((tpl, i) => (
                        <button key={i} onClick={() => applyTemplateToSlot("car", tpl)} style={{ background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: 6, padding: "3px 7px", fontSize: 10, cursor: "pointer" }}>
                          {tpl.icon} {tpl.nome.split(" ")[0]}
                        </button>
                      ))}
                    </div>
                    <Slider label="Valor Alvo (€)" value={car_t} min={500} max={40000} step={250} onChange={setCarT} fmtFn={ff} color={T.amber} />
                  </>
                ) : (
                  <div style={{ fontSize: 11, color: T.textMuted, padding: "20px 0", textAlign: "center" }}>Sem 2.º objetivo. Clica em "+ Adicionar" para criar uma Viagem, Carro ou Curso.</div>
                )}
              </div>

              {/* SLOT 3 (Imóvel / Casamento / Negócio / Custom) */}
              <div style={{ background: T.bgInput, border: `1px solid ${goalLabels.cas.ativo ? T.green + "50" : T.border}`, borderRadius: 14, padding: 16, opacity: goalLabels.cas.ativo ? 1 : 0.6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, color: T.green, textTransform: "uppercase" }}>Objetivo #3 (Ex: Casa / Outro)</span>
                  <button
                    onClick={() => toggleGoal("cas", !goalLabels.cas.ativo)}
                    style={{ background: "transparent", border: `1px solid ${goalLabels.cas.ativo ? T.rose : T.green}`, color: goalLabels.cas.ativo ? T.rose : T.green, borderRadius: 6, padding: "3px 8px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
                  >
                    {goalLabels.cas.ativo ? "✕ Remover" : "+ Adicionar"}
                  </button>
                </div>
                {goalLabels.cas.ativo ? (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "46px 1fr", gap: 6, marginBottom: 8 }}>
                      <input value={goalLabels.cas.icon} onChange={e => setGoalLabels(p => ({ ...p, cas: { ...p.cas, icon: e.target.value } }))} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, textAlign: "center", fontSize: 15, color: T.text }} />
                      <input value={goalLabels.cas.nome} onChange={e => setGoalLabels(p => ({ ...p, cas: { ...p.cas, nome: e.target.value } }))} placeholder="Ex: Entrada Imóvel" style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: "7px 10px", fontSize: 12, fontWeight: 700, color: T.text }} />
                    </div>
                    <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                      <button
                        onClick={() => { setGoalLabels(p => ({ ...p, cas: { ...p.cas, modoDireto: false } })); if (casa_v < 50000) { setCasaV(300000); setCasaObjPct(0.13); } }}
                        style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: !goalLabels.cas.modoDireto ? `${T.green}20` : T.bgCard, border: `1px solid ${!goalLabels.cas.modoDireto ? T.green : T.border}`, color: !goalLabels.cas.modoDireto ? T.green : T.textSub }}
                      >% de Imóvel</button>
                      <button
                        onClick={() => { setGoalLabels(p => ({ ...p, cas: { ...p.cas, modoDireto: true } })); if (casa_v > 100000) setCasaV(15000); setCasaObjPct(1); }}
                        style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: goalLabels.cas.modoDireto ? `${T.green}20` : T.bgCard, border: `1px solid ${goalLabels.cas.modoDireto ? T.green : T.border}`, color: goalLabels.cas.modoDireto ? T.green : T.textSub }}
                      >Valor Direto (€)</button>
                    </div>
                    {goalLabels.cas.modoDireto ? (
                      <Slider label="Valor Alvo Direto (€)" value={casa_v} min={500} max={100000} step={500} onChange={setCasaV} fmtFn={ff} color={T.green} />
                    ) : (
                      <>
                        <Slider label="Preço do Imóvel" value={casa_v} min={80000} max={800000} step={10000} onChange={setCasaV} fmtFn={v => `€${(v / 1000).toFixed(0)}k`} color={T.green} />
                        <Slider label={`% Entrada (${ff(casa_v * casa_obj_pct)})`} value={casa_obj_pct} min={0.05} max={0.35} step={0.01} onChange={setCasaObjPct} fmtFn={pp} color={T.green} />
                      </>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: 11, color: T.textMuted, padding: "20px 0", textAlign: "center" }}>Sem 3.º objetivo. Clica em "+ Adicionar" se quiseres poupar para Casa ou outro objetivo.</div>
                )}
              </div>
            </div>

            {/* OBJETIVOS EXTRA ILIMITADOS (4º, 5º, 6º...) */}
            <div style={{ background: T.bgInput, border: `1px dashed ${T.cyan}50`, borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan }}>
                    ➕ Objetivos Extra Personalizados ({extraGoals.length}) — Sem Limite
                  </div>
                  <div style={{ fontSize: 10, color: T.textSub }}>
                    Precisas de uma 4.ª ou 5.ª meta (ex.: Viagem, Mestrado, Casamento, Saúde)? Adiciona quantos objetivos quiseres além dos 3 principais.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    onClick={() => addExtraGoal()}
                    style={{ background: T.cyan, border: "none", color: "#000", borderRadius: 8, padding: "6px 12px", fontSize: 10, fontWeight: 900, cursor: "pointer" }}
                  >
                    + Adicionar Novo Objetivo
                  </button>
                  {GOAL_TEMPLATES.slice(2, 6).map((tpl, i) => (
                    <button
                      key={i}
                      onClick={() => addExtraGoal(tpl)}
                      style={{ background: T.bgCard, border: `1px solid ${T.border}`, color: T.textSub, borderRadius: 8, padding: "5px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer" }}
                    >
                      + {tpl.icon} {tpl.nome}
                    </button>
                  ))}
                </div>
              </div>

              {extraGoals.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
                  {extraGoals.map((g) => (
                    <div key={g.id} style={{ background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 12, padding: 12 }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                        <input
                          value={g.icon}
                          onChange={e => updateExtraGoal(g.id, { icon: e.target.value })}
                          style={{ width: 38, background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 6, textAlign: "center", fontSize: 14, color: T.text, padding: "4px 0" }}
                        />
                        <input
                          value={g.nome}
                          onChange={e => updateExtraGoal(g.id, { nome: e.target.value })}
                          placeholder="Nome do objetivo"
                          style={{ flex: 1, background: T.bgInput, border: `1px solid ${T.border}`, borderRadius: 6, padding: "5px 8px", fontSize: 11, fontWeight: 700, color: T.text }}
                        />
                        <button
                          onClick={() => removeExtraGoal(g.id)}
                          style={{ background: "transparent", border: `1px solid ${T.rose}`, color: T.rose, borderRadius: 6, padding: "4px 7px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}
                        >✕</button>
                      </div>
                      <Slider label="Valor Alvo (€)" value={g.alvo} min={500} max={50000} step={250} onChange={v => updateExtraGoal(g.id, { alvo: v })} fmtFn={ff} color={T.cyan} />
                      <Slider label={`Alocação Mensal (${ff(sal * g.pctMensal)}/mês)`} value={g.pctMensal} min={0.01} max={0.30} step={0.01} onChange={v => updateExtraGoal(g.id, { pctMensal: v })} fmtFn={pp} color={T.violet} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ background: T.bgInput, borderRadius: 12, padding: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <Slider label="Despesa Mensal Desejada na Reforma FIRE (s/ Casa)" value={fire_desp} min={400} max={4000} step={50} onChange={setFireDesp} fmtFn={v => `${ff(v)} (Alvo: ${fmt(v * 300)})`} color={T.rose} />
              <Slider label="Despesa Mensal Desejada na Reforma FIRE (c/ Casa)" value={fire_desp2} min={300} max={3500} step={50} onChange={setFireDesp2} fmtFn={v => `${ff(v)} (Alvo: ${fmt(v * 300)})`} color={T.rose} />
            </div>
          </div>
        )}

        {/* ── PASSO 3: MOTOR DE INVESTIMENTO (SIM/NÃO -> S&P 500 & CRIPTO) ─────────── */}
        {step === 2 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            {/* CARTÃO ETF */}
            <div style={{ background: T.bgInput, border: `1px solid ${investEtf ? `${T.cyan}60` : T.border}`, borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: T.cyan, textTransform: "uppercase" }}>
                📈 ETF S&P 500 / Mundial
              </div>
              <div style={{ background: T.bgCard, borderRadius: 10, padding: 12, border: `1px solid ${T.border}` }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>
                  Queres investir em ETFs (S&P 500 / Mundial)?
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => { setInvestEtf(true); if (sp_pct <= 0) setSpPct(0.10); }}
                    style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: investEtf ? T.cyan : T.bgInput, color: investEtf ? "#000" : T.textSub, border: `1px solid ${investEtf ? T.cyan : T.border}` }}
                  >✓ Sim, quero ETF</button>
                  <button
                    onClick={() => { setInvestEtf(false); setSpPct(0); }}
                    style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: !investEtf ? T.rose : T.bgInput, color: !investEtf ? "#fff" : T.textSub, border: `1px solid ${!investEtf ? T.rose : T.border}` }}
                  >✕ Não</button>
                </div>
              </div>
              {investEtf ? (
                <>
                  <Slider label="Aporte Mensal S&P 500 (% do Salário)" value={sp_pct} min={0.01} max={0.60} step={0.01} onChange={setSpPct} fmtFn={v => `${pp(v)} (${ff(sal * v)}/mês)`} color={T.cyan} />
                  <Slider label="Taxa de Retorno Anual Esperada" value={sp_ret} min={0.04} max={0.14} step={0.005} onChange={setSpRet} fmtFn={pp} color={T.cyan} />
                </>
              ) : (
                <div style={{ fontSize: 11, color: T.textMuted, padding: "18px 12px", textAlign: "center", background: T.bgCard, borderRadius: 10 }}>
                  Não vais alocar nada mensalmente a ETF (0%/mês). Clica em &quot;Sim&quot; acima se quiseres ativar e configurar.
                </div>
              )}
            </div>

            {/* CARTÃO CRIPTO */}
            <div style={{ background: T.bgInput, border: `1px solid ${investCrypto ? "#ff550060" : T.border}`, borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#ff5500", textTransform: "uppercase" }}>
                ₿ Criptoativos
              </div>
              <div style={{ background: T.bgCard, borderRadius: 10, padding: 12, border: `1px solid ${T.border}` }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: T.text, marginBottom: 8 }}>
                  Queres investir em Criptoativos?
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => { setInvestCrypto(true); if (crypto_m <= 0) setCryptoM(250); if (crypto_until_m <= 0) setCryptoUntilM(12); }}
                    style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: investCrypto ? "#ff5500" : T.bgInput, color: investCrypto ? "#fff" : T.textSub, border: `1px solid ${investCrypto ? "#ff5500" : T.border}` }}
                  >✓ Sim, quero Cripto</button>
                  <button
                    onClick={() => { setInvestCrypto(false); setCryptoM(0); setCryptoUntilM(0); }}
                    style={{ flex: 1, padding: "8px 10px", borderRadius: 8, cursor: "pointer", fontSize: 11, fontWeight: 800, background: !investCrypto ? T.rose : T.bgInput, color: !investCrypto ? "#fff" : T.textSub, border: `1px solid ${!investCrypto ? T.rose : T.border}` }}
                  >✕ Não</button>
                </div>
              </div>
              {investCrypto ? (
                <>
                  <Slider label="Aporte Mensal Fixo em Cripto (€)" value={crypto_m} min={25} max={1000} step={25} onChange={setCryptoM} fmtFn={ff} color="#ff5500" />
                  <Slider
                    label="Até quando queres aportar em Cripto?"
                    value={crypto_until_m}
                    min={1}
                    max={120}
                    step={1}
                    onChange={setCryptoUntilM}
                    fmtFn={v => `Até Mês #${v} (${mLabel(v, planStartYear, planStartMonth)})`}
                    color="#ff5500"
                  />
                  <Slider label="Crescimento Anual Esperado Cripto" value={crypto_ret} min={0} max={0.20} step={0.01} onChange={setCryptoRet} fmtFn={pp} color="#ff5500" />
                </>
              ) : (
                <div style={{ fontSize: 11, color: T.textMuted, padding: "18px 12px", textAlign: "center", background: T.bgCard, borderRadius: 10 }}>
                  Sem investimento em Cripto (€0/mês). Clica em &quot;Sim&quot; acima se quiseres ativar e definir os aportes.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── PASSO 4: ESCOLHA DO Nº DE FASES (1 A 4) & SIMULAÇÃO FINAL ─── */}
        {step === 3 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ background: T.bgInput, borderRadius: 12, padding: 14, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: T.text }}>
                  🔢 Quantas Fases queres no teu Plano?
                </div>
                <div style={{ fontSize: 10, color: T.textSub }}>
                  Escolhe <strong style={{ color: T.cyan }}>1 Fase</strong> para uma regra mensal simples, ou <strong style={{ color: T.cyan }}>2 a 4 Fases</strong> para redirecionar o salário à medida que fechas cada objetivo.
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {[
                  { n: 1, l: "1 Fase (Linear Simples)" },
                  { n: 2, l: "2 Fases" },
                  { n: 3, l: "3 Fases" },
                  { n: 4, l: "4 Fases (Progressivo)" },
                ].map(opt => (
                  <button
                    key={opt.n}
                    onClick={() => setNumFases(opt.n)}
                    style={{
                      padding: "8px 14px", borderRadius: 8, cursor: "pointer", fontSize: 10, fontWeight: 800,
                      background: numFases === opt.n ? T.cyan : T.bgCard,
                      color: numFases === opt.n ? "#000" : T.textSub,
                      border: `1px solid ${numFases === opt.n ? T.cyan : T.border}`,
                    }}
                  >
                    {opt.l}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const totalF1 = (goalLabels.fm.ativo ? fm_f1 : 0) + (goalLabels.car.ativo ? car_f1 : 0) + (goalLabels.cas.ativo ? casa_f1 : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 1), 0) + effectiveEtfPct;
              const totalF2 = (numFases === 4 && goalLabels.fm.ativo ? fm_f2 : 0) + (goalLabels.car.ativo ? (numFases === 4 ? car_f2 : ca_f3) : 0) + (goalLabels.cas.ativo ? (numFases === 2 ? cs_f4 : numFases === 3 ? cs_f3 : casa_f2) : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 2), 0) + effectiveEtfPct;
              const totalF3 = (numFases === 4 && goalLabels.car.ativo ? ca_f3 : 0) + (goalLabels.cas.ativo ? (numFases === 3 ? cs_f4 : cs_f3) : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 3), 0) + effectiveEtfPct;
              const totalF4 = (goalLabels.cas.ativo ? cs_f4 : 0) + extraGoals.reduce((s, g) => s + extraPctFor(g, 4), 0) + effectiveEtfPct;

              const saveCapPct = sal > 0 ? Math.max(0, (sal - desp) / sal) : 0;
              const renderPhaseAlert = (total) => {
                if (total > 1.0001) {
                  return (
                    <div style={{ fontSize: 10, fontWeight: 700, color: T.rose, background: `${T.rose}18`, border: `1px solid ${T.rose}55`, borderRadius: 6, padding: "5px 8px", lineHeight: 1.35 }}>
                      🚨 Alocação acima de 100%: excede {pp(total - 1)} ({ff(sal * (total - 1))}/mês).
                    </div>
                  );
                }
                if (total > saveCapPct + 0.0001) {
                  return (
                    <div style={{ fontSize: 10, fontWeight: 700, color: T.amber, background: `${T.amber}18`, border: `1px solid ${T.amber}55`, borderRadius: 6, padding: "5px 8px", lineHeight: 1.35 }}>
                      ⚠️ Excede a tua capacidade de poupança ({pp(saveCapPct)}) em {pp(total - saveCapPct)} ({ff(sal * (total - saveCapPct))}/mês).
                    </div>
                  );
                }
                return null;
              };

              const renderExtraSliders = (faseNum, faseKey) => extraGoals.map(g => (
                <Slider
                  key={`${g.id}_${faseKey}`}
                  label={`${g.icon} ${g.nome} %`}
                  value={extraPctFor(g, faseNum)}
                  min={0} max={0.30} step={0.01}
                  onChange={v => updateExtraGoal(g.id, { [faseKey]: v })}
                  fmtFn={pp}
                  color={T.violet}
                />
              ));

              const renderEtfSlider = (accentColor) => (
                <Slider
                  label="📈 ETF S&P 500 %"
                  value={effectiveEtfPct}
                  min={0} max={0.60} step={0.01}
                  onChange={v => { setInvestEtf(v > 0); setSpPct(v); }}
                  fmtFn={pp}
                  color={accentColor}
                />
              );

              const forecastCards = [
                { label: `${goalLabels.fm.icon} ${goalLabels.fm.nome}`, value: !goalLabels.fm.ativo ? "Removido" : `${previewPlan.ms?.fm?.date ?? "—"} (${ff(effectiveFmT)})`, color: T.text },
                { label: `${goalLabels.car.icon} ${goalLabels.car.nome}`, value: !goalLabels.car.ativo ? "Removido" : `${previewPlan.ms?.car?.date ?? "—"} (${ff(effectiveCarT)})`, color: T.amber },
                { label: `${goalLabels.cas.icon} ${goalLabels.cas.nome}`, value: !goalLabels.cas.ativo ? "Removido" : `${previewPlan.ms?.cas?.date ?? "—"} (${ff(previewPlan.cs_obj)})`, color: T.green },
                ...(previewPlan.ms?.extraGoals || []).map(eg => ({
                  label: `${eg.icon} ${eg.nome}`,
                  value: `${eg.date} (${ff(eg.alvo)})`,
                  color: T.violet,
                })),
                { label: "🔥 Liberdade FIRE", value: previewPlan.ms?.fnc?.date ?? "—", color: T.cyan },
                { label: `🏛️ Património ${previewPlan.final?.yr || planStartYear + 34}`, value: fmt(previewPlan.final?.rich || 0), color: T.violet },
              ];

              return (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${numFases}, 1fr)`, gap: 12 }}>
                    {/* FASE 1 (Sempre visível) */}
                    <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${T.cyan}35`, display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, marginBottom: 4 }}>
                        {numFases === 1 ? "Fase Única Contínua" : "Fase 1 · Arranque"} ({pp(totalF1)})
                      </div>
                      {goalLabels.fm.ativo && <Slider label={`${goalLabels.fm.icon} ${goalLabels.fm.nome} %`} value={fm_f1} min={0} max={0.60} step={0.05} onChange={setFmF1} fmtFn={pp} color={T.cyan} />}
                      {goalLabels.car.ativo && <Slider label={`${goalLabels.car.icon} ${goalLabels.car.nome} %`} value={car_f1} min={0} max={0.40} step={0.05} onChange={setCarF1} fmtFn={pp} color={T.amber} />}
                      {goalLabels.cas.ativo && <Slider label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`} value={casa_f1} min={0} max={0.40} step={0.05} onChange={setCasaF1} fmtFn={pp} color={T.green} />}
                      {renderExtraSliders(1, "pctF1")}
                      {renderEtfSlider(T.cyan)}

                      <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
                        <span>Soma da Fase 1:</span>
                        <strong style={{ color: totalF1 > 1.0001 ? T.rose : totalF1 > saveCapPct + 0.0001 ? T.amber : T.cyan }}>{pp(totalF1)} ({ff(sal * totalF1)}/mês)</strong>
                      </div>
                      {renderPhaseAlert(totalF1)}

                      {numFases >= 2 && (
                        <div style={{ marginTop: "auto", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: 9 }}>
                          <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase", marginBottom: 5 }}>
                            ⏱️ Quando termina a Fase 1?
                          </div>
                          <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                            <button
                              onClick={() => setF1EndM(0)}
                              style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f1_end_m === 0 ? `${T.cyan}25` : T.bgInput, color: f1_end_m === 0 ? T.cyan : T.textSub, border: `1px solid ${f1_end_m === 0 ? T.cyan : T.border}` }}
                            >🎯 Por Meta</button>
                            <button
                              onClick={() => setF1EndM(m => (m > 0 ? m : 12))}
                              style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f1_end_m > 0 ? `${T.cyan}25` : T.bgInput, color: f1_end_m > 0 ? T.cyan : T.textSub, border: `1px solid ${f1_end_m > 0 ? T.cyan : T.border}` }}
                            >📅 Por Mês</button>
                          </div>
                          {f1_end_m === 0 ? (
                            numFases === 4 ? (
                              <Slider
                                label={`Termina ao atingir % de ${goalLabels.fm.nome} (${ff(effectiveFmT * fm_f2_thresh)})`}
                                value={fm_f2_thresh} min={0.25} max={0.95} step={0.05}
                                onChange={setFmF2Thresh} fmtFn={pp} color={T.cyan}
                              />
                            ) : (
                              <div style={{ fontSize: 10, color: T.textSub, lineHeight: 1.4 }}>
                                Termina automaticamente quando <strong style={{ color: T.text }}>{goalLabels.fm.nome}</strong> atingir <strong style={{ color: T.cyan }}>100% ({ff(effectiveFmT)})</strong>.
                              </div>
                            )
                          ) : (
                            <Slider
                              label={`Termina no fim do Mês #${f1_end_m}`}
                              value={f1_end_m} min={1} max={120} step={1}
                              onChange={v => setF1EndM(v)}
                              fmtFn={v => mLabel(v, planStartYear, planStartMonth)}
                              color={T.cyan}
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {/* FASE 2 */}
                    {numFases >= 2 && (
                      <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${T.teal}35`, display: "flex", flexDirection: "column", gap: 6 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: T.teal, marginBottom: 4 }}>
                          Fase 2 · {numFases === 2 ? "Reta Final" : "Transição"} ({pp(totalF2)})
                        </div>
                        {numFases === 4 && goalLabels.fm.ativo && (
                          <Slider label={`${goalLabels.fm.icon} ${goalLabels.fm.nome} %`} value={fm_f2} min={0} max={0.50} step={0.05} onChange={setFmF2} fmtFn={pp} color={T.teal} />
                        )}
                        {goalLabels.car.ativo && (
                          <Slider
                            label={`${goalLabels.car.icon} ${goalLabels.car.nome} %`}
                            value={numFases === 4 ? car_f2 : ca_f3}
                            min={0} max={0.50} step={0.05}
                            onChange={numFases === 4 ? setCarF2 : setCaF3}
                            fmtFn={pp} color={T.amber}
                          />
                        )}
                        {goalLabels.cas.ativo && (
                          <Slider
                            label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`}
                            value={numFases === 2 ? cs_f4 : numFases === 3 ? cs_f3 : casa_f2}
                            min={0} max={0.60} step={0.05}
                            onChange={numFases === 2 ? setCsF4 : numFases === 3 ? setCsF3 : setCasaF2}
                            fmtFn={pp} color={T.green}
                          />
                        )}
                        {renderExtraSliders(2, "pctF2")}
                        {renderEtfSlider(T.teal)}

                        <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
                          <span>Soma da Fase 2:</span>
                          <strong style={{ color: totalF2 > 1.0001 ? T.rose : totalF2 > saveCapPct + 0.0001 ? T.amber : T.teal }}>{pp(totalF2)} ({ff(sal * totalF2)}/mês)</strong>
                        </div>
                        {renderPhaseAlert(totalF2)}

                        {numFases >= 3 ? (
                          <div style={{ marginTop: "auto", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: 9 }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: T.teal, textTransform: "uppercase", marginBottom: 5 }}>
                              ⏱️ Quando termina a Fase 2?
                            </div>
                            <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                              <button
                                onClick={() => setF2EndM(0)}
                                style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f2_end_m === 0 ? `${T.teal}25` : T.bgInput, color: f2_end_m === 0 ? T.teal : T.textSub, border: `1px solid ${f2_end_m === 0 ? T.teal : T.border}` }}
                              >🎯 Por Meta</button>
                              <button
                                onClick={() => setF2EndM(m => (m > 0 ? m : Math.max(24, f1_end_m + 12)))}
                                style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f2_end_m > 0 ? `${T.teal}25` : T.bgInput, color: f2_end_m > 0 ? T.teal : T.textSub, border: `1px solid ${f2_end_m > 0 ? T.teal : T.border}` }}
                              >📅 Por Mês</button>
                            </div>
                            {f2_end_m === 0 ? (
                              <div style={{ fontSize: 10, color: T.textSub, lineHeight: 1.4 }}>
                                {numFases === 4 ? (
                                  <>Termina automaticamente quando <strong style={{ color: T.text }}>{goalLabels.fm.nome}</strong> atingir <strong style={{ color: T.teal }}>100% ({ff(effectiveFmT)})</strong>.</>
                                ) : (
                                  <>Termina quando <strong style={{ color: T.text }}>{goalLabels.fm.nome} + {goalLabels.car.nome}</strong> atingirem <strong style={{ color: T.teal }}>100%</strong>.</>
                                )}
                              </div>
                            ) : (
                              <Slider
                                label={`Termina no fim do Mês #${f2_end_m}`}
                                value={f2_end_m} min={Math.max(2, f1_end_m + 1)} max={180} step={1}
                                onChange={v => setF2EndM(v)}
                                fmtFn={v => mLabel(v, planStartYear, planStartMonth)}
                                color={T.teal}
                              />
                            )}
                          </div>
                        ) : (
                          <div style={{ marginTop: "auto", background: T.bgCard, borderRadius: 8, padding: 8, fontSize: 10, color: T.textSub }}>
                            🏁 Fase final até ao FIRE ({previewPlan.ms?.fnc?.date ?? "—"}).
                          </div>
                        )}
                      </div>
                    )}

                    {/* FASE 3 */}
                    {numFases >= 3 && (
                      <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${T.amber}35`, display: "flex", flexDirection: "column", gap: 6 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: T.amber, marginBottom: 4 }}>
                          Fase 3 · {numFases === 3 ? "Fase Final" : `Após ${goalLabels.fm.nome}`} ({pp(totalF3)})
                        </div>
                        {numFases === 4 && goalLabels.car.ativo && (
                          <Slider label={`${goalLabels.car.icon} ${goalLabels.car.nome} %`} value={ca_f3} min={0} max={0.50} step={0.05} onChange={setCaF3} fmtFn={pp} color={T.amber} />
                        )}
                        {goalLabels.cas.ativo && (
                          <Slider
                            label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`}
                            value={numFases === 3 ? cs_f4 : cs_f3}
                            min={0} max={0.60} step={0.05}
                            onChange={numFases === 3 ? setCsF4 : setCsF3}
                            fmtFn={pp} color={T.green}
                          />
                        )}
                        {renderExtraSliders(3, "pctF3")}
                        {renderEtfSlider(T.amber)}
                        <Slider label="Subsídios → Reserva %" value={fm_sub} min={0} max={1.00} step={0.05} onChange={setFmSub} fmtFn={pp} color={T.cyan} />

                        <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
                          <span>Soma da Fase 3:</span>
                          <strong style={{ color: totalF3 > 1.0001 ? T.rose : totalF3 > saveCapPct + 0.0001 ? T.amber : T.amber }}>{pp(totalF3)} ({ff(sal * totalF3)}/mês)</strong>
                        </div>
                        {renderPhaseAlert(totalF3)}

                        {numFases === 4 ? (
                          <div style={{ marginTop: "auto", background: T.bgCard, border: `1px solid ${T.border}`, borderRadius: 8, padding: 9 }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: T.amber, textTransform: "uppercase", marginBottom: 5 }}>
                              ⏱️ Quando termina a Fase 3?
                            </div>
                            <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                              <button
                                onClick={() => setF3EndM(0)}
                                style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f3_end_m === 0 ? `${T.amber}25` : T.bgInput, color: f3_end_m === 0 ? T.amber : T.textSub, border: `1px solid ${f3_end_m === 0 ? T.amber : T.border}` }}
                              >🎯 Por Meta</button>
                              <button
                                onClick={() => setF3EndM(m => (m > 0 ? m : Math.max(48, f2_end_m + 12)))}
                                style={{ flex: 1, padding: "4px 6px", fontSize: 10, fontWeight: 700, borderRadius: 6, cursor: "pointer", background: f3_end_m > 0 ? `${T.amber}25` : T.bgInput, color: f3_end_m > 0 ? T.amber : T.textSub, border: `1px solid ${f3_end_m > 0 ? T.amber : T.border}` }}
                              >📅 Por Mês</button>
                            </div>
                            {f3_end_m === 0 ? (
                              <div style={{ fontSize: 10, color: T.textSub, lineHeight: 1.4 }}>
                                Termina automaticamente quando <strong style={{ color: T.text }}>{goalLabels.fm.nome} + {goalLabels.car.nome}</strong> atingirem <strong style={{ color: T.amber }}>100%</strong>.
                              </div>
                            ) : (
                              <Slider
                                label={`Termina no fim do Mês #${f3_end_m}`}
                                value={f3_end_m} min={Math.max(3, f2_end_m + 1)} max={240} step={1}
                                onChange={v => setF3EndM(v)}
                                fmtFn={v => mLabel(v, planStartYear, planStartMonth)}
                                color={T.amber}
                              />
                            )}
                          </div>
                        ) : (
                          <div style={{ marginTop: "auto", background: T.bgCard, borderRadius: 8, padding: 8, fontSize: 10, color: T.textSub }}>
                            🏁 Fase final até ao FIRE ({previewPlan.ms?.fnc?.date ?? "—"}).
                          </div>
                        )}
                      </div>
                    )}

                    {/* FASE 4 */}
                    {numFases === 4 && (
                      <div style={{ background: T.bgInput, padding: 14, borderRadius: 12, border: `1px solid ${T.rose}35`, display: "flex", flexDirection: "column", gap: 6 }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: T.rose, marginBottom: 4 }}>
                          Fase 4 · Reta Final ({pp(totalF4)})
                        </div>
                        {goalLabels.cas.ativo && (
                          <Slider label={`${goalLabels.cas.icon} ${goalLabels.cas.nome} %`} value={cs_f4} min={0} max={0.70} step={0.05} onChange={setCsF4} fmtFn={pp} color={T.rose} />
                        )}
                        {renderExtraSliders(4, "pctF4")}
                        {renderEtfSlider(T.rose)}
                        <Slider label="Sub. Obj #2 %" value={car_sub_hi} min={0} max={1.00} step={0.05} onChange={setCarSubHi} fmtFn={pp} color={T.rose} />
                        <Slider label="Sub. Obj #3 %" value={casa_sub_f4} min={0} max={1.00} step={0.05} onChange={setCasaSubF4} fmtFn={pp} color={T.rose} />

                        <div style={{ fontSize: 10, color: T.textSub, background: T.bgCard, borderRadius: 6, padding: "5px 8px", display: "flex", justifyContent: "space-between" }}>
                          <span>Soma da Fase 4:</span>
                          <strong style={{ color: totalF4 > 1.0001 ? T.rose : totalF4 > saveCapPct + 0.0001 ? T.amber : T.rose }}>{pp(totalF4)} ({ff(sal * totalF4)}/mês)</strong>
                        </div>
                        {renderPhaseAlert(totalF4)}

                        <div style={{ marginTop: "auto", background: T.bgCard, borderRadius: 8, padding: 8, fontSize: 10, color: T.textSub }}>
                          🏁 Fase final até à Independência FIRE ({previewPlan.ms?.fnc?.date ?? "—"}).
                        </div>
                      </div>
                    )}
                  </div>

                  {/* RESUMO DOS MARCOS GERADOS EM TEMPO REAL (INCLUINDO OBJETIVOS EXTRA) */}
                  <div style={{ background: `${T.cyan}0d`, border: `1px solid ${T.cyan}40`, borderRadius: 14, padding: 16 }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: T.cyan, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>
                      🏁 Previsão Automática do Teu Plano ({numFases} {numFases === 1 ? "Fase" : "Fases"} · Início {mLabel(1, planStartYear, planStartMonth)})
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(6, forecastCards.length)}, minmax(120px, 1fr))`, gap: 12, textAlign: "center" }}>
                      {forecastCards.map((fc, idx) => (
                        <div key={idx}>
                          <div style={{ fontSize: 10, color: T.textSub }}>{fc.label}</div>
                          <div className="font-syne" style={{ fontSize: 14, fontWeight: 900, color: fc.color, marginTop: 3 }}>
                            {fc.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* BOTÕES DE NAVEGAÇÃO DO WIZARD */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 12, borderTop: `1px solid ${T.border}` }}>
          <button
            onClick={() => { autoOpenedRef.current = true; setOpen(false); savePreferencias?.({ onboardingConcluido: true }); }}
            style={{ background: "transparent", border: "none", color: T.textMuted, fontSize: 11, cursor: "pointer", textTransform: "uppercase" }}
          >
            Saltar Assistente
          </button>

          <div style={{ display: "flex", gap: 10 }}>
            {step > 0 && (
              <button
                onClick={() => setStep(s => s - 1)}
                style={{ padding: "10px 20px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", background: "transparent", color: T.textSub, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer" }}
              >
                ◀ Anterior
              </button>
            )}
            {step < 3 ? (
              <button
                onClick={() => setStep(s => s + 1)}
                style={{ padding: "10px 24px", fontSize: 11, fontWeight: 800, textTransform: "uppercase", background: T.text, color: T.bg, border: "none", borderRadius: 10, cursor: "pointer" }}
              >
                Seguinte ▶
              </button>
            ) : (
              <button
                onClick={handleSaveAll}
                disabled={saving}
                style={{ padding: "10px 26px", fontSize: 12, fontWeight: 900, textTransform: "uppercase", background: T.cyan, color: "#000", border: "none", borderRadius: 10, cursor: "pointer" }}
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
