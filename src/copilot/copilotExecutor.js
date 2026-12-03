import { parseCopilotCommand, normalizePT } from "./semanticEngine.js";
import { ff, ff2, calcRebalanceamento, mLabel } from "../engine/index.js";
import { simularPensaoPortugal } from "../engine/pensoesPT.js";

function getDefaultCheckingAccount(accounts = []) {
  const byName = accounts.find(a => {
    const n = normalizePT(a.name || "");
    return n.includes("conta a ordem") || n.includes("ordem");
  });
  if (byName) return byName;
  const nonSA = accounts.find(a => a.type === "checking" && !normalizePT(a.name || "").includes("cartao sa"));
  if (nonSA) return nonSA;
  return accounts.find(a => a.type === "checking") || accounts[0] || null;
}

function getPL(pos) {
  const invested = (Number(pos.precoMedio) || 0) * (Number(pos.quantidade) || 0);
  const current = (Number(pos.precoActual) || 0) * (Number(pos.quantidade) || 0);
  return { invested, current, pl: current - invested, pct: invested > 0 ? ((current - invested) / invested) * 100 : 0 };
}

function toISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function fuzzyMatchText(haystackNorm, needleNorm) {
  if (!needleNorm) return false;
  if (haystackNorm.includes(needleNorm)) return true;
  const needleWords = needleNorm.split(/\s+/).filter(w => w.length >= 3);
  const hayWords = haystackNorm.split(/\s+/).filter(w => w.length >= 3);
  if (!needleWords.length || !hayWords.length) return false;
  return needleWords.every(nw => {
    if (haystackNorm.includes(nw)) return true;
    const maxDist = nw.length >= 6 ? 2 : 1;
    return hayWords.some(hw => Math.abs(hw.length - nw.length) <= maxDist && levenshtein(nw, hw) <= maxDist);
  });
}

function findSP500OrAsset(positions, ticker, normQuery = "") {
  const tUp = String(ticker || "").toUpperCase();
  const isSP500 = tUp === "SP500" || tUp === "VUAA" || /\b(sp500|s&p\s*500|s&p)\b/i.test(normQuery);
  if (tUp && !isSP500) {
    return positions.find(p => String(p.ticker || "").toUpperCase() === tUp);
  }
  const exact = tUp ? positions.find(p => String(p.ticker || "").toUpperCase() === tUp) : null;
  if (exact) return exact;
  const spRegex = /(s&p|500|sxr8|srx8|vuaa|vwce)/i;
  return positions.find(p => spRegex.test(String(p.ticker || "")) || spRegex.test(String(p.nome || "")));
}

function filterTxsByPeriod(txs, cmd) {
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const curYm = `${curY}-${String(curM).padStart(2, "0")}`;
  const prevDate = new Date(curY, curM - 2, 1);
  const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;

  if (!cmd.period) return { list: txs, label: "Todo o histórico" };
  if (cmd.period === "day") return { list: txs.filter(t => (t.date || "").startsWith(cmd.dateISO)), label: cmd.dateISO };
  if (cmd.period === "this_month") return { list: txs.filter(t => (t.date || "").startsWith(curYm)), label: `Este mês (${curYm})` };
  if (cmd.period === "last_month") return { list: txs.filter(t => (t.date || "").startsWith(prevYm)), label: `Mês passado (${prevYm})` };
  if (cmd.period === "this_year") return { list: txs.filter(t => (t.date || "").startsWith(String(curY))), label: `Este ano (${curY})` };
  if (cmd.period === "last_year") return { list: txs.filter(t => (t.date || "").startsWith(String(curY - 1))), label: `Ano passado (${curY - 1})` };
  if (cmd.period.startsWith("last_n_months:")) {
    const n = Math.max(1, parseInt(cmd.period.split(":")[1], 10) || 1);
    const cutoff = toISODate(new Date(now.getFullYear(), now.getMonth() - n, now.getDate()));
    return { list: txs.filter(t => (t.date || "") >= cutoff), label: `Últimos ${n} meses` };
  }
  if (cmd.period.startsWith("last_n_days:")) {
    const n = Math.max(1, parseInt(cmd.period.split(":")[1], 10) || 1);
    const cutoff = toISODate(new Date(now.getTime() - n * 86400000));
    return { list: txs.filter(t => (t.date || "") >= cutoff), label: `Últimos ${n} dias` };
  }
  if (cmd.period.startsWith("ym:")) {
    const ym = cmd.period.slice(3);
    return { list: txs.filter(t => (t.date || "").startsWith(ym)), label: ym };
  }
  return { list: txs, label: "Todo o histórico" };
}

function findMatchingTx(txs, cmd, memory) {
  // 1. Se mencionou algo que bate com o último registo criado na conversa
  if (memory?.lastCreatedTx) {
    const exists = txs.find(t => t.id === memory.lastCreatedTx.id);
    if (exists) {
      const catMatches = !cmd.category_explicit || exists.category === cmd.category_id;
      const descMatches = !cmd.description || normalizePT(exists.description || "").includes(normalizePT(cmd.description));
      if (catMatches || descMatches || cmd.norm.includes("fizemos") || cmd.norm.includes("essa") || cmd.norm.includes("ultim")) {
        return exists;
      }
    }
  }
  // 2. Procurar por categoria explícita (ex: "anula a transação de educação")
  if (cmd.category_explicit && cmd.category_id) {
    const byCat = txs.find(t => t.category === cmd.category_id && (!cmd.amount || Math.abs(Number(t.amount) - cmd.amount) < 0.05));
    if (byCat) return byCat;
  }
  // 3. Procurar por descrição / palavra-chave
  if (cmd.description) {
    const needle = normalizePT(cmd.description);
    const byDesc = txs.find(t => normalizePT(t.description || "").includes(needle));
    if (byDesc) return byDesc;
  }
  // 4. Procurar por montante exato
  if (cmd.amount) {
    const byAmt = txs.find(t => Math.abs(Number(t.amount) - cmd.amount) < 0.05);
    if (byAmt) return byAmt;
  }
  // 5. Fallback: movimento mais recente
  return txs[0] || null;
}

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
          await appCtx?.savePreferencias?.({ ...(appCtx.preferencias || {}), alocacaoAlvo: alvos });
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
