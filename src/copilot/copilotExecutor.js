import { parseCopilotCommand, normalizePT } from "./semanticEngine.js";
import { getPL } from "../pages/portfolioHelpers.js";
import { ff, ff2, calcRebalanceamento, mLabel } from "../engine/index.js";
import { getDefaultCheckingAccount, findSP500OrAsset } from "./executor/executorHelpers.js";
import { handleCashboardIntents } from "./executor/cashboardIntents.js";
import { handleAnalyticsIntents } from "./executor/analyticsIntents.js";

export function evaluateCopilotInput(input, appCtx, cashboardData, nav, showToast, memory = {}) {
  const cmd = parseCopilotCommand(input, memory);
  const txs = cashboardData?.transactions || [];
  const categories = cashboardData?.categories || [];
  const accounts = cashboardData?.accounts || appCtx?.sqliteAccounts || [];
  const positions = appCtx?.portfolio_posicoes || [];

  const defaultCheckingAcc = getDefaultCheckingAccount(accounts);
  const secondAcc = accounts.find(a => a.id !== defaultCheckingAcc?.id) || null;
  const catMap = new Map(categories.map(c => [c.id, c]));

  // ── 0. CONVERSA SOCIAL ─────────────────────────────────────────────────────
  if (cmd.intent === "greeting") {
    return {
      cmd,
      nextMemory: { pendingSlot: null },
      reply: `Olá! Tenho os teus **${txs.length} movimentos**, **${positions.length} posições de portfólio** e o teu **Plano FIRE** carregados localmente. Em que posso ajudar?`,
      suggestions: ["Estou a gastar muito?", "O que achas do meu portfólio?", "Podes-me explicar o meu plano?", "Fecha a auditoria deste mês"],
    };
  }
  if (cmd.intent === "acknowledge") {
    return {
      cmd,
      nextMemory: { pendingSlot: null },
      reply: "Perfeito! Se quiseres confirmar algum registo, analisar gastos, auditar o portfólio ou fechar o mês na Auditoria, diz-me.",
      suggestions: ["Podes consultar se apaguei a transação?", "Estou a gastar muito?", "O que achas do meu portfólio?"],
    };
  }


  const ctx = {
    cmd, input, appCtx, cashboardData, nav, showToast, memory,
    txs, categories, accounts, positions, defaultCheckingAcc, secondAcc, catMap,
  };

  const cashboardRes = handleCashboardIntents(ctx);
  if (cashboardRes) return cashboardRes;

  // ── 9. AUDITORIA CRÍTICA COMPLETA DO PORTFÓLIO ("o que achas do meu portfolio?") ──
  if (cmd.intent === "follow_up_opinion" || (/\b(qual a tua opiniao|que recomendas|que sugeres)\b/.test(cmd.norm || "") && memory?.lastTopic)) {
    const topic = memory?.lastTopic || "portfolio";
    if (topic === "spending") {
      const expenses = txs.filter(t => t.type === "expense");
      const totalExp = expenses.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const months = Math.max(1, new Set(expenses.map(x => String(x.date || "").slice(0, 7)).filter(Boolean)).size);
      const avgExp = totalExp / months;
      const byCat = {};
      expenses.forEach(t => {
        const cname = catMap.get(t.category)?.name || "Sem categoria";
        byCat[cname] = (byCat[cname] || 0) + (Number(t.amount) || 0);
      });
      const topCat = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
      const topCatTxt = topCat ? `**${topCat[0]}** (${ff2(topCat[1] / months)}/mês)` : "N/A";
      const salLiq = appCtx?.sal || 1250;
      const saveRate = salLiq > 0 ? Math.max(0, ((salLiq - avgExp) / salLiq) * 100) : 0;
      return {
        cmd,
        nextMemory: { lastTopic: "spending" },
        reply: `**A minha opinião sobre os teus gastos:**\n• Média mensal real: **${ff2(avgExp)}/mês** (taxa de poupança estimada: **${saveRate.toFixed(1)}%**).\n• Maior peso no orçamento: ${topCatTxt}.\n• **Ação recomendada:** Se reduzires ${topCat ? `**${topCat[0]}** em 15%` : "os teus gastos variáveis em 10%"}, libertas cerca de **${ff2((topCat ? topCat[1] / months * 0.15 : avgExp * 0.10))}/mês** para investir no portfólio.`,
        suggestions: ["Top recorrências", "Simula distribuir 150€ no portfólio"],
      };
    }
    const portTotal = positions.reduce((s, p) => s + getPL(p).current, 0);
    const sorted = [...positions].sort((a, b) => getPL(b).current - getPL(a).current);
    const topPos = sorted[0];
    const topPct = portTotal > 0 && topPos ? ((getPL(topPos).current / portTotal) * 100).toFixed(1) : "0.0";
    const liq = appCtx?.sqliteLiquidBalance ?? 0;
    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: `**A minha opinião sobre o teu portfólio (${ff2(portTotal)}):**\n• Maior posição: **${topPos?.nome || topPos?.ticker || "N/A"}** representa **${topPct}%** da carteira.\n• Liquidez livre em conta: **${ff2(liq)}**.\n• **Ação recomendada:** ${Number(topPct) > 45 ? `Considera diversificar futuros reforços para reduzir a concentração em ${topPos?.ticker}. ` : "A diversificação está equilibrada. "}${liq > 500 ? `Tens ${ff2(liq)} parados à ordem — podes simular um reforço de ${ff2(Math.min(300, Math.round(liq * 0.3)))} no portfólio.` : "Mantém os reforços mensais automáticos."}`,
      suggestions: ["Simula distribuir 300€ no portfólio", "Qual o meu stress test?"],
    };
  }

  if (cmd.intent === "audit_portfolio") {
    if (!positions.length) {
      return {
        cmd,
        nextMemory: { lastTopic: "portfolio" },
        reply: "Ainda não tens posições registadas no teu Portfólio. Podes dizer-me ex: *\"Comprei 100€ de BTC\"* para adicionar a primeira!",
        suggestions: ["Abre o portfólio"],
      };
    }

    const enriched = positions.map(p => ({ ...p, ...getPL(p) }));
    const totalCurrent = enriched.reduce((s, p) => s + p.current, 0);
    const totalInvested = enriched.reduce((s, p) => s + p.invested, 0);
    const totalPL = totalCurrent - totalInvested;
    const totalPct = totalInvested > 0 ? (totalPL / totalInvested) * 100 : 0;

    const cryptoVal = enriched.filter(p => p.categoria === "Crypto").reduce((s, p) => s + p.current, 0);
    const etfVal = enriched.filter(p => p.categoria === "ETF" || p.categoria === "Acoes").reduce((s, p) => s + p.current, 0);
    const cryptoPct = totalCurrent > 0 ? (cryptoVal / totalCurrent) * 100 : 0;
    const etfPct = totalCurrent > 0 ? (etfVal / totalCurrent) * 100 : 0;

    const validPct = enriched.filter(p => p.invested >= 5 && Math.abs(p.pct) <= 10000);
    const byPct = [...(validPct.length > 0 ? validPct : enriched)].sort((a, b) => b.pct - a.pct);
    const best = byPct[0];
    const worst = byPct[byPct.length - 1];

    const alvos = appCtx?.preferencias?.alocacaoAlvo || { Crypto: 80, ETF: 20, Outro: 0 };
    const rebal = calcRebalanceamento(enriched, alvos);
    const maxDrift = Math.max(...(rebal.linhas || []).map(l => Math.abs((l.atualPct || 0) - (l.alvoPct || 0))), 0);

    // Diagnóstico crítico real
    const criticas = [];
    if (cryptoPct > 65) {
      criticas.push(`⚠️ **Concentração muito alta em Crypto (${cryptoPct.toFixed(1)}%)**: oferece forte potencial de upside, mas expõe a carteira a quedas de -50% a -65% num Crypto Winter.`);
    } else if (cryptoPct < 10) {
      criticas.push(`🛡️ **Perfil Conservador/Core (${etfPct.toFixed(1)}% ETFs/Ações)**: volatilidade baixa e composto previsível para o FIRE.`);
    } else {
      criticas.push(`⚖️ **Equilíbrio Risco/Retorno (${cryptoPct.toFixed(1)}% Crypto · ${etfPct.toFixed(1)}% ETF/Ações)**.`);
    }
    if (maxDrift > 3) {
      criticas.push(`🎯 **Desvio face aos teus alvos**: há um desvio de **${maxDrift.toFixed(1)} pp** — usa o Smart Rebalance com o próximo aporte para corrigir sem pagar IRS.`);
    } else {
      criticas.push(`✓ **Alocação alinhada** com os teus alvos (${alvos.Crypto ?? 0}% Crypto / ${alvos.ETF ?? 0}% ETF).`);
    }
    if (totalPL < 0) {
      criticas.push(`📉 **Em drawdown (${totalPct.toFixed(1)}%)**: excelente fase para baixar o preço médio via DCA disciplinado nos ativos Core.`);
    } else {
      criticas.push(`📈 **Em lucro (+${totalPct.toFixed(1)}%)**: lembra-te da regra dos **≥ 365 dias** em Crypto (0% IRS) antes de qualquer realização.`);
    }

    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: `**Auditoria Crítica do Teu Portfólio (${enriched.length} ativos)**\n• Valor de Mercado: **${ff2(totalCurrent)}** *(Investido: ${ff2(totalInvested)})*\n• P&L Global: **${totalPL >= 0 ? "+" : ""}${ff2(totalPL)} (${totalPct >= 0 ? "+" : ""}${totalPct.toFixed(1)}%)**\n• Melhor ativo: **${best.nome || best.ticker}** (${best.pct >= 0 ? "+" : ""}${best.pct.toFixed(1)}%) · Pior: **${worst.nome || worst.ticker}** (${worst.pct >= 0 ? "+" : ""}${worst.pct.toFixed(1)}%)\n\n**O meu veredito:**\n${criticas.join("\n")}`,
      suggestions: ["Simula distribuir 300€ no portfólio", "Qual o meu stress test?", "Em que fase do ciclo crypto estamos?", "Abre o portfólio"],
    };
  }

  // ── 10. REGISTAR COMPRA/VENDA NO PORTFÓLIO ─────────────────────────────────
  if (cmd.intent === "portfolio_trade") {
    const isSell = /\b(vend\w*)\b/.test(cmd.norm);
    const existing = positions.find(p => String(p.ticker).toUpperCase() === String(cmd.ticker || "").toUpperCase());
    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: `Preparei o registo de **${isSell ? "Venda" : "Compra"}** no Portfólio para **${existing?.nome || cmd.ticker || "Ativo"}**:`,
      pendingAction: {
        kind: "portfolio_trade",
        title: `${isSell ? "Vender" : "Comprar"} no Portfólio (${cmd.ticker || "Ativo"})`,
        badge: "Portfólio",
        danger: isSell,
        fields: [
          { key: "ticker", label: "Ticker", type: "text", value: existing?.ticker || cmd.ticker || "BTC" },
          { key: "valorTotal", label: "Montante Total (€)", type: "number", value: String(cmd.amount || "") },
          { key: "preco", label: "Preço Unitário (€)", type: "number", value: String(cmd.amount2 || existing?.precoActual || 1) },
          { key: "data", label: "Data", type: "date", value: cmd.dateISO || new Date().toISOString().slice(0, 10) },
        ],
        execute: async (vals) => {
          const valor = Number(vals.valorTotal);
          const preco = Number(vals.preco);
          if (!(valor > 0) || !(preco > 0)) throw new Error("Indica um montante e preço válidos.");
          const qtd = valor / preco;
          const fullData = (await window.electronAPI?.loadData?.()) || {};
          const lista = Array.isArray(fullData.portfolio_posicoes) ? [...fullData.portfolio_posicoes] : [...positions];
          const idx = lista.findIndex(p => String(p.ticker).toUpperCase() === String(vals.ticker).toUpperCase());
          const newTx = { id: `tx_${Date.now()}`, tipo: isSell ? "venda" : "compra", data: vals.data, quantidade: qtd, preco };

          if (idx >= 0) {
            const p = { ...lista[idx] };
            const txsArr = [...(p.transacoes || []), newTx];
            const newQty = isSell ? Math.max(0, (p.quantidade || 0) - qtd) : (p.quantidade || 0) + qtd;
            const newAvg = isSell ? p.precoMedio : (((p.quantidade || 0) * (p.precoMedio || 0) + valor) / Math.max(1e-9, newQty));
            lista[idx] = { ...p, quantidade: newQty, precoMedio: newAvg, precoActual: preco, transacoes: txsArr };
          } else {
            lista.push({
              id: `pos_${Date.now()}`,
              ticker: vals.ticker.toUpperCase(),
              nome: vals.ticker.toUpperCase(),
              categoria: ["BTC", "ETH", "SOL"].includes(vals.ticker.toUpperCase()) ? "Crypto" : "ETF",
              quantidade: qtd,
              precoMedio: preco,
              precoActual: preco,
              transacoes: [newTx],
            });
          }
          await window.electronAPI?.saveData?.({ ...fullData, portfolio_posicoes: lista });
          appCtx?.onPortfolioUpdate?.(lista);
          showToast?.(`✓ ${isSell ? "Venda" : "Compra"} de ${vals.ticker} gravada`, "success");
          return `${isSell ? "Venda" : "Compra"} de **${ff2(valor)}** em **${vals.ticker.toUpperCase()}** (${qtd.toFixed(6)} un.) registada no Portfólio!`;
        },
      },
    };
  }

  if (cmd.intent === "update_rebalance_targets") {
    const pct1 = cmd.amount ?? 60;
    const pct2 = cmd.amount2 ?? Math.max(0, 100 - pct1);
    const cryptoFirst = cmd.norm.indexOf("crypto") !== -1 && (cmd.norm.indexOf("etf") === -1 || cmd.norm.indexOf("crypto") < cmd.norm.indexOf("etf"));
    const cryptoTarget = cryptoFirst ? pct1 : pct2;
    const etfTarget = cryptoFirst ? pct2 : pct1;
    return {
      cmd,
      nextMemory: { lastTopic: "portfolio" },
      reply: "Preparei a atualização dos alvos de rebalanceamento da carteira:",
      pendingAction: {
        kind: "update_rebalance_targets", title: "Alterar Alvos de Rebalanceamento", badge: "Portfólio",
        fields: [
          { key: "Crypto", label: "Alvo Crypto (%)", type: "number", value: String(cryptoTarget) },
          { key: "ETF", label: "Alvo ETF (%)", type: "number", value: String(etfTarget) },
          { key: "Outro", label: "Alvo Outro (%)", type: "number", value: "0" },
        ],
        execute: async (vals) => {
          const alvos = { Crypto: Number(vals.Crypto) || 0, ETF: Number(vals.ETF) || 0, Outro: Number(vals.Outro) || 0 };
          if (typeof appCtx?.saveAlocacaoAlvo === "function") {
            await appCtx.saveAlocacaoAlvo(alvos);
          } else {
            const fullData = (await window.electronAPI?.loadData?.()) || {};
            const nextV2 = fullData.portfolio_v2
              ? { ...fullData.portfolio_v2, strategy: { ...(fullData.portfolio_v2.strategy || {}), alvosPorClasse: alvos } }
              : fullData.portfolio_v2;
            const merged = { ...fullData, alocacaoAlvo: alvos, ...(nextV2 ? { portfolio_v2: nextV2 } : {}) };
            await window.electronAPI?.saveData?.(merged);
            appCtx?.reloadAppData?.(merged);
          }
          showToast?.("✓ Alvos de rebalanceamento atualizados", "success");
          return `Alvos atualizados para **${alvos.Crypto}% Crypto · ${alvos.ETF}% ETF · ${alvos.Outro}% Outro**.`;
        },
      },
    };
  }

  // ── 11. EXPLICAR O PLANO FINANCEIRO COMPLETO ("podes-me explicar o meu plano?") ──
  if (cmd.intent === "explain_plan") {
    const sal = appCtx?.sal ?? 1350;
    const desp = appCtx?.desp ?? 500;
    const livrePlan = Math.max(0, sal - desp);
    const srPct = sal > 0 ? ((livrePlan / sal) * 100).toFixed(0) : "0";
    const fmT = appCtx?.fm_t ?? 15000;
    const carT = appCtx?.car_t ?? 10000;
    const casaV = appCtx?.casa_v ?? 300000;
    const casaObj = appCtx?.plan?.cs_obj ?? Math.round(casaV * ((appCtx?.casa_obj_pct ?? 0.2)));
    const fireTarget = appCtx?.plan?.final?.rich ?? 0;
    const spRetPct = ((appCtx?.sp_ret ?? 0.08) * 100).toFixed(1);

    const accLatest = appCtx?.lastKey ? appCtx?.accumRealData?.[appCtx.lastKey] : null;
    const sqlFm = accounts.find(a => normalizePT(a.name || "").includes("fundo"))?.balance || 0;
    const sqlCar = accounts.find(a => normalizePT(a.name || "").includes("carro"))?.balance || 0;
    const sqlCas = accounts.find(a => normalizePT(a.name || "").includes("casa"))?.balance || 0;
    const fmAtual = (accLatest?.fm || 0) > 0 ? accLatest.fm : sqlFm;
    const carAtual = (accLatest?.car || 0) > 0 ? accLatest.car : sqlCar;
    const casAtual = (accLatest?.cas || 0) > 0 ? accLatest.cas : sqlCas;

    let faseAtual = "Fase 1 — Construção Acelerada do Fundo de Maneio";
    if (fmAtual >= fmT && carAtual < carT) faseAtual = "Fase 2 — Fundo de Maneio concluído · Foco em Carro & S&P 500";
    else if (fmAtual >= fmT && carAtual >= carT && casAtual < casaObj) faseAtual = "Fase 3 — Foco em Entrada da Casa & Aceleração FIRE";
    else if (fmAtual >= fmT && carAtual >= carT && casAtual >= casaObj) faseAtual = "Fase 4 — Velocidade Máxima para Independência Financeira (FIRE)";

    return {
      cmd,
      nextMemory: { lastTopic: "plan" },
      reply: `**O Teu Plano Financeiro Veltro PRO — Explicado**\n\n**1. Motor Mensal:**\n• Salário base: **${ff2(sal)}** · Teto despesas: **${ff2(desp)}**\n• Capacidade de poupança/investimento: **${ff2(livrePlan)}/mês (${srPct}% taxa de poupança)**\n\n**2. As Tuas 4 Metas & Progresso Atual:**\n• 🛡️ Fundo de Maneio: **${ff2(fmAtual)} / ${ff(fmT)}**\n• 🚗 Poupança Carro: **${ff2(carAtual)} / ${ff(carT)}**\n• 🏡 Entrada Casa: **${ff2(casAtual)} / ${ff(casaObj)}**\n• 🔥 Alvo FIRE (S&P 500 a ${spRetPct}%/ano): **${ff(fireTarget)}**\n\n**3. Onde Estás Hoje:**\n→ **${faseAtual}**\n\n*O plano aloca automaticamente o teu excedente mensal por fases: primeiro protege a tua liquidez (Fundo de Maneio), depois financia Carro e Entrada da Casa sem dívida má, e canaliza cada vez mais capital para o S&P 500 até atingir independência financeira.*`,
      suggestions: ["Fecha a auditoria deste mês", "Qual o impacto no FIRE de poupar 100€ por mês?", "Abre o plano financeiro"],
    };
  }

  // ── 12. DIAGNÓSTICO FINANCEIRO ("estou a gastar muito?") ───────────────────
  if (cmd.intent === "financial_diagnosis") {
    const expenses = txs.filter(t => t.type === "expense");
    const now = new Date();
    const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const curMonthExp = expenses.filter(t => (t.date || "").startsWith(curYm));
    const curTotal = curMonthExp.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const distinctMonths = Math.max(1, new Set(expenses.map(t => String(t.date || "").slice(0, 7)).filter(Boolean)).size);
    const histAvg = expenses.reduce((s, t) => s + (Number(t.amount) || 0), 0) / distinctMonths;
    const diffPct = histAvg > 0 ? ((curTotal - histAvg) / histAvg) * 100 : 0;

    const alerts = categories
      .filter(c => Number(c.budget) > 0)
      .map(c => {
        const spent = curMonthExp.filter(t => t.category === c.id).reduce((s, t) => s + (Number(t.amount) || 0), 0);
        return { name: c.name, spent, budget: Number(c.budget), pct: Math.round((spent / Number(c.budget)) * 100) };
      })
      .filter(x => x.pct >= 80)
      .sort((a, b) => b.pct - a.pct);

    const veredito = diffPct <= -10
      ? `🟢 **Estás a gastar MENOS do que o habitual** (${Math.abs(diffPct).toFixed(0)}% abaixo da tua média).`
      : diffPct <= 10
        ? `🟡 **Estás dentro do teu ritmo normal** (${diffPct >= 0 ? "+" : ""}${diffPct.toFixed(0)}% vs média).`
        : `🔴 **Atenção: estás a gastar ACIMA da tua média** (+${diffPct.toFixed(0)}%).`;

    const alertTxt = alerts.length > 0
      ? `\n\n**Alertas de Orçamento (${curYm}):**\n` + alerts.map(a => `• **${a.name}**: ${ff2(a.spent)} / ${ff2(a.budget)} (**${a.pct}%**)`).join("\n")
      : `\n\n✓ Nenhum orçamento ultrapassou os 80% este mês.`;

    return {
      cmd,
      nextMemory: { lastTopic: "spending" },
      reply: `${veredito}\n• Gasto em **${curYm}**: **${ff2(curTotal)}**\n• Média mensal histórica (${distinctMonths} meses): **${ff2(histAvg)}/mês**\n• Teto mensal do Plano FIRE: **${ff2(appCtx?.desp || 0)}/mês**${alertTxt}`,
      suggestions: ["Mostra-me os meus orçamentos", "Top recorrências", "O que achas do meu portfólio?"],
    };
  }


  const analyticsRes = handleAnalyticsIntents(ctx);
  if (analyticsRes) return analyticsRes;

  // ── 16. SMART ENTITY FALLBACK (nunca desiste se detetou categoria, ativo ou conta!) ──
  if (cmd.ticker) {
    const pos = positions.find(p => String(p.ticker).toUpperCase() === String(cmd.ticker).toUpperCase());
    if (pos) {
      const pl = getPL(pos);
      return {
        cmd,
        reply: `Sobre **${pos.nome || pos.ticker} (${pos.ticker})**: tens **${ff2(pl.current)}** em carteira (P&L: **${pl.pl >= 0 ? "+" : ""}${ff2(pl.pl)}**). Queres comprar, vender ou ver a auditoria completa do portfólio?`,
        suggestions: [`Comprei 100€ de ${pos.ticker}`, "O que achas do meu portfólio?"],
      };
    }
  }
  if (cmd.category_explicit && cmd.category_id) {
    const cat = categories.find(c => c.id === cmd.category_id);
    const catExp = txs.filter(t => t.type === "expense" && t.category === cmd.category_id);
    const total = catExp.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    return {
      cmd,
      reply: `Sobre **${cat?.name}**: tens **${catExp.length} despesas** registadas num total histórico de **${ff2(total)}** (orçamento atual: ${Number(cat?.budget) > 0 ? `${ff2(cat.budget)}/mês` : "sem limite"}). Queres definir orçamento ou registar uma despesa?`,
      suggestions: [`Define ${cat?.name} em 50€ por mês`, `Quanto gastei em ${cat?.name} este ano?`],
    };
  }
  if (cmd.account_id) {
    const acc = accounts.find(a => a.id === cmd.account_id);
    if (acc) {
      return {
        cmd,
        reply: `A conta **${acc.name}** tem atualmente um saldo de **${ff2(acc.balance || 0)}**. Queres fazer uma transferência ou ajustar o saldo?`,
        suggestions: [`Ajusta o saldo da ${acc.name} para ${Math.round(acc.balance || 0)}€`, "Qual a minha liquidez livre?"],
      };
    }
  }

  return {
    cmd,
    reply: `Não apanhei bem esse pedido, mas posso agir em **toda a app**! Escolhe uma sugestão abaixo ou escreve livremente:`,
    suggestions: ["O que achas do meu portfólio?", "Podes-me explicar o meu plano?", "Fecha a auditoria deste mês", "O que achas do meu histórico?"],
  };
}
