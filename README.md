# Veltro Pro

> **Do primeiro euro que entra na conta até à tua independência financeira — tudo numa única app desktop, 100% local, encriptada e pensada para a realidade portuguesa.**

O **Veltro Pro** nasce de uma frustração simples: a maioria das apps de finanças ou só lista despesas (sem te dizer o que fazer a seguir), ou só acompanha investimentos (sem saber quanto poupaste este mês), ou exige enviar os teus dados bancários para a cloud.

Aqui, o dinheiro segue um **ciclo vivo e ligado de ponta a ponta**: o que registas no dia-a-dia alimenta a auditoria mensal, reconcilia as tuas contas, atualiza o teu portfólio, recalcula automaticamente as fases do teu plano patrimonial e projeta a tua idade de reforma e independência financeira (**FIRE + Segurança Social PT**).

---

### Porquê o Veltro Pro?

| Pilar | O que faz por ti |
| --- | --- |
| **Privacidade Radical** | 100% offline-first em SQLite local encriptado com **AES-256-GCM**, PIN com *rate-limiting*, Touch ID (macOS) e modo privacidade (`⌘/Ctrl + H`). Zero servidores, zero contas cloud. |
| **Fluxo Único de Verdade** | Registas uma vez em **Movimentos** (ou importas via **CSV / OFX**) → sincronizas na **Auditoria Mensal** → acompanhas no **Portfólio** → tudo reflete automaticamente na **Visão Geral**, **O Meu Plano** e **Reforma & FIRE**. |
| **Feito para Portugal** | Simulação de pensão pela Segurança Social (**DL n.º 187/2007** + *Ageing Report*), fiscalidade **IRS / Lei 31/2024** (coeficientes de antiguidade em ações/ETFs e isenção Crypto 365 dias) e **Tax-Loss Harvesting**. |
| **Rigor de Engenharia** | **117 testes unitários** (motor financeiro, migração ao cêntimo, parser CSV/OFX, segurança) + suíte **E2E unificada** em Electron real. |

---

## A História da Ana — Um Guia Visual do Primeiro Dia aos 9 Meses

Para mostrar o Veltro Pro em ação real (sem usar dados pessoais), vamos acompanhar a **Ana Ferreira** (31 anos, salário líquido de €1.650/mês).

Tal como na vida real, a Ana **não segue o plano a 100% todos os meses**: em Julho e Novembro reforçou os objetivos com os subsídios; em Agosto gastou mais nas férias no Algarve; em Outubro apareceu uma revisão inesperada no carro. Vê como a app acompanha cada curva do caminho.

---

### Capítulo 1 — O Ponto de Partida (Onboarding em 4 Passos)

Antes de registar o primeiro movimento, a Ana desenha o seu mapa financeiro em menos de dois minutos.

#### 1. Quem és e qual é a tua base
Nome, data de nascimento (que ajusta automaticamente todo o horizonte do plano até aos 67 anos), rendimento líquido mensal e teto de despesas fixas.

![Onboarding — Perfil e Rendimento](docs/screenshots/01_onboarding_perfil.png)

#### 2. Os objetivos que dão sentido ao esforço
Fundo de Emergência (€9.000), Carro Novo (€10.000) e Entrada para Casa (€20.000) — com liberdade para acrescentar objetivos extra ilimitados.

![Onboarding — Objetivos e Metas](docs/screenshots/02_onboarding_objetivos.png)

#### 3. Onde o capital vai trabalhar
A Ana decide incluir ETFs globais/S&P 500 e uma pequena parcela satélite em criptoativos.

![Onboarding — Investimentos](docs/screenshots/03_onboarding_investimentos.png)

#### 4. Um plano que evolui por fases
Em vez de um orçamento estático, o Veltro Pro divide o percurso em até **4 fases automáticas**: assim que uma meta atinge 100%, a percentagem libertada redireciona-se automaticamente para a prioridade seguinte.

![Onboarding — Fases do Plano](docs/screenshots/04_onboarding_fases.png)

---

### Capítulo 2 — O Ritmo Mensal (Movimentos → Auditoria → Portfólio)

> **A regra de ouro do Veltro Pro:** tudo nasce em **Movimentos** (2.º ícone). A partir daí, a app faz o trabalho pesado por ti.

#### 5. Movimentos — O Diário Real (com Importação CSV / OFX & Amortização)
Ao longo de 9 meses (`Abr–Dez 2026`), a Ana regista o salário, compras no supermercado (auto-categorizadas por regras), despesas recorrentes e até um **seguro anual de €360 amortizado em 12 meses** (€30/mês) para não distorcer um único mês. Quando prefere, usa **Importar CSV / OFX** com pré-visualização e deteção automática de duplicados.

![Movimentos — Registo de Transação](docs/screenshots/05_movimentos_registo.png)

#### 6. Contas, Metas & Saldos Reconciliados
Cada movimento atualiza imediatamente as 6 contas locais (Ordem, Fundo de Emergência, Carro, Casa, Corretora ETFs e Binance Cripto) e o progresso real de cada meta financeira.

![Movimentos — Lista e Contas](docs/screenshots/06_movimentos_lista.png)

#### 7. Auditoria Mensal — Fechar o Mês num Clique
No final de Dezembro, em vez de copiar números para uma folha de cálculo, a Ana clica em **Sincronizar Dez 2026**. O Veltro Pro puxa as entradas (€1.650), as despesas por rubrica (€728 — €108 acima do orçamento) e os aportes (€760), confirmando que a caixa está **Equilibrada** antes de fechar o mês.

![Auditoria Mensal — Preenchimento Automático](docs/screenshots/07_auditoria_automatica.png)

#### 8. Fluxo & Eficiência — Quanto custa cada gasto em dias de liberdade?
Na sub-aba **Fluxo & Eficiência**, a Ana vê imediatamente a sua taxa de poupança líquida (`55,9%`), o desvio face ao teto mensal e o peso de cada rubrica traduzido em **dias de independência financeira (FIRE)**.

![Auditoria Mensal — Fluxo e Eficiência](docs/screenshots/08_auditoria_historico.png)

#### 9. Portfólio — Carteira Normalizada v2 (ETFs, Ações & Cripto)
Com os aportes registados, a Ana acompanha as suas 5 posições multi-lote (`VUAA.DE`, `VWCE.DE`, `MSFT`, `BTC-EUR`, `ETH-EUR`), com **TWR/MWR**, lucro/prejuízo latente, alocação por classe e atualização de cotações ao vivo.

![Portfólio — Posições em Carteira](docs/screenshots/09_portfolio_posicoes.png)

#### 10. Estratégia, Risco & Rebalanceamento sem Pagar IRS Desnecessário
A aba **Estratégia & Risco** dá um diagnóstico claro (`Saúde Estrutural`, diversificação `1/HHI`, exposição cambial USD), simula **Stress Tests** extremos (*Correção Global*, *Bear Market*, *Inverno Cripto*, *Choque Cambial*) e calcula **Smart Aportes** — indicando exatamente onde colocar o próximo depósito mensal para reequilibrar as bandas (`±5%`) **sem vender ativos nem gerar IRS**.

![Portfólio — Estratégia, Risco e Rebalanceamento](docs/screenshots/10_portfolio_fire.png)

---

### Capítulo 3 — A Visão de Conjunto e o Horizonte a Longo Prazo

#### 11. Visão Geral — O Cockpit Executivo
Num só ecrã, a Ana vê o **Património Líquido Consolidado** (contas SQLite + mercado), o **Score de Disciplina**, o **Índice de Resiliência** (`10,9 meses` de runway real sem salário), alertas inteligentes de rebalanceamento, a evolução mensal YTD e a composição exata do património.

![Visão Geral — Dashboard](docs/screenshots/11_visao_geral.png)

#### 12. O Meu Plano — Arquitetura Multi-Fase até 2060
Aqui vê como os 9 meses já auditados se fundem com a projeção futura: datas estimadas para concluir o **Fundo de Maneio (Jul 2027)**, **Carro (Jul 2028)** e **Entrada Imóvel (Set 2029)**, com redirecionamento automático das percentagens libertadas e suporte a conclusão antecipada de objetivos.

![O Meu Plano — Motor Multi-Fase](docs/screenshots/12_o_meu_plano.png)

#### 13. Reforma & FIRE — O Futuro Ligado aos Teus Dados Reais
Sem números inventados nem formulários desligados: a secção **Reforma & FIRE** lê diretamente **O Meu Plano** e o **Portfólio**, calcula automaticamente a **Data FIRE Estimada**, estima a **Pensão da Segurança Social PT (DL n.º 187/2007)** e corre **simulações de Monte Carlo** para testar a robustez do plano em milhares de cenários de mercado.

![Reforma & FIRE — Monte Carlo e Segurança Social PT](docs/screenshots/13_pensoes_pt.png)

#### 14. Configurações, Perfil & Cofre Encriptado
Personalização completa do visual (*Obsidian*, *Midnight Slate*, *Emerald Private*, *Nordic Light*, cores de destaque, tipografia e densidade), edição rápida de perfil (nome/idade), parâmetros fiscais PT, backups encriptados e **proteção por PIN + AES-256-GCM + Touch ID**.

![Configurações — Perfil e Segurança PIN](docs/screenshots/14_configuracoes_pin.png)

---

## Segurança & Arquitetura

* **Isolamento Electron:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` nas janelas `BrowserWindow`, `contextBridge` restrito em `preload.js` e bloqueio estrito de navegação/popups externos (`will-navigate`, `will-redirect`, `setWindowOpenHandler`).
* **Content Security Policy (CSP):** Definida em `public/index.html` com `object-src 'none'` e `base-uri 'self'`.
* **Encriptação em Repouso:** SQLite nativo (`node:sqlite` em modo WAL) + cifra **AES-256-GCM** com derivação de chave `scrypt`, escrita atómica, bloqueio por PIN com *rate-limiting* e suporte a Touch ID no macOS.

---

## Atalhos de Teclado

| Atalho | Ação |
| --- | --- |
| `Ctrl / ⌘ + K` | Abrir Command Palette (navegação rápida) |
| `Ctrl / ⌘ + H` | Ativar / desativar modo privacidade (blur de valores) |
| `Esc` | Fechar Modais / Assistente |
| `Ctrl / ⌘ + 1` … `7` | Alternar entre as 7 abas principais |

---

## Scripts Disponíveis

```bash
# Desenvolvimento (React + Electron)
npm run dev

# Executar em modo produção local
npm run prod

# Build web (pasta build/)
npm run build

# Executar suíte de testes unitários e de segurança (117 testes)
npm test

# Verificação de tipos TypeScript
npx tsc --noEmit

# Executar suíte E2E unificada em Electron real (Playwright)
npx playwright test tests/e2e/all-in-one.spec.js

# Empacotar aplicação nativa
npm run dist:mac   # macOS (.dmg / .zip)
npm run dist:win   # Windows (.exe NSIS / portátil)
npm run dist:all   # macOS + Windows
```

---

## Instalação & Privacidade

* **Download direto:** Consulta a secção [Releases](https://github.com/vitor17reis-macro/veltro/releases) para descarregar o instalador mais recente (`Veltro-Pro-1.1.0.dmg`).
* **macOS (Gatekeeper sem assinatura paga):** Se o macOS avisar que a app não pôde ser verificada ao abrir o `.dmg`, executa uma vez no Terminal:
  ```bash
  xattr -cr "/Applications/Veltro Pro.app"
  ```
* **Backups Locais:** Todos os dados ficam exclusivamente no teu computador. Exporta periodicamente um backup encriptado em **Configurações → Exportar Backup Encriptado** e guarda-o num local seguro.
