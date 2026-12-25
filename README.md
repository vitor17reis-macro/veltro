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

## A História da Ana — 9 Meses de Finanças Reais, Ecrã a Ecrã

> **Nota:** Todas as capturas abaixo foram geradas numa conta fictícia (*Ana Ferreira*, 31 anos, salário líquido de €1.650/mês) construída de raiz seguindo o fluxo real da app — **zero dados pessoais**.

A Ana quer comprar carro, juntar a entrada para casa e construir liberdade financeira sem abdicar da vida real. Ao longo de 9 meses (`Abr–Dez 2026`), **nem tudo corre segundo a folha de cálculo**: em Julho e Novembro reforçou o plano com os subsídios; em Agosto gastou mais nas férias no Algarve; em Outubro teve uma revisão inesperada no carro.

Acompanha como cada ecrã responde às perguntas reais que ela faz pelo caminho.

---

### Ato I — Abril 2026, Dia 1: Transformar Intenções num Plano

> *"Por onde começo se nunca tive o meu dinheiro todo organizado no mesmo sítio?"*

#### Cena 1 · Definir a linha de partida
A Ana abre o Veltro Pro pela primeira vez. Em menos de 30 segundos introduz o seu nome, ano de nascimento (que calibra todo o horizonte até aos 67 anos), rendimento líquido e teto de despesas fixas.

![Onboarding — Perfil e Rendimento](docs/screenshots/01_onboarding_perfil.png)

#### Cena 2 · Dar nome aos sonhos (e preço exato)
Poupar "por poupar" raramente resulta. Aqui a Ana dá números concretos às suas três metas: **Fundo de Emergência (€9.000)**, **Carro Novo (€10.000)** e **Entrada para Casa (€20.000)** — sabendo que pode criar metas extra a qualquer momento.

![Onboarding — Objetivos e Metas](docs/screenshots/02_onboarding_objetivos.png)

#### Cena 3 · Escolher o motor de crescimento
Para além de poupar, quer pôr o capital a render a longo prazo. Ativa **ETFs** como núcleo da carteira e uma pequena parcela satélite em **Criptoativos**.

![Onboarding — Investimentos](docs/screenshots/03_onboarding_investimentos.png)

#### Cena 4 · Montar o efeito dominó em 4 fases
Em vez de um orçamento rígido que fica desatualizado em três meses, a Ana estrutura **4 fases automáticas**: assim que uma meta chega a 100%, a percentagem libertada é canalizada automaticamente para o objetivo seguinte.

![Onboarding — Fases do Plano](docs/screenshots/04_onboarding_fases.png)

*O plano está de pé. Agora começa a vida real.*

---

### Ato II — Abr a Dez 2026: O Ciclo Mensal (Movimentos → Auditoria → Portfólio)

> **A regra de ouro:** tudo nasce em **Movimentos**. A partir do registo diário, o Veltro Pro reconcilia contas, fecha o mês e alimenta o portfólio sem trabalho duplicado.

#### Cena 5 · Dezembro no terreno: registar sem fricção
> *"Consigo registar as despesas do dia-a-dia e um seguro anual sem distorcer o mês inteiro?"*

Em Dezembro, a Ana já soma mais de 100 movimentos registados: supermercado auto-categorizado por regras, subscrições detetadas automaticamente (`€269/mês`), reforços de poupança e compras mensais de ETF/Cripto. Em Maio pagou um **seguro anual de €360** que amortizou em 12 meses (`€30/mês`). E quando não quer lançar à mão, usa **Importar CSV / OFX** com pré-visualização e deteção automática de duplicados.

![Movimentos — Registo de Transação](docs/screenshots/05_movimentos_registo.png)

#### Cena 6 · O retrato exato das 6 contas
> *"Quanto tenho realmente em cada conta e quão perto estou das minhas metas?"*

Sem abrir 4 apps bancárias diferentes, a Ana vê todas as contas reconciliadas ao cêntimo — da **Conta à Ordem (€3.372)** ao **Fundo de Emergência (€5.210 — já a 58% da meta!)**, passando pela **Corretora ETFs (€4.350)** e **Binance Cripto (€1.100)** — mais a despesa anual a amortizar em baixo.

![Movimentos — Lista e Contas](docs/screenshots/06_movimentos_lista.png)

#### Cena 7 · 31 de Dezembro: fechar o mês em 10 segundos
> *"Cumpri o meu plano este mês ou desviei-me?"*

Chega o fim do mês. Em vez de somar recibos, a Ana clica em **Sincronizar Dez 2026**. Num instante, a **Auditoria Mensal** puxa tudo do SQLite: entradas exatas (`€1.650,00`), despesas reais (`€728,00`, ou seja **+€108 acima do orçamento** de Dezembro) e `€760,00` poupados/investidos. A caixa bate certo (`✓ Equilibrado`, liquidez livre de `€162,00`) e o mês fica pronto a validar.

![Auditoria Mensal — Preenchimento Automático](docs/screenshots/07_auditoria_automatica.png)

#### Cena 8 · Traduzir euros em tempo de vida
> *"Quanto é que estes gastos extra me custam realmente no futuro?"*

Ao trocar para **Fluxo & Eficiência**, a perspetiva muda: mesmo num mês mais caro de Dezembro, a Ana manteve uma **taxa de poupança líquida de 55,9%** (`+€260,99` de margem face ao alvo). À direita, cada rubrica mostra o seu peso real em **dias de independência financeira** — `Alimentação (€235)` equivale a `4,7 dias FIRE`, `Transporte (€76)` a `1,5 dias`.

![Auditoria Mensal — Fluxo e Eficiência](docs/screenshots/08_auditoria_historico.png)

#### Cena 9 · O dinheiro a trabalhar no Portfólio
> *"Como estão os meus investimentos ao fim destes 9 meses?"*

Na aba **Portfólio**, as 5 posições multi-lote (`VUAA.DE`, `VWCE.DE`, `MSFT`, `BTC-EUR`, `ETH-EUR`) somam **€7.439 de património de mercado** (`+€1.362` de P&L latente, **TWR +22,4%**). A Ana vê logo o que está a puxar para cima (ETFs +38% / +44%) e onde está a perder em cripto, com alertas imediatos se alguma classe fugir das bandas.

![Portfólio — Posições em Carteira](docs/screenshots/09_portfolio_posicoes.png)

#### Cena 10 · Decidir o próximo aporte sem pagar IRS à toa
> *"Devo vender ETFs para reequilibrar a carteira? E se o mercado cair 40% amanhã?"*

Em **Estratégia & Risco**, o **Raio-X Estrutural** (`62/100`) aponta excesso de concentração em `VUAA.DE` (`43,9%`), mas dá uma solução inteligente: em vez de vender (e pagar IRS), o **Smart Aporte** calcula exatamente como dividir o próximo depósito de €500 (`€246,01` em Ações + `€253,99` em Cripto) para voltar às bandas com **Zero IRS**. Em baixo, os **Stress Tests** mostram ao euro quanto a carteira aguenta numa queda global de `-20%` ou num *Bear Market* de `-40%`.

![Portfólio — Estratégia, Risco e Rebalanceamento](docs/screenshots/10_portfolio_fire.png)

---

### Ato III — O Horizonte: Do Presente até à Reforma

*Com os 9 meses registados, auditados e investidos, a Ana afasta a câmara para ver o quadro completo.*

#### Cena 11 · O Cockpit Executivo — tudo num olhar
> *"No fim de contas, estou mais forte hoje do que há 9 meses?"*

Na **Visão Geral**, a resposta salta à vista: **€15.648,73 de património líquido consolidado** (`+232,4% YTD`), **Índice de Resiliência 93/100** (*Antifrágil*, com **10,9 meses de runway real** sem salário) e uma curva de evolução mensal que mostra o crescimento composto de cada conta e investimento. O **Score de Disciplina (68/100)** lembra-a honestamente que os desvios de Agosto e Outubro deixam margem para melhorar.

![Visão Geral — Dashboard](docs/screenshots/11_visao_geral.png)

#### Cena 12 · O Mapa até 2060 — quando chega cada marco?
> *"A este ritmo real, quando é que acabo o Fundo de Emergência, compro o carro e tenho a entrada da casa?"*

Em **O Meu Plano**, os 9 meses reais fundem-se com a simulação multi-fase: **Fundo de Maneio concluído em Jul 2027 (32a)**, **Carro em Jul 2028 (33a)** e **Entrada do Imóvel em Set 2029 (34a)** — com cada fase a redirecionar automaticamente as percentagens libertadas para o passo seguinte até 2060.

![O Meu Plano — Motor Multi-Fase](docs/screenshots/12_o_meu_plano.png)

#### Cena 13 · Reforma & FIRE — encarar o futuro com realismo
> *"Quando posso deixar de depender do salário, e quanto devo esperar da Segurança Social em Portugal?"*

Sem números inventados: **Reforma & FIRE** lê diretamente os dados reais do Plano e do Portfólio da Ana. Calcula automaticamente a **Data FIRE Estimada (Mar 2057, aos 61 anos)**, projeta a **Pensão Pública PT (`€1.610/mês` pelo DL n.º 187/2007)** e corre **simulações de Monte Carlo** com volatilidade ajustável — mostrando sem filtros quando o plano ainda tem risco elevado e o que precisa de ajustar para subir a probabilidade de sucesso.

![Reforma & FIRE — Monte Carlo e Segurança Social PT](docs/screenshots/13_pensoes_pt.png)

#### Cena 14 · A casa arrumada e o cofre fechado à chave
> *"Os meus dados estão seguros e a app adapta-se à minha forma de trabalhar?"*

Em **Configurações**, a Ana personaliza o estilo visual (*Obsidian*, *Midnight Slate*, *Emerald Private*, *Nordic Light*), escolhe a cor de destaque e a tipografia, edita rapidamente o seu perfil (nome e idade) sem tocar no plano e protege toda a base de dados local com **PIN + encriptação AES-256-GCM + Touch ID**. Tudo no computador dela. Nada na cloud.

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
