// ── Corpus Semântico de Treino para Todas as 28 Ferramentas da App ───────────
export const INTENT_CORPUS = {
  // Movimentos (Escrita & Gestão)
  add_tx: [
    "regista uma despesa em educacao de 50 euros hoje",
    "regista 1 despesa em cafe de 5 euros",
    "gastei 40 euros em gasoleo hoje",
    "paguei 12 euros de almoco ontem",
    "adiciona receita de 1500 euros de salario",
    "recebi 1500 euros de ordenado",
    "poupei 200 euros para fundo de maneio",
    "investi 300 euros em etf hoje",
    "lanca 15 euros de jantar na conta a ordem",
    "5 euros cafe hoje",
    "25 euros barbeiro",
  ],
  delete_tx: [
    "anula a transacao que fizemos de educacao",
    "anula o ultimo movimento",
    "apaga a despesa de educacao",
    "apaga a ultima transacao",
    "reverte o movimento que registamos",
    "elimina o gasto de 50 euros em educacao",
    "cancela a despesa de cafe que fiz hoje",
    "enganei me apaga essa transacao",
    "remove o ultimo registo",
  ],
  edit_tx: [
    "edita o ultimo movimento",
    "muda o valor do ultimo cafe para 3 euros",
    "altera a descricao da ultima despesa",
    "corrigir a transacao de gasoleo para 45 euros",
    "atualiza o movimento de hoje",
  ],
  transfer_accounts: [
    "transfere 200 euros da conta a ordem para fundo de maneio",
    "transferencia de 100 euros para poupanca carro",
    "passa 50 euros da conta a ordem para cartao sa",
    "envia 300 euros para conta investimentos",
  ],
  check_tx_status: [
    "podes consultar se apaguei a transacao",
    "verifica se a despesa ainda la esta",
    "mostra os ultimos movimentos",
    "quais foram as ultimas transacoes",
    "o que registei hoje",
    "confirma se foi apagada a despesa",
  ],

  // Análises de Despesas & Diagnóstico
  financial_diagnosis: [
    "estou a gastar muito",
    "estou a gastar demais este mes",
    "como estou financeiramente este mes",
    "estou a ir bem nas minhas despesas",
    "faz um diagnostico dos meus gastos",
    "onde posso cortar despesas",
    "como posso poupar mais dinheiro",
    "analise da minha saude financeira",
  ],
  query_spending: [
    "quanto gastei em gasoleo este ano",
    "quanto paguei em cafe este mes",
    "quanto gastei em cafe este mes",
    "total gasto em alimentacao no mes passado",
    "compara despesas deste mes com o mes passado",
    "quanto gastei em outubro vs novembro",
    "quanto gastei em lazer",
    "despesas de novembro",
    "mostra me todas as despesas de carro",
  ],
  query_top_expenses: [
    "quais foram as minhas maiores despesas",
    "top 5 despesas deste ano",
    "onde gasto mais dinheiro",
    "em que categorias gasto mais",
    "ranking de despesas por categoria",
    "qual foi o mes em que gastei mais",
    "qual o mes mais caro e o mais barato",
  ],
  query_income_savings: [
    "quanto ganhei este ano",
    "qual foi o meu rendimento total",
    "quanto recebi de receitas este mes",
    "quanto poupei este ano",
    "quanto investi no total este ano",
    "total de aportes realizados",
  ],
  query_asset_detail: [
    "quanto vale o meu btc",
    "estou a ganhar ou perder em bitcoin",
    "como esta o meu s&p 500",
    "qual o lucro do meu eth",
    "mostra detalhes da posicao de vuaa",
  ],
  query_goals_rules: [
    "quais sao as minhas metas",
    "mostra os meus objetivos de poupanca",
    "que regras automaticas tenho",
    "lista as minhas regras de categorizacao",
  ],
  query_real_vs_plan: [
    "compara o meu real com o plano",
    "estou adiantado ou atrasado face ao plano",
    "desvio real vs plano financeiro",
    "como esta a minha auditoria mensal",
  ],
  query_time_to_earn: [
    "quanto custa em horas de trabalho uma compra de 200 euros",
    "quantas horas de trabalho preciso para comprar algo de 500 euros",
    "quantos dias de trabalho custa 1000 euros",
  ],
  query_recurring: [
    "top recorrencias",
    "recorrencias",
    "subscricoes",
    "quais sao as minhas despesas recorrentes",
    "mostra as subscricoes e custos fixos",
    "quanto gasto em subscricoes por ano",
    "quais sao os meus habitos recorrentes",
  ],
  undo_last_action: [
    "anula o que fizeste",
    "desfaz o que fizeste",
    "reverte a ultima acao",
    "volta atras",
    "desfaz isso",
    "cancela o que acabaste de fazer",
  ],
  remove_budget: [
    "tu definiste o limite do ginasio quero que anules isso",
    "anula o limite do ginasio",
    "remove o orcamento de lazer",
    "apaga o teto mensal de alimentacao",
    "tira o limite do cafe",
    "retira o orcamento definido para saude",
  ],
  financial_diagnosis_historical: [
    "nao estou a perguntar deste mes mas sim de todo o historico que tens",
    "o que achas do meu historico",
    "o meu historico de gastos",
    "analisa os meus gastos desde sempre",
    "e nos meses anteriores",
    "como foram os meses passados",
    "saude financeira de todo o historico",
    "analise completa de todo o historico",
    "evolucao dos meus gastos ao longo do tempo",
    "diagnostico global de todos os meses",
  ],

  // Orçamentos, Contas, Metas & Regras
  query_budgets: [
    "mostra me os meus orcamentos",
    "gerir orcamentos",
    "como estao os meus orcamentos este mes",
    "quanto ainda posso gastar este mes",
    "qual o meu ritmo diario de gastos",
  ],
  query_undefined_budgets: [
    "o que esta por definir",
    "quais categorias nao tem orcamento",
    "que orcamentos faltam definir",
    "categorias sem orcamento definido",
    "o que falta configurar nos orcamentos",
  ],
  set_budget: [
    "define orcamento de 40 euros para lazer",
    "define o ginasio em 35 euros por mes",
    "poe alimentacao com limite de 180 euros",
    "coloca teto mensal de 30 euros em saude",
    "altera o orcamento de carro para 150 euros",
    "muda o limite do cafe para 20 euros por mes",
    "ginasio 35 euros por mes",
  ],
  save_account: [
    "ajusta o saldo da conta a ordem para 600 euros",
    "atualiza saldo do cartao sa para 25 euros",
    "cria nova conta revolut com 100 euros",
    "adiciona conta bancaria poupanca",
  ],
  save_goal: [
    "cria uma meta ferias de 1500 euros",
    "adiciona objetivo de poupanca viagem de 2000 euros",
    "nova meta fundo emergencia",
  ],
  save_rule: [
    "cria regra sempre que disser continente mete em alimentacao",
    "regra automatica para galp ir para carro",
    "auto categorizar pingo doce como alimentacao",
  ],

  // Saldos & Património
  query_balances: [
    "qual a minha liquidez livre",
    "quanto tenho na conta a ordem",
    "mostra os saldos das minhas contas",
    "quanto dinheiro disponivel tenho",
  ],
  query_net_worth: [
    "qual e o meu patrimonio liquido",
    "faz um resumo do meu patrimonio",
    "qual o meu net worth atual",
    "resumo geral das minhas financas",
  ],

  // Portfólio (Auditoria, Operações, Rebalance, Risco, IRS)
  audit_portfolio: [
    "o que achas do meu portfolio",
    "avalia a minha carteira de investimentos",
    "faz uma analise critica ao meu portfolio",
    "como esta o meu portfolio",
    "minha carteira esta bem diversificada",
    "opiniao sobre os meus investimentos",
    "mostra o estado do meu portfolio",
  ],
  portfolio_trade: [
    "comprei 100 euros de btc",
    "regista compra de 0.01 eth a 3000 euros",
    "vendi 200 euros de vuaa",
    "adicionar posicao de vwce no portfolio",
    "compra de bitcoin no portfolio",
  ],
  update_rebalance_targets: [
    "muda os alvos de rebalanceamento para 60 etf e 40 crypto",
    "altera alocacao alvo para 70 crypto e 30 etf",
    "define alvo de portfolio em 50 50",
  ],
  simulate_rebalance: [
    "simula distribuir 500 euros no portfolio",
    "como devo investir 300 euros sem vender",
    "smart rebalance para novo aporte de 1000 euros",
    "onde meter 250 euros para rebalancear",
  ],
  refresh_prices: [
    "atualiza os precos de mercado",
    "refresca as cotacoes do portfolio",
    "buscar precos atuais dos ativos",
  ],
  query_stress_test: [
    "qual o meu stress test",
    "quanto perco num crash de mercado",
    "simulacao de crise covid subprime crypto winter",
    "resiliencia da carteira a quedas",
  ],
  query_crypto_cycle: [
    "em que fase do ciclo crypto estamos",
    "analise do ciclo de 4 anos de bitcoin halving",
    "estamos em bear market ou bull market",
  ],
  query_tax_irs: [
    "quanto pago de irs se vender",
    "quais os lotes isentos ha 365 dias",
    "analise fiscal de mais valias e irs",
    "lei 31 2024 imposto acoes e crypto",
  ],

  // Auditoria Mensal (Tracker)
  close_monthly_audit: [
    "consegues fechar a auditoria mensal deste mes de novembro por mim",
    "fecha a auditoria mensal de novembro",
    "fecha o mes de outubro no tracker",
    "preenche e grava a auditoria mensal com dados do sqlite",
    "sincroniza e fecha a auditoria deste mes",
    "consolida o mes atual na auditoria mensal",
  ],

  // Plano Financeiro & FIRE
  explain_plan: [
    "podes me explicar o meu plano",
    "como funciona o meu plano financeiro",
    "explica as fases do meu plano",
    "quais sao os objetivos e alocacao do meu plano",
    "resume o meu plano fire e metas",
    "em que fase do plano estou agora",
  ],
  update_plan_param: [
    "altera o meu salario do plano para 1800 euros",
    "muda despesas mensais do plano para 600 euros",
    "define alvo do fundo de maneio para 12000 euros",
    "altera alvo da casa para 250000 euros",
  ],
  simulate_fire_whatif: [
    "qual o impacto no fire de cortar 40 euros por mes",
    "e se eu poupar mais 150 euros por mes",
    "quando atinjo a independencia financeira",
    "qual o meu progresso fire e runway liquido",
  ],

  // Pensões PT & Crédito
  simulate_pension_pt: [
    "quanto vou receber de pensao de reforma",
    "simula a minha reforma na seguranca social",
    "idade legal de reforma em portugal e fire bridge",
  ],
  mortgage_vs_sp500: [
    "compensa amortizar 10000 euros no credito habitacao ou investir no sp 500",
    "amortizar casa vs investir s&p 500",
    "vale a pena pagar credito casa ou meter em etf",
  ],

  // Sistema & Navegação
  navigate: [
    "abre a aba fiscalidade do portfolio",
    "ir para movimentos",
    "vai para a auditoria mensal",
    "abre o plano financeiro",
    "abre reforma e pensoes",
    "abrir configuracoes",
    "ir para visao geral home",
  ],
  toggle_privacy: [
    "ativa modo privacidade",
    "esconder valores no ecra",
    "ocultar montantes",
    "desativa privacidade",
  ],
  toggle_theme: [
    "muda para tema claro",
    "ativa modo escuro",
    "trocar tema visual",
  ],
  export_pdf: [
    "exportar relatorio pdf",
    "gerar pdf do patrimonio",
  ],
  export_backup: [
    "exportar backup encriptado",
    "fazer copia de seguranca dos dados",
  ],

  // Conversa Social
  greeting: ["ola", "bom dia", "boa tarde", "boa noite", "oi tudo bem", "hey copiloto"],
  acknowledge: ["obrigado", "valeu", "perfeito", "fixe", "ok combinado", "era apenas 1 teste", "so estava a testar"],
};
