import { normalizePT } from "../semanticEngine.js";
import { getPL } from "../../pages/portfolioHelpers.js";
import { ff, ff2, calcRebalanceamento, mLabel } from "../../engine/index.js";
import { simularPensaoPortugal } from "../../engine/pensoesPT.js";
import { fuzzyMatchText, filterTxsByPeriod, findSP500OrAsset } from "./executorHelpers.js";

export function handleAnalyticsIntents(ctx) {
  const { cmd, input, appCtx, cashboardData, nav, showToast, memory, txs, categories, accounts, positions, catMap } = ctx;

  // ── 13. CONSULTAS DE GASTOS, RECORRÊNCIAS, SALDOS & PATRIMÓNIO ─────────────
  if (cmd.intent === "query_spending") {
    const expenses = txs.filter(t => t.type === "expense");
    const { list, label } = filterTxsByPeriod(expenses, cmd);
    let filtered = list;
    let subject = "todas as despesas";
    let hasFilter = false;

    const rawSubject = (cmd.querySubject || "").trim();
    if (rawSubject) {
      hasFilter = true;
      const needle = normalizePT(rawSubject);
      filtered = list.filter(t => {
        const descNorm = normalizePT(t.description || "");
        const catNorm = normalizePT(catMap.get(t.category)?.name || "");
        return fuzzyMatchText(descNorm, needle) || fuzzyMatchText(catNorm, needle);
      });
      subject = `**"${rawSubject}"**`;
    } else if (cmd.category_explicit && cmd.category_id) {
      hasFilter = true;
      filtered = list.filter(t => t.category === cmd.category_id);
      subject = `categoria **${cmd.category_name}**`;
    }

    if (hasFilter && filtered.length === 0) {
      return {
        cmd,
        nextMemory: { lastTopic: "spending" },
        reply: `Não encontrei despesas com ${subject} no período selecionado (**${label}**).`,
        suggestions: ["Estou a gastar muito?", "Top recorrências"],
      };
    }

    const total = filtered.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const globalMonths = Math.max(1, new Set(expenses.map(x => String(x.date || "").slice(0, 7)).filter(Boolean)).size);
    const monthlyAvg = total / globalMonths;
    return {
      cmd,
      nextMemory: { lastTopic: "spending" },
      reply: `Em **${label}**, gastaste **${ff2(total)}** em ${subject} (${filtered.length} movimentos).\n• Média mensal no histórico: **${ff2(monthlyAvg)}/mês**\n• Impacto FIRE (Regra 4%): **${ff(monthlyAvg * 12 * 25)}** de capital necessário para sustentar este hábito.`,
      suggestions: ["Estou a gastar muito?", "Top recorrências"],
    };
  }

  if (cmd.intent === "query_recurring") {
    const expenses = txs.filter(t => t.type === "expense");
    const globalMonths = Math.max(1, new Set(expenses.map(x => String(x.date || "").slice(0, 7)).filter(Boolean)).size);
    const map = {};
    expenses.forEach(t => {
      let k = normalizePT(t.description || "despesa").replace(/\s+/g, " ");
      if (k === "subsidio de alimentacao" || k === "sub alimentacao") k = "alimentacao";
      if (!map[k]) map[k] = { desc: t.description, total: 0, count: 0 };
      map[k].total += Number(t.amount) || 0;
      map[k].count += 1;
    });
    const top = Object.values(map).filter(x => x.count >= 3).sort((a, b) => b.total - a.total).slice(0, 6);
    const linhas = top.map(r => `• **${r.desc}** (${r.count}x): ${ff2(r.total / globalMonths)}/mês (${ff2((r.total / globalMonths) * 12)}/ano)`).join("\n");
    return {
      cmd,
      nextMemory: { lastTopic: "spending" },
      reply: `**Top Recorrências & Hábitos** (média real sobre ${globalMonths} meses):\n${linhas || "Sem recorrências suficientes."}`,
      suggestions: ["Estou a gastar muito?", "O que está por definir?"],
    };
  }

  if (cmd.intent === "query_balances") {
    const liq = appCtx?.sqliteLiquidBalance ?? 0;
    const tot = appCtx?.sqliteTotalBalance ?? 0;
    const linhas = accounts.map(a => `• **${a.name}** (${a.type}): ${ff2(a.balance || 0)}`).join("\n");
    return {
      cmd,
      nextMemory: { lastTopic: "balances" },
      reply: `**Liquidez à Ordem (Livre):** ${ff2(liq)}\n**Total Contas SQLite:** ${ff2(tot)}\n\n${linhas}`,
      suggestions: ["Transfere 100€ da Conta à Ordem para Fundo de Maneio", "Qual é o meu património líquido?"],
    };
  }

  if (cmd.intent === "query_net_worth") {
    const nw = appCtx?.nwAtual ?? 0;
    const port = appCtx?.portfolioMarketTotal ?? 0;
    const liq = appCtx?.sqliteLiquidBalance ?? 0;
    const fireTarget = appCtx?.plan?.final?.rich ?? 0;
    const firePct = fireTarget > 0 ? ((nw / fireTarget) * 100).toFixed(1) : "0.0";
    return {
      cmd,
      reply: `**Resumo Executivo do Património**\n• Património Líquido Atual: **${ff2(nw)}**\n• Portfólio (Mercado): **${ff2(port)}**\n• Liquidez à Ordem (Livre): **${ff2(liq)}**\n• Alvo FIRE: **${ff(fireTarget)}** (${firePct}% concluído)`,
      suggestions: ["O que achas do meu portfólio?", "Podes-me explicar o meu plano?"],
    };
  }

  // ── 13.5. NOVAS CAPACIDADES ANALÍTICAS ABRANGENTES ─────────────────────────
  if (cmd.intent === "query_top_expenses") {
    const expenses = txs.filter(t => t.type === "expense");
    const { list, label } = filterTxsByPeriod(expenses, cmd);
    const byCat = {};
    list.forEach(t => {
      const cName = catMap.get(t.category)?.name || "Sem categoria";
      byCat[cName] = (byCat[cName] || 0) + (Number(t.amount) || 0);
    });
    const topCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topTxs = [...list].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0)).slice(0, 5);

    const catTxt = topCats.map(([c, v], i) => `${i + 1}. **${c}**: ${ff2(v)}`).join("\n");
    const txTxt = topTxs.map(t => `• ${String(t.date || "").slice(0, 10)} · **${t.description}** (${ff2(t.amount)})`).join("\n");

    return {
      cmd,
      nextMemory: { lastTopic: "spending" },
      reply: `**Ranking de Gastos (${label})**\n\n**Top Categorias:**\n${catTxt || "Sem dados."}\n\n**5 Maiores Despesas Individuais:**\n${txTxt || "Sem dados."}`,
      suggestions: ["O que achas do meu histórico?", "Top recorrências", "Mostra-me os meus orçamentos"],
    };
  }

  if (cmd.intent === "query_income_savings") {
    const { list, label } = filterTxsByPeriod(txs, cmd);
    const inc = list.filter(t => t.type === "income").reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const exp = list.filter(t => t.type === "expense").reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const sav = list.filter(t => t.type === "savings").reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const inv = list.filter(t => t.type === "investment").reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const sr = inc > 0 ? (((inc - exp) / inc) * 100).toFixed(1) : "0.0";
    return {
      cmd,
      nextMemory: { lastTopic: "spending" },
      reply: `**Rendimentos, Poupança & Investimentos (${label})**\n• Total Receitas: **${ff2(inc)}**\n• Total Despesas: **${ff2(exp)}**\n• Total Poupança: **${ff2(sav)}** · Total Investido: **${ff2(inv)}**\n• Poupança Líquida (Receitas − Despesas): **${ff2(inc - exp)} (${sr}%)**`,
      suggestions: ["O que achas do meu histórico?", "Qual é o meu património líquido?"],
    };
  }

  if (cmd.intent === "query_asset_detail") {
    const pos = findSP500OrAsset(positions, cmd.ticker, cmd.norm);
    if (!pos) {
      return {
        cmd,
        reply: `Não encontrei **${cmd.ticker || "esse ativo"}** nas tuas posições atuais do Portfólio. Queres registar uma compra?`,
        suggestions: [`Comprei 100€ de ${cmd.ticker || "BTC"}`, "O que achas do meu portfólio?"],
      };
    }
    const pl = getPL(pos);
    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: `**Posição: ${pos.nome || pos.ticker} (${pos.ticker})**\n• Categoria: **${pos.categoria}** · Quantidade: **${Number(pos.quantidade).toFixed(6)}**\n• Preço Médio: **${ff2(pos.precoMedio)}** · Preço Atual: **${ff2(pos.precoActual)}**\n• Valor de Mercado: **${ff2(pl.current)}** *(Investido: ${ff2(pl.invested)})*\n• P&L: **${pl.pl >= 0 ? "+" : ""}${ff2(pl.pl)} (${pl.pct >= 0 ? "+" : ""}${pl.pct.toFixed(1)}%)**`,
      suggestions: [`Comprei 100€ de ${pos.ticker}`, "O que achas do meu portfólio?", "Qual o meu stress test?"],
    };
  }

  if (cmd.intent === "query_goals_rules") {
    const goals = cashboardData?.goals || [];
    const rules = cashboardData?.rules || [];
    const gTxt = goals.length
      ? goals.map(g => `• **${g.name}**: ${ff2(g.current_amount || 0)} / ${ff2(g.target_amount || 0)}`).join("\n")
      : "• Sem metas criadas no SQLite.";
    const rTxt = rules.length
      ? rules.slice(0, 6).map(r => `• "${r.condition_value}" → **${catMap.get(r.action_value)?.name || r.action_value}**`).join("\n")
      : "• Sem regras automáticas criadas.";
    return {
      cmd,
      reply: `**As Tuas Metas SQLite (${goals.length})**\n${gTxt}\n\n**Regras de Auto-Categorização (${rules.length})**\n${rTxt}`,
      suggestions: ["Cria uma meta Férias de 1500€", "Cria regra sempre que disser Continente mete em Alimentação"],
    };
  }

  if (cmd.intent === "query_real_vs_plan") {
    const nw = appCtx?.nwAtual ?? 0;
    const score = appCtx?.healthScore?.score ?? 0;
    const vel = appCtx?.fireVelocity?.trend || "stable";
    return {
      cmd,
      nextMemory: { lastTopic: "plan" },
      reply: `**Auditoria Real vs. Plano Financeiro**\n• Património Líquido Real: **${ff2(nw)}**\n• Score de Disciplina: **${score}/100**\n• Tendência FIRE: **${vel === "on-track" ? "🟢 No alvo" : vel === "watch" ? "🟡 Atenção" : vel === "lagging" ? "🔴 Atrasado" : "⚪ Estável"}**\n• Meses auditados no Tracker: **${appCtx?.realKeys?.length || 0}**`,
      suggestions: ["Fecha a auditoria deste mês", "Podes-me explicar o meu plano?", "Abre a auditoria mensal"],
    };
  }

  if (cmd.intent === "query_time_to_earn") {
    const val = cmd.amount || 100;
    const salLiq = Math.max(1, appCtx?.sal || 1250);
    const valorHora = salLiq / 160;
    const horas = val / valorHora;
    const dias = horas / 8;
    return {
      cmd,
      reply: `**Custo em Tempo de Vida (Time-to-Earn)**\n• Com base no teu salário líquido (**${ff2(salLiq)}/mês** ≈ **${ff2(valorHora)}/hora**):\n• Uma compra de **${ff2(val)}** custa-te **${horas.toFixed(1)} horas** de trabalho (**${dias.toFixed(1)} dias úteis**).`,
      suggestions: [`Qual o impacto no FIRE de poupar ${Math.round(val / 12)}€ por mês?`, "Estou a gastar muito?"],
    };
  }

  // ── 14. REBALANCEAMENTO, STRESS TEST, CICLO CRYPTO, IRS, PENSÕES, FIRE ─────
  if (cmd.intent === "simulate_rebalance") {
    const cash = cmd.amount || 300;
    const alvos = appCtx?.preferencias?.alocacaoAlvo || { Crypto: 80, ETF: 20, Outro: 0 };
    const enriched = positions.map(p => ({ ...p, ...getPL(p) }));
    const dados = calcRebalanceamento(enriched, alvos);
    const totalNovo = (dados.total ?? 0) + cash;
    const necessidades = (dados.linhas || []).map(l => ({
      categoria: l.categoria,
      emFalta: Math.max(0, totalNovo * ((l.alvoPct || 0) / 100) - (l.atual || 0)),
    }));
    const soma = necessidades.reduce((s, n) => s + n.emFalta, 0);
    const linhas = necessidades.filter(n => n.emFalta > 0.01).map(n => {
      const val = soma > 0 ? cash * (n.emFalta / soma) : 0;
      return `• **${n.categoria}**: +${ff2(val)} (${((val / cash) * 100).toFixed(1)}%)`;
    }).join("\n");
    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: `**Smart Rebalance para aporte de ${ff2(cash)}** (sem vendas / 0% IRS):\n${linhas || "Carteira já equilibrada."}`,
      suggestions: ["O que achas do meu portfólio?", "Qual o meu stress test?"],
    };
  }

  if (cmd.intent === "query_stress_test") {
    const total = appCtx?.portfolioMarketTotal || 0;
    const cryptoVal = appCtx?.cryptoMarketValue || 0;
    const tradVal = Math.max(0, total - cryptoVal);
    const covid = tradVal * 0.34 + cryptoVal * 0.45;
    const subprime = tradVal * 0.50 + cryptoVal * 0.35;
    const winter = tradVal * 0.20 + cryptoVal * 0.65;
    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: `**Stress Test Ponderado (${ff2(total)})**\n• Crash Covid (2020): **-${ff2(covid)}** (pós-queda: ${ff2(total - covid)})\n• Crise Subprime (2008): **-${ff2(subprime)}** (pós-queda: ${ff2(total - subprime)})\n• Crypto Winter (2022): **-${ff2(winter)}** (pós-queda: ${ff2(total - winter)})`,
      suggestions: ["O que achas do meu portfólio?", "Em que fase do ciclo crypto estamos?"],
    };
  }

  if (cmd.intent === "query_crypto_cycle") {
    const halvingDate = new Date("2024-04-19T00:00:00Z");
    const meses = Math.max(0, Math.round((new Date() - halvingDate) / (1000 * 60 * 60 * 24 * 30.4375))) % 48;
    const fase = meses < 6 ? "Pós-Halving / Re-acumulação" : meses < 18 ? "Expansão / Bull Market" : meses < 30 ? "Distribuição / Bear Market" : "Fim do Bear Market / Acumulação";
    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: `**Ciclo de Mercado Crypto (4 Anos)**\n• Posição: **Mês ${meses}/48** pós-Halving (**${Math.round((meses / 48) * 100)}%**)\n• Fase: **${fase}**\n• Carteira Crypto: **${ff2(appCtx?.cryptoMarketValue || 0)}** (investido: ${ff2(appCtx?.cryptoInvestedValue || 0)})`,
      suggestions: ["O que achas do meu portfólio?", "Quanto pago de IRS se vender?"],
    };
  }

  if (cmd.intent === "query_tax_irs") {
    return {
      cmd,
      reply: `Em Portugal, mais-valias de criptoativos detidos há **≥ 365 dias** estão **isentas de IRS (0%)** (Anexo G1). Ações e ETFs beneficiam da **Lei 31/2024** (redução progressiva até 19,6% após 8 anos).`,
      suggestions: ["Abre a aba fiscalidade do portfólio"],
    };
  }

  if (cmd.intent === "simulate_pension_pt") {
    try {
      const birthY = appCtx?.preferencias?.birthYear || 2001;
      const idadeAtual = Math.max(18, new Date().getFullYear() - birthY);
      const salBruto = Math.round((appCtx?.sal || 1350) * 1.28);
      const sim = simularPensaoPortugal({ idadeAtual, salarioBrutoMensal: salBruto, idadeReformaDesejada: 67 });
      return {
        cmd,
        reply: `**Simulação Rápida de Reforma PT (DL 187/2007)**\n• Idade atual: **${idadeAtual} anos** · Salário bruto estimado: **${ff2(salBruto)}**\n• Pensão mensal estatutária estimada (67 anos): **${ff2(sim?.pensaoMensalLiquida || sim?.pensaoFinalMensal || 0)}/mês**\n• Taxa de substituição projetada: **${((sim?.taxaSubstituicao || 0.45) * 100).toFixed(0)}%**`,
        suggestions: ["Abre reforma e pensões", "Compensa amortizar 10000€ ou investir no S&P 500?"],
      };
    } catch {
      return { cmd, reply: "Podes explorar a simulação detalhada na secção **Reforma & Pensões PT**.", suggestions: ["Abre reforma e pensões"] };
    }
  }

  if (cmd.intent === "mortgage_vs_sp500") {
    const capital = cmd.amount || 10000;
    const jurosPoupados = capital * (Math.pow(1.035, 20) - 1);
    const ganhoSP500Liq = capital * (Math.pow(1.08, 20) - 1) * (1 - 0.196);
    return {
      cmd,
      reply: `**Amortizar vs. S&P 500 (${ff2(capital)} a 20 anos)**\n• Amortizar Crédito (3,5% TAN): poupas **${ff(jurosPoupados)}** em juros\n• Investir S&P 500 (8%/ano, líquido de 19,6% IRS Lei 31/2024): ganhas **${ff(ganhoSP500Liq)}**\n• Vantagem líquida de investir: **+${ff(ganhoSP500Liq - jurosPoupados)}**.`,
      suggestions: ["Abre reforma e pensões"],
    };
  }

  if (cmd.intent === "simulate_fire_whatif") {
    const spRet = appCtx?.sp_ret ?? 0.08;
    const rMensal = spRet / 12;
    if (cmd.amount) {
      const anual = cmd.amount * 12;
      const acum20 = cmd.amount * ((Math.pow(1 + rMensal, 240) - 1) / rMensal);
      return {
        cmd,
        reply: `**Simulação FIRE (Regra dos 4%)**:\n• Poupar/cortar **${ff2(cmd.amount)}/mês** (**${ff2(anual)}/ano**) reduz o teu alvo FIRE em **${ff(anual * 25)}**!\n• Investido no S&P 500 à taxa do teu plano (**${(spRet * 100).toFixed(1)}%/ano**) durante 20 anos, acumula **${ff(acum20)}**.`,
        suggestions: ["Podes-me explicar o meu plano?", "Estou a gastar muito?"],
      };
    }
    const desp = Math.max(1, appCtx?.desp || 500);
    const accLatest = appCtx?.lastKey ? appCtx?.accumRealData?.[appCtx.lastKey] : null;
    const fmSaldo = accLatest?.fm || accounts.find(a => normalizePT(a.name || "").includes("fundo"))?.balance || 0;
    const runway = (((appCtx?.sqliteLiquidBalance || 0) + fmSaldo) / desp).toFixed(1);
    return {
      cmd,
      reply: `**Estado FIRE & Resiliência**\n• Património Atual: **${ff2(appCtx?.nwAtual || 0)}**\n• Alvo FIRE: **${ff(appCtx?.plan?.final?.rich || 0)}**\n• Score de Disciplina: **${appCtx?.healthScore?.score ?? 0}/100**\n• Runway Líquido: **${runway} meses** sem salário.`,
      suggestions: ["Podes-me explicar o meu plano?", "O que achas do meu portfólio?"],
    };
  }

  if (cmd.intent === "update_plan_param") {
    const labels = { sal: "Salário Líquido (€)", desp: "Despesas Mensais (€)", fm_t: "Alvo Fundo Maneio (€)", car_t: "Alvo Carro (€)", casa_v: "Alvo Casa (€)", crypto_m: "Aporte Crypto Mensal (€)" };
    const pKey = cmd.param_key || "sal";
    return {
      cmd,
      reply: `Queres atualizar **${labels[pKey] || pKey}** no teu Plano FIRE?`,
      pendingAction: {
        kind: "update_plan_param", title: "Atualizar Plano Financeiro", badge: "Plano FIRE",
        fields: [{ key: "value", label: labels[pKey] || pKey, type: "number", value: String(cmd.amount || "") }],
        execute: async (vals) => {
          await appCtx?.savePlanConfig?.({ [pKey]: Number(vals.value) });
          showToast?.("✓ Plano FIRE atualizado", "success");
          return `Parâmetro **${labels[pKey] || pKey}** atualizado para **${ff2(vals.value)}**.`;
        },
      },
    };
  }

  // ── 15. SISTEMA & NAVEGAÇÃO ────────────────────────────────────────────────
  if (cmd.intent === "navigate" && cmd.route) {
    nav?.(cmd.route, cmd.tab ? { state: { tab: cmd.tab } } : undefined);
    return { cmd, reply: `A abrir **${cmd.route}**${cmd.tab ? ` (aba ${cmd.tab})` : ""}.` };
  }
  if (cmd.intent === "toggle_privacy") {
    appCtx?.toggleValoresEscondidos?.();
    return { cmd, reply: `Modo de privacidade **${appCtx?.valoresEscondidos ? "desativado" : "ativado"}**.` };
  }
  if (cmd.intent === "toggle_theme") {
    const novoTema = cmd.param_key || "dark";
    appCtx?.savePreferencias?.({ ...(appCtx.preferencias || {}), tema: novoTema });
    return { cmd, reply: `Tema alterado para **${novoTema === "light" ? "Claro" : "Escuro"}**.` };
  }
  if (cmd.intent === "refresh_prices") {
    return {
      cmd,
      reply: "Queres atualizar agora as cotações de mercado do teu portfólio?",
      pendingAction: {
        kind: "refresh_prices", title: "Atualizar Preços de Mercado", badge: "Portfólio", fields: [],
        execute: async () => { await window.electronAPI?.refreshPrices?.(); appCtx?.reloadAppData?.(); showToast?.("✓ Preços atualizados", "success"); return "Cotações de mercado atualizadas."; },
      },
    };
  }
  if (cmd.intent === "export_pdf") {
    return {
      cmd, reply: "Pronto para exportar o relatório PDF completo:",
      pendingAction: {
        kind: "export_pdf", title: "Exportar Relatório PDF", badge: "Sistema", fields: [],
        execute: async () => { await window.electronAPI?.exportPDF?.(); showToast?.("✓ PDF exportado", "success"); return "Relatório PDF gerado."; },
      },
    };
  }
  if (cmd.intent === "export_backup") {
    return {
      cmd, reply: "Pronto para gerar um backup encriptado dos teus dados:",
      pendingAction: {
        kind: "export_backup", title: "Exportar Backup Encriptado", badge: "Segurança", fields: [],
        execute: async () => { await window.electronAPI?.exportEncryptedBackup?.(); showToast?.("✓ Backup exportado", "success"); return "Backup encriptado exportado."; },
      },
    };
  }


  return null;
}
