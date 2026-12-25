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

## A História da Ana — 9 Meses de Finanças Reais, em 25 Cenas

> **Nota:** Todas as 25 capturas abaixo foram geradas numa conta fictícia (*Ana Ferreira*, 31 anos, salário líquido de €1.650/mês) construída de raiz seguindo o fluxo real da app — **zero dados pessoais**.

A Ana quer construir o seu fundo de emergência, comprar carro, juntar a entrada para casa e alcançar independência financeira sem abdicar da vida real. Ao longo de 9 meses (`Abr–Dez 2026`), **nem tudo corre segundo a folha de cálculo**: em Julho e Novembro reforçou o plano com os subsídios; em Agosto gastou mais nas férias no Algarve; em Outubro teve uma revisão inesperada no carro.

Acompanha como cada ecrã responde às perguntas reais que ela faz pelo caminho.

---

### Ato I — Abril 2026, Dia 1: Transformar Intenções num Plano

> *"Por onde começo se nunca tive o meu dinheiro todo organizado no mesmo sítio?"*

#### Cena 1 · Definir a linha de partida
A Ana abre o Veltro Pro pela primeira vez. Em menos de 30 segundos introduz o seu nome, ano de nascimento (`1995`, calibrando todo o horizonte até à reforma), salário líquido (`€1.650/mês`) e teto de despesas operacionais (`€620/mês`).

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
> *"Consigo registar as despesas do dia-a-dia sem perder tempo nem perder o controlo das subscrições?"*

Em Dezembro, a Ana já soma mais de 100 movimentos registados: supermercado auto-categorizado por regras, subscrições detetadas automaticamente (`€269/mês`), reforços de poupança e compras mensais de ETF/Cripto.

![Movimentos — Registo de Transação](docs/screenshots/05_movimentos_registo.png)

#### Cena 6 · Importar o extrato do banco em 5 segundos (CSV / OFX)
> *"E se não quiser lançar tudo à mão? E se importar duas vezes o mesmo movimento?"*

A Ana carrega `extrato-millennium-dez2026.csv` em **Importar CSV / OFX**. O modal lê as `5` linhas, deteta automaticamente **`1 DUPLICADO`** (`Continente Modelo`, já registado) deixando-o desmarcado, aplica as regras de categorização (`Continente → Alimentação`, `Spotify → Subscrições`) e só grava os `4` movimentos novos quando ela confirmar.

![Movimentos — Importar Extrato CSV / OFX](docs/screenshots/05b_movimentos_import_csv.png)

#### Cena 7 · O retrato exato das 6 contas e das despesas amortizadas
> *"Quanto tenho realmente em cada conta e quão perto estou das minhas metas?"*

Sem abrir 4 apps bancárias diferentes, a Ana vê todas as contas reconciliadas ao cêntimo — da **Conta à Ordem (€3.372)** ao **Fundo de Emergência (€5.210 — já a 58% da meta!)**, passando pela **Corretora ETFs (€4.350)** e **Binance Cripto (€1.100)** — e, em baixo, o **seguro anual de €360** diluído a `€30,00/mês`.

![Movimentos — Lista e Contas](docs/screenshots/06_movimentos_lista.png)

#### Cena 8 · Orçamentos por categoria — onde está a derrapagem de Dezembro?
> *"Em que categorias exatamente é que estou acima do limite?"*

A aba **Orçamentos** não esconde nada: em Dezembro, `Lazer & Restaurantes (123%)`, `Alimentação (107%)` e `Habitação & Contas (104%)` passaram a barra vermelha, enquanto `Transportes (89%)` e `Saúde & Ginásio (82%)` ficaram sob controlo.

![Movimentos — Orçamentos por Categoria](docs/screenshots/06b_movimentos_orcamentos.png)

#### Cena 9 · Stress Test & Lente Amortizada
> *"E se o meu rendimento cair 20% e as despesas subirem 10%? Quanto pesa o seguro anual diluído?"*

Em **Análise & Stress**, a Ana simula choques de rendimento/despesa, vê o gráfico de onde gasta por categoria e compara o impacto **Bruto vs. Amortizado** (`€728` vs `€758`) da despesa anual diluída ao longo dos 12 meses.

![Movimentos — Análise e Stress Test](docs/screenshots/06c_movimentos_analise_stress.png)

#### Cena 10 · 31 de Dezembro: fechar o mês na Auditoria Mensal
> *"Cumpri o meu plano este mês ou desviei-me?"*

No fim do mês, a Ana clica em **Sincronizar Dez 2026**. A **Auditoria Mensal** puxa tudo do SQLite: entradas (`€1.650,00`), despesas por rubrica (`€728,00`, **+€108 acima do orçamento**) e aportes (`€760,00`). A caixa fecha certinha (`✓ Equilibrado`, liquidez livre de `€162,00`).

![Auditoria Mensal — Preenchimento Automático](docs/screenshots/07_auditoria_automatica.png)

#### Cena 11 · Fluxo & Eficiência — traduzir euros em dias de liberdade
> *"Quanto é que estes gastos me custam em tempo de independência financeira?"*

Na sub-aba **Fluxo & Eficiência**, mesmo num Dezembro mais caro, a Ana manteve **55,9% de taxa de poupança líquida** (`+€260,99` acima do alvo). À direita, cada rubrica aparece convertida em **dias FIRE** (`Alimentação`: `4,7 dias FIRE`, `Transporte`: `1,5 dias FIRE`).

![Auditoria Mensal — Fluxo e Eficiência](docs/screenshots/08_auditoria_historico.png)

#### Cena 12 · O dinheiro a trabalhar no Portfólio
> *"Como estão os meus investimentos ao fim destes 9 meses?"*

Em **Portfólio**, as 5 posições (`VUAA.DE`, `VWCE.DE`, `MSFT`, `BTC-EUR`, `ETH-EUR`) somam **€7.439 de património de mercado** (`+€1.362` de P&L latente, **TWR +22,4%**). Os ETFs puxam a carteira para cima (`+38%` / `+44%`) enquanto a pequena fatia de cripto atravessa uma correção.

![Portfólio — Posições em Carteira](docs/screenshots/09_portfolio_posicoes.png)

#### Cena 13 · Histórico global de lotes (Transações)
> *"Quando e a que preço comprei cada fração da minha carteira?"*

Cada compra fica registada como lote independente na aba **Transações** (`11` operações entre `2025` e `2026`), permitindo rastrear exatamente o custo médio e a antiguidade fiscal de cada posição.

![Portfólio — Histórico de Transações](docs/screenshots/09b_portfolio_transacoes.png)

#### Cena 14 · Estratégia, Risco & Smart Aporte (Zero IRS)
> *"Devo vender ETFs para reequilibrar? E se o mercado cair 40% amanhã?"*

Em **Estratégia & Risco**, o **Raio-X Estrutural** (`62/100`) sinaliza concentração em `VUAA.DE` (`43,9%`). Em vez de vender (e pagar imposto), o **Smart Aporte** calcula como distribuir o próximo depósito de €500 (`€246,01` em Ações + `€253,99` em Cripto) com **Zero IRS**, enquanto os **Stress Tests** simulam quedas de `-20%` a `-40%`.

![Portfólio — Estratégia, Risco e Rebalanceamento](docs/screenshots/10_portfolio_fire.png)

#### Cena 15 · Fiscalidade PT — IRS, Lei 31/2024 & Tax-Loss Harvesting
> *"Quanto imposto latente tenho hoje e que janelas fiscais estão prestes a abrir?"*

A aba **Fiscalidade PT** avalia os `11` lotes FIFO abertos (`Art. 43.º CIRS`), identifica **`€133,11` de poupança potencial via Tax-Loss Harvesting** nas menos-valias de BTC/ETH e avisa das **Próximas Janelas Fiscais**: `VUAA.DE` entra no escalão de `25,2%` (>2 anos, Lei 31/2024) em **17 dias**, `MSFT` em **53 dias** e o lote de `BTC-EUR` fica isento (365 dias) em **47 dias**.

![Portfólio — Fiscalidade PT e Lotes FIFO](docs/screenshots/10b_portfolio_fiscalidade.png)

---

### Ato III — O Horizonte: Do Presente até à Reforma (2026 → 2060)

*Com os 9 meses registados, auditados e investidos, a Ana afasta a câmara para ver o quadro completo.*

#### Cena 16 · O Cockpit Executivo — Visão Geral
> *"No fim de contas, estou mais forte hoje do que há 9 meses?"*

Na **Visão Geral**, tudo converge: **€15.648,73 de património líquido consolidado** (`+232,4% YTD`), **Índice de Resiliência 93/100** (*Antifrágil*, com **10,9 meses de runway real** sem salário), evolução mensal composta e composição exata do património. O **Score de Disciplina (68/100)** reflete honestamente os desvios de Agosto e Outubro.

![Visão Geral — Dashboard](docs/screenshots/11_visao_geral.png)

#### Cena 17 · Relatório Executivo A4 — pronto a arquivar ou exportar em PDF
> *"Consigo guardar um resumo limpo do ano num PDF profissional?"*

A um clique do topo da Visão Geral, o **Relatório Mensal A4** compila KPIs executivos, barras de alocação, histórico mensal auditado e resumo FIRE num layout otimizado para impressão ou exportação PDF.

![Relatório Financeiro Executivo A4](docs/screenshots/11b_relatorio_pdf.png)

#### Cena 18 · O Meu Plano — Arquitetura em 4 Fases até 2060
> *"A este ritmo real, quando é que atinjo cada grande marco?"*

Em **O Meu Plano**, os 9 meses reais fundem-se com a projeção futura: **Fundo de Maneio concluído em Jul 2027 (32a)**, **Carro em Jul 2028 (33a)** e **Entrada do Imóvel em Set 2029 (34a)** — com redirecionamento automático das percentagens libertadas.

![O Meu Plano — Motor Multi-Fase](docs/screenshots/12_o_meu_plano.png)

#### Cena 19 · Real vs. Planeado — a verdade sem filtros
> *"Onde estou adiantada e onde fiquei para trás face ao plano inicial?"*

Na sub-aba **Real vs. Plano**, os dois gráficos confrontam a linha real com a linha tracejada do plano: a Ana está **adiantada `+€257` no S&P 500**, mas **atrasada no Fundo de Maneio e Património Total** devido às despesas extra de Agosto e Outubro — com tabela de desvios mês a mês logo abaixo.

![O Meu Plano — Real vs. Planeado](docs/screenshots/12b_plano_real_vs_planeado.png)

#### Cena 20 · Projeção Completa (417 Meses, 2026–2060)
> *"Como evoluem o meu salário, as fases e a minha riqueza trimestre a trimestre até aos 65 anos?"*

A aba **Projeção** oferece o calendário completo de `417` meses com seletor rápido **Anual · Trimestral · Mensal**, distinguindo meses já auditados (`REAL`), mudanças de fase (`F1 → F4`) e metas concluídas (`—` pós-conclusão).

![O Meu Plano — Projeção 417 Meses](docs/screenshots/12c_plano_projecao.png)

#### Cena 21 · Reforma & FIRE — Monte Carlo ligado aos teus dados reais
> *"Quando atinjo independência financeira a este ritmo — e quão robusto é o plano?"*

Ligada diretamente a **O Meu Plano** e ao **Portfólio**, a secção **Reforma & FIRE** calcula automaticamente a **Data FIRE Estimada (Mar 2057, aos 61 anos)** e corre simulações de **Monte Carlo** com volatilidade ajustável — alertando sem rodeios quando a margem de segurança ainda é curta.

![Reforma & FIRE — Monte Carlo e Independência Financeira](docs/screenshots/13_pensoes_pt.png)

#### Cena 22 · FIRE Bridge & SWR — a ponte dos 61 aos 67 anos
> *"O meu portfólio aguenta financiar 6 anos de reforma antecipada até começar a receber a pensão?"*

Em **FIRE Bridge & SWR**, a app modela exatamente a **ponte de 6 anos** (dos `61` aos `67` anos), calcula a retirada bruta já com IRS (`€1.700/mês` para `€1.500` líquidos), o alívio de `-4,53 p.p.` assim que entra a pensão pública e confirma a sustentabilidade até aos **92 anos** (`✓ Sustentável`).

![Reforma & FIRE — FIRE Bridge e SWR](docs/screenshots/13b_fire_bridge_swr.png)

#### Cena 23 · Pensão da Segurança Social PT (DL n.º 187/2007 vs. Ageing Report)
> *"Quanto devo esperar da Segurança Social — no cenário atual e num cenário prudente?"*

Na sub-aba **Pensão Seg. Social PT**, a Ana compara lado a lado o **Cenário Base (`€2.661/mês`)** com o **Cenário Ageing Report 2050 (`€1.610/mês`, mais prudente)**, vê o complemento mensal necessário da carteira e o impacto de antecipar ou adiar a reforma entre os `60` e os `70` anos.

![Reforma & FIRE — Pensão Segurança Social PT](docs/screenshots/13c_pensao_ss_pt.png)

#### Cena 24 · Personalizar a experiência e o perfil
> *"Posso adaptar o visual ao meu gosto e atualizar o perfil sem mexer no plano?"*

Em **Configurações**, a Ana escolhe entre 4 temas (*Obsidian*, *Midnight Slate*, *Emerald Private*, *Nordic Light*), cor de destaque, cantos, tipografia e densidade, e edita o nome ou a idade diretamente no cartão de perfil.

![Configurações — Perfil e Preferências Visuais](docs/screenshots/14_configuracoes_pin.png)

#### Cena 25 · Fechar o cofre à chave (PIN + AES-256-GCM + Atalhos)
> *"E se alguém abrir o meu portátil? Como navego rapidamente no dia-a-dia?"*

Por fim, em **Segurança & Atalhos**, ativa o **Bloqueio com PIN** (com encriptação local **AES-256-GCM** e Touch ID no macOS), consulta o **Log de Auditoria** e tem à mão todos os atalhos de produtividade (`⌘+K` Command Palette, `⌘+H` Modo Privacidade, `⌘+1..7`). Tudo no computador dela. Nada na cloud.

![Configurações — Segurança PIN e Atalhos](docs/screenshots/14b_configuracoes_seguranca.png)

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
| `Ctrl / ⌘ + J` | Abrir / fechar Copiloto Local |
| `Ctrl / ⌘ + N` | Registar novo movimento |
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
