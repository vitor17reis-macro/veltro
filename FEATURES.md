# CashBoard — Inventário de Funcionalidades
> Atualizado: Março 2026

---

## 🏗️ Infraestrutura Ativa

| Ficheiro | Função |
|---|---|
| `app/(dashboard)/layout.tsx` | Layout principal — envolve todas as páginas com DashboardShell + FinanceProvider |
| `app/api/data/route.ts` | API SQLite — CRUD transactions, accounts, categories, budgets, goals, rules |
| `components/dashboard-shell.tsx` | Shell principal — sidebar agrupada (Principal/Análise/Ferramentas), FocusModeContext, tema, moeda, Nova Transação |
| `components/providers/finance-provider.tsx` | Estado global — todos os dados financeiros, todas as funções CRUD |
| `components/providers/app-providers.tsx` | Providers de tema e moeda |
| `lib/db.ts` | Ligação SQLite local (~/.cashboard/cashboard.db) |
| `lib/types.ts` | Tipos TypeScript — Transaction, Account, Goal, Budget, Category, Rule |
| `lib/utils.ts` | Utilitários — cn() |
| `lib/currency.ts` | Formatação e símbolos de moeda |
| `lib/category-icons.ts` | Mapa de 47 ícones Lucide por categoria |
| `styles/globals.css` | Estilos globais, print styles, focus-mode CSS |

---

## 📱 Páginas & Views Ativas

### Grupo Principal

| Página | View | O que faz exatamente |
|---|---|---|
| `/` | `dashboard-view.tsx` | Hero patrimônio líquido + mini chart; 4 KPIs (receitas/despesas/poupança/investido) com % vs mês anterior; gráfico área 6 meses; ações rápidas (Nova Transação abre dialog, Nova Conta/Meta navegam, Ver Análise navega); orçamentos top 3 com barra; contas lista com saldo; metas com barra progresso; últimas 5 transações com ícone categoria |
| `/historico` | `history-view.tsx` | 4 KPI cards (count/receitas/despesas/saldo); painel filtros colapsável (pesquisa texto, tipo, intervalo datas); ordenação por data/valor/categoria/tipo com direção; agrupamento por mês (data) ou flat (outros); ícone real da categoria por transação; editar transação (dialog com form); reverter transação (alert dialog) |
| `/contas` | `accounts-goals-view.tsx` | Tab Contas: hero saldo total, cards por conta (CRUD + ícone tipo), modal criar/editar conta, modal transferir entre contas; Tab Metas: hero progresso total + barra, cards por meta (CRUD + %), modal criar/editar meta |
| `/calendario` | `calendar-view.tsx` | 3 KPI cards mês (receitas/despesas/saldo); grelha calendário com dots por tipo e barra intensidade; painel detalhe do dia com transações e ícone categoria |

### Grupo Análise

| Página | View | O que faz exatamente |
|---|---|---|
| `/analise` | `analise-view.tsx` | **Cockpit:** 4 KPIs com % vs mês anterior; cashflow waterfall este mês; gráfico área 12 meses (receitas/despesas/saldo); pie + bars top categorias 3 meses; diagnóstico automático (6 insights baseados em regras); anomaly detection z-score >2σ. **Padrões:** barras dia-da-semana com intensidade; heatmap dia-do-mês 31 células; velocity acumulada este mês vs anterior; line chart tendência top 5 categorias 6 meses. **Previsão:** hero forecast fim de mês com taxa diária; barras comparação 4 cenários; projeção 6 meses real+projetado; radar orçamentos |
| `/saude` | `health-view.tsx` | Score 0-100 ponderado (poupança 25%, emergência 25%, despesas 20%, investimento 15%, orçamentos 15%); gauge radial; barras 5 componentes; histórico score 6 meses (área chart); cards detalhados por componente com tip; próximos 3 passos ordenados por score |

### Grupo Ferramentas

| Página | View | O que faz exatamente |
|---|---|---|
| `/assinaturas` | `subscriptions-view.tsx` | Deteção automática de recorrentes (≥2 ocorrências mesma descrição+categoria); hero custo mensal/anual estimado; cards com sparkline 6 meses, frequência, tendência %, flag irregular; filtro all/active/irregular |
| `/regras` | `automation-view.tsx` | Regras keyword→categoria (CRUD); contagem matches sem categoria e já categorizadas; executar regra manualmente; explicação how-it-works |
| `/relatorio` | `report-view.tsx` | Seletor de mês; hero verde com patrimônio; 5 KPIs; gráfico barras diárias; pie categorias; tabela todas as transações; exportar CSV estruturado (resumo+categorias+transações); imprimir/PDF |
| `/definicoes` | `settings-view.tsx` | Tab Categorias: lista ordenada por gasto, spending bar, CRUD com icon picker (47 ícones) + color picker (20 cores) + preview; Tab Orçamentos: 4 KPI summary, barra global, input por categoria com save individual; Tab Aparência: seletor tema (3 opções visuais) + moeda; Tab Sobre: info app |

### Redirecionamentos

| Página | Destino |
|---|---|
| `/comparacao` | → `/analise` |
| `/previsao` | → `/analise` |
| `/insights` | → `/analise` |

---

## 🧩 Componentes Transversais

| Componente | Descrição |
|---|---|
| `components/ui/sensitive-value.tsx` | Blur valores monetários quando Modo Foco ativo; desfoca ao hover |
| `components/chatbot/ai-chatbot.tsx` | Chat flutuante com API Anthropic; recebe contexto financeiro local (summary, transações recentes, categorias); responde em português |
| `components/settings/category-manager.tsx` | Usado em /definicoes — ver tabela acima |
| `components/settings/budget-manager.tsx` | Usado em /definicoes — ver tabela acima |
| `components/settings/advanced-budget-manager.tsx` | ⚠️ NÃO USADO — candidato a remoção |
| `components/settings/currency-selector.tsx` | Dropdown seleção moeda |
| `components/notifications/budget-alerts.tsx` | Alertas inline quando categoria ultrapassa orçamento |
| `components/notifications/toast-notifications.tsx` | Toasts automáticos de orçamento ultrapassado |
| `components/notifications/notification-preferences.tsx` | ⚠️ NÃO USADO — candidato a remoção |
| `features/transactions/components/transaction-form.tsx` | Form criar/editar transação — tipo, valor, descrição, data, categoria, conta, recorrente, notas, tags |
| `features/transactions/components/transaction-list.tsx` | ⚠️ NÃO USADO — candidato a remoção |

---

## 🔧 Funcionalidades Transversais

| Funcionalidade | Localização | Detalhe |
|---|---|---|
| Modo Foco | `dashboard-shell.tsx` + `sensitive-value.tsx` | Botão olho no sidebar; aplica blur-md a todos os `<SensitiveValue>`; desfoca ao hover |
| Tema Claro/Escuro/Sistema | `app-providers.tsx` + `settings-view.tsx` | next-themes; 3 opções com preview visual |
| Multi-moeda | `currency-context` + `currency-selector.tsx` | EUR, USD, GBP, etc.; formatação em toda a app |
| Ícones de categoria | `lib/category-icons.ts` | 47 ícones; usado em history, dashboard, calendar, category-manager |
| Anomaly Detection | `analise-view.tsx` | z-score por categoria; alerta quando >2σ acima da média |
| Forecast | `analise-view.tsx` | Taxa diária atual × dias no mês; comparação com média histórica |
| Smart Insights | `analise-view.tsx` | 6 regras: ritmo gastos, categoria dominante, anomalias, padrão semanal, patrimônio negativo |
| Score de Saúde | `health-view.tsx` | 5 componentes ponderados; histórico 6 meses |
| Backup automático | `arrancar.command` | SQLite → `backups/` a cada arranque; apaga >30 dias |

---

## 📋 Roadmap — Análise vs Existente

### 1. Notas e anexos por transação
- **Estado:** O `transaction-form.tsx` já tem campos `notes` e `tagsInput` mas são concatenados na descrição como string (`| Nota: X | Tags: Y`). **Não é uma view dedicada — precisa de campo real na BD e display no histórico.**
- **Ação:** Melhorar — adicionar coluna `notes` na BD, mostrar no histórico

### 2. Transação recorrente automática
- **Estado:** O form já tem toggle `isRecurring` mas não faz nada automaticamente — é apenas um flag.
- **Ação:** Implementar — criar transação automaticamente no dia certo

### 3. Score FIRE
- **Estado:** Não existe. A saúde financeira tem score mas não calcula independência financeira.
- **Ação:** Nova funcionalidade — adicionar tab na Saúde ou secção em Análise

### 4. Simulador "e se"
- **Estado:** Não existe.
- **Ação:** Nova funcionalidade — adicionar à tab Previsão em Análise

### 5. Chatbot financeiro real
- **Estado:** Existe `ai-chatbot.tsx` com API Anthropic e contexto financeiro básico. Responde mas de forma genérica.
- **Ação:** Melhorar — dar mais contexto (histórico 12 meses, metas, orçamentos, anomalias)

### 6. Alertas inteligentes
- **Estado:** Existem `budget-alerts.tsx` e `toast-notifications.tsx` para orçamentos. Não há alertas para recorrentes em falta.
- **Ação:** Melhorar — adicionar alerta recorrente em falta + alerta patrimônio negativo

### 7. Dívidas e empréstimos
- **Estado:** Não existe.
- **Ação:** Nova funcionalidade — nova secção em Contas & Metas

### 8. Desafios financeiros
- **Estado:** Não existe.
- **Ação:** Nova funcionalidade — nova página ou secção

### 9. Regras avançadas
- **Estado:** As regras atuais são apenas keyword→categoria. Não suportam condições (valor > X, tipo = Y).
- **Ação:** Melhorar — adicionar condições à automation-view

### 10. Previsão de insolvência
- **Estado:** O forecast atual mostra projeção de fim de mês. Não projeta meses futuros com saldo negativo.
- **Ação:** Melhorar — adicionar à tab Previsão em Análise

### 11. Classificação automática com ML
- **Estado:** As regras são manuais (keyword). Não há aprendizagem automática.
- **Ação:** Nova funcionalidade — sugerir categoria baseado em histórico

### 12. Resumo semanal em linguagem natural
- **Estado:** Não existe. O chatbot pode responder mas não gera resumos proativos.
- **Ação:** Nova funcionalidade — secção em Dashboard ou notificação

### 13. Score de decisão
- **Estado:** Não existe.
- **Ação:** Nova funcionalidade — modal ou secção "Posso comprar isto?"

### 14. Timeline financeira no Calendário
- **Estado:** O calendário mostra dias com transações mas não tem timeline/linha do tempo dos momentos importantes.
- **Ação:** Melhorar — adicionar tab Timeline ao calendário

### 15. Retrospetiva anual tipo "Wrapped"
- **Estado:** Não existe.
- **Ação:** Nova funcionalidade — página `/retrospetiva` ou secção em Relatório

### 16. Contador de dias sem gastos supérfluos
- **Estado:** Não existe no calendário. O insights-view antigo tinha streaks mas foi removido.
- **Ação:** Nova funcionalidade — adicionar ao calendário

### 17. Temas personalizados
- **Estado:** Existem 3 temas (claro/escuro/sistema). Não há paletas personalizadas.
- **Ação:** Melhorar — adicionar paletas de cores às Definições

### 18. Relatório de categoria
- **Estado:** O relatório atual mostra top categorias do mês. Não há drill-down por categoria ao longo do tempo.
- **Ação:** Melhorar — adicionar tab ao Relatório

### 19. Relatório de conta
- **Estado:** Não existe relatório por conta.
- **Ação:** Melhorar — adicionar tab ao Relatório

### 20. Comparação este ano vs ano passado
- **Estado:** A análise compara meses mas não tem comparação anual estruturada.
- **Ação:** Melhorar — adicionar à tab Cockpit ou nova tab em Análise

### 21. Plano de alocação do salário
- **Estado:** Não existe.
- **Ação:** Nova funcionalidade — secção em Dashboard ou Definições

---

## 🗑️ Candidatos a Remoção

| Ficheiro | Motivo |
|---|---|
| `components/settings/advanced-budget-manager.tsx` | Não importado em lado nenhum |
| `components/notifications/notification-preferences.tsx` | Não importado em lado nenhum |
| `features/transactions/components/transaction-list.tsx` | Substituído pelas views |
