import { normalizePT } from "../semanticEngine.js";
import { ff, ff2, mLabel } from "../../engine/index.js";
import { findMatchingTx } from "./executorHelpers.js";

export function handleCashboardIntents(ctx) {
  const { cmd, appCtx, cashboardData, nav, showToast, memory, txs, categories, accounts, defaultCheckingAcc, secondAcc, catMap } = ctx;

  // ── 0.5. UNDO UNIVERSAL ("anula o que fizeste") & REMOVER ORÇAMENTO ────────
  if (cmd.intent === "undo_last_action" && memory?.lastAction) {
    const la = memory.lastAction;
    return {
      cmd,
      nextMemory: { pendingSlot: null },
      reply: `Encontrei a última ação que fiz: **${la.summary}**. Confirmas que queres desfazer e repor o estado anterior?`,
      pendingAction: {
        kind: "undo_last_action",
        title: `Desfazer: ${la.title}`,
        badge: "Reverter Ação",
        danger: true,
        fields: [],
        execute: async () => {
          const msg = await la.undo();
          return { text: msg, clearedLastAction: true };
        },
      },
      suggestions: ["Mostra-me os meus orçamentos", "Mostra os últimos movimentos"],
    };
  }

  if (cmd.intent === "remove_budget") {
    const cat = cmd.category_id
      ? categories.find(c => c.id === cmd.category_id)
      : (memory?.lastAction?.kind === "update_budget" ? categories.find(c => c.id === memory.lastAction.catId) : null);
    if (!cat) {
      return { cmd, reply: "Qual é a categoria cujo orçamento/limite queres remover?", suggestions: categories.filter(c => Number(c.budget) > 0).slice(0, 4).map(c => `Remove o limite de ${c.name}`) };
    }
    const prevBudget = Number(cat.budget) || 0;
    return {
      cmd,
      nextMemory: { lastTopic: "budgets", pendingSlot: null },
      reply: `Confirmas que queres **remover o orçamento mensal** de **${cat.name}** (atualmente em ${ff2(prevBudget)}/mês)?`,
      pendingAction: {
        kind: "remove_budget",
        title: `Remover Limite: ${cat.name}`,
        badge: "Orçamentos",
        danger: true,
        fields: [],
        execute: async () => {
          const res = await window.electronAPI?.cashboardUpdateBudget?.({ id: cat.id, budget: 0 });
          if (!res?.ok) throw new Error(res?.error || "Erro ao remover orçamento");
          await appCtx?.refreshCashboardSummary?.();
          showToast?.(`✓ Orçamento de ${cat.name} removido`, "info");
          return {
            text: `Orçamento mensal de **${cat.name}** removido (reposto para sem limite).`,
            lastAction: {
              kind: "remove_budget",
              title: `Remover orçamento ${cat.name}`,
              summary: `Remoção do orçamento de ${cat.name} (era ${ff2(prevBudget)}/mês)`,
              undo: async () => {
                await window.electronAPI?.cashboardUpdateBudget?.({ id: cat.id, budget: prevBudget });
                await appCtx?.refreshCashboardSummary?.();
                return `Orçamento de **${cat.name}** restaurado para **${ff2(prevBudget)}/mês**.`;
              },
            },
          };
        },
      },
      suggestions: ["Mostra-me os meus orçamentos", "O que está por definir?"],
    };
  }

  // ── 0.6. DIAGNÓSTICO DE TODO O HISTÓRICO ("todo o histórico que tens") ─────
  if (cmd.intent === "financial_diagnosis_historical") {
    const expenses = txs.filter(t => t.type === "expense");
    const incomes = txs.filter(t => t.type === "income");
    const aportes = txs.filter(t => t.type === "savings" || t.type === "investment");

    const byYmExp = {};
    expenses.forEach(t => {
      const ym = String(t.date || "").slice(0, 7);
      if (ym) byYmExp[ym] = (byYmExp[ym] || 0) + (Number(t.amount) || 0);
    });
    const months = Object.keys(byYmExp).sort();
    const numMonths = Math.max(1, months.length);

    const totalExp = expenses.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const totalInc = incomes.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const totalAportes = aportes.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const avgExp = totalExp / numMonths;
    const tetoPlano = appCtx?.desp || 500;
    const mesesAbaixoTeto = months.filter(m => byYmExp[m] <= tetoPlano).length;
    const mesesAcimaTeto = months.length - mesesAbaixoTeto;

    const sortedMonths = months.map(m => ({ ym: m, val: byYmExp[m] })).sort((a, b) => b.val - a.val);
    const piorMes = sortedMonths[0];
    const melhorMes = sortedMonths[sortedMonths.length - 1];

    const taxaPoupancaReal = totalInc > 0 ? (((totalInc - totalExp) / totalInc) * 100) : 0;
    const accLatest = appCtx?.lastKey ? appCtx?.accumRealData?.[appCtx.lastKey] : null;
    const fmSaldo = accLatest?.fm || accounts.find(a => normalizePT(a.name).includes("fundo"))?.balance || 0;
    const runway = (((appCtx?.sqliteLiquidBalance || 0) + fmSaldo) / Math.max(1, avgExp)).toFixed(1);

    const vereditoGlobal = taxaPoupancaReal >= 40
      ? `🟢 **Saúde Financeira Forte no Histórico (${numMonths} meses)** — taxa de poupança real de **${taxaPoupancaReal.toFixed(1)}%**!`
      : taxaPoupancaReal >= 20
        ? `🟡 **Saúde Financeira Sólida (${numMonths} meses)** — taxa de poupança real de **${taxaPoupancaReal.toFixed(1)}%**, com margem para otimizar os meses de pico.`
        : `🔴 **Atenção no Histórico (${numMonths} meses)** — despesas médias (${ff2(avgExp)}/mês) pressionam a tua capacidade de poupança.`;

    const ultimosMesesTxt = months
      .slice(-6)
      .reverse()
      .map(m => {
        const v = byYmExp[m];
        const flag = v <= tetoPlano ? "🟢" : "🔴";
        return `${flag} **${m}**: ${ff2(v)}`;
      })
      .join(" · ");

    return {
      cmd,
      nextMemory: { lastTopic: "diagnosis" },
      reply: `${vereditoGlobal}\n\n**Raio-X Completo (${months[0] || "—"} a ${months[months.length - 1] || "—"}):**\n• Total Receitas: **${ff2(totalInc)}** · Total Despesas: **${ff2(totalExp)}**\n• Total Aportes (Poupança + Invest.): **${ff2(totalAportes)}**\n• Média mensal real de gastos: **${ff2(avgExp)}/mês** *(vs teto do plano: ${ff2(tetoPlano)}/mês)*\n• Disciplina face ao teto: **${mesesAbaixoTeto} meses dentro** / **${mesesAcimaTeto} meses acima**\n• Mês mais pesado: **${piorMes?.ym || "—"} (${ff2(piorMes?.val || 0)})** · Mais leve: **${melhorMes?.ym || "—"} (${ff2(melhorMes?.val || 0)})**\n• Score de Disciplina: **${appCtx?.healthScore?.score ?? 0}/100** · Runway Líquido Real: **${runway} meses** sem salário.\n\n**Últimos meses (despesas):**\n${ultimosMesesTxt}`,
      suggestions: ["Top recorrências", "O que achas do meu portfólio?", "Podes-me explicar o meu plano?"],
    };
  }

  // ── 1. REGISTAR MOVIMENTO (CONTA À ORDEM POR DEFEITO + VALOR CIRÚRGICO) ───
  if (cmd.intent === "add_tx") {
    const typeMeta = {
      expense: { label: "Despesa" },
      income: { label: "Receita" },
      savings: { label: "Poupança" },
      investment: { label: "Investimento" },
    }[cmd.txType || "expense"];

    const accId = cmd.account_id || defaultCheckingAcc?.id || "";
    const catId = cmd.category_id || categories.find(c => c.type === cmd.txType)?.id || "";
    const dateISO = cmd.dateISO || new Date().toISOString().slice(0, 10);

    return {
      cmd,
      nextMemory: { lastTopic: "tx", pendingSlot: null },
      reply: `Preparei o registo de **${typeMeta.label}** (${Math.round(cmd.confidence * 100)}% confiança). Confirma com **Enter** ou ajusta algum campo:`,
      pendingAction: {
        kind: "add_tx",
        title: `Registar ${typeMeta.label}`,
        badge: "Movimentos SQLite",
        fields: [
          { key: "amount", label: "Valor (€)", type: "number", value: String(cmd.amount || "") },
          { key: "description", label: "Descrição", type: "text", value: cmd.description || typeMeta.label },
          {
            key: "category", label: "Categoria", type: "select", value: catId,
            options: categories.filter(c => !c.type || c.type === cmd.txType).map(c => ({ value: c.id, label: c.name })),
          },
          {
            key: "account_id", label: "Conta", type: "select", value: accId,
            options: accounts.map(a => ({ value: a.id, label: `${a.name} (${ff2(a.balance || 0)})` })),
          },
          { key: "date", label: "Data", type: "date", value: dateISO },
        ],
        execute: async (vals) => {
          const payload = {
            type: cmd.txType || "expense",
            amount: Number(vals.amount),
            description: vals.description || typeMeta.label,
            category: vals.category || null,
            account_id: vals.account_id || null,
            date: vals.date || dateISO,
          };
          const res = await window.electronAPI?.cashboardAddTx?.(payload);
          if (!res?.ok) throw new Error(res?.error || "Erro ao gravar movimento");
          await appCtx?.refreshCashboardSummary?.();
          showToast?.(`✓ ${typeMeta.label} de ${ff2(payload.amount)} registada`, "success");
          return {
            text: `${typeMeta.label} **${payload.description}** (${ff2(payload.amount)}) gravada na **${accounts.find(a => a.id === payload.account_id)?.name || "Conta"}**. Liquidez atualizada!`,
            createdTx: { id: res.id, description: payload.description, amount: payload.amount, category: payload.category },
            lastAction: {
              kind: "add_tx",
              title: `Registo de ${payload.description}`,
              summary: `Registo de ${typeMeta.label} ${payload.description} (${ff2(payload.amount)})`,
              undo: async () => {
                await window.electronAPI?.cashboardDeleteTx?.(res.id);
                await appCtx?.refreshCashboardSummary?.();
                return `Transação **${payload.description}** (${ff2(payload.amount)}) anulada e saldo reposto!`;
              },
            },
          };
        },
      },
      suggestions: ["Anula o último movimento", "Qual a minha liquidez livre?"],
    };
  }

  // ── 2. ANULAR / APAGAR QUALQUER TRANSAÇÃO POR FILTRO OU MEMÓRIA ───────────
  if (cmd.intent === "delete_tx") {
    const targetTx = findMatchingTx(txs, cmd, memory);
    if (!targetTx) {
      return { cmd, reply: "Não encontrei nenhuma transação correspondente na base de dados SQLite para anular." };
    }
    const catName = catMap.get(targetTx.category)?.name || "Sem categoria";
    return {
      cmd,
      nextMemory: { lastTopic: "tx", pendingSlot: null },
      reply: `Encontrei a transação **${targetTx.description}** (${catName} · **${ff2(targetTx.amount)}** em ${String(targetTx.date).slice(0, 10)}). Confirmas que queres anular e repor o saldo?`,
      pendingAction: {
        kind: "delete_tx",
        title: `Anular: ${targetTx.description} (${ff2(targetTx.amount)})`,
        badge: "Reverter SQLite",
        danger: true,
        fields: [],
        execute: async () => {
          const res = await window.electronAPI?.cashboardDeleteTx?.(targetTx.id);
          if (!res?.ok) throw new Error(res?.error || "Erro ao anular transação");
          await appCtx?.refreshCashboardSummary?.();
          showToast?.(`✓ Transação ${targetTx.description} anulada`, "info");
          return {
            text: `Transação **${targetTx.description}** (${ff2(targetTx.amount)}) anulada e saldo reposto automaticamente!`,
            clearedLastTx: memory?.lastCreatedTx?.id === targetTx.id,
          };
        },
      },
      suggestions: ["Mostra os últimos movimentos", "Qual a minha liquidez livre?"],
    };
  }

  // ── 3. EDITAR TRANSAÇÃO EXISTENTE ──────────────────────────────────────────
  if (cmd.intent === "edit_tx") {
    const targetTx = findMatchingTx(txs, cmd, memory);
    if (!targetTx) return { cmd, reply: "Não encontrei nenhuma transação recente para editar." };
    return {
      cmd,
      nextMemory: { lastTopic: "tx", pendingSlot: null },
      reply: `Carreguei a transação **${targetTx.description}** (${ff2(targetTx.amount)}) para edição:`,
      pendingAction: {
        kind: "edit_tx",
        title: "Editar Movimento",
        badge: "Movimentos SQLite",
        fields: [
          { key: "amount", label: "Novo Valor (€)", type: "number", value: String(cmd.amount || targetTx.amount) },
          { key: "description", label: "Descrição", type: "text", value: targetTx.description || "" },
          {
            key: "category", label: "Categoria", type: "select", value: targetTx.category || "",
            options: categories.map(c => ({ value: c.id, label: c.name })),
          },
          { key: "date", label: "Data", type: "date", value: String(targetTx.date || "").slice(0, 10) },
        ],
        execute: async (vals) => {
          const res = await window.electronAPI?.cashboardUpdateTx?.({
            ...targetTx,
            amount: Number(vals.amount),
            description: vals.description,
            category: vals.category,
            date: vals.date,
          });
          if (!res?.ok) throw new Error(res?.error || "Erro ao editar movimento");
          await appCtx?.refreshCashboardSummary?.();
          showToast?.("✓ Movimento atualizado", "success");
          return `Movimento **${vals.description}** atualizado para **${ff2(vals.amount)}**.`;
        },
      },
    };
  }

  // ── 4. VERIFICAÇÃO DE TRANSAÇÕES / SE APAGOU ───────────────────────────────
  if (cmd.intent === "check_tx_status") {
    if (memory?.lastCreatedTx) {
      const stillExists = txs.some(t => t.id === memory.lastCreatedTx.id);
      if (!stillExists) {
        return {
          cmd,
          nextMemory: { lastTopic: "tx", lastCreatedTx: null },
          reply: `✓ **Confirmado!** A transação **${memory.lastCreatedTx.description}** (${ff2(memory.lastCreatedTx.amount)}) **já foi removida** do SQLite.\n• Saldo atual na **${defaultCheckingAcc?.name || "Conta à Ordem"}**: **${ff2(defaultCheckingAcc?.balance || 0)}**`,
          suggestions: ["Mostra os últimos movimentos", "Estou a gastar muito?"],
        };
      }
      return {
        cmd,
        nextMemory: { lastTopic: "tx" },
        reply: `A transação **${memory.lastCreatedTx.description}** (${ff2(memory.lastCreatedTx.amount)}) **ainda existe** na base de dados SQLite.`,
        suggestions: [`Anula a transação de ${memory.lastCreatedTx.description}`, "Mostra os últimos movimentos"],
      };
    }
    const recent = txs.slice(0, 6);
    const linhas = recent.map(t => `• ${String(t.date || "").slice(0, 10)} · **${t.description}** (${catMap.get(t.category)?.name || t.type}) · ${t.type === "income" ? "+" : "-"}${ff2(t.amount)}`).join("\n");
    return {
      cmd,
      nextMemory: { lastTopic: "tx" },
      reply: `**Últimos ${recent.length} movimentos no SQLite:**\n${linhas || "Sem movimentos registados."}`,
      suggestions: ["Anula o último movimento", "Estou a gastar muito?"],
    };
  }

  // ── 5. TRANSFERÊNCIA ENTRE CONTAS ──────────────────────────────────────────
  if (cmd.intent === "transfer_accounts") {
    const fromId = cmd.account_id || defaultCheckingAcc?.id || "";
    const toId = cmd.to_account_id || secondAcc?.id || "";
    return {
      cmd,
      nextMemory: { lastTopic: "balances", pendingSlot: null },
      reply: "Preparei a transferência entre contas. Confirma os detalhes:",
      pendingAction: {
        kind: "add_transfer", title: "Transferência Entre Contas", badge: "Movimentos SQLite",
        fields: [
          { key: "amount", label: "Valor (€)", type: "number", value: String(cmd.amount || "") },
          { key: "from_id", label: "Conta Origem", type: "select", value: fromId, options: accounts.map(a => ({ value: a.id, label: `${a.name} (${ff2(a.balance || 0)})` })) },
          { key: "to_id", label: "Conta Destino", type: "select", value: toId, options: accounts.map(a => ({ value: a.id, label: `${a.name} (${ff2(a.balance || 0)})` })) },
        ],
        execute: async (vals) => {
          const amt = Number(vals.amount);
          const fromAcc = accounts.find(a => a.id === vals.from_id);
          const toAcc = accounts.find(a => a.id === vals.to_id);
          if (!fromAcc || !toAcc || fromAcc.id === toAcc.id || !(amt > 0)) throw new Error("Escolhe contas diferentes e um valor válido.");
          await window.electronAPI?.cashboardSaveAccount?.({ ...fromAcc, balance: Number(fromAcc.balance || 0) - amt });
          await window.electronAPI?.cashboardSaveAccount?.({ ...toAcc, balance: Number(toAcc.balance || 0) + amt });
          await window.electronAPI?.cashboardAddTx?.({
            type: "transfer", amount: amt, description: `Transferência: ${fromAcc.name} → ${toAcc.name}`,
            category: "Transfer", account_id: fromAcc.id, date: new Date().toISOString().slice(0, 10),
          });
          await appCtx?.refreshCashboardSummary?.();
          showToast?.(`✓ Transferido ${ff2(amt)}`, "success");
          return `Transferência de **${ff2(amt)}** de *${fromAcc.name}* para *${toAcc.name}* concluída.`;
        },
      },
    };
  }

  // ── 6. ORÇAMENTOS: DEFINIR (COM SLOT-FILLING!), LISTAR, POR DEFINIR ────────
  if (cmd.intent === "set_budget") {
    const cat = cmd.category_id ? categories.find(c => c.id === cmd.category_id) : null;
    if (!cat && cmd.amount !== null) {
      return {
        cmd,
        nextMemory: { lastTopic: "budgets", pendingSlot: { kind: "set_budget_category", amount: cmd.amount } },
        reply: `Para que **categoria** queres definir o orçamento mensal de **${ff2(cmd.amount)}**?`,
        suggestions: categories.filter(c => c.type === "expense").slice(0, 4).map(c => c.name),
      };
    }
    if (cat && cmd.amount === null) {
      return {
        cmd,
        nextMemory: { lastTopic: "budgets", pendingSlot: { kind: "set_budget_amount", category_id: cat.id, category_name: cat.name } },
        reply: `Para que **valor mensal (€)** queres definir o orçamento de **${cat.name}**?`,
        suggestions: ["25€", "35€", "50€", "100€"],
      };
    }
    const targetCat = cat || categories.find(c => c.type === "expense");
    return {
      cmd,
      nextMemory: { lastTopic: "budgets", pendingSlot: null },
      reply: `Preparei o orçamento mensal para **${targetCat?.name || "Categoria"}**:`,
      pendingAction: {
        kind: "update_budget", title: `Definir Orçamento: ${targetCat?.name || ""}`, badge: "Orçamentos",
        fields: [
          { key: "id", label: "Categoria", type: "select", value: targetCat?.id || "", options: categories.filter(c => c.type === "expense").map(c => ({ value: c.id, label: c.name })) },
          { key: "budget", label: "Teto Mensal (€)", type: "number", value: String(cmd.amount || "") },
        ],
        execute: async (vals) => {
          const prevCat = categories.find(c => c.id === vals.id);
          const prevBudget = Number(prevCat?.budget) || 0;
          const res = await window.electronAPI?.cashboardUpdateBudget?.({ id: vals.id, budget: Number(vals.budget) });
          if (!res?.ok) throw new Error(res?.error || "Erro ao atualizar orçamento");
          await appCtx?.refreshCashboardSummary?.();
          const cName = prevCat?.name || "Categoria";
          showToast?.(`✓ Orçamento de ${cName} definido para ${ff2(vals.budget)}`, "success");
          return {
            text: `Orçamento mensal de **${cName}** definido para **${ff2(vals.budget)}/mês**.`,
            lastAction: {
              kind: "update_budget",
              catId: vals.id,
              title: `Orçamento de ${cName} (${ff2(vals.budget)} → ${prevBudget > 0 ? ff2(prevBudget) : "Sem limite"})`,
              summary: `Definição do orçamento de ${cName} para ${ff2(vals.budget)}/mês (antes: ${prevBudget > 0 ? ff2(prevBudget) : "sem limite"})`,
              undo: async () => {
                await window.electronAPI?.cashboardUpdateBudget?.({ id: vals.id, budget: prevBudget });
                await appCtx?.refreshCashboardSummary?.();
                return `Orçamento de **${cName}** reposto para **${prevBudget > 0 ? `${ff2(prevBudget)}/mês` : "sem limite"}**!`;
              },
            },
          };
        },
      },
      suggestions: ["Mostra-me os meus orçamentos", "O que está por definir?"],
    };
  }

  if (cmd.intent === "query_budgets") {
    const curYm = new Date().toISOString().slice(0, 7);
    const monthExp = txs.filter(t => t.type === "expense" && (t.date || "").startsWith(curYm));
    const withBudget = categories.filter(c => Number(c.budget) > 0);
    const withoutCount = categories.filter(c => c.type === "expense" && !(Number(c.budget) > 0)).length;
    if (!withBudget.length) {
      return {
        cmd,
        nextMemory: { lastTopic: "budgets" },
        reply: "Ainda não tens orçamentos definidos.",
        suggestions: ["O que está por definir?", "Define o ginásio em 35€ por mês"],
      };
    }
    const linhas = withBudget.map(c => {
      const spent = monthExp.filter(t => t.category === c.id).reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const pct = Math.round((spent / Number(c.budget)) * 100);
      const icon = pct >= 100 ? "🔴" : pct >= 80 ? "🟡" : "🟢";
      return `${icon} **${c.name}**: ${ff2(spent)} / ${ff2(c.budget)} (${pct}%)`;
    }).join("\n");
    return {
      cmd,
      nextMemory: { lastTopic: "budgets" },
      reply: `**Estado dos Orçamentos (${curYm})**\n${linhas}${withoutCount > 0 ? `\n\n*(Tens ainda ${withoutCount} categorias sem orçamento definido.)*` : ""}`,
      suggestions: withoutCount > 0 ? ["O que está por definir?", "Estou a gastar muito?"] : ["Estou a gastar muito?"],
    };
  }

  if (cmd.intent === "query_undefined_budgets") {
    const expenses = txs.filter(t => t.type === "expense");
    const globalMonths = Math.max(1, new Set(expenses.map(t => String(t.date || "").slice(0, 7)).filter(Boolean)).size);
    const semOrcamento = categories.filter(c => c.type === "expense" && !(Number(c.budget) > 0));
    if (!semOrcamento.length) {
      return { cmd, nextMemory: { lastTopic: "budgets" }, reply: "Todas as tuas categorias de despesa já têm orçamento definido!" };
    }
    const detalhadas = semOrcamento.map(c => {
      const total = expenses.filter(t => t.category === c.id).reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const media = total / globalMonths;
      const sugestao = Math.max(10, Math.ceil(media / 5) * 5);
      return { name: c.name, media, sugestao };
    }).sort((a, b) => b.media - a.media);

    const linhas = detalhadas.map(d => `• **${d.name}** — média real: ${ff2(d.media)}/mês *(sugestão: ${ff(d.sugestao)}/mês)*`).join("\n");
    const topChips = detalhadas.filter(d => d.media > 0).slice(0, 3).map(d => `Define ${d.name} em ${d.sugestao}€ por mês`);
    return {
      cmd,
      nextMemory: { lastTopic: "budgets" },
      reply: `**Categorias SEM orçamento definido (${detalhadas.length})** *(ordenadas por gasto real)*:\n${linhas}\n\n*Clica num botão abaixo ou diz-me ex: "Define o Ginásio em 35€ por mês".*`,
      suggestions: topChips.length > 0 ? topChips : ["Define Ginásio em 35€ por mês"],
    };
  }

  // ── 7. CRIAR / AJUSTAR CONTAS, METAS & REGRAS NO SQLITE ────────────────────
  if (cmd.intent === "save_account") {
    const existing = cmd.account_id ? accounts.find(a => a.id === cmd.account_id) : null;
    return {
      cmd,
      nextMemory: { lastTopic: "balances" },
      reply: existing ? `Preparei o ajuste da conta **${existing.name}**:` : "Preparei a criação de uma nova conta no SQLite:",
      pendingAction: {
        kind: "save_account", title: existing ? `Atualizar Conta: ${existing.name}` : "Criar Nova Conta", badge: "Contas SQLite",
        fields: [
          { key: "name", label: "Nome da Conta", type: "text", value: existing?.name || cmd.description || "Nova Conta" },
          {
            key: "type", label: "Tipo", type: "select", value: existing?.type || "checking",
            options: [
              { value: "checking", label: "Conta à Ordem (checking)" },
              { value: "savings", label: "Poupança (savings)" },
              { value: "investment", label: "Investimento (investment)" },
              { value: "cash", label: "Dinheiro (cash)" },
            ],
          },
          { key: "balance", label: "Saldo (€)", type: "number", value: String(cmd.amount ?? existing?.balance ?? 0) },
        ],
        execute: async (vals) => {
          const res = await window.electronAPI?.cashboardSaveAccount?.({
            id: existing?.id || null,
            name: vals.name,
            type: vals.type,
            balance: Number(vals.balance),
            color: existing?.color || "#22d3ee",
          });
          if (!res?.ok) throw new Error(res?.error || "Erro ao gravar conta");
          await appCtx?.refreshCashboardSummary?.();
          showToast?.(`✓ Conta ${vals.name} gravada`, "success");
          return `Conta **${vals.name}** atualizada com saldo **${ff2(vals.balance)}**.`;
        },
      },
    };
  }

  if (cmd.intent === "save_goal") {
    return {
      cmd,
      reply: "Preparei a criação da nova meta de poupança:",
      pendingAction: {
        kind: "save_goal", title: "Criar Meta de Poupança", badge: "Metas SQLite",
        fields: [
          { key: "name", label: "Nome da Meta", type: "text", value: cmd.description || "Nova Meta" },
          { key: "target_amount", label: "Alvo (€)", type: "number", value: String(cmd.amount || 1000) },
          { key: "current_amount", label: "Poupado Atual (€)", type: "number", value: "0" },
        ],
        execute: async (vals) => {
          const res = await window.electronAPI?.cashboardSaveGoal?.({
            name: vals.name,
            target_amount: Number(vals.target_amount),
            current_amount: Number(vals.current_amount),
            color: "#34d399",
          });
          if (!res?.ok) throw new Error(res?.error || "Erro ao criar meta");
          await appCtx?.refreshCashboardSummary?.();
          showToast?.(`✓ Meta ${vals.name} criada`, "success");
          return `Meta **${vals.name}** (alvo ${ff2(vals.target_amount)}) criada com sucesso.`;
        },
      },
    };
  }

  if (cmd.intent === "save_rule") {
    const cat = cmd.category_id ? categories.find(c => c.id === cmd.category_id) : categories.find(c => c.type === "expense");
    const kwMatch = cmd.norm.match(/(?:disser|contem|para)\s+([a-z0-9\s]+?)(?:\s+mete|\s+ir|\s+como|\s+em|$)/);
    const keyword = kwMatch ? kwMatch[1].trim() : "";
    return {
      cmd,
      reply: "Preparei a regra de auto-categorização:",
      pendingAction: {
        kind: "save_rule", title: "Criar Regra Automática", badge: "Regras SQLite",
        fields: [
          { key: "keyword", label: "Se a descrição contiver...", type: "text", value: keyword },
          { key: "categoryId", label: "Atribuir Categoria", type: "select", value: cat?.id || "", options: categories.map(c => ({ value: c.id, label: c.name })) },
        ],
        execute: async (vals) => {
          const res = await window.electronAPI?.cashboardSaveRule?.({
            name: `Auto: ${vals.keyword}`,
            keyword: vals.keyword,
            categoryId: vals.categoryId,
          });
          if (!res?.ok) throw new Error(res?.error || "Erro ao criar regra");
          showToast?.(`✓ Regra "${vals.keyword}" criada`, "success");
          return `Regra criada: descrições com **"${vals.keyword}"** passam a ser categorizadas automaticamente.`;
        },
      },
    };
  }

  // ── 8. AUDITORIA MENSAL (TRACKER): FECHAR MÊS DIRETAMENTE PELO CHAT! ───────
  if (cmd.intent === "close_monthly_audit") {
    const byYm = cashboardData?.byYearMonth || {};
    const availableYms = Object.keys(byYm).sort().reverse();
    const targetYm = (cmd.yearMonth && byYm[cmd.yearMonth]) ? cmd.yearMonth : (availableYms[0] || new Date().toISOString().slice(0, 7));
    const bucket = byYm[targetYm];

    if (!bucket) {
      return {
        cmd,
        reply: `Não encontrei movimentos registados no SQLite para **${targetYm}**. Meses disponíveis: ${availableYms.slice(0, 5).join(", ") || "nenhum"}.`,
      };
    }

    const [yrStr, moStr] = targetYm.split("-");
    const startY = appCtx?.planStartYear ?? 2026;
    const startM = appCtx?.planStartMonth ?? 4;
    const planM = Math.max(1, (Number(yrStr) - startY) * 12 + (Number(moStr) - startM) + 1);
    const totalDesp = (bucket.d_renda || 0) + (bucket.d_alimentacao || 0) + (bucket.d_transporte || 0) + (bucket.d_saude || 0) + (bucket.d_lazer || 0) + (bucket.d_outros || 0);
    const totalAportes = (bucket.fm || 0) + (bucket.sp || 0) + (bucket.car || 0) + (bucket.cas || 0) + (bucket.crypto || 0);

    return {
      cmd,
      nextMemory: { lastTopic: "audit", pendingSlot: null },
      reply: `Agreguei os **${bucket.txCount} movimentos** de **${targetYm}** (${mLabel(planM)}):\n• Receitas Reais: **${ff2(bucket.sal_real || 0)}**\n• Total Despesas: **${ff2(totalDesp)}**\n• Total Aportes (FM+S&P+Carro+Casa+Crypto): **${ff2(totalAportes)}**\n• Saldo Livre do Mês: **${ff2(bucket.livre || 0)}**\n\nRevê os campos abaixo e clica em **Confirmar** para fechar e gravar a Auditoria Mensal:`,
      pendingAction: {
        kind: "close_monthly_audit",
        title: `Fechar Auditoria Mensal · ${targetYm} (${mLabel(planM)})`,
        badge: "Tracker",
        fields: [
          { key: "sal_real", label: "Salário / Receitas Reais (€)", type: "number", value: String(bucket.sal_real ?? 0) },
          { key: "d_alimentacao", label: "Alimentação (€)", type: "number", value: String(bucket.d_alimentacao ?? 0) },
          { key: "d_transporte", label: "Transportes / Carro (€)", type: "number", value: String(bucket.d_transporte ?? 0) },
          { key: "d_saude", label: "Saúde / Seguros (€)", type: "number", value: String(bucket.d_saude ?? 0) },
          { key: "d_lazer", label: "Lazer (€)", type: "number", value: String(bucket.d_lazer ?? 0) },
          { key: "d_outros", label: "Outras Despesas (€)", type: "number", value: String(bucket.d_outros ?? 0) },
          { key: "fm", label: "Aporte Fundo Maneio (€)", type: "number", value: String(bucket.fm ?? 0) },
          { key: "sp", label: "Aporte S&P 500 (€)", type: "number", value: String(bucket.sp ?? 0) },
          { key: "crypto", label: "Aporte Crypto (€)", type: "number", value: String(bucket.crypto ?? 0) },
          { key: "livre", label: "Saldo Livre (€)", type: "number", value: String(bucket.livre ?? 0) },
        ],
        execute: async (vals) => {
          const monthPatch = {
            ...(appCtx?.realData?.[planM] || {}),
            sal_real: Number(vals.sal_real) || 0,
            d_renda: Number(bucket.d_renda) || 0,
            d_alimentacao: Number(vals.d_alimentacao) || 0,
            d_transporte: Number(vals.d_transporte) || 0,
            d_saude: Number(vals.d_saude) || 0,
            d_lazer: Number(vals.d_lazer) || 0,
            d_outros: Number(vals.d_outros) || 0,
            fm: Number(vals.fm) || 0,
            sp: Number(vals.sp) || 0,
            car: Number(bucket.car) || 0,
            cas: Number(bucket.cas) || 0,
            crypto: Number(vals.crypto) || 0,
            livre: Number(vals.livre) || 0,
          };
          const mergedRealData = { ...(appCtx?.realData || {}), [planM]: monthPatch };
          if (typeof appCtx?.saveRealData === "function") {
            await appCtx.saveRealData(mergedRealData);
          } else {
            Object.entries(monthPatch).forEach(([k, v]) => appCtx?.updateReal?.(planM, k, v));
          }
          showToast?.(`✓ Auditoria Mensal de ${targetYm} fechada e gravada!`, "success");
          return `Auditoria Mensal de **${targetYm}** (${mLabel(planM)}) fechada e gravada permanentemente com os teus números reais!`;
        },
      },
      suggestions: ["Abre a auditoria mensal", "Podes-me explicar o meu plano?"],
    };
  }


  return null;
}
